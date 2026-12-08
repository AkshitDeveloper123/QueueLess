import 'server-only';
import type {
  AssignmentStatus, AuditLog, Campus, CampusLocation, CartItem, CartSelection,
  DeliveryAssignment, DeliveryOtp, DeliveryWindow, Dispute, EtaWindow,
  HandoffPoint, ItemOption, MenuCategory, MenuItem, Notification, OpeningSchedule, Order,
  OrderEvent, OrderItemSnapshot, OrderStatus, PaymentMethod, PaymentRecord,
  PlatformSettings, PriceBreakdown, Rider, ScheduleException,
  TimeInterval, UserProfile, Vendor, VendorMembership, Viewer,
} from '@/lib/types';

/**
 * Supabase is intentionally untyped in this project. Every row is read through
 * these coercive helpers so a nullable column or a slightly different column
 * name in the SQL agent's migration cannot leak `undefined` into domain types.
 */
export type DbRow = Record<string, unknown>;

const EPOCH = new Date(0).toISOString();

function asRow(value: unknown): DbRow {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as DbRow) : {};
}

/** First present, non-null value among the candidate column names. */
export function pick(row: DbRow | null | undefined, ...keys: string[]): unknown {
  if (!row) return undefined;
  let first: unknown;
  let found = false;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(row, key)) {
      const value = row[key];
      if (!found) {
        first = value;
        found = true;
      }
      if (value !== null && value !== undefined) return value;
    }
  }
  return found ? first : undefined;
}

export function text(row: DbRow | null | undefined, ...keys: string[]): string {
  const value = pick(row, ...keys);
  return value === null || value === undefined ? '' : String(value);
}

export function optionalText(row: DbRow | null | undefined, ...keys: string[]): string | undefined {
  const value = text(row, ...keys).trim();
  return value ? value : undefined;
}

export function integer(row: DbRow | null | undefined, ...keys: string[]): number {
  const value = pick(row, ...keys);
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function nullableInteger(row: DbRow | null | undefined, ...keys: string[]): number | null {
  const value = pick(row, ...keys);
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function flag(row: DbRow | null | undefined, ...keys: string[]): boolean {
  const value = pick(row, ...keys);
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return ['true', 't', '1', 'yes'].includes(value.toLowerCase());
  return false;
}

export function timestamp(row: DbRow | null | undefined, keys: string[], fallback = EPOCH): string {
  const value = pick(row, ...keys);
  if (value === null || value === undefined || value === '') return fallback;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

export function list<T = DbRow>(row: DbRow | null | undefined, ...keys: string[]): T[] {
  const value = pick(row, ...keys);
  return Array.isArray(value) ? (value as T[]) : [];
}

export function nested(row: DbRow | null | undefined, ...keys: string[]): DbRow {
  return asRow(pick(row, ...keys));
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

const ROLES = ['student', 'vendor_staff', 'rider', 'admin'] as const;
const VENDOR_ROLES = ['owner', 'manager', 'kitchen', 'coordinator'] as const;
const APPROVALS = ['PENDING', 'APPROVED', 'SUSPENDED'] as const;
const PAYMENT_METHODS = ['cash', 'upi'] as const;
const PAYMENT_STATUSES = ['PENDING_VERIFICATION', 'PAID', 'NOT_APPLICABLE'] as const;
const ORDER_STATUSES = [
  'PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY',
  'ARRIVED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'DELIVERY_FAILED',
] as const;
const ASSIGNMENT_STATUSES = [
  'OFFERED', 'ACCEPTED', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'DECLINED', 'COMPLETED',
] as const;

/* ------------------------------------------------------------------ *
 * Campuses, locations, people
 * ------------------------------------------------------------------ */

export function mapCampus(row: DbRow): Campus {
  return {
    id: text(row, 'id'),
    name: text(row, 'name'),
    code: text(row, 'code'),
    timezone: 'Asia/Kolkata',
    active: flag(row, 'active') || !Object.prototype.hasOwnProperty.call(row, 'active'),
  };
}

export function mapHandoffPoint(row: DbRow): HandoffPoint {
  return {
    id: text(row, 'id'),
    locationId: text(row, 'location_id', 'locationId'),
    label: text(row, 'label', 'name'),
    instructions: text(row, 'instructions'),
    active: flag(row, 'active') || !Object.prototype.hasOwnProperty.call(row, 'active'),
  };
}

export function mapLocation(row: DbRow, handoffRows: DbRow[] = []): CampusLocation {
  const points = handoffRows
    .filter((point) => text(point, 'location_id', 'locationId') === text(row, 'id'))
    .map(mapHandoffPoint);
  return {
    id: text(row, 'id'),
    campusId: text(row, 'campus_id', 'campusId'),
    name: text(row, 'name'),
    kind: oneOf(pick(row, 'kind', 'location_kind'), ['hostel', 'academic', 'other'] as const, 'other'),
    active: flag(row, 'active') || !Object.prototype.hasOwnProperty.call(row, 'active'),
    travelMinutesFromVendor: integer(row, 'travel_minutes_from_vendor', 'travel_minutes', 'travelMinutesFromVendor'),
    extraDeliveryFeePaise: integer(row, 'extra_delivery_fee_paise', 'extra_fee_paise', 'extraFeePaise'),
    handoffPoints: points,
  };
}

export function mapProfile(row: DbRow): UserProfile {
  return {
    id: text(row, 'id'),
    authUserId: optionalText(row, 'auth_user_id', 'authUserId'),
    email: text(row, 'email'),
    name: text(row, 'name', 'full_name'),
    role: oneOf(pick(row, 'role'), ROLES, 'student'),
    campusId: optionalText(row, 'campus_id', 'campusId'),
    phone: optionalText(row, 'phone', 'phone_number'),
    contactConsent: flag(row, 'contact_consent', 'contactConsent'),
    active: flag(row, 'active') || !Object.prototype.hasOwnProperty.call(row, 'active'),
    // The domain type carries a demo marker for component compatibility. Mode is
    // selected by lib/config.ts, never by this field.
    demo: true,
  };
}

export function mapMembership(row: DbRow): VendorMembership {
  return {
    id: text(row, 'id'),
    userId: text(row, 'user_id', 'userId'),
    vendorId: text(row, 'vendor_id', 'vendorId'),
    role: oneOf(pick(row, 'role'), VENDOR_ROLES, 'owner'),
    active: flag(row, 'active') || !Object.prototype.hasOwnProperty.call(row, 'active'),
  };
}

export function mapRider(row: DbRow): Rider {
  return {
    id: text(row, 'id'),
    userId: text(row, 'user_id', 'userId'),
    vendorId: text(row, 'vendor_id', 'vendorId'),
    name: text(row, 'name'),
    phone: optionalText(row, 'phone', 'phone_number'),
    active: flag(row, 'active') || !Object.prototype.hasOwnProperty.call(row, 'active'),
    available: flag(row, 'available'),
    approvalStatus: oneOf(pick(row, 'approval_status', 'approvalStatus'), APPROVALS, 'PENDING'),
    demo: true,
  };
}

/* ------------------------------------------------------------------ *
 * Vendors and menu
 * ------------------------------------------------------------------ */

export function mapCategory(row: DbRow): MenuCategory {
  return {
    id: text(row, 'id'),
    vendorId: text(row, 'vendor_id', 'vendorId'),
    name: text(row, 'name'),
    sortOrder: integer(row, 'sort_order', 'sortOrder'),
  };
}

export function mapItemOption(row: DbRow): ItemOption {
  const vegValue = pick(row, 'veg');
  const veg = typeof vegValue === 'boolean'
    ? vegValue
    : typeof vegValue === 'string' && ['true', 't', '1', 'yes'].includes(vegValue.toLowerCase())
      ? true
      : typeof vegValue === 'string' && ['false', 'f', '0', 'no'].includes(vegValue.toLowerCase())
        ? false
        : undefined;
  return {
    id: text(row, 'id'),
    label: text(row, 'label', 'name'),
    pricePaise: integer(row, 'price_paise', 'pricePaise'),
    available: flag(row, 'available') || !Object.prototype.hasOwnProperty.call(row, 'available'),
    ...(veg === undefined ? {} : { veg }),
  };
}

export function mapOptionGroup(row: DbRow, optionRows: DbRow[] = []) {
  const groupId = text(row, 'id');
  return {
    id: groupId,
    name: text(row, 'name'),
    type: oneOf(pick(row, 'type', 'group_type'), ['single', 'multi'] as const, 'single'),
    required: flag(row, 'required', 'is_required'),
    min: integer(row, 'min', 'min_selections', 'minSelections'),
    max: integer(row, 'max', 'max_selections', 'maxSelections') || 1,
    options: [...optionRows]
      .filter((option) => text(option, 'group_id', 'option_group_id', 'groupId') === groupId)
      .sort((a, b) => integer(a, 'sort_order') - integer(b, 'sort_order'))
      .map(mapItemOption),
  };
}

function mapInterval(value: unknown): TimeInterval {
  const row = asRow(value);
  return {
    day: integer(row, 'day', 'day_of_week', 'dayOfWeek'),
    startMinute: integer(row, 'start_minute', 'startMinute'),
    endMinute: integer(row, 'end_minute', 'endMinute'),
  };
}

export function mapSchedule(value: unknown): OpeningSchedule {
  const root = asRow(value);
  const exceptions: ScheduleException[] = list(root, 'exceptions').map((entry) => {
    const row = asRow(entry);
    return {
      date: text(row, 'date', 'exception_date', 'exceptionDate'),
      closed: flag(row, 'closed', 'is_closed'),
      intervals: list(row, 'intervals').map(mapInterval),
      label: optionalText(row, 'label', 'name'),
    };
  });
  return {
    intervals: list(root, 'intervals').map(mapInterval),
    exceptions,
  };
}

export function mapDeliveryWindow(value: unknown): DeliveryWindow {
  const row = asRow(value);
  return {
    ...mapInterval(row),
    locationId: optionalText(row, 'location_id', 'locationId'),
  };
}

function mapPaymentMethods(value: unknown): PaymentMethod[] {
  const raw = Array.isArray(value) ? value : [];
  return raw
    .map((entry) => (typeof entry === 'string' ? entry : text(asRow(entry), 'method', 'value', 'payment_method')))
    .filter((entry): entry is PaymentMethod => (PAYMENT_METHODS as readonly string[]).includes(entry));
}

export function mapVendor(row: DbRow, categoryRows: DbRow[] = []): Vendor {
  const categories = categoryRows
    .filter((category) => text(category, 'vendor_id', 'vendorId') === text(row, 'id'))
    .map(mapCategory)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const serviceIds = list(row, 'service_location_ids', 'service_locations', 'serviceLocationIds')
    .map((entry) => (typeof entry === 'string' ? entry : text(asRow(entry), 'location_id', 'id')))
    .filter(Boolean);
  return {
    id: text(row, 'id'),
    slug: text(row, 'slug'),
    name: text(row, 'name'),
    tagline: text(row, 'tagline'),
    description: text(row, 'description'),
    cuisine: text(row, 'cuisine'),
    image: text(row, 'image', 'image_url', 'imageUrl'),
    accent: text(row, 'accent', 'accent_color') || '#E65B3D',
    pickupPoint: text(row, 'pickup_point', 'pickupPoint'),
    approvalStatus: oneOf(pick(row, 'approval_status', 'approvalStatus'), APPROVALS, 'PENDING'),
    acceptingOrders: flag(row, 'accepting_orders', 'acceptingOrders'),
    paused: flag(row, 'paused'),
    pauseReason: optionalText(row, 'pause_reason', 'pauseReason'),
    deliveryEnabled: flag(row, 'delivery_enabled', 'deliveryEnabled'),
    minOrderPaise: integer(row, 'min_order_paise', 'minOrderPaise'),
    deliveryFeePaise: integer(row, 'delivery_fee_paise', 'deliveryFeePaise'),
    prepTimeMinutes: integer(row, 'prep_time_minutes', 'prepTimeMinutes'),
    capacity: integer(row, 'capacity'),
    paymentMethods: mapPaymentMethods(pick(row, 'payment_methods', 'paymentMethods')),
    schedule: mapSchedule(pick(row, 'schedule', 'opening_schedule')),
    deliveryWindows: list(row, 'delivery_windows', 'deliveryWindows').map(mapDeliveryWindow),
    serviceLocationIds: serviceIds,
    categories,
    demo: true,
  };
}

export function mapMenuItem(row: DbRow, groupRows: DbRow[] = [], allOptions: DbRow[] = []): MenuItem {
  const itemId = text(row, 'id');
  const groups = [...groupRows]
    .filter((group) => text(group, 'menu_item_id', 'item_id', 'itemId') === itemId)
    .sort((a, b) => integer(a, 'sort_order') - integer(b, 'sort_order'))
    .map((group) => mapOptionGroup(group, allOptions));
  return {
    id: itemId,
    vendorId: text(row, 'vendor_id', 'vendorId'),
    categoryId: text(row, 'category_id', 'categoryId'),
    subcategory: text(row, 'subcategory', 'subCategory'),
    name: text(row, 'name'),
    description: text(row, 'description'),
    pricePaise: integer(row, 'price_paise', 'pricePaise'),
    image: text(row, 'image', 'image_url', 'imageUrl'),
    veg: flag(row, 'veg', 'is_veg'),
    available: flag(row, 'available') || !Object.prototype.hasOwnProperty.call(row, 'available'),
    prepMinutes: integer(row, 'prep_minutes', 'prepMinutes'),
    popular: flag(row, 'popular', 'is_popular'),
    tags: list<string>(row, 'tags').map((tag) => String(tag)),
    portionLabel: text(row, 'portion_label', 'portionLabel'),
    sortOrder: integer(row, 'sort_order', 'sortOrder'),
    availableFromMinute: nullableInteger(row, 'available_from_minute', 'availableFromMinute'),
    availableToMinute: nullableInteger(row, 'available_to_minute', 'availableToMinute'),
    createdAt: timestamp(row, ['created_at', 'createdAt']),
    updatedAt: timestamp(row, ['updated_at', 'updatedAt']),
    optionGroups: groups,
  };
}

/* ------------------------------------------------------------------ *
 * Cart and favourites
 * ------------------------------------------------------------------ */

export function mapCartItem(row: DbRow): CartItem {
  const selections: CartSelection[] = list(row, 'selections', 'selected_options').map((entry) => {
    const selection = asRow(entry);
    return {
      groupId: text(selection, 'group_id', 'groupId'),
      optionIds: list(selection, 'option_ids', 'optionIds').map((id) => String(id)),
    };
  });
  return {
    id: text(row, 'id'),
    itemId: text(row, 'item_id', 'itemId'),
    vendorId: text(row, 'vendor_id', 'vendorId'),
    quantity: integer(row, 'quantity') || 1,
    selections,
    instructions: optionalText(row, 'instructions'),
  };
}

export type Favourites = { vendorIds: string[]; itemIds: string[] };

export function mapFavourites(rows: DbRow[]): Favourites {
  const vendorIds = new Set<string>();
  const itemIds = new Set<string>();
  for (const row of rows) {
    const targetType = optionalText(row, 'target_type')?.toLowerCase();
    const targetId = optionalText(row, 'target_id');
    if (targetType === 'vendor' && targetId) vendorIds.add(targetId);
    else if (targetType === 'item' && targetId) itemIds.add(targetId);

    // Keep compatibility with older/denormalised shapes during migration.
    const vendorId = optionalText(row, 'vendor_id', 'vendorId');
    const itemId = optionalText(row, 'item_id', 'itemId');
    if (vendorId) vendorIds.add(vendorId);
    if (itemId) itemIds.add(itemId);
    for (const id of list(row, 'vendor_ids', 'vendorIds')) vendorIds.add(String(id));
    for (const id of list(row, 'item_ids', 'itemIds')) itemIds.add(String(id));
  }
  return { vendorIds: [...vendorIds], itemIds: [...itemIds] };
}

/* ------------------------------------------------------------------ *
 * Orders and related records
 * ------------------------------------------------------------------ */

function mapOrderOption(value: unknown): OrderItemSnapshot['options'][number] {
  const row = asRow(value);
  return {
    groupName: text(row, 'group_name', 'groupName'),
    optionLabel: text(row, 'option_label', 'optionLabel', 'label'),
    pricePaise: integer(row, 'price_paise', 'pricePaise'),
  };
}

export function mapOrderItem(row: DbRow): OrderItemSnapshot {
  const unitPricePaise = integer(row, 'unit_price_paise', 'unitPricePaise');
  const quantity = integer(row, 'quantity') || 1;
  return {
    id: text(row, 'id'),
    menuItemId: text(row, 'menu_item_id', 'menuItemId'),
    name: text(row, 'name', 'item_name'),
    quantity,
    unitPricePaise,
    options: list(row, 'options', 'selected_options', 'selectedOptions').map(mapOrderOption),
    instructions: optionalText(row, 'instructions'),
    image: text(row, 'image', 'image_url', 'imageUrl'),
    lineTotalPaise: integer(row, 'line_total_paise', 'lineTotalPaise') || unitPricePaise * quantity,
  };
}

export function mapOrderEvent(row: DbRow): OrderEvent {
  return {
    id: text(row, 'id'),
    orderId: text(row, 'order_id', 'orderId'),
    from: (optionalText(row, 'from_status', 'from') ?? null) as OrderStatus | null,
    to: oneOf(pick(row, 'to_status', 'to'), ORDER_STATUSES, 'PLACED'),
    actorId: text(row, 'actor_id', 'actorId'),
    actorLabel: text(row, 'actor_label', 'actorLabel'),
    at: timestamp(row, ['at', 'created_at', 'createdAt']),
    note: optionalText(row, 'note'),
  };
}

function mapPricing(row: DbRow): PriceBreakdown {
  const pricing = nested(row, 'pricing');
  const hasJson = Object.keys(pricing).length > 0;
  const source = hasJson ? pricing : row;
  return {
    subtotalPaise: integer(source, 'subtotal_paise', 'subtotalPaise'),
    deliveryFeePaise: integer(source, 'delivery_fee_paise', 'deliveryFeePaise'),
    discountPaise: integer(source, 'discount_paise', 'discountPaise'),
    totalPaise: integer(source, 'total_paise', 'totalPaise'),
  };
}

function mapEta(row: DbRow): EtaWindow {
  const eta = nested(row, 'eta');
  const source = Object.keys(eta).length ? eta : row;
  const updatedAt = timestamp(source, ['updated_at', 'updatedAt', 'eta_updated_at'], timestamp(row, ['created_at']));
  return {
    earliest: timestamp(source, ['earliest', 'eta_earliest'], updatedAt),
    latest: timestamp(source, ['latest', 'eta_latest'], updatedAt),
    updatedAt,
    basis: list<string>(source, 'basis', 'eta_basis').map((entry) => String(entry)),
    estimateMinutes: integer(source, 'estimate_minutes', 'estimateMinutes', 'eta_estimate_minutes'),
  };
}

function mapDeliveryOtp(row: DbRow, includeCode: boolean): DeliveryOtp {
  const otp = nested(row, 'otp', 'delivery_otp', 'otp_status');
  const source = Object.keys(otp).length ? otp : row;
  return {
    // The typed code is only ever needed by the customer UI. Rider projections
    // call this with includeCode = false; the RPC is the only place a typed code
    // is checked.
    code: includeCode ? text(source, 'code', 'otp_code', 'delivery_otp_code') : '',
    attempts: integer(source, 'attempts', 'otp_attempts'),
    maxAttempts: integer(source, 'max_attempts', 'otp_max_attempts') || 5,
    used: flag(source, 'used', 'otp_used'),
  };
}

export function mapPayment(row: DbRow | null, orderId = ''): PaymentRecord {
  const source = row ?? {};
  return {
    id: text(source, 'id'),
    orderId: text(source, 'order_id', 'orderId') || orderId,
    method: oneOf(pick(source, 'method', 'payment_method'), PAYMENT_METHODS, 'cash'),
    status: oneOf(pick(source, 'status', 'payment_status'), PAYMENT_STATUSES, 'PENDING_VERIFICATION'),
    verifiedBy: optionalText(source, 'verified_by', 'verifiedBy'),
    verifiedAt: optionalText(source, 'verified_at', 'verifiedAt'),
    note: text(source, 'note'),
  };
}

export interface OrderRelations {
  items?: DbRow[];
  events?: DbRow[];
  payments?: DbRow[];
  assignments?: DbRow[];
}

export function mapOrder(row: DbRow, relations: OrderRelations = {}, options: { includeOtpCode?: boolean } = {}): Order {
  const orderId = text(row, 'id');
  const items = (relations.items ?? [])
    .filter((item) => text(item, 'order_id', 'orderId') === orderId)
    .map(mapOrderItem);
  const events = (relations.events ?? [])
    .filter((event) => text(event, 'order_id', 'orderId') === orderId)
    .map(mapOrderEvent)
    .sort((a, b) => a.at.localeCompare(b.at));
  const paymentRow = (relations.payments ?? []).find((payment) => text(payment, 'order_id', 'orderId') === orderId) ?? null;
  const assignmentRow = (relations.assignments ?? []).find((assignment) => text(assignment, 'order_id', 'orderId') === orderId);
  return {
    id: orderId,
    code: text(row, 'code', 'order_code'),
    studentId: text(row, 'student_id', 'studentId', 'user_id'),
    vendorId: text(row, 'vendor_id', 'vendorId'),
    status: oneOf(pick(row, 'status', 'order_status'), ORDER_STATUSES, 'PLACED'),
    items,
    pricing: mapPricing(row),
    locationId: text(row, 'location_id', 'locationId'),
    handoffPointId: text(row, 'handoff_point_id', 'handoffPointId'),
    deliveryInstructions: optionalText(row, 'delivery_instructions', 'deliveryInstructions', 'instructions'),
    paymentMethod: oneOf(pick(row, 'payment_method', 'paymentMethod'), PAYMENT_METHODS, 'cash'),
    payment: mapPayment(paymentRow, orderId),
    prepMinutes: integer(row, 'prep_minutes', 'prepMinutes'),
    eta: mapEta(row),
    otp: mapDeliveryOtp(row, options.includeOtpCode !== false),
    assignmentId: optionalText(row, 'assignment_id', 'assignmentId') ?? optionalText(assignmentRow ?? {}, 'id'),
    createdAt: timestamp(row, ['created_at', 'createdAt']),
    updatedAt: timestamp(row, ['updated_at', 'updatedAt'], timestamp(row, ['created_at', 'createdAt'])),
    events,
    cancellationReason: optionalText(row, 'cancellation_reason', 'cancellationReason'),
    demo: true,
  };
}

export function mapAssignment(row: DbRow): DeliveryAssignment {
  return {
    id: text(row, 'id'),
    orderId: text(row, 'order_id', 'orderId'),
    vendorId: text(row, 'vendor_id', 'vendorId'),
    riderId: text(row, 'rider_id', 'riderId'),
    status: oneOf(pick(row, 'status', 'assignment_status'), ASSIGNMENT_STATUSES, 'OFFERED') as AssignmentStatus,
    createdAt: timestamp(row, ['created_at', 'createdAt']),
    acceptedAt: optionalText(row, 'accepted_at', 'acceptedAt'),
    pickedUpAt: optionalText(row, 'picked_up_at', 'pickedUpAt'),
    completedAt: optionalText(row, 'completed_at', 'completedAt'),
    declineReason: optionalText(row, 'decline_reason', 'declineReason'),
  };
}

export function mapNotification(row: DbRow): Notification {
  return {
    id: text(row, 'id'),
    userId: text(row, 'user_id', 'userId'),
    title: text(row, 'title'),
    body: text(row, 'body', 'message'),
    orderId: optionalText(row, 'order_id', 'orderId'),
    read: flag(row, 'read', 'is_read'),
    createdAt: timestamp(row, ['created_at', 'createdAt']),
  };
}

export function mapAuditLog(row: DbRow): AuditLog {
  return {
    id: text(row, 'id'),
    actorId: text(row, 'actor_id', 'actorId'),
    actorLabel: text(row, 'actor_label', 'actorLabel'),
    action: text(row, 'action'),
    entity: text(row, 'entity', 'entity_type'),
    entityId: text(row, 'entity_id', 'entityId'),
    at: timestamp(row, ['at', 'created_at', 'createdAt']),
    metadata: (pick(row, 'metadata') as AuditLog['metadata']) ?? undefined,
  };
}

export function mapDispute(row: DbRow): Dispute {
  return {
    id: text(row, 'id'),
    orderId: text(row, 'order_id', 'orderId'),
    openedBy: text(row, 'opened_by', 'openedBy'),
    reason: text(row, 'reason'),
    status: oneOf(pick(row, 'status'), ['OPEN', 'RESOLVED'] as const, 'OPEN'),
    resolution: optionalText(row, 'resolution'),
    createdAt: timestamp(row, ['created_at', 'createdAt']),
    resolvedAt: optionalText(row, 'resolved_at', 'resolvedAt'),
  };
}

export function mapIdempotency(rows: DbRow[]): Record<string, { orderId: string; createdAt: string }> {
  const result: Record<string, { orderId: string; createdAt: string }> = {};
  for (const row of rows) {
    const key = optionalText(row, 'key', 'idempotency_key', 'idempotencyKey');
    if (!key) continue;
    result[key] = {
      orderId: text(row, 'order_id', 'orderId'),
      createdAt: timestamp(row, ['created_at', 'createdAt']),
    };
  }
  return result;
}

const DEFAULT_SETTINGS: PlatformSettings = {
  campusName: 'Campus',
  campusSelectorLabel: 'Choose your location',
  demoNotice: '',
  supportEmail: 'support@queueless.app',
  orderIdempotencyTtlMinutes: 15,
};

export function mapSettings(rows: DbRow[]): PlatformSettings {
  const result: PlatformSettings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    const key = text(row, 'key', 'setting_key').replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
    const value = pick(row, 'value', 'setting_value');
    if (key) {
      switch (key) {
        case 'campus_name': result.campusName = String(value ?? result.campusName); break;
        case 'campus_selector_label': result.campusSelectorLabel = String(value ?? result.campusSelectorLabel); break;
        case 'demo_notice': result.demoNotice = String(value ?? result.demoNotice); break;
        case 'support_email': result.supportEmail = String(value ?? result.supportEmail); break;
        case 'order_idempotency_ttl_minutes': result.orderIdempotencyTtlMinutes = Number(value) || result.orderIdempotencyTtlMinutes; break;
        default: break;
      }
    }
    // Also support a single-row settings table with explicit columns.
    if (Object.prototype.hasOwnProperty.call(row, 'campus_name')) {
      result.campusName = text(row, 'campus_name');
      result.campusSelectorLabel = text(row, 'campus_selector_label') || result.campusSelectorLabel;
      result.demoNotice = text(row, 'demo_notice');
      result.supportEmail = text(row, 'support_email') || result.supportEmail;
      result.orderIdempotencyTtlMinutes = integer(row, 'order_idempotency_ttl_minutes') || result.orderIdempotencyTtlMinutes;
    }
  }
  return result;
}

/* ------------------------------------------------------------------ *
 * Rider-safe projections
 * ------------------------------------------------------------------ */

/**
 * An order whose OTP code is always blank. The field is kept (as an empty
 * string) so rider-facing server components can keep using the shared Order
 * shape without ever receiving the customer's secret.
 */
export type RiderOrder = Omit<Order, 'otp'> & { otp: DeliveryOtp & { code: '' } };

export function toRiderOrder(order: Order): RiderOrder {
  return { ...order, otp: { ...order.otp, code: '' } };
}

export function sanitizeOrderForViewer(order: Order, viewer: Viewer | null): Order {
  return viewer?.user.role === 'rider' ? toRiderOrder(order) : order;
}

export function sanitizeOrdersForViewer(orders: Order[], viewer: Viewer | null): Order[] {
  return viewer?.user.role === 'rider' ? orders.map(toRiderOrder) : orders;
}
