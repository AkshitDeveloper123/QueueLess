import 'server-only';
import { randomInt } from 'node:crypto';
import { AppError } from '@/lib/errors';
import { computeEtaWindow } from '@/lib/eta';
import { validateCart } from '@/lib/pricing';
import { canDeliverTo, getVendorOpenState, isMenuItemAvailableAt } from '@/lib/schedule';
import { canTransition } from '@/lib/state-machine';
import { checkoutSchema, menuItemSchema, otpSchema, vendorSettingsSchema, zodError } from '@/lib/validation';
import type {
  AuditLog, CartItem, DemoState, DeliveryAssignment, Dispute, MenuItem, Notification,
  Order, OrderStatus, Rider, Vendor, VendorMembership, Viewer,
} from '@/lib/types';
import { uid } from '@/lib/utils';
import { mutateDemoState, readDemoState } from './store';
import {
  requireAdmin, requireRiderAccess, requireStudent, requireVendorAccess,
} from '@/server/auth';

function nowIso() { return new Date().toISOString(); }

function notify(state: DemoState, userId: string, title: string, body: string, orderId?: string) {
  state.notifications.unshift({ id: uid('n'), userId, title, body, orderId, read: false, createdAt: nowIso() });
}

function audit(state: DemoState, viewer: Viewer | { user: { id: string; name: string } }, action: string, entity: string, entityId: string, metadata?: AuditLog['metadata']) {
  state.auditLogs.unshift({
    id: uid('al'), actorId: viewer.user.id, actorLabel: viewer.user.name, action, entity, entityId,
    at: nowIso(), metadata,
  });
}

function findOrder(state: DemoState, orderId: string): Order {
  const order = state.orders.find((entry) => entry.id === orderId);
  if (!order) throw new AppError('Order not found.', 'NOT_FOUND', 404);
  return order;
}

function travelMinutes(state: DemoState, order: Order): number {
  return state.locations.find((location) => location.id === order.locationId)?.travelMinutesFromVendor ?? 10;
}

function refreshEta(state: DemoState, order: Order) {
  const vendor = state.vendors.find((entry) => entry.id === order.vendorId);
  if (!vendor) return;
  const assignment = state.assignments.find((entry) => entry.id === order.assignmentId && entry.status !== 'DECLINED');
  const queueAhead = state.orders.filter((entry) =>
    entry.vendorId === order.vendorId && entry.id !== order.id && ['PLACED', 'ACCEPTED', 'PREPARING'].includes(entry.status),
  ).length;
  order.eta = computeEtaWindow({
    vendor,
    travelMinutes: travelMinutes(state, order),
    queueAhead,
    now: new Date(),
    manualPrepMinutes: order.prepMinutes,
    riderStatus: assignment?.status as 'OFFERED' | 'ACCEPTED' | 'PICKED_UP' | 'ON_THE_WAY' | 'ARRIVED' | undefined,
  });
}

function orderEvent(state: DemoState, order: Order, to: OrderStatus, actorId: string, actorLabel: string, note?: string) {
  const from = order.status;
  order.status = to;
  order.events.push({ id: uid('oe'), orderId: order.id, from, to, actorId, actorLabel, at: nowIso(), note });
  order.updatedAt = nowIso();
  refreshEta(state, order);
  notify(state, order.studentId, `Order ${order.code} updated`, `${actorLabel}: ${to.toLowerCase().replaceAll('_', ' ')}.`, order.id);
}

function vendorOwnerIds(state: DemoState, vendorId: string): string[] {
  return state.memberships.filter((membership) => membership.vendorId === vendorId && membership.active).map((membership) => membership.userId);
}

export async function getPublicState() {
  return readDemoState();
}

export async function getCart(viewer: Viewer): Promise<CartItem[]> {
  requireStudent(viewer);
  const state = await readDemoState();
  return state.carts[viewer.user.id] ?? [];
}

export async function addToCart(viewer: Viewer, entry: Omit<CartItem, 'id'>) {
  requireStudent(viewer);
  return mutateDemoState((state) => {
    const cart = state.carts[viewer.user.id] ?? [];
    const item = state.menuItems.find((candidate) => candidate.id === entry.itemId);
    if (!item) throw new AppError('This item is no longer available.', 'NOT_FOUND', 404);
    if (!item.available) throw new AppError(`${item.name} is currently sold out.`, 'CONFLICT', 409);
    if (!isMenuItemAvailableAt(item)) throw new AppError(`${item.name} is outside its serving window.`, 'CONFLICT', 409);
    if (cart.length && cart[0].vendorId !== item.vendorId) {
      throw new AppError(
        `${item.name} belongs to another vendor. One checkout covers one vendor — please place a separate order for that shop.`,
        'CONFLICT', 409,
      );
    }
    const signature = (candidate: CartItem) =>
      `${candidate.itemId}:${JSON.stringify([...candidate.selections].sort((a, b) => a.groupId.localeCompare(b.groupId)))}:${candidate.instructions ?? ''}`;
    const existing = cart.find((candidate) => signature(candidate) === signature({ ...entry, id: '' } as CartItem));
    if (existing) existing.quantity = Math.min(20, existing.quantity + entry.quantity);
    else cart.push({ ...entry, id: uid('ci') });
    state.carts[viewer.user.id] = cart;
    return cart;
  });
}

export async function updateCartQuantity(viewer: Viewer, cartItemId: string, quantity: number) {
  requireStudent(viewer);
  return mutateDemoState((state) => {
    const cart = state.carts[viewer.user.id] ?? [];
    const entry = cart.find((candidate) => candidate.id === cartItemId);
    if (!entry) throw new AppError('Cart item not found.', 'NOT_FOUND', 404);
    if (quantity < 1) state.carts[viewer.user.id] = cart.filter((candidate) => candidate.id !== cartItemId);
    else entry.quantity = Math.min(20, quantity);
    return state.carts[viewer.user.id];
  });
}

export async function removeCartItem(viewer: Viewer, cartItemId: string) {
  requireStudent(viewer);
  return mutateDemoState((state) => {
    state.carts[viewer.user.id] = (state.carts[viewer.user.id] ?? []).filter((entry) => entry.id !== cartItemId);
    return state.carts[viewer.user.id];
  });
}

export async function clearCart(viewer: Viewer) {
  requireStudent(viewer);
  return mutateDemoState((state) => { state.carts[viewer.user.id] = []; });
}

export async function reorder(viewer: Viewer, orderId: string) {
  requireStudent(viewer);
  return mutateDemoState((state) => {
    const order = findOrder(state, orderId);
    if (order.studentId !== viewer.user.id) throw new AppError('You can only reorder your own purchases.', 'FORBIDDEN', 403);
    const cart: CartItem[] = [];
    const skipped: string[] = [];
    for (const snapshot of order.items) {
      const item = state.menuItems.find((entry) => entry.id === snapshot.menuItemId);
      if (!item || !item.available || !isMenuItemAvailableAt(item)) { skipped.push(snapshot.name); continue; }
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
    state.carts[viewer.user.id] = cart;
    audit(state, viewer, 'ORDER_REORDERED', 'order', orderId, { skipped: skipped.length });
    return { count: cart.length, skipped };
  });
}

export async function toggleFavourite(viewer: Viewer, kind: 'vendor' | 'item', id: string) {
  requireStudent(viewer);
  return mutateDemoState((state) => {
    const entry = state.favourites[viewer.user.id] ?? { vendorIds: [], itemIds: [] };
    const key = kind === 'vendor' ? 'vendorIds' : 'itemIds';
    const collection = new Set(entry[key]);
    if (collection.has(id)) collection.delete(id);
    else collection.add(id);
    entry[key] = [...collection];
    state.favourites[viewer.user.id] = entry;
    return entry;
  });
}

export async function updateStudentProfile(viewer: Viewer, input: { name: string; phone: string; contactConsent: boolean }) {
  requireStudent(viewer);
  if (input.name.trim().length < 2) throw new AppError('Enter your name.', 'VALIDATION', 422);
  return mutateDemoState((state) => {
    const user = state.users.find((entry) => entry.id === viewer.user.id);
    if (!user) throw new AppError('Profile not found.', 'NOT_FOUND', 404);
    user.name = input.name.trim();
    user.phone = input.phone.trim() || undefined;
    user.contactConsent = input.contactConsent;
    audit(state, viewer, 'PROFILE_UPDATED', 'user', user.id);
    return user;
  });
}

export async function createOrder(viewer: Viewer, rawInput: unknown) {
  requireStudent(viewer);
  const parsed = checkoutSchema.safeParse(rawInput);
  if (!parsed.success) throw new AppError(zodError(parsed.error), 'VALIDATION', 422);
  const input = parsed.data;

  return mutateDemoState((state) => {
    const existing = state.idempotencyKeys[input.idempotencyKey];
    if (existing && Date.now() - new Date(existing.createdAt).getTime() < state.settings.orderIdempotencyTtlMinutes * 60000) {
      const prior = state.orders.find((order) => order.id === existing.orderId && order.studentId === viewer.user.id);
      if (prior) return prior.id;
    }

    const cart = state.carts[viewer.user.id] ?? [];
    const location = state.locations.find((entry) => entry.id === input.locationId && entry.active);
    if (!location) throw new AppError('That delivery location is not currently supported.', 'VALIDATION', 422);
    const handoff = location.handoffPoints.find((point) => point.id === input.handoffPointId && point.active);
    if (!handoff) throw new AppError('Choose a valid handoff point for this location.', 'VALIDATION', 422);

    const validation = validateCart(cart, state.menuItems, state.vendors, location.extraDeliveryFeePaise);
    if (validation.errors.length) throw new AppError(validation.errors.join(' '), 'VALIDATION', 422);
    const vendor = state.vendors.find((entry) => entry.id === validation.vendorId);
    if (!vendor) throw new AppError('Vendor not found.', 'NOT_FOUND', 404);
    if (getVendorOpenState(vendor).open === false) {
      throw new AppError(`${vendor.name} is ${getVendorOpenState(vendor).paused ? 'temporarily paused' : 'closed'} right now.`, 'CONFLICT', 409);
    }
    if (!canDeliverTo(vendor, location.id)) {
      throw new AppError(`${vendor.name} is not delivering to ${location.name} in the current window.`, 'CONFLICT', 409);
    }
    if (!vendor.paymentMethods.includes(input.paymentMethod)) {
      throw new AppError(`${vendor.name} does not support that payment method.`, 'VALIDATION', 422);
    }
    const activeCount = state.orders.filter((order) =>
      order.vendorId === vendor.id && ['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status)).length;
    if (activeCount >= vendor.capacity) throw new AppError(`${vendor.name}'s kitchen is at capacity. Try again shortly.`, 'CONFLICT', 409);

    const id = uid('o');
    const code = String(randomInt(100000, 999999));
    const at = nowIso();
    const otp = String(randomInt(100000, 999999));
    const order: Order = {
      id, code, studentId: viewer.user.id, vendorId: vendor.id, status: 'PLACED',
      items: validation.resolved.map((entry) => ({
        id: uid('oi'), menuItemId: entry.item.id, name: entry.item.name, quantity: entry.cartItem.quantity,
        unitPricePaise: entry.unitPricePaise, options: entry.optionDetails, instructions: entry.cartItem.instructions,
        image: entry.item.image, lineTotalPaise: entry.lineTotalPaise,
      })),
      pricing: validation.pricing,
      locationId: location.id, handoffPointId: handoff.id,
      deliveryInstructions: input.deliveryInstructions,
      paymentMethod: input.paymentMethod,
      payment: {
        id: uid('pay'), orderId: id, method: input.paymentMethod, status: 'PENDING_VERIFICATION',
        note: input.paymentMethod === 'cash'
          ? 'Cash at handoff. Payment is settled directly with the vendor; QueueLess does not collect it.'
          : 'UPI at handoff, paid directly to the vendor. QueueLess does not process or confirm this payment.',
      },
      prepMinutes: Math.max(vendor.prepTimeMinutes, ...validation.resolved.map((entry) => entry.item.prepMinutes)),
      eta: computeEtaWindow({ vendor, travelMinutes: location.travelMinutesFromVendor, queueAhead: activeCount, now: new Date() }),
      otp: { code: otp, attempts: 0, maxAttempts: 5, used: false },
      createdAt: at, updatedAt: at,
      events: [{ id: uid('oe'), orderId: id, from: null, to: 'PLACED', actorId: viewer.user.id, actorLabel: 'Customer', at }],
      demo: true,
    };
    state.orders.unshift(order);
    state.idempotencyKeys[input.idempotencyKey] = { orderId: id, createdAt: at };
    state.carts[viewer.user.id] = [];
    notify(state, viewer.user.id, 'Order placed', `Your ${vendor.name} order ${code} is waiting for the vendor to accept.`, id);
    for (const ownerId of vendorOwnerIds(state, vendor.id)) {
      notify(state, ownerId, 'New incoming order', `${viewer.user.name} placed order ${code}.`, id);
    }
    audit(state, viewer, 'ORDER_CREATED', 'order', id, { vendorId: vendor.id, totalPaise: order.pricing.totalPaise });
    return id;
  });
}

function assertTransitionTarget(from: OrderStatus, to: OrderStatus, actor: 'student' | 'vendor' | 'rider') {
  if (!canTransition(from, to, actor)) {
    throw new AppError(`That status change is not allowed from ${from.toLowerCase().replaceAll('_', ' ')}.`, 'INVALID_TRANSITION', 409);
  }
}

export async function vendorUpdateOrder(viewer: Viewer, orderId: string, to: OrderStatus, note?: string, prepMinutes?: number) {
  return mutateDemoState((state) => {
    const order = findOrder(state, orderId);
    requireVendorAccess(viewer, order.vendorId, 'orders');
    assertTransitionTarget(order.status, to, 'vendor');
    if (prepMinutes !== undefined) {
      if (prepMinutes < 5 || prepMinutes > 180) throw new AppError('Preparation time must be between 5 and 180 minutes.', 'VALIDATION', 422);
      order.prepMinutes = prepMinutes;
    }
    orderEvent(state, order, to, viewer.user.id, `${state.vendors.find((vendor) => vendor.id === order.vendorId)?.name ?? 'Vendor'} team`, note);
    audit(state, viewer, 'ORDER_STATUS_CHANGED', 'order', orderId, { to });
    return order;
  });
}

export async function vendorRejectOrder(viewer: Viewer, orderId: string, reason: string) {
  if (!reason.trim()) throw new AppError('Please provide a rejection reason.', 'VALIDATION', 422);
  return vendorUpdateOrder(viewer, orderId, 'REJECTED', reason.trim());
}

export async function studentCancelOrder(viewer: Viewer, orderId: string, reason: string) {
  requireStudent(viewer);
  return mutateDemoState((state) => {
    const order = findOrder(state, orderId);
    if (order.studentId !== viewer.user.id) throw new AppError('You can only cancel your own orders.', 'FORBIDDEN', 403);
    assertTransitionTarget(order.status, 'CANCELLED', 'student');
    orderEvent(state, order, 'CANCELLED', viewer.user.id, 'Customer', reason || 'Cancelled by customer');
    order.cancellationReason = reason;
    audit(state, viewer, 'ORDER_CANCELLED', 'order', orderId, { reason });
    return order;
  });
}

export async function verifyPayment(viewer: Viewer, orderId: string) {
  return mutateDemoState((state) => {
    const order = findOrder(state, orderId);
    requireVendorAccess(viewer, order.vendorId, 'finances');
    if (order.payment.status !== 'PENDING_VERIFICATION') throw new AppError('Payment is already recorded.', 'CONFLICT', 409);
    order.payment.status = 'PAID';
    order.payment.verifiedBy = viewer.user.id;
    order.payment.verifiedAt = nowIso();
    audit(state, viewer, 'PAYMENT_VERIFIED', 'payment', order.payment.id, { orderId });
    return order.payment;
  });
}

export async function assignRider(viewer: Viewer, orderId: string, riderId: string) {
  return mutateDemoState((state) => {
    const order = findOrder(state, orderId);
    requireVendorAccess(viewer, order.vendorId, 'riders');
    if (!['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status)) {
      throw new AppError('A rider can only be assigned after the vendor accepts the order.', 'CONFLICT', 409);
    }
    const rider = state.riders.find((entry) => entry.id === riderId);
    if (!rider || rider.vendorId !== order.vendorId || !rider.active || rider.approvalStatus !== 'APPROVED') {
      throw new AppError('Choose an active, approved rider from this vendor.', 'VALIDATION', 422);
    }
    const previous = state.assignments.find((entry) => entry.id === order.assignmentId);
    if (previous && ['PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'COMPLETED'].includes(previous.status)) {
      throw new AppError('This delivery is already in progress and cannot be reassigned.', 'CONFLICT', 409);
    }
    if (previous) {
      previous.status = 'DECLINED';
      previous.declineReason = 'Reassigned by vendor';
    }
    const assignment: DeliveryAssignment = {
      id: uid('da'), orderId, vendorId: order.vendorId, riderId, status: 'OFFERED', createdAt: nowIso(),
    };
    state.assignments.unshift(assignment);
    order.assignmentId = assignment.id;
    refreshEta(state, order);
    notify(state, rider.userId, 'New delivery offer', `Order ${order.code} from ${state.vendors.find((v) => v.id === order.vendorId)?.name}.`, orderId);
    notify(state, order.studentId, 'Rider assigned', `A delivery partner from ${state.vendors.find((v) => v.id === order.vendorId)?.name} has been assigned.`, orderId);
    audit(state, viewer, 'RIDER_ASSIGNED', 'order', orderId, { riderId });
    return assignment;
  });
}

export async function riderRespond(viewer: Viewer, assignmentId: string, accept: boolean) {
  requireRoleRider(viewer);
  return mutateDemoState((state) => {
    const assignment = state.assignments.find((entry) => entry.id === assignmentId);
    if (!assignment) throw new AppError('Assignment not found.', 'NOT_FOUND', 404);
    requireRiderAccess(viewer, assignment.riderId);
    if (assignment.status !== 'OFFERED') throw new AppError('This offer has already been answered.', 'CONFLICT', 409);
    assignment.status = accept ? 'ACCEPTED' : 'DECLINED';
    if (accept) assignment.acceptedAt = nowIso();
    else {
      assignment.declineReason = 'Declined by rider';
      const order = findOrder(state, assignment.orderId);
      order.assignmentId = undefined;
      for (const ownerId of vendorOwnerIds(state, assignment.vendorId)) {
        notify(state, ownerId, 'Rider declined an assignment', `Order ${order.code} needs another rider.`, order.id);
      }
    }
    const order = findOrder(state, assignment.orderId);
    refreshEta(state, order);
    audit(state, viewer, accept ? 'RIDER_ACCEPTED' : 'RIDER_DECLINED', 'assignment', assignmentId);
    return assignment;
  });
}

function requireRoleRider(viewer: Viewer) {
  if (viewer.user.role !== 'rider') throw new AppError('Rider access required.', 'FORBIDDEN', 403);
}

export async function riderPickup(viewer: Viewer, orderId: string) {
  requireRoleRider(viewer);
  return mutateDemoState((state) => {
    const order = findOrder(state, orderId);
    const assignment = state.assignments.find((entry) => entry.id === order.assignmentId);
    if (!assignment) throw new AppError('No active assignment for this order.', 'FORBIDDEN', 403);
    requireRiderAccess(viewer, assignment.riderId);
    if (assignment.status !== 'ACCEPTED') {
      throw new AppError('Accept the delivery offer before collecting the order.', 'CONFLICT', 409);
    }
    assertTransitionTarget(order.status, 'PICKED_UP', 'rider');
    assignment.status = 'PICKED_UP';
    assignment.pickedUpAt = nowIso();
    orderEvent(state, order, 'PICKED_UP', viewer.user.id, 'Delivery partner', 'Food collected from vendor');
    audit(state, viewer, 'ORDER_PICKED_UP', 'order', orderId);
    return order;
  });
}

export async function riderProgress(viewer: Viewer, orderId: string, to: 'ON_THE_WAY' | 'ARRIVED') {
  requireRoleRider(viewer);
  return mutateDemoState((state) => {
    const order = findOrder(state, orderId);
    const assignment = state.assignments.find((entry) => entry.id === order.assignmentId);
    if (!assignment) throw new AppError('No active assignment for this order.', 'FORBIDDEN', 403);
    requireRiderAccess(viewer, assignment.riderId);
    const expectedAssignmentStatus = to === 'ON_THE_WAY' ? 'PICKED_UP' : 'ON_THE_WAY';
    if (assignment.status !== expectedAssignmentStatus) {
      throw new AppError('Complete the previous delivery milestone first.', 'INVALID_TRANSITION', 409);
    }
    assertTransitionTarget(order.status, to, 'rider');
    assignment.status = to;
    orderEvent(state, order, to, viewer.user.id, 'Delivery partner', to === 'ARRIVED' ? 'At the approved handoff point' : undefined);
    audit(state, viewer, 'DELIVERY_PROGRESS', 'order', orderId, { to });
    return order;
  });
}

export async function riderDeliveryFailed(viewer: Viewer, orderId: string, reason: string) {
  requireRoleRider(viewer);
  if (!reason.trim()) throw new AppError('Describe what happened so support can help.', 'VALIDATION', 422);
  return mutateDemoState((state) => {
    const order = findOrder(state, orderId);
    const assignment = state.assignments.find((entry) => entry.id === order.assignmentId);
    if (!assignment) throw new AppError('No active assignment for this order.', 'FORBIDDEN', 403);
    requireRiderAccess(viewer, assignment.riderId);
    if (!['ACCEPTED', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(assignment.status)) {
      throw new AppError('This delivery is not active for you.', 'CONFLICT', 409);
    }
    assertTransitionTarget(order.status, 'DELIVERY_FAILED', 'rider');
    orderEvent(state, order, 'DELIVERY_FAILED', viewer.user.id, 'Delivery partner', reason.trim());
    for (const ownerId of vendorOwnerIds(state, order.vendorId)) notify(state, ownerId, 'Delivery failed', `Order ${order.code}: ${reason}`, order.id);
    state.disputes.unshift({ id: uid('d'), orderId, openedBy: viewer.user.id, reason: reason.trim(), status: 'OPEN', createdAt: nowIso() });
    audit(state, viewer, 'DELIVERY_FAILED', 'order', orderId, { reason });
    return order;
  });
}

export async function riderComplete(viewer: Viewer, rawInput: unknown) {
  requireRoleRider(viewer);
  const input = otpSchema.safeParse(rawInput);
  if (!input.success) throw new AppError(zodError(input.error), 'VALIDATION', 422);
  const result = await mutateDemoState((state) => {
    const order = findOrder(state, input.data.orderId);
    const assignment = state.assignments.find((entry) => entry.id === order.assignmentId);
    if (!assignment) throw new AppError('No active assignment for this order.', 'FORBIDDEN', 403);
    requireRiderAccess(viewer, assignment.riderId);
    if (order.status !== 'ARRIVED') throw new AppError('Mark arrival at the handoff point before completing delivery.', 'INVALID_TRANSITION', 409);
    if (assignment.status !== 'ARRIVED') throw new AppError('Confirm arrival in your rider console before completing delivery.', 'INVALID_TRANSITION', 409);
    if (order.otp.used || order.otp.attempts >= order.otp.maxAttempts) {
      throw new AppError('This verification code is no longer usable. Ask the customer to contact support.', 'CONFLICT', 409);
    }
    if (input.data.otp !== order.otp.code) {
      order.otp.attempts += 1;
      const remaining = order.otp.maxAttempts - order.otp.attempts;
      audit(state, viewer, 'DELIVERY_OTP_FAILED', 'order', order.id);
      return { error: `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.` };
    }
    order.otp.used = true;
    assignment.status = 'COMPLETED';
    assignment.completedAt = nowIso();
    orderEvent(state, order, 'DELIVERED', viewer.user.id, 'Delivery partner', 'Handoff verified with delivery code');
    audit(state, viewer, 'DELIVERY_COMPLETED', 'order', order.id);
    return { order };
  });
  if ('error' in result) throw new AppError(result.error ?? 'Invalid delivery code.', 'VALIDATION', 422);
  return result.order;
}

export async function updateMenuAvailability(viewer: Viewer, itemId: string, available: boolean) {
  return mutateDemoState((state) => {
    const item = state.menuItems.find((entry) => entry.id === itemId);
    if (!item) throw new AppError('Menu item not found.', 'NOT_FOUND', 404);
    requireVendorAccess(viewer, item.vendorId, 'menu');
    item.available = available;
    audit(state, viewer, available ? 'ITEM_ENABLED' : 'ITEM_DISABLED', 'menu_item', itemId);
    return item;
  });
}

export async function saveMenuItem(viewer: Viewer, vendorId: string, raw: unknown, itemId?: string) {
  const parsed = menuItemSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(zodError(parsed.error), 'VALIDATION', 422);
  const { optionGroups, ...fields } = parsed.data;
  return mutateDemoState((state) => {
    requireVendorAccess(viewer, vendorId, 'menu');
    if (!state.vendors.find((vendor) => vendor.id === vendorId)?.categories.find((category) => category.id === fields.categoryId)) {
      throw new AppError('Choose a category for this vendor.', 'VALIDATION', 422);
    }
    if (itemId) {
      const item = state.menuItems.find((entry) => entry.id === itemId && entry.vendorId === vendorId);
      if (!item) throw new AppError('Menu item not found for this vendor.', 'NOT_FOUND', 404);
      Object.assign(item, fields);
      if (optionGroups !== undefined) item.optionGroups = optionGroups;
      item.updatedAt = nowIso();
      audit(state, viewer, 'MENU_ITEM_UPDATED', 'menu_item', itemId, {
        optionGroups: optionGroups?.length ?? item.optionGroups.length,
      });
      return item;
    }
    const timestamp = nowIso();
    const item: MenuItem = {
      id: uid('i'), vendorId, ...fields, available: true, tags: [],
      optionGroups: optionGroups ?? [], createdAt: timestamp, updatedAt: timestamp,
    };
    state.menuItems.unshift(item);
    audit(state, viewer, 'MENU_ITEM_CREATED', 'menu_item', item.id);
    return item;
  });
}

export async function deleteMenuItem(viewer: Viewer, itemId: string) {
  return mutateDemoState((state) => {
    const item = state.menuItems.find((entry) => entry.id === itemId);
    if (!item) throw new AppError('Menu item not found.', 'NOT_FOUND', 404);
    requireVendorAccess(viewer, item.vendorId, 'menu');
    state.menuItems = state.menuItems.filter((entry) => entry.id !== itemId);
    audit(state, viewer, 'MENU_ITEM_DELETED', 'menu_item', itemId, { note: 'Historical order snapshots are unchanged.' });
  });
}

export async function addCategory(viewer: Viewer, vendorId: string, name: string) {
  if (name.trim().length < 2) throw new AppError('Enter a category name.', 'VALIDATION', 422);
  return mutateDemoState((state) => {
    requireVendorAccess(viewer, vendorId, 'menu');
    const vendor = state.vendors.find((entry) => entry.id === vendorId);
    if (!vendor) throw new AppError('Vendor not found.', 'NOT_FOUND', 404);
    const category = { id: uid('c'), vendorId, name: name.trim(), sortOrder: vendor.categories.length };
    vendor.categories.push(category);
    return category;
  });
}

export async function updateVendorSettings(viewer: Viewer, vendorId: string, raw: unknown) {
  const parsed = vendorSettingsSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(zodError(parsed.error), 'VALIDATION', 422);
  return mutateDemoState((state) => {
    requireVendorAccess(viewer, vendorId, 'settings');
    const vendor = state.vendors.find((entry) => entry.id === vendorId);
    if (!vendor) throw new AppError('Vendor not found.', 'NOT_FOUND', 404);
    Object.assign(vendor, {
      acceptingOrders: parsed.data.acceptingOrders,
      paused: parsed.data.paused,
      pauseReason: parsed.data.pauseReason,
      deliveryEnabled: parsed.data.deliveryEnabled,
      minOrderPaise: parsed.data.minOrderPaise,
      deliveryFeePaise: parsed.data.deliveryFeePaise,
      prepTimeMinutes: parsed.data.prepTimeMinutes,
      capacity: parsed.data.capacity,
      paymentMethods: [
        ...(parsed.data.cash ? ['cash' as const] : []),
        ...(parsed.data.upi ? ['upi' as const] : []),
      ],
    });
    audit(state, viewer, 'VENDOR_SETTINGS_UPDATED', 'vendor', vendorId);
    return vendor;
  });
}

export async function updateVendorSchedule(viewer: Viewer, vendorId: string, intervals: Array<{ day: number; startMinute: number; endMinute: number }>) {
  return mutateDemoState((state) => {
    requireVendorAccess(viewer, vendorId, 'settings');
    const vendor = state.vendors.find((entry) => entry.id === vendorId);
    if (!vendor) throw new AppError('Vendor not found.', 'NOT_FOUND', 404);
    if (intervals.length > 28) throw new AppError('Too many schedule intervals.', 'VALIDATION', 422);
    vendor.schedule.intervals = intervals;
    audit(state, viewer, 'VENDOR_SCHEDULE_UPDATED', 'vendor', vendorId);
    return vendor.schedule;
  });
}

export async function addScheduleException(viewer: Viewer, vendorId: string, date: string, closed: boolean, label: string) {
  return mutateDemoState((state) => {
    requireVendorAccess(viewer, vendorId, 'settings');
    const vendor = state.vendors.find((entry) => entry.id === vendorId);
    if (!vendor) throw new AppError('Vendor not found.', 'NOT_FOUND', 404);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AppError('Enter a valid date.', 'VALIDATION', 422);
    vendor.schedule.exceptions = vendor.schedule.exceptions.filter((entry) => entry.date !== date);
    vendor.schedule.exceptions.push({ date, closed, intervals: [], label: label.trim() });
    audit(state, viewer, 'SCHEDULE_EXCEPTION_ADDED', 'vendor', vendorId, { date, closed });
    return vendor.schedule;
  });
}

export async function setRiderAvailability(viewer: Viewer, riderId: string, available: boolean) {
  requireRoleRider(viewer);
  return mutateDemoState((state) => {
    const rider = state.riders.find((entry) => entry.id === riderId);
    if (!rider) throw new AppError('Rider profile not found.', 'NOT_FOUND', 404);
    requireRiderAccess(viewer, rider.id);
    rider.available = available;
    return rider;
  });
}

export async function vendorSaveRider(viewer: Viewer, vendorId: string, input: { name: string; email: string; phone?: string; active: boolean; available: boolean }) {
  return mutateDemoState((state) => {
    requireVendorAccess(viewer, vendorId, 'riders');
    if (input.name.trim().length < 2 || !input.email.includes('@')) throw new AppError('Enter a valid name and email.', 'VALIDATION', 422);
    let user = state.users.find((entry) => entry.email.toLowerCase() === input.email.toLowerCase());
    if (!user) {
      user = {
        id: uid('u'), email: input.email.trim().toLowerCase(), name: input.name.trim(), role: 'rider',
        contactConsent: true, active: true, demo: true,
      };
      state.users.push(user);
    }
    let rider = state.riders.find((entry) => entry.userId === user!.id);
    if (rider && rider.vendorId !== vendorId) throw new AppError('That rider belongs to another vendor.', 'FORBIDDEN', 403);
    if (!rider) {
      rider = {
        id: uid('r'), userId: user.id, vendorId, name: input.name.trim(), phone: input.phone,
        active: input.active, available: input.available, approvalStatus: 'APPROVED', demo: true,
      };
      state.riders.push(rider);
    } else {
      Object.assign(rider, { name: input.name.trim(), phone: input.phone, active: input.active, available: input.available });
      user.name = input.name.trim();
    }
    audit(state, viewer, 'RIDER_SAVED', 'rider', rider.id);
    return rider;
  });
}

export async function vendorToggleRider(viewer: Viewer, riderId: string, active: boolean) {
  return mutateDemoState((state) => {
    const rider = state.riders.find((entry) => entry.id === riderId);
    if (!rider) throw new AppError('Rider not found.', 'NOT_FOUND', 404);
    requireVendorAccess(viewer, rider.vendorId, 'riders');
    rider.active = active;
    audit(state, viewer, active ? 'RIDER_ACTIVATED' : 'RIDER_DEACTIVATED', 'rider', riderId);
    return rider;
  });
}

export async function adminSetVendorStatus(viewer: Viewer, vendorId: string, approvalStatus: Vendor['approvalStatus']) {
  requireAdmin(viewer);
  return mutateDemoState((state) => {
    const vendor = state.vendors.find((entry) => entry.id === vendorId);
    if (!vendor) throw new AppError('Vendor not found.', 'NOT_FOUND', 404);
    vendor.approvalStatus = approvalStatus;
    audit(state, viewer, 'VENDOR_STATUS_CHANGED', 'vendor', vendorId, { approvalStatus });
    return vendor;
  });
}

export async function adminSetRiderStatus(viewer: Viewer, riderId: string, approvalStatus: Rider['approvalStatus']) {
  requireAdmin(viewer);
  return mutateDemoState((state) => {
    const rider = state.riders.find((entry) => entry.id === riderId);
    if (!rider) throw new AppError('Rider not found.', 'NOT_FOUND', 404);
    rider.approvalStatus = approvalStatus;
    audit(state, viewer, 'RIDER_STATUS_CHANGED', 'rider', riderId, { approvalStatus });
    return rider;
  });
}

export async function adminSaveLocation(viewer: Viewer, input: { id?: string; name: string; kind: 'hostel' | 'academic' | 'other'; travelMinutes: number; extraFeePaise: number; handoffLabel: string }) {
  requireAdmin(viewer);
  return mutateDemoState((state) => {
    if (input.name.trim().length < 2 || !input.handoffLabel.trim()) throw new AppError('Enter a location and handoff point.', 'VALIDATION', 422);
    let location = state.locations.find((entry) => entry.id === input.id);
    if (!location) {
      const id = uid('loc');
      location = {
        id, campusId: 'campus_nitj', name: input.name.trim(), kind: input.kind, active: true,
        travelMinutesFromVendor: input.travelMinutes, extraDeliveryFeePaise: input.extraFeePaise, handoffPoints: [],
      };
      state.locations.push(location);
    } else {
      location.name = input.name.trim();
      location.kind = input.kind;
      location.travelMinutesFromVendor = input.travelMinutes;
      location.extraDeliveryFeePaise = input.extraFeePaise;
    }
    if (!location.handoffPoints.length) {
      location.handoffPoints.push({ id: uid('hp'), locationId: location.id, label: input.handoffLabel.trim(), instructions: 'Hand off outside the designated point; do not enter restricted areas.', active: true });
    } else {
      location.handoffPoints[0].label = input.handoffLabel.trim();
    }
    for (const vendor of state.vendors) if (!vendor.serviceLocationIds.includes(location.id)) vendor.serviceLocationIds.push(location.id);
    audit(state, viewer, 'LOCATION_SAVED', 'location', location.id);
    return location;
  });
}

export async function adminToggleLocation(viewer: Viewer, locationId: string, active: boolean) {
  requireAdmin(viewer);
  return mutateDemoState((state) => {
    const location = state.locations.find((entry) => entry.id === locationId);
    if (!location) throw new AppError('Location not found.', 'NOT_FOUND', 404);
    location.active = active;
    audit(state, viewer, active ? 'LOCATION_ENABLED' : 'LOCATION_DISABLED', 'location', locationId);
    return location;
  });
}

export async function resolveDispute(viewer: Viewer, disputeId: string, resolution: string) {
  requireAdmin(viewer);
  return mutateDemoState((state) => {
    const dispute = state.disputes.find((entry) => entry.id === disputeId);
    if (!dispute) throw new AppError('Dispute not found.', 'NOT_FOUND', 404);
    dispute.status = 'RESOLVED';
    dispute.resolution = resolution.trim();
    dispute.resolvedAt = nowIso();
    audit(state, viewer, 'DISPUTE_RESOLVED', 'dispute', disputeId);
    return dispute;
  });
}

export async function openDispute(viewer: Viewer, orderId: string, reason: string): Promise<Dispute> {
  return mutateDemoState((state) => {
    const order = findOrder(state, orderId);
    if (order.studentId !== viewer.user.id && viewer.user.role !== 'admin') {
      throw new AppError('You can only report a problem with your own order.', 'FORBIDDEN', 403);
    }
    if (reason.trim().length < 5) throw new AppError('Tell us what went wrong.', 'VALIDATION', 422);
    const dispute = { id: uid('d'), orderId, openedBy: viewer.user.id, reason: reason.trim(), status: 'OPEN' as const, createdAt: nowIso() };
    state.disputes.unshift(dispute);
    notify(state, viewer.user.id, 'Support request opened', `We recorded your report for order ${order.code}.`, orderId);
    audit(state, viewer, 'DISPUTE_OPENED', 'dispute', dispute.id);
    return dispute;
  });
}

export async function markNotificationsRead(viewer: Viewer, ids?: string[]) {
  return mutateDemoState((state) => {
    for (const notification of state.notifications) {
      if (notification.userId === viewer.user.id && (!ids || ids.includes(notification.id))) notification.read = true;
    }
  });
}

export async function getOrderSnapshot(viewer: Viewer, orderId: string) {
  const state = await readDemoState();
  const order = findOrder(state, orderId);
  const allowed = order.studentId === viewer.user.id
    || viewer.user.role === 'admin'
    || viewer.memberships.some((membership) => membership.vendorId === order.vendorId)
    || state.assignments.some((assignment) => assignment.orderId === orderId && assignment.riderId === viewer.rider?.id);
  if (!allowed) throw new AppError('You cannot view this order.', 'FORBIDDEN', 403);
  return order;
}

export async function resetDemo() {
  const { resetDemoState } = await import('./store');
  return resetDemoState();
}

export type { VendorMembership, Notification };
