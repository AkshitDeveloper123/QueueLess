import { RiderManager } from '@/components/vendor/rider-manager';
import { getViewer } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Riders' };

export default async function VendorRidersPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendorId } = await getVendorContext(viewer);
  const state = await getState();
  return (
    <div>
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Your team</p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Delivery partners</h1>
      <p className="mt-2 text-sm text-muted">A rider registered here cannot receive orders from another vendor.</p>
      <div className="mt-7">
        <RiderManager
          vendorId={vendorId}
          riders={state.riders.filter((rider) => rider.vendorId === vendorId)}
          assignments={state.assignments.filter((entry) => entry.vendorId === vendorId)}
        />
      </div>
    </div>
  );
}
