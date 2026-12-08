export type Role = 'student' | 'vendor_staff' | 'rider' | 'admin';
export type VendorRole = 'owner' | 'manager' | 'kitchen' | 'coordinator';
export type PaymentMethod = 'cash' | 'upi';
export type PaymentStatus = 'PENDING_VERIFICATION' | 'PAID' | 'NOT_APPLICABLE';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'ON_THE_WAY'
  | 'ARRIVED'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'DELIVERY_FAILED';
export type AssignmentStatus = 'OFFERED' | 'ACCEPTED' | 'PICKED_UP' | 'ON_THE_WAY' | 'ARRIVED' | 'DECLINED' | 'COMPLETED';

export interface Campus {
  id: string;
  name: string;
  code: string;
  timezone: 'Asia/Kolkata';
  active: boolean;
}

export interface HandoffPoint {
  id: string;
  locationId: string;
  label: string;
  instructions: string;
  active: boolean;
}

export interface CampusLocation {
  id: string;
  campusId: string;
  name: string;
  kind: 'hostel' | 'academic' | 'other';
  active: boolean;
  travelMinutesFromVendor: number;
  extraDeliveryFeePaise: number;
  handoffPoints: HandoffPoint[];
}

export interface TimeInterval {
  /** 0 = Sunday ... 6 = Saturday, in Asia/Kolkata */
  day: number;
  /** minutes from IST midnight */
  startMinute: number;
  /** minutes from IST midnight; <= startMinute means the window crosses midnight */
  endMinute: number;
}

export interface ScheduleException {
  date: string;
  closed: boolean;
  intervals: TimeInterval[];
  label?: string;
}

export interface DeliveryWindow extends TimeInterval {
  /** undefined means the window applies to every service location */
  locationId?: string;
}

export interface OpeningSchedule {
  intervals: TimeInterval[];
  exceptions: ScheduleException[];
}

export interface Vendor {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  cuisine: string;
  image: string;
  accent: string;
  pickupPoint: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED';
  acceptingOrders: boolean;
  paused: boolean;
  pauseReason?: string;
  deliveryEnabled: boolean;
  minOrderPaise: number;
  deliveryFeePaise: number;
  prepTimeMinutes: number;
  capacity: number;
  paymentMethods: PaymentMethod[];
  schedule: OpeningSchedule;
  deliveryWindows: DeliveryWindow[];
  serviceLocationIds: string[];
  categories: MenuCategory[];
  demo: true;
}

export interface MenuCategory {
  id: string;
  vendorId: string;
  name: string;
  sortOrder: number;
}

export interface ItemOption {
  id: string;
  label: string;
  pricePaise: number;
  available: boolean;
  /** Present for Veg/Non-Veg variants; absent for neutral options such as add-ons. */
  veg?: boolean;
}

export interface OptionGroup {
  id: string;
  name: string;
  type: 'single' | 'multi';
  required: boolean;
  min: number;
  max: number;
  options: ItemOption[];
}

export interface MenuItem {
  id: string;
  vendorId: string;
  categoryId: string;
  /** Source subcategory, kept separate from the flat vendor category. */
  subcategory: string;
  name: string;
  description: string;
  pricePaise: number;
  image: string;
  veg: boolean;
  available: boolean;
  prepMinutes: number;
  popular: boolean;
  tags: string[];
  /** Source portion or serving size, preserved exactly where supplied. */
  portionLabel: string;
  /** Item display order within its category. */
  sortOrder: number;
  /** Minutes from IST midnight; null means no item-level restriction. */
  availableFromMinute: number | null;
  /** Minutes from IST midnight; <= from means an overnight window. */
  availableToMinute: number | null;
  createdAt: string;
  updatedAt: string;
  optionGroups: OptionGroup[];
}

export interface UserProfile {
  id: string;
  authUserId?: string;
  email: string;
  name: string;
  role: Role;
  campusId?: string;
  phone?: string;
  contactConsent: boolean;
  active: boolean;
  demo: true;
}

export interface VendorMembership {
  id: string;
  userId: string;
  vendorId: string;
  role: VendorRole;
  active: boolean;
}

export interface Rider {
  id: string;
  userId: string;
  vendorId: string;
  name: string;
  phone?: string;
  active: boolean;
  available: boolean;
  approvalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED';
  demo: true;
}

export interface CartSelection {
  groupId: string;
  optionIds: string[];
}

export interface CartItem {
  id: string;
  itemId: string;
  vendorId: string;
  quantity: number;
  selections: CartSelection[];
  instructions?: string;
}

export interface OrderItemSnapshot {
  id: string;
  menuItemId: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
  options: Array<{ groupName: string; optionLabel: string; pricePaise: number }>;
  instructions?: string;
  image: string;
  lineTotalPaise: number;
}

export interface PriceBreakdown {
  subtotalPaise: number;
  deliveryFeePaise: number;
  discountPaise: number;
  totalPaise: number;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  method: PaymentMethod;
  status: PaymentStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  note: string;
}

export interface OrderEvent {
  id: string;
  orderId: string;
  from: OrderStatus | null;
  to: OrderStatus;
  actorId: string;
  actorLabel: string;
  at: string;
  note?: string;
}

export interface EtaWindow {
  earliest: string;
  latest: string;
  updatedAt: string;
  basis: string[];
  estimateMinutes: number;
}

export interface DeliveryOtp {
  code: string;
  attempts: number;
  maxAttempts: number;
  used: boolean;
}

export interface Order {
  id: string;
  code: string;
  studentId: string;
  vendorId: string;
  status: OrderStatus;
  items: OrderItemSnapshot[];
  pricing: PriceBreakdown;
  locationId: string;
  handoffPointId: string;
  deliveryInstructions?: string;
  paymentMethod: PaymentMethod;
  payment: PaymentRecord;
  prepMinutes: number;
  eta: EtaWindow;
  otp: DeliveryOtp;
  assignmentId?: string;
  createdAt: string;
  updatedAt: string;
  events: OrderEvent[];
  cancellationReason?: string;
  demo: true;
}

export interface DeliveryAssignment {
  id: string;
  orderId: string;
  vendorId: string;
  riderId: string;
  status: AssignmentStatus;
  createdAt: string;
  acceptedAt?: string;
  pickedUpAt?: string;
  completedAt?: string;
  declineReason?: string;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  body: string;
  orderId?: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorLabel: string;
  action: string;
  entity: string;
  entityId: string;
  at: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface Dispute {
  id: string;
  orderId: string;
  openedBy: string;
  reason: string;
  status: 'OPEN' | 'RESOLVED';
  resolution?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface PlatformSettings {
  campusName: string;
  campusSelectorLabel: string;
  demoNotice: string;
  supportEmail: string;
  orderIdempotencyTtlMinutes: number;
}

export interface DemoState {
  version: number;
  seededAt: string;
  campuses: Campus[];
  locations: CampusLocation[];
  users: UserProfile[];
  memberships: VendorMembership[];
  riders: Rider[];
  vendors: Vendor[];
  menuItems: MenuItem[];
  carts: Record<string, CartItem[]>;
  favourites: Record<string, { vendorIds: string[]; itemIds: string[] }>;
  orders: Order[];
  assignments: DeliveryAssignment[];
  notifications: Notification[];
  auditLogs: AuditLog[];
  disputes: Dispute[];
  idempotencyKeys: Record<string, { orderId: string; createdAt: string }>;
  settings: PlatformSettings;
}

export interface Viewer {
  user: UserProfile;
  memberships: VendorMembership[];
  rider?: Rider;
  mode: 'demo' | 'production';
}

export interface OpenState {
  open: boolean;
  paused: boolean;
  approved: boolean;
  reason: string;
  nextOpenAt?: string;
}

export interface DemoIdentity {
  key: string;
  label: string;
  description: string;
  userId: string;
  icon: 'student' | 'vendor' | 'rider' | 'admin';
}
