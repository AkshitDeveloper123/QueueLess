import { AccessDenied } from '@/components/access-denied';
import { RiderDashboard } from '@/components/rider/rider-dashboard';
import { completedTodayCount, listRiderDeliveries, partitionDeliveries } from '@/components/rider/rider-data';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Rider dashboard' };

export default async function RiderDashboardPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'rider' || !viewer.rider) return <AccessDenied area="rider console" />;

  const rider = viewer.rider;
  const state = await getState();
  const vendor = state.vendors.find((entry) => entry.id === rider.vendorId);
  const deliveries = listRiderDeliveries(state, rider.id, rider.vendorId, viewer.mode);
  const { offers, active } = partitionDeliveries(deliveries);

  return (
    <RiderDashboard
      name={viewer.user.name}
      vendorName={vendor?.name ?? 'Assigned vendor'}
      current={active[0]}
      offer={offers[0]}
      offersCount={offers.length}
      activeCount={active.length}
      completedToday={completedTodayCount(deliveries)}
    />
  );
}
