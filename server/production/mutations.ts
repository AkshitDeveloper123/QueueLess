import 'server-only';
import { AppError } from '@/lib/errors';
import { isMenuItemAvailableAt } from '@/lib/schedule';
import { canTransition } from '@/lib/state-machine';
import { checkoutSchema, menuItemSchema, otpSchema, vendorSettingsSchema, zodError } from '@/lib/validation';
import type {
  CampusLocation, CartItem, DemoState, DeliveryAssignment, Dispute,
  MenuCategory, MenuItem, Notification, OpeningSchedule, Order, OrderStatus,
  PaymentRecord, Rider, TimeInterval, UserProfile, Vendor, VendorMembership, Viewer,
} from '@/lib/types';
import { uid } from '@/lib/utils';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  requireAdmin, requireRiderAccess, requireRole, requireStudent, requireVendorAccess,
  requireViewer,
} from '@/server/auth';
import {
  flag, mapAssignment, mapCartItem, mapDispute, mapFavourites, mapMenuItem,
  mapProfile, mapRider, mapSchedule, sanitizeOrderForViewer,
  type DbRow, type Favourites,
} from './mappers';
import {
  loadAssignment, loadCampusLocation, loadDispute, loadMenuItem, loadOrder, loadPayment,
  loadRider, loadVendor, loadVendorSchedule, readProductionState, selectMaybeOne,
  selectRows, type Client,
} from './read';

type WriteResult = { data: unknown; error: { message: string; code?: string } | null };
type VoidResult = { error: { message: string; code?: string } | null };
type RpcError = { message: string; code?: string };

async function withDb<T>(operation: (client: Client) => Promise<T>): Promise<T> {
  return operation(await createSupabaseServerClient());
}

async function checked(result: WriteResult | PromiseLike<WriteResult>, action: string): Promise<DbRow> {
  const { data, error } = await result;
  if (error) throw new AppError(`Unable to ${action}: ${error.message}`, 'SUPABASE_ERROR', 502);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') {
    throw new AppError(`Unable to ${action}: the database returned no row.`, 'SUPABASE_ERROR', 502);
  }
  return row as DbRow;
}

async function checkedVoid(result: VoidResult | PromiseLike<VoidResult>, action: string): Promise<void> {
  const { error } = await result;
  if (error) throw new AppError(`Unable to ${action}: ${error.message}`, 'SUPABASE_ERROR', 502);
}

function rpcError(name: string, error: RpcError): AppError {
  const message = error.message || 'Unknown database error';
  const validation = /incorrect|invalid code|expired|attempt|validation/i.test(message);
  return new AppError(
    `Production action failed (${name}): ${message}`,
    validation ? 'VALIDATION' : 'SUPABASE_ERROR',
    validation ? 422 : 502,
  );
}

/** Expected security-definer RPC; never pass a service-role key in request code. */
async function rpc<T>(client: Client, name: string, args: DbRow): Promise<T> {
  const { data, error } = await client.rpc(name, args);
  if (error) throw rpcError(name, error);
  return data as unknown as T;
}

/** Owner profile ids for a vendor, used only for best-effort notifications. */
async function vendorOwnerIds(client: Client, vendorId: string): Promise<string[]> {
  const rows = await selectRows(client, 'vendor_memberships', [
    { column: 'vendor_id', value: vendorId },
    { column: 'role', value: 'owner' },
    { column: 'active', value: true },
  ]);
  return rows.map((row) => String(row.user_id ?? '')).filter(Boolean);
}

function idOf(value: unknown, label = 'order'): string {
  if (typeof value === 'string' && value) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (value && typeof value === 'object') {
    const id = (value as DbRow).id;
    if (typeof id === 'string' && id) return id;
  }
  throw new AppError(`The database did not return a ${label} id.`, 'SUPABASE_ERROR', 502);
}

function nowIso(): string {
  return new Date().toISOString();
}

/** Audit writes are best-effort: RLS may restrict direct inserts on audit_logs. */
async function audit(
  client: Client,
  viewer: Viewer,
  action: string,
  entity: string,
  entityId: string,
  metadata?: AuditLogMetadata,
): Promise<void> {
  const { error } = await client.from('audit_logs').insert({
    actor_id: viewer.user.id,
    actor_label: viewer.user.name,
    action,
    entity,
    entity_id: entityId,
    at: nowIso(),
    metadata: metadata ?? null,
  });
  if (error) {
    // The SQL agent may prefer an audit trigger / RPC. Business actions must
    // still succeed when only the audit insert is restricted by RLS.
    if (process.env.NODE_ENV !== 'production') console.warn(`Audit insert skipped: ${error.message}`);
  }
}

type AuditLogMetadata = Record<string, string | number | boolean | null>;

/** Notifications are best-effort for the same reason; SQL triggers may own them. */
async function notify(client: Client, userId: string, title: string, body: string, orderId?: string): Promise<void> {
  const { error } = await client.from('notifications').insert({
    user_id: userId,
    title,
    body,
    order_id: orderId ?? null,
    read: false,
    created_at: nowIso(),
  });
  if (error && process.env.NODE_ENV !== 'production') console.warn(`Notification insert skipped: ${error.message}`);
}

async function ensureCart(client: Client, userId: string): Promise<void> {
  const { error } = await client.from('carts').upsert(
    { user_id: userId },
    { onConflict: 'user_id' },
  );
  if (error) throw new AppError(`Unable to initialise cart: ${error.message}`, 'SUPABASE_ERROR', 502);
}

function cartSignature(entry: Pick<CartItem, 'itemId' | 'selections' | 'instructions'>): string {
  return `${entry.itemId}:${JSON.stringify([...entry.selections].sort((a, b) => a.groupId.localeCompare(b.groupId)))}:${entry.instructions ?? ''}`;
}

function cartInsert(userId: string, entry: CartItem): DbRow {
  return {
    id: entry.id,
    cart_user_id: userId,
    item_id: entry.itemId,
    vendor_id: entry.vendorId,
    quantity: entry.quantity,
    selections: entry.selections,
    instructions: entry.instructions ?? '',
  };
}

function assertTransition(from: OrderStatus, to: OrderStatus, actor: 'student' | 'vendor' | 'rider'): void {
  if (!canTransition(from, to, actor)) {
    throw new AppError(
      `That status change is not allowed from ${from.toLowerCase().replaceAll('_', ' ')}.`,
      'INVALID_TRANSITION',
      409,
    );
  }
}

function requireRider(viewer: Viewer): void {
  requireRole(viewer, 'rider');
}

/* ------------------------------------------------------------------ *
 * Public state, cart, profile
 * ------------------------------------------------------------------ */

export async function getPublicState(): Promise<DemoState> {
  return readProductionState();
}

export async function getCart(viewer: Viewer): Promise<CartItem[]> {
  requireStudent(viewer);
  return withDb(async (client) => {
    const rows = await selectRows(client, 'cart_items', [{ column: 'cart_user_id', value: viewer.user.id }]);
    return rows.map(mapCartItem);
  });
}

export async function addToCart(viewer: Viewer, entry: Omit<CartItem, 'id'>): Promise<CartItem[]> {
  requireStudent(viewer);
  return withDb(async (client) => {
    const itemRow = await selectMaybeOne(client, 'menu_items', [{ column: 'id', value: entry.itemId }]);
    if (!itemRow) throw new AppError('This item is no longer available.', 'NOT_FOUND', 404);
    if (!flag(itemRow, 'available')) throw new AppError('This item is currently sold out.', 'CONFLICT', 409);
    if (!isMenuItemAvailableAt(mapMenuItem(itemRow))) throw new AppError(`${itemRow.name ?? 'This item'} is outside its serving window.`, 'CONFLICT', 409);
    if (String(itemRow.vendor_id ?? '') !== entry.vendorId) {
      throw new AppError('This item no longer belongs to that vendor.', 'CONFLICT', 409);
    }

    const rows = await selectRows(client, 'cart_items', [{ column: 'cart_user_id', value: viewer.user.id }]);
    const cart = rows.map(mapCartItem);
    if (cart.length && cart[0].vendorId !== entry.vendorId) {
      throw new AppError(
        `${itemRow.name ?? 'This item'} belongs to another vendor. One checkout covers one vendor — please place a separate order for that shop.`,
        'CONFLICT',
        409,
      );
    }
    const existing = cart.find((candidate) => cartSignature(candidate) === cartSignature(entry));
    if (existing) {
      await checked(
        client.from('cart_items')
          .update({ quantity: Math.min(20, existing.quantity + entry.quantity) })
          .eq('id', existing.id)
          .eq('cart_user_id', viewer.user.id)
          .select('*')
          .single(),
        'update cart item',
      );
    } else {
      await ensureCart(client, viewer.user.id);
      await checked(
        client.from('cart_items').insert(cartInsert(viewer.user.id, { ...entry, id: uid('ci') })).select('*').single(),
        'add item to cart',
      );
    }
    const updated = await selectRows(client, 'cart_items', [{ column: 'cart_user_id', value: viewer.user.id }]);
    return updated.map(mapCartItem);
  });
}

export async function updateCartQuantity(viewer: Viewer, cartItemId: string, quantity: number): Promise<CartItem[]> {
  requireStudent(viewer);
  return withDb(async (client) => {
    const filters = [
      { column: 'id', value: cartItemId },
      { column: 'cart_user_id', value: viewer.user.id },
    ];
    const row = await selectMaybeOne(client, 'cart_items', filters);
    if (!row) throw new AppError('Cart item not found.', 'NOT_FOUND', 404);
    if (quantity < 1) {
      await checkedVoid(client.from('cart_items').delete().eq('id', cartItemId).eq('cart_user_id', viewer.user.id), 'remove cart item');
    } else {
      await checked(
        client.from('cart_items').update({ quantity: Math.min(20, quantity) }).eq('id', cartItemId)
          .eq('cart_user_id', viewer.user.id).select('*').single(),
        'update cart quantity',
      );
    }
    const rows = await selectRows(client, 'cart_items', [{ column: 'cart_user_id', value: viewer.user.id }]);
    return rows.map(mapCartItem);
  });
}

export async function removeCartItem(viewer: Viewer, cartItemId: string): Promise<CartItem[]> {
  requireStudent(viewer);
  return withDb(async (client) => {
    await checkedVoid(
      client.from('cart_items').delete().eq('id', cartItemId).eq('cart_user_id', viewer.user.id),
      'remove cart item',
    );
    const rows = await selectRows(client, 'cart_items', [{ column: 'cart_user_id', value: viewer.user.id }]);
    return rows.map(mapCartItem);
  });
}

export async function clearCart(viewer: Viewer): Promise<void> {
  requireStudent(viewer);
  return withDb(async (client) => {
    await checkedVoid(client.from('cart_items').delete().eq('cart_user_id', viewer.user.id), 'clear cart');
  });
}

export async function reorder(viewer: Viewer, orderId: string): Promise<{ count: number; skipped: string[] }> {
  requireStudent(viewer);
  return withDb(async (client) => {
    const order = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
    if (order.studentId !== viewer.user.id) throw new AppError('You can only reorder your own purchases.', 'FORBIDDEN', 403);

    const cart: CartItem[] = [];
    const skipped: string[] = [];
    for (const snapshot of order.items) {
      const item = await loadMenuItem(client, snapshot.menuItemId);
      if (!item || !item.available || !isMenuItemAvailableAt(item)) {
        skipped.push(snapshot.name);
        continue;
      }
      const selections = item.optionGroups.map((group) => ({
        groupId: group.id,
        optionIds: snapshot.options
          .filter((option) => option.groupName === group.name)
          .map((option) => group.options.find((candidate) => candidate.label === option.optionLabel && candidate.available)?.id)
          .filter((id): id is string => Boolean(id)),
      })).filter((entry) => entry.optionIds.length);
      cart.push({ id: uid('ci'), itemId: item.id, vendorId: item.vendorId, quantity: snapshot.quantity, selections });
    }
    if (!cart.length) throw new AppError('None of these items are available to reorder right now.', 'CONFLICT', 409);

    await checkedVoid(client.from('cart_items').delete().eq('cart_user_id', viewer.user.id), 'clear cart for reorder');
    await ensureCart(client, viewer.user.id);
    for (const entry of cart) {
      await checked(client.from('cart_items').insert(cartInsert(viewer.user.id, entry)).select('*').single(), 'restore cart item');
    }
    await audit(client, viewer, 'ORDER_REORDERED', 'order', orderId, { skipped: skipped.length });
    return { count: cart.length, skipped };
  });
}

export async function toggleFavourite(viewer: Viewer, kind: 'vendor' | 'item', id: string): Promise<Favourites> {
  requireStudent(viewer);
  return withDb(async (client) => {
    const rows = await selectRows(client, 'favourites', [{ column: 'user_id', value: viewer.user.id }]);
    const existing = rows.find((row) =>
      String(row.target_type ?? '') === kind && String(row.target_id ?? '') === id);
    if (existing) {
      await checkedVoid(
        client.from('favourites').delete()
          .eq('user_id', viewer.user.id)
          .eq('target_type', kind)
          .eq('target_id', id),
        'remove favourite',
      );
    } else {
      await checked(
        client.from('favourites').insert({
          user_id: viewer.user.id,
          target_type: kind,
          target_id: id,
        }).select('*').single(),
        'save favourite',
      );
    }
    const updated = await selectRows(client, 'favourites', [{ column: 'user_id', value: viewer.user.id }]);
    return mapFavourites(updated);
  });
}

export async function updateStudentProfile(
  viewer: Viewer,
  input: { name: string; phone: string; contactConsent: boolean },
): Promise<UserProfile> {
  requireStudent(viewer);
  if (input.name.trim().length < 2) throw new AppError('Enter your name.', 'VALIDATION', 422);
  return withDb(async (client) => {
    const row = await checked(
      client.from('profiles')
        .update({
          name: input.name.trim(),
          phone: input.phone.trim() || null,
          contact_consent: input.contactConsent,
        })
        .eq('id', viewer.user.id)
        .select('*')
        .single(),
      'update profile',
    );
    await audit(client, viewer, 'PROFILE_UPDATED', 'user', viewer.user.id);
    return mapProfile(row);
  });
}

/* ------------------------------------------------------------------ *
 * Checkout and order transitions
 * ------------------------------------------------------------------ */

export async function createOrder(viewer: Viewer, rawInput: unknown): Promise<string> {
  requireStudent(viewer);
  const parsed = checkoutSchema.safeParse(rawInput);
  if (!parsed.success) throw new AppError(zodError(parsed.error), 'VALIDATION', 422);
  const input = parsed.data;
  // Idempotency, cart validation, capacity, schedule and OTP generation are
  // enforced atomically by the security-definer function in SQL.
  return withDb(async (client) => {
    const result = await rpc<unknown>(client, 'create_order', {
      p_idempotency_key: input.idempotencyKey,
      p_location_id: input.locationId,
      p_handoff_point_id: input.handoffPointId,
      p_payment_method: input.paymentMethod,
      p_instructions: input.deliveryInstructions,
    });
    return idOf(result, 'order');
  });
}

export async function vendorUpdateOrder(
  viewer: Viewer,
  orderId: string,
  to: OrderStatus,
  note?: string,
  prepMinutes?: number,
): Promise<Order> {
  await requireViewer();
  return withDb(async (client) => {
    const order = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
    requireVendorAccess(viewer, order.vendorId, 'orders');
    if (prepMinutes !== undefined && (prepMinutes < 5 || prepMinutes > 180)) {
      throw new AppError('Preparation time must be between 5 and 180 minutes.', 'VALIDATION', 422);
    }
    assertTransition(order.status, to, 'vendor');
    await rpc(client, 'transition_order', {
      p_order_id: orderId,
      p_to_status: to,
      p_note: note ?? null,
      p_prep_minutes: prepMinutes ?? null,
    });
    await audit(client, viewer, 'ORDER_STATUS_CHANGED', 'order', orderId, { to });
    const updated = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!updated) throw new AppError('Order not found after update.', 'NOT_FOUND', 404);
    return updated;
  });
}

export async function vendorRejectOrder(viewer: Viewer, orderId: string, reason: string): Promise<Order> {
  if (!reason.trim()) throw new AppError('Please provide a rejection reason.', 'VALIDATION', 422);
  return vendorUpdateOrder(viewer, orderId, 'REJECTED', reason.trim());
}

export async function studentCancelOrder(viewer: Viewer, orderId: string, reason: string): Promise<Order> {
  requireStudent(viewer);
  return withDb(async (client) => {
    const order = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
    if (order.studentId !== viewer.user.id) throw new AppError('You can only cancel your own orders.', 'FORBIDDEN', 403);
    assertTransition(order.status, 'CANCELLED', 'student');
    await rpc(client, 'transition_order', {
      p_order_id: orderId,
      p_to_status: 'CANCELLED',
      p_note: reason || 'Cancelled by customer',
      p_prep_minutes: null,
    });
    await audit(client, viewer, 'ORDER_CANCELLED', 'order', orderId, { reason });
    const updated = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!updated) throw new AppError('Order not found after cancellation.', 'NOT_FOUND', 404);
    return updated;
  });
}

export async function verifyPayment(viewer: Viewer, orderId: string): Promise<PaymentRecord> {
  await requireViewer();
  return withDb(async (client) => {
    const order = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
    requireVendorAccess(viewer, order.vendorId, 'finances');
    const payment = await loadPayment(client, orderId);
    if (!payment) throw new AppError('Payment record not found.', 'NOT_FOUND', 404);
    if (payment.status !== 'PENDING_VERIFICATION') throw new AppError('Payment is already recorded.', 'CONFLICT', 409);

    await rpc<string>(client, 'verify_payment', { p_order_id: orderId });
    const row = await loadPayment(client, orderId);
    if (!row) throw new AppError('Payment record not found after verification.', 'NOT_FOUND', 404);
    await audit(client, viewer, 'PAYMENT_VERIFIED', 'payment', payment.id || orderId, { orderId });
    return row;
  });
}

/* ------------------------------------------------------------------ *
 * Delivery assignment and rider flow
 * ------------------------------------------------------------------ */

export async function assignRider(viewer: Viewer, orderId: string, riderId: string): Promise<DeliveryAssignment> {
  await requireViewer();
  return withDb(async (client) => {
    const order = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
    requireVendorAccess(viewer, order.vendorId, 'riders');
    if (!['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status)) {
      throw new AppError('A rider can only be assigned after the vendor accepts the order.', 'CONFLICT', 409);
    }
    const rider = await loadRider(client, riderId);
    if (!rider || rider.vendorId !== order.vendorId || !rider.active || rider.approvalStatus !== 'APPROVED') {
      throw new AppError('Choose an active, approved rider from this vendor.', 'VALIDATION', 422);
    }
    const assignmentId = idOf(
      await rpc<unknown>(client, 'assign_rider', { p_order_id: orderId, p_rider_id: riderId }),
      'assignment',
    );
    const assignment = await loadAssignment(client, assignmentId);
    if (!assignment) throw new AppError('Assignment not found after assignment.', 'NOT_FOUND', 404);
    await audit(client, viewer, 'RIDER_ASSIGNED', 'order', orderId, { riderId });
    return assignment;
  });
}

export async function riderRespond(viewer: Viewer, assignmentId: string, accept: boolean): Promise<DeliveryAssignment> {
  requireRider(viewer);
  return withDb(async (client) => {
    const row = await selectMaybeOne(client, 'delivery_assignments', [{ column: 'id', value: assignmentId }]);
    if (!row) throw new AppError('Assignment not found.', 'NOT_FOUND', 404);
    const assignment = mapAssignment(row);
    requireRiderAccess(viewer, assignment.riderId);
    if (assignment.status !== 'OFFERED') throw new AppError('This offer has already been answered.', 'CONFLICT', 409);
    await rpc(client, 'respond_assignment', { p_assignment_id: assignmentId, p_accept: accept });
    await audit(client, viewer, accept ? 'RIDER_ACCEPTED' : 'RIDER_DECLINED', 'assignment', assignmentId);
    const updated = await loadAssignment(client, assignmentId);
    if (!updated) throw new AppError('Assignment not found after response.', 'NOT_FOUND', 404);
    return updated;
  });
}

async function riderOrderTransition(
  viewer: Viewer,
  orderId: string,
  to: OrderStatus,
  note?: string,
): Promise<Order> {
  requireRider(viewer);
  return withDb(async (client) => {
    const order = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
    const assignments = await selectRows(client, 'delivery_assignments', [{ column: 'order_id', value: orderId }]);
    const assignment = assignments.find((entry) => String(entry.rider_id) === viewer.rider?.id && String(entry.status) !== 'DECLINED')
      ?? assignments.find((entry) => String(entry.id) === order.assignmentId);
    if (!assignment) throw new AppError('No active assignment for this order.', 'FORBIDDEN', 403);
    requireRiderAccess(viewer, String(assignment.rider_id));
    assertTransition(order.status, to, 'rider');
    await rpc(client, 'rider_progress', { p_order_id: orderId, p_status: to });
    await audit(client, viewer, to === 'PICKED_UP' ? 'ORDER_PICKED_UP' : 'DELIVERY_PROGRESS', 'order', orderId, { to, note: note ?? null });
    const updated = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!updated) throw new AppError('Order not found after update.', 'NOT_FOUND', 404);
    return updated;
  });
}

export async function riderPickup(viewer: Viewer, orderId: string): Promise<Order> {
  return riderOrderTransition(viewer, orderId, 'PICKED_UP', 'Food collected from vendor');
}

export async function riderProgress(viewer: Viewer, orderId: string, to: 'ON_THE_WAY' | 'ARRIVED'): Promise<Order> {
  return riderOrderTransition(viewer, orderId, to, to === 'ARRIVED' ? 'At the approved handoff point' : undefined);
}

export async function riderDeliveryFailed(viewer: Viewer, orderId: string, reason: string): Promise<Order> {
  requireRider(viewer);
  if (!reason.trim()) throw new AppError('Describe what happened so support can help.', 'VALIDATION', 422);
  const order = await riderOrderTransition(viewer, orderId, 'DELIVERY_FAILED', reason.trim());
  await withDb(async (client) => {
    // TODO(sql-agent): the dispute should ideally be opened by the delivery-failed
    // trigger in the same transaction as rider_progress.
    await checked(
      client.from('disputes').insert({
        id: uid('d'),
        order_id: orderId,
        opened_by: viewer.user.id,
        reason: reason.trim(),
        status: 'OPEN',
        created_at: nowIso(),
      }).select('*').single(),
      'open delivery dispute',
    );
    for (const ownerId of await vendorOwnerIds(client, order.vendorId)) {
      await notify(client, ownerId, 'Delivery failed', `Order ${order.code}: ${reason.trim()}`, orderId);
    }
    await audit(client, viewer, 'DELIVERY_FAILED', 'order', orderId, { reason: reason.trim() });
  });
  return order;
}

export async function riderComplete(viewer: Viewer, rawInput: unknown): Promise<Order> {
  requireRider(viewer);
  const input = otpSchema.safeParse(rawInput);
  if (!input.success) throw new AppError(zodError(input.error), 'VALIDATION', 422);
  return withDb(async (client) => {
    const order = await loadOrder(client, input.data.orderId, { includeOtpCode: false });
    if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
    const assignments = await selectRows(client, 'delivery_assignments', [{ column: 'order_id', value: order.id }]);
    const assignment = assignments.find((entry) => String(entry.rider_id) === viewer.rider?.id && String(entry.status) !== 'DECLINED');
    if (!assignment) throw new AppError('No active assignment for this order.', 'FORBIDDEN', 403);
    requireRiderAccess(viewer, String(assignment.rider_id));
    if (order.status !== 'ARRIVED') {
      throw new AppError('Mark arrival at the handoff point before completing delivery.', 'INVALID_TRANSITION', 409);
    }
    // The typed code goes straight to the SQL RPC. Production reads never send
    // order.otp.code to a rider.
    await rpc(client, 'rider_complete', { p_order_id: order.id, p_otp: input.data.otp });
    await audit(client, viewer, 'DELIVERY_COMPLETED', 'order', order.id);
    const updated = await loadOrder(client, order.id, { includeOtpCode: false });
    if (!updated) throw new AppError('Order not found after completion.', 'NOT_FOUND', 404);
    return updated;
  });
}

export async function setRiderAvailability(viewer: Viewer, riderId: string, available: boolean): Promise<Rider> {
  requireRider(viewer);
  return withDb(async (client) => {
    const rider = await loadRider(client, riderId);
    if (!rider) throw new AppError('Rider profile not found.', 'NOT_FOUND', 404);
    requireRiderAccess(viewer, rider.id);
    const row = await checked(
      client.from('riders').update({ available }).eq('id', riderId).select('*').single(),
      'update rider availability',
    );
    return mapRider(row);
  });
}

/* ------------------------------------------------------------------ *
 * Vendor menu, settings and rider management
 * ------------------------------------------------------------------ */

export async function updateMenuAvailability(viewer: Viewer, itemId: string, available: boolean): Promise<MenuItem> {
  return withDb(async (client) => {
    const existing = await selectMaybeOne(client, 'menu_items', [{ column: 'id', value: itemId }]);
    if (!existing) throw new AppError('Menu item not found.', 'NOT_FOUND', 404);
    requireVendorAccess(viewer, String(existing.vendor_id ?? ''), 'menu');
    const row = await checked(
      client.from('menu_items').update({ available }).eq('id', itemId).select('*').single(),
      'update menu availability',
    );
    await audit(client, viewer, available ? 'ITEM_ENABLED' : 'ITEM_DISABLED', 'menu_item', itemId);
    return mapMenuItem(row);
  });
}

async function syncOptionGroups(client: Client, itemId: string, groups: MenuItem['optionGroups']): Promise<void> {
  const existingGroups = await selectRows(client, 'option_groups', [{ column: 'menu_item_id', value: itemId }]);
  const keepGroupIds = new Set(groups.map((group) => group.id));
  for (const row of existingGroups) {
    if (!keepGroupIds.has(String(row.id))) {
      await checkedVoid(client.from('option_groups').delete().eq('id', String(row.id)), 'remove option group');
    }
  }

  for (const [groupIndex, group] of groups.entries()) {
    const existingGroup = await selectMaybeOne(client, 'option_groups', [{ column: 'id', value: group.id }]);
    if (existingGroup && String(existingGroup.menu_item_id ?? '') !== itemId) {
      throw new AppError('An option group belongs to another menu item.', 'VALIDATION', 422);
    }
    await checked(
      client.from('option_groups').upsert({
        id: group.id,
        menu_item_id: itemId,
        name: group.name,
        type: group.type,
        required: group.required,
        min: group.min,
        max: group.max,
        sort_order: groupIndex,
        updated_at: nowIso(),
      }).select('*').single(),
      'save option group',
    );

    const existingOptions = await selectRows(client, 'item_options', [{ column: 'group_id', value: group.id }]);
    const keepOptionIds = new Set(group.options.map((option) => option.id));
    for (const row of existingOptions) {
      if (!keepOptionIds.has(String(row.id))) {
        await checkedVoid(client.from('item_options').delete().eq('id', String(row.id)), 'remove item option');
      }
    }
    for (const [optionIndex, option] of group.options.entries()) {
      const existingOption = await selectMaybeOne(client, 'item_options', [{ column: 'id', value: option.id }]);
      if (existingOption && String(existingOption.group_id ?? '') !== group.id) {
        throw new AppError('An option belongs to another option group.', 'VALIDATION', 422);
      }
      await checked(
        client.from('item_options').upsert({
          id: option.id,
          group_id: group.id,
          label: option.label,
          price_paise: option.pricePaise,
          available: option.available,
          sort_order: optionIndex,
          veg: option.veg ?? null,
          updated_at: nowIso(),
        }).select('*').single(),
        'save item option',
      );
    }
  }
}

export async function saveMenuItem(
  viewer: Viewer,
  vendorId: string,
  raw: unknown,
  itemId?: string,
): Promise<MenuItem> {
  const parsed = menuItemSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(zodError(parsed.error), 'VALIDATION', 422);
  const { optionGroups, ...itemFields } = parsed.data;
  return withDb(async (client) => {
    requireVendorAccess(viewer, vendorId, 'menu');
    const category = await selectMaybeOne(client, 'menu_categories', [
      { column: 'id', value: itemFields.categoryId },
      { column: 'vendor_id', value: vendorId },
    ]);
    if (!category) throw new AppError('Choose a category for this vendor.', 'VALIDATION', 422);
    const payload: DbRow = {
      name: itemFields.name,
      subcategory: itemFields.subcategory,
      description: itemFields.description,
      price_paise: itemFields.pricePaise,
      category_id: itemFields.categoryId,
      vendor_id: vendorId,
      image: itemFields.image,
      veg: itemFields.veg,
      prep_minutes: itemFields.prepMinutes,
      popular: itemFields.popular,
      portion_label: itemFields.portionLabel,
      sort_order: itemFields.sortOrder,
      available_from_minute: itemFields.availableFromMinute,
      available_to_minute: itemFields.availableToMinute,
    };
    let savedId = itemId;
    if (itemId) {
      const existing = await selectMaybeOne(client, 'menu_items', [
        { column: 'id', value: itemId },
        { column: 'vendor_id', value: vendorId },
      ]);
      if (!existing) throw new AppError('Menu item not found for this vendor.', 'NOT_FOUND', 404);
      await checked(
        client.from('menu_items').update(payload).eq('id', itemId).eq('vendor_id', vendorId).select('*').single(),
        'update menu item',
      );
    } else {
      const row = await checked(
        client.from('menu_items').insert({ ...payload, available: true, tags: [] }).select('*').single(),
        'create menu item',
      );
      savedId = String(row.id);
    }
    if (optionGroups !== undefined) await syncOptionGroups(client, savedId ?? '', optionGroups);
    await audit(client, viewer, itemId ? 'MENU_ITEM_UPDATED' : 'MENU_ITEM_CREATED', 'menu_item', savedId ?? '', {
      optionGroups: optionGroups?.length ?? null,
    });
    const item = await loadMenuItem(client, savedId ?? '');
    if (!item) throw new AppError('Menu item not found after save.', 'NOT_FOUND', 404);
    return item;
  });
}

export async function deleteMenuItem(viewer: Viewer, itemId: string): Promise<void> {
  return withDb(async (client) => {
    const existing = await selectMaybeOne(client, 'menu_items', [{ column: 'id', value: itemId }]);
    if (!existing) throw new AppError('Menu item not found.', 'NOT_FOUND', 404);
    requireVendorAccess(viewer, String(existing.vendor_id ?? ''), 'menu');
    const { error } = await client.from('menu_items').delete().eq('id', itemId);
    if (error) {
      // Historical order snapshots must survive; if the FK prevents a hard
      // delete, take the item off sale instead.
      const isFk = /foreign key|violates|constraint/i.test(error.message);
      if (!isFk) throw new AppError(`Unable to delete menu item: ${error.message}`, 'SUPABASE_ERROR', 502);
      await checked(
        client.from('menu_items').update({ available: false }).eq('id', itemId).select('*').single(),
        'disable menu item',
      );
    }
    await audit(client, viewer, 'MENU_ITEM_DELETED', 'menu_item', itemId, { note: 'Historical order snapshots are unchanged.' });
  });
}

export async function addCategory(viewer: Viewer, vendorId: string, name: string): Promise<MenuCategory> {
  if (name.trim().length < 2) throw new AppError('Enter a category name.', 'VALIDATION', 422);
  return withDb(async (client) => {
    requireVendorAccess(viewer, vendorId, 'menu');
    const existing = await selectRows(client, 'menu_categories', [{ column: 'vendor_id', value: vendorId }]);
    const row = await checked(
      client.from('menu_categories').insert({
        id: uid('c'),
        vendor_id: vendorId,
        name: name.trim(),
        sort_order: existing.length,
      }).select('*').single(),
      'add category',
    );
    return {
      id: String(row.id),
      vendorId: String(row.vendor_id ?? vendorId),
      name: String(row.name ?? name.trim()),
      sortOrder: Number(row.sort_order ?? existing.length),
    };
  });
}

export async function updateVendorSettings(viewer: Viewer, vendorId: string, raw: unknown): Promise<Vendor> {
  const parsed = vendorSettingsSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(zodError(parsed.error), 'VALIDATION', 422);
  return withDb(async (client) => {
    requireVendorAccess(viewer, vendorId, 'settings');
    await checked(
      client.from('vendors').update({
        accepting_orders: parsed.data.acceptingOrders,
        paused: parsed.data.paused,
        pause_reason: parsed.data.pauseReason,
        delivery_enabled: parsed.data.deliveryEnabled,
        min_order_paise: parsed.data.minOrderPaise,
        delivery_fee_paise: parsed.data.deliveryFeePaise,
        prep_time_minutes: parsed.data.prepTimeMinutes,
        capacity: parsed.data.capacity,
        payment_methods: [...(parsed.data.cash ? ['cash'] : []), ...(parsed.data.upi ? ['upi'] : [])],
      }).eq('id', vendorId).select('*').single(),
      'update vendor settings',
    );
    await audit(client, viewer, 'VENDOR_SETTINGS_UPDATED', 'vendor', vendorId);
    const vendor = await loadVendor(client, vendorId);
    if (!vendor) throw new AppError('Vendor not found after update.', 'NOT_FOUND', 404);
    return vendor;
  });
}

export async function updateVendorSchedule(
  viewer: Viewer,
  vendorId: string,
  intervals: Array<{ day: number; startMinute: number; endMinute: number }>,
): Promise<OpeningSchedule> {
  return withDb(async (client) => {
    requireVendorAccess(viewer, vendorId, 'settings');
    if (intervals.length > 28) throw new AppError('Too many schedule intervals.', 'VALIDATION', 422);
    const existing = await loadVendorSchedule(client, vendorId);
    const schedule = {
      intervals: intervals.map((interval): TimeInterval => ({
        day: interval.day,
        startMinute: interval.startMinute,
        endMinute: interval.endMinute,
      })),
      exceptions: existing.exceptions,
    };
    await checked(
      client.from('vendors').update({ schedule }).eq('id', vendorId).select('*').single(),
      'update vendor schedule',
    );
    await audit(client, viewer, 'VENDOR_SCHEDULE_UPDATED', 'vendor', vendorId);
    return mapSchedule(schedule);
  });
}

export async function addScheduleException(
  viewer: Viewer,
  vendorId: string,
  date: string,
  closed: boolean,
  label: string,
): Promise<OpeningSchedule> {
  return withDb(async (client) => {
    requireVendorAccess(viewer, vendorId, 'settings');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AppError('Enter a valid date.', 'VALIDATION', 422);
    const existing = await loadVendorSchedule(client, vendorId);
    const schedule = {
      intervals: existing.intervals,
      exceptions: [
        ...existing.exceptions.filter((entry) => entry.date !== date),
        { date, closed, intervals: [], label: label.trim() },
      ],
    };
    await checked(
      client.from('vendors').update({ schedule }).eq('id', vendorId).select('*').single(),
      'add schedule exception',
    );
    await audit(client, viewer, 'SCHEDULE_EXCEPTION_ADDED', 'vendor', vendorId, { date, closed });
    return mapSchedule(schedule);
  });
}

export async function vendorSaveRider(
  viewer: Viewer,
  vendorId: string,
  input: { name: string; email: string; phone?: string; active: boolean; available: boolean },
): Promise<Rider> {
  return withDb(async (client) => {
    requireVendorAccess(viewer, vendorId, 'riders');
    if (input.name.trim().length < 2 || !input.email.includes('@')) {
      throw new AppError('Enter a valid name and email.', 'VALIDATION', 422);
    }
    // TODO(sql-agent): an invite RPC can create the auth user + profile atomically.
    // Here we only attach an existing account; we never fabricate an auth identity.
    const profiles = await selectRows(client, 'profiles', [{ column: 'email', value: input.email.trim().toLowerCase() }]);
    const profile = profiles[0];
    if (!profile) throw new AppError('No rider account exists for that email yet.', 'NOT_FOUND', 404);
    const userId = String(profile.id);
    const existingRows = await selectRows(client, 'riders', [{ column: 'user_id', value: userId }]);
    const existing = existingRows[0];
    if (existing && String(existing.vendor_id ?? '') !== vendorId) {
      throw new AppError('That rider belongs to another vendor.', 'FORBIDDEN', 403);
    }
    let row: DbRow;
    if (existing) {
      row = await checked(
        client.from('riders').update({
          name: input.name.trim(),
          phone: input.phone ?? null,
          active: input.active,
          available: input.available,
        }).eq('id', String(existing.id)).select('*').single(),
        'update rider',
      );
      await client.from('profiles').update({ name: input.name.trim() }).eq('id', userId);
    } else {
      row = await checked(
        client.from('riders').insert({
          id: uid('r'),
          user_id: userId,
          vendor_id: vendorId,
          name: input.name.trim(),
          phone: input.phone ?? null,
          active: input.active,
          available: input.available,
          approval_status: 'APPROVED',
        }).select('*').single(),
        'create rider',
      );
    }
    await audit(client, viewer, 'RIDER_SAVED', 'rider', String(row.id));
    return mapRider(row);
  });
}

export async function vendorToggleRider(viewer: Viewer, riderId: string, active: boolean): Promise<Rider> {
  return withDb(async (client) => {
    const rider = await loadRider(client, riderId);
    if (!rider) throw new AppError('Rider not found.', 'NOT_FOUND', 404);
    requireVendorAccess(viewer, rider.vendorId, 'riders');
    const row = await checked(
      client.from('riders').update({ active }).eq('id', riderId).select('*').single(),
      'toggle rider',
    );
    await audit(client, viewer, active ? 'RIDER_ACTIVATED' : 'RIDER_DEACTIVATED', 'rider', riderId);
    return mapRider(row);
  });
}

/* ------------------------------------------------------------------ *
 * Admin actions
 * ------------------------------------------------------------------ */

export async function adminSetVendorStatus(
  viewer: Viewer,
  vendorId: string,
  approvalStatus: Vendor['approvalStatus'],
): Promise<Vendor> {
  requireAdmin(viewer);
  return withDb(async (client) => {
    await rpc(client, 'admin_set_vendor_status', {
      p_vendor_id: vendorId,
      p_approval_status: approvalStatus,
    });
    const vendor = await loadVendor(client, vendorId);
    if (!vendor) throw new AppError('Vendor not found.', 'NOT_FOUND', 404);
    return vendor;
  });
}

export async function adminSetRiderStatus(
  viewer: Viewer,
  riderId: string,
  approvalStatus: Rider['approvalStatus'],
): Promise<Rider> {
  requireAdmin(viewer);
  return withDb(async (client) => {
    await rpc(client, 'admin_set_rider_status', {
      p_rider_id: riderId,
      p_approval_status: approvalStatus,
    });
    const rider = await loadRider(client, riderId);
    if (!rider) throw new AppError('Rider not found.', 'NOT_FOUND', 404);
    return rider;
  });
}

export async function adminSaveLocation(
  viewer: Viewer,
  input: { id?: string; name: string; kind: 'hostel' | 'academic' | 'other'; travelMinutes: number; extraFeePaise: number; handoffLabel: string },
): Promise<CampusLocation> {
  requireAdmin(viewer);
  if (input.name.trim().length < 2 || !input.handoffLabel.trim()) {
    throw new AppError('Enter a location and handoff point.', 'VALIDATION', 422);
  }
  return withDb(async (client) => {
    const locationId = await rpc<string>(client, 'save_location', {
      p_id: input.id ?? null,
      p_name: input.name.trim(),
      p_kind: input.kind,
      p_travel_minutes: input.travelMinutes,
      p_extra_fee_paise: input.extraFeePaise,
      p_handoff_label: input.handoffLabel.trim(),
    });
    const location = await loadCampusLocation(client, locationId);
    if (!location) throw new AppError('Location not found after save.', 'NOT_FOUND', 404);
    return location;
  });
}

export async function adminToggleLocation(viewer: Viewer, locationId: string, active: boolean): Promise<CampusLocation> {
  requireAdmin(viewer);
  return withDb(async (client) => {
    await rpc(client, 'toggle_location', {
      p_location_id: locationId,
      p_active: active,
    });
    const location = await loadCampusLocation(client, locationId);
    if (!location) throw new AppError('Location not found.', 'NOT_FOUND', 404);
    return location;
  });
}

export async function resolveDispute(viewer: Viewer, disputeId: string, resolution: string): Promise<Dispute> {
  requireAdmin(viewer);
  return withDb(async (client) => {
    await rpc(client, 'resolve_dispute', {
      p_dispute_id: disputeId,
      p_resolution: resolution.trim(),
    });
    const dispute = await loadDispute(client, disputeId);
    if (!dispute) throw new AppError('Dispute not found.', 'NOT_FOUND', 404);
    return dispute;
  });
}

export async function openDispute(
  viewer: Viewer,
  orderId: string,
  reason: string,
): Promise<Dispute & { status: 'OPEN' }> {
  await requireViewer();
  return withDb(async (client) => {
    const order = await loadOrder(client, orderId, { includeOtpCode: false });
    if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
    if (order.studentId !== viewer.user.id && viewer.user.role !== 'admin') {
      throw new AppError('You can only report a problem with your own order.', 'FORBIDDEN', 403);
    }
    if (reason.trim().length < 5) throw new AppError('Tell us what went wrong.', 'VALIDATION', 422);
    const row = await checked(
      client.from('disputes').insert({
        id: uid('d'),
        order_id: orderId,
        opened_by: viewer.user.id,
        reason: reason.trim(),
        status: 'OPEN',
        created_at: nowIso(),
      }).select('*').single(),
      'open dispute',
    );
    await notify(client, viewer.user.id, 'Support request opened', `We recorded your report for order ${order.code}.`, orderId);
    await audit(client, viewer, 'DISPUTE_OPENED', 'dispute', String(row.id));
    return { ...mapDispute(row), status: 'OPEN' };
  });
}

export async function markNotificationsRead(viewer: Viewer, ids?: string[]): Promise<void> {
  await requireViewer();
  return withDb(async (client) => {
    let query = client.from('notifications')
      .update({ read: true })
      .eq('user_id', viewer.user.id);
    if (ids?.length) query = query.in('id', ids);
    await checkedVoid(query, 'mark notifications read');
  });
}

export async function getOrderSnapshot(viewer: Viewer, orderId: string): Promise<Order> {
  return withDb(async (client) => {
    const order = await loadOrder(client, orderId, { includeOtpCode: viewer.user.role !== 'rider' });
    if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
    const assignments = await selectRows(client, 'delivery_assignments', [{ column: 'order_id', value: orderId }]);
    const allowed = order.studentId === viewer.user.id
      || viewer.user.role === 'admin'
      || viewer.memberships.some((membership) => membership.vendorId === order.vendorId && membership.active)
      || assignments.some((assignment) => String(assignment.rider_id) === viewer.rider?.id);
    if (!allowed) throw new AppError('You cannot view this order.', 'FORBIDDEN', 403);
    return sanitizeOrderForViewer(order, viewer);
  });
}

/** There is no demo reset in a real deployment. */
export async function resetDemo(): Promise<DemoState> {
  throw new AppError('Demo reset is unavailable in production mode', 'FORBIDDEN', 403);
}

export type { VendorMembership, Notification };
