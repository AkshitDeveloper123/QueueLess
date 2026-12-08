import { AvailabilityManager } from '@/components/vendor/availability-manager';
import { getViewer } from '@/server/auth';
import { getVendorContext } from '@/server/context';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Availability' };

export default async function AvailabilityPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendor } = await getVendorContext(viewer);
  return (
    <div>
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Campus configuration</p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Hours & availability</h1>
      <p className="mt-2 text-sm text-muted">Nothing here is inferred: hours, cutoffs and pauses are explicit configuration.</p>
      <div className="mt-7"><AvailabilityManager vendor={vendor} /></div>
    </div>
  );
}
