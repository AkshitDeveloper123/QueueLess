import { notFound } from 'next/navigation';
import { AccessDenied } from '@/components/access-denied';
import { DeliveryDetail } from '@/components/rider/delivery-detail';
import { toRiderDeliveryView } from '@/components/rider/rider-data';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Rider delivery detail' };

export default async function RiderDeliveryDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'rider' || !viewer.rider) return <AccessDenied area="rider console" />;

  const rider = viewer.rider;
  const state = await getState();
  const order = state.orders.find((entry) => entry.id === orderId);
  if (!order || order.vendorId !== rider.vendorId) notFound();

  // Server-side ownership check: a rider can only open their own assignment.
  const assignment = state.assignments.find((entry) =>
    entry.id === order.assignmentId && entry.riderId === rider.id && entry.vendorId === rider.vendorId);
  if (!assignment) notFound();

  const delivery = toRiderDeliveryView(state, assignment, viewer.mode);
  if (!delivery) notFound();

  return <DeliveryDetail delivery={delivery} mode={viewer.mode} autoRefresh={delivery.outcome === 'active'} />;
}
