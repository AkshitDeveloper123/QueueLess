import { formatEtaWindow } from '@/lib/eta';
import type {
  AssignmentStatus, DemoState, DeliveryAssignment, OrderStatus, PaymentMethod,
} from '@/lib/types';

/** Assignments where the rider has accepted but the handoff is not closed yet. */
export const RIDER_ACTIVE_ASSIGNMENTS: AssignmentStatus[] = ['ACCEPTED', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED'];

const FLOW_ORDER_STATUSES: OrderStatus[] = [
  'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED',
];

export type RiderOutcome = 'offer' | 'active' | 'completed' | 'failed' | 'declined' | 'cancelled';
export type RiderMode = 'demo' | 'production';

export interface RiderTimelineStep {
  label: string;
  at?: string;
  note?: string;
  kind?: 'default' | 'failure' | 'decline';
}

/**
 * A deliberately slim, OTP-free projection of an order for rider UI.
 * Never pass raw `Order` objects to rider client components: `order.otp.code`
 * belongs to the customer and must not reach the rider's browser.
 */
export interface RiderDeliveryView {
  orderId: string;
  assignmentId: string;
  /** False once a declined offer has been replaced by a newer assignment. */
  currentAssignment: boolean;
  code: string;
  vendorId: string;
  vendorName: string;
  pickupPoint: string;
  orderStatus: OrderStatus;
  assignmentStatus: AssignmentStatus;
  outcome: RiderOutcome;
  createdAt: string;
  acceptedAt?: string;
  pickedUpAt?: string;
  completedAt?: string;
  etaWindow: string;
  etaBasis: string[];
  customerName?: string;
  customerPhone?: string;
  contactUnlocked: boolean;
  locationName: string;
  handoffLabel: string;
  handoffInstructions: string;
  deliveryInstructions?: string;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    optionLabels: string[];
    instructions?: string;
    lineTotalPaise: number;
  }>;
  totalPaise: number;
  paymentMethod: PaymentMethod;
  paymentNote: string;
  timeline: RiderTimelineStep[];
}

function maskPhone(phone: string | undefined, mode: RiderMode): string | undefined {
  if (!phone) return undefined;
  if (mode === 'production') return phone;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 4 ? `•••• ••${digits.slice(-4)}` : '•••• ••••';
}

function outcomeFor(assignment: DeliveryAssignment, orderStatus: OrderStatus): RiderOutcome {
  if (orderStatus === 'DELIVERY_FAILED') return 'failed';
  if (assignment.status === 'DECLINED') return 'declined';
  if (assignment.status === 'COMPLETED' || orderStatus === 'DELIVERED') return 'completed';
  if (['REJECTED', 'CANCELLED'].includes(orderStatus)) return 'cancelled';
  if (assignment.status === 'OFFERED') return 'offer';
  if (RIDER_ACTIVE_ASSIGNMENTS.includes(assignment.status) && FLOW_ORDER_STATUSES.includes(orderStatus)) return 'active';
  return 'cancelled';
}

export function toRiderDeliveryView(
  state: DemoState,
  assignment: DeliveryAssignment,
  mode: RiderMode,
): RiderDeliveryView | null {
  const order = state.orders.find((entry) => entry.id === assignment.orderId);
  if (!order) return null;
  // A rider only ever works for the vendor that owns the order and the assignment.
  const vendor = state.vendors.find((entry) => entry.id === assignment.vendorId && entry.id === order.vendorId);
  if (!vendor) return null;

  const location = state.locations.find((entry) => entry.id === order.locationId);
  const handoff = location?.handoffPoints.find((entry) => entry.id === order.handoffPointId);
  const customer = state.users.find((entry) => entry.id === order.studentId);
  const contactUnlocked = assignment.status !== 'OFFERED' && assignment.status !== 'DECLINED';
  const outcome = outcomeFor(assignment, order.status);
  const eventAt = (status: OrderStatus) => order.events.find((entry) => entry.to === status)?.at;

  const timeline: RiderTimelineStep[] = [
    { label: 'Offer received', at: assignment.createdAt },
    { label: 'Offer accepted', at: assignment.acceptedAt },
    { label: 'Picked up from vendor', at: assignment.pickedUpAt },
    { label: 'On the way', at: eventAt('ON_THE_WAY') },
    { label: 'Arrived at handoff point', at: eventAt('ARRIVED') },
    { label: 'Handoff complete', at: assignment.completedAt ?? eventAt('DELIVERED') },
  ];
  if (outcome === 'declined') {
    timeline.push({ label: 'Offer declined', note: assignment.declineReason, kind: 'decline' });
  }
  if (outcome === 'failed') {
    timeline.push({
      label: 'Delivery failed',
      at: eventAt('DELIVERY_FAILED'),
      note: order.events.find((entry) => entry.to === 'DELIVERY_FAILED')?.note,
      kind: 'failure',
    });
  }

  return {
    orderId: order.id,
    assignmentId: assignment.id,
    currentAssignment: order.assignmentId === assignment.id,
    code: order.code,
    vendorId: vendor.id,
    vendorName: vendor.name,
    pickupPoint: vendor.pickupPoint,
    orderStatus: order.status,
    assignmentStatus: assignment.status,
    outcome,
    createdAt: order.createdAt,
    acceptedAt: assignment.acceptedAt,
    pickedUpAt: assignment.pickedUpAt,
    completedAt: assignment.completedAt,
    etaWindow: formatEtaWindow(order.eta),
    etaBasis: order.eta.basis,
    customerName: contactUnlocked ? customer?.name : undefined,
    customerPhone: contactUnlocked ? maskPhone(customer?.phone, mode) : undefined,
    contactUnlocked,
    locationName: location?.name ?? 'Campus handoff location',
    handoffLabel: handoff?.label ?? 'Approved handoff point',
    handoffInstructions: handoff?.instructions ?? 'Hand off at the designated point. Do not enter restricted areas.',
    deliveryInstructions: order.deliveryInstructions || undefined,
    items: order.items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      optionLabels: item.options.map((option) => option.optionLabel),
      instructions: item.instructions || undefined,
      lineTotalPaise: item.lineTotalPaise,
    })),
    totalPaise: order.pricing.totalPaise,
    paymentMethod: order.paymentMethod,
    paymentNote: order.payment.note,
    timeline,
  };
}

export function listRiderDeliveries(
  state: DemoState,
  riderId: string,
  vendorId: string,
  mode: RiderMode,
): RiderDeliveryView[] {
  return state.assignments
    .filter((assignment) => assignment.riderId === riderId && assignment.vendorId === vendorId)
    .map((assignment) => toRiderDeliveryView(state, assignment, mode))
    .filter((entry): entry is RiderDeliveryView => Boolean(entry))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function partitionDeliveries(views: RiderDeliveryView[]) {
  return {
    offers: views.filter((view) => view.outcome === 'offer'),
    active: views.filter((view) => view.outcome === 'active'),
    history: views.filter((view) => ['completed', 'failed', 'declined', 'cancelled'].includes(view.outcome)),
  };
}

function istDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${read('year')}-${read('month')}-${read('day')}`;
}

export function completedTodayCount(views: RiderDeliveryView[], now = new Date()): number {
  const today = istDateKey(now);
  return views.filter((view) => view.outcome === 'completed' && view.completedAt && istDateKey(new Date(view.completedAt)) === today).length;
}
