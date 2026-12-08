import { notFound } from 'next/navigation';
import { VendorOrderDetail } from '@/components/vendor/vendor-order-detail';
import { vendorRoleCan } from '@/lib/state-machine';
import { getViewer } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Vendor order detail' };

export default async function VendorOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendor, vendorId, membership } = await getVendorContext(viewer);
  const state = await getState();
  const order = state.orders.find((entry) => entry.id === id);
  if (!order) notFound();
  if (order.vendorId !== vendorId) notFound();
  const assignment = state.assignments.find((entry) => entry.id === order.assignmentId);
  return (
    <VendorOrderDetail
      order={order}
      vendor={vendor}
      location={state.locations.find((entry) => entry.id === order.locationId)!}
      student={state.users.find((entry) => entry.id === order.studentId)}
      assignment={assignment}
      rider={state.riders.find((entry) => entry.id === assignment?.riderId)}
      riders={state.riders.filter((entry) => entry.vendorId === vendorId)}
      canManageFinances={vendorRoleCan(membership.role, 'finances')}
    />
  );
}
