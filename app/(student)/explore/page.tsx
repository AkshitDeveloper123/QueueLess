import { LocationPicker } from '@/components/location-picker';
import { VendorCard } from '@/components/vendor-card';
import { Notice } from '@/components/ui/primitives';
import { getState } from '@/server/data';
import { getSelectedLocation } from '@/server/location';
import { canDeliverTo } from '@/lib/schedule';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Explore vendors' };

export default async function ExplorePage() {
  const [state, location] = await Promise.all([getState(), getSelectedLocation()]);
  const vendors = state.vendors.filter((vendor) => vendor.approvalStatus === 'APPROVED');

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Discover</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Campus vendors</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
            These are editable demonstration listings. Menus, hours, prices and delivery settings are sample data and do not represent partnerships with real businesses.
          </p>
        </div>
        <LocationPicker locations={state.locations} selectedId={location.id} />
      </div>
      <Notice tone="warn" className="mt-7">
        Sample data: vendor operating hours and delivery windows below are illustrative configuration, not verified business information.
      </Notice>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {vendors.map((vendor) => (
          <VendorCard key={vendor.id} vendor={vendor} location={location} />
        ))}
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {state.locations.filter((entry) => entry.active).map((entry) => (
          <div key={entry.id} className="rounded-2xl border border-line bg-surface/70 p-4">
            <p className="text-sm font-bold">{entry.name}</p>
            <p className="mt-1 text-xs text-muted">
              {entry.handoffPoints.filter((point) => point.active).map((point) => point.label).join(' · ')}
            </p>
            <p className="mt-2 text-[11px] text-muted">
              {vendors.filter((vendor) => canDeliverTo(vendor, entry.id)).length} sample vendors configured for this location
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
