import { AccessDenied } from '@/components/access-denied';
import { DeliveryList } from '@/components/rider/delivery-list';
import { listRiderDeliveries, partitionDeliveries } from '@/components/rider/rider-data';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Rider deliveries' };

export default async function RiderDeliveriesPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'rider' || !viewer.rider) return <AccessDenied area="rider console" />;

  const rider = viewer.rider;
  const state = await getState();
  const { offers, active } = partitionDeliveries(
    listRiderDeliveries(state, rider.id, rider.vendorId, viewer.mode),
  );

  return (
    <div>
      <div className="mb-6">
        <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Deliveries</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">Offers &amp; active runs</h1>
        <p className="mt-2 text-sm text-muted">Only offers issued to you by your assigned vendor. Accept before customer contact details appear.</p>
      </div>
      <DeliveryList offers={offers} active={active} />
    </div>
  );
}
