import type { OrderStatus, Role, VendorRole } from './types';

export const CUSTOMER_FACING_STATUSES: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'PICKED_UP',
  'ON_THE_WAY',
  'ARRIVED',
  'DELIVERED',
];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Order placed',
  ACCEPTED: 'Accepted by vendor',
  PREPARING: 'Being prepared',
  READY_FOR_PICKUP: 'Ready for pickup',
  PICKED_UP: 'Picked up by rider',
  ON_THE_WAY: 'On the way',
  ARRIVED: 'Arrived at handoff point',
  DELIVERED: 'Delivered',
  REJECTED: 'Rejected by vendor',
  CANCELLED: 'Cancelled',
  DELIVERY_FAILED: 'Delivery failed',
};

type Transition = { to: OrderStatus; actor: 'student' | 'vendor' | 'rider'; label: string };

const TRANSITIONS: Record<OrderStatus, Transition[]> = {
  PLACED: [
    { to: 'ACCEPTED', actor: 'vendor', label: 'Accept order' },
    { to: 'REJECTED', actor: 'vendor', label: 'Reject order' },
    { to: 'CANCELLED', actor: 'student', label: 'Cancel order' },
  ],
  ACCEPTED: [
    { to: 'PREPARING', actor: 'vendor', label: 'Start preparation' },
    { to: 'CANCELLED', actor: 'student', label: 'Cancel order' },
  ],
  PREPARING: [
    { to: 'READY_FOR_PICKUP', actor: 'vendor', label: 'Mark ready for pickup' },
    { to: 'CANCELLED', actor: 'student', label: 'Cancel order' },
  ],
  READY_FOR_PICKUP: [{ to: 'PICKED_UP', actor: 'rider', label: 'Confirm pickup' }],
  PICKED_UP: [
    { to: 'ON_THE_WAY', actor: 'rider', label: 'Start delivery' },
    { to: 'DELIVERY_FAILED', actor: 'rider', label: 'Report delivery failure' },
  ],
  ON_THE_WAY: [
    { to: 'ARRIVED', actor: 'rider', label: 'Mark arrived' },
    { to: 'DELIVERY_FAILED', actor: 'rider', label: 'Report delivery failure' },
  ],
  ARRIVED: [
    { to: 'DELIVERED', actor: 'rider', label: 'Complete with OTP' },
    { to: 'DELIVERY_FAILED', actor: 'rider', label: 'Report delivery failure' },
  ],
  DELIVERED: [],
  REJECTED: [],
  CANCELLED: [],
  DELIVERY_FAILED: [],
};

export function isTerminal(status: OrderStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

export function allowedTransitions(status: OrderStatus, actor: 'student' | 'vendor' | 'rider'): OrderStatus[] {
  return TRANSITIONS[status].filter((transition) => transition.actor === actor).map((transition) => transition.to);
}

export function canTransition(from: OrderStatus, to: OrderStatus, actor: 'student' | 'vendor' | 'rider'): boolean {
  return TRANSITIONS[from]?.some((transition) => transition.to === to && transition.actor === actor) ?? false;
}

export type VendorCapability = 'orders' | 'menu' | 'settings' | 'riders' | 'finances' | 'analytics';

export function vendorRoleCan(role: VendorRole, capability: VendorCapability): boolean {
  const matrix: Record<VendorRole, VendorCapability[]> = {
    owner: ['orders', 'menu', 'settings', 'riders', 'finances', 'analytics'],
    manager: ['orders', 'menu', 'settings', 'riders', 'finances', 'analytics'],
    kitchen: ['orders'],
    coordinator: ['orders', 'riders', 'analytics'],
  };
  return matrix[role].includes(capability);
}

export function roleHome(role: Role): string {
  if (role === 'admin') return '/admin';
  if (role === 'rider') return '/rider';
  if (role === 'vendor_staff') return '/vendor';
  return '/';
}
