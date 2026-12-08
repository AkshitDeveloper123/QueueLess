import { AccessDenied } from '@/components/access-denied';
import { AdminHeading } from '@/components/admin/admin-ui';
import { DisputeResolver, type AdminDisputeRow } from '@/components/admin/dispute-resolver';
import { OrderFilters, type AdminOrderRow } from '@/components/admin/order-filters';
import { Notice, Stat } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Orders' };

export default async function AdminOrdersPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  const state = await getState();
  const users = new Map(state.users.map((user) => [user.id, user]));
  const vendors = state.vendors.map((vendor) => ({ id: vendor.id, name: vendor.name }));

  const rows: AdminOrderRow[] = state.orders.map((order) => {
    const assignment = state.assignments.find((entry) => entry.id === order.assignmentId);
    const rider = state.riders.find((entry) => entry.id === assignment?.riderId);
    const orderDisputes = state.disputes.filter((dispute) => dispute.orderId === order.id);
    return {
      id: order.id,
      code: order.code,
      createdAt: order.createdAt,
      customer: users.get(order.studentId)?.name ?? 'Unknown student',
      vendorId: order.vendorId,
      vendor: vendors.find((vendor) => vendor.id === order.vendorId)?.name ?? 'Unknown vendor',
      status: order.status,
      totalPaise: order.pricing.totalPaise,
      paymentStatus: order.payment.status,
      paymentMethod: order.paymentMethod,
      rider: rider?.name ?? (assignment ? 'Awaiting rider' : 'Unassigned'),
      disputeStatus: orderDisputes.some((dispute) => dispute.status === 'OPEN') ? 'OPEN' : orderDisputes.length ? 'RESOLVED' : null,
    };
  });

  const disputes: AdminDisputeRow[] = state.disputes
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((dispute) => ({
      id: dispute.id,
      orderId: dispute.orderId,
      orderCode: state.orders.find((order) => order.id === dispute.orderId)?.code ?? '—',
      openedBy: dispute.openedBy,
      openedByLabel: users.get(dispute.openedBy)?.name ?? 'Unknown user',
      reason: dispute.reason,
      status: dispute.status,
      resolution: dispute.resolution,
      createdAt: dispute.createdAt,
      resolvedAt: dispute.resolvedAt,
    }));

  return (
    <div>
      <AdminHeading
        eyebrow="Operations"
        title="All orders"
        description="Cross-vendor order board with status, vendor, customer, payment record, rider, timeline and support state."
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total orders" value={state.orders.length} detail="All sample vendors" />
        <Stat label="Active" value={state.orders.filter((order) => ['PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(order.status)).length} detail="Not yet closed" />
        <Stat label="Delivered" value={state.orders.filter((order) => order.status === 'DELIVERED').length} detail="Recorded as delivered" />
        <Stat label="Open disputes" value={disputes.filter((dispute) => dispute.status === 'OPEN').length} detail="Awaiting resolution" />
      </div>

      <Notice className="mt-6">
        Payment status reflects the stored order record only. QueueLess does not collect funds, verify UPI transfers or settle accounts between students and vendors. Delivery verification codes are never rendered in this console.
      </Notice>

      <OrderFilters rows={rows} vendors={vendors} />
      <DisputeResolver disputes={disputes} />
    </div>
  );
}
