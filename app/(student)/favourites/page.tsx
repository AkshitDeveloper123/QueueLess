import Link from 'next/link';
import { Heart } from 'lucide-react';
import { VendorCard } from '@/components/vendor-card';
import { EmptyState } from '@/components/ui/primitives';
import { FoodImage } from '@/components/food-image';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';
import { getSelectedLocation } from '@/server/location';
import { formatPaise } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Favourites' };

export default async function FavouritesPage() {
  const [state, viewer, location] = await Promise.all([getState(), getViewer(), getSelectedLocation()]);
  const favourites = viewer ? state.favourites[viewer.user.id] : undefined;
  const vendors = state.vendors.filter((vendor) => favourites?.vendorIds.includes(vendor.id));
  const items = state.menuItems.filter((item) => favourites?.itemIds.includes(item.id));

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Saved</p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Your favourites</h1>
      <p className="mt-3 text-sm text-muted">Saved vendors and dishes are stored with your demonstration account.</p>
      {!viewer || (!vendors.length && !items.length) ? (
        <div className="mt-8">
          <EmptyState icon={<Heart size={20} />} title="Nothing saved yet" description="Tap the heart on a vendor or menu item to keep it here for next time." action={<Link href="/explore" className="text-sm font-bold text-tomato hover:underline">Explore vendors</Link>} />
        </div>
      ) : null}
      {vendors.length ? (
        <section className="mt-9">
          <h2 className="font-display text-2xl font-semibold">Vendors</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {vendors.map((vendor) => <VendorCard key={vendor.id} vendor={vendor} location={location} />)}
          </div>
        </section>
      ) : null}
      {items.length ? (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-semibold">Dishes</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => {
              const vendor = state.vendors.find((entry) => entry.id === item.vendorId)!;
              return (
                <Link key={item.id} href={`/vendors/${vendor.slug}#menu`} className="overflow-hidden rounded-2xl border border-line bg-surface transition-shadow hover:shadow-card">
                  <FoodImage src={item.image} alt={`Sample image of ${item.name}`} className="aspect-[4/3] w-full" />
                  <div className="p-4"><p className="text-sm font-bold">{item.name}</p><p className="mt-1 text-[11px] text-muted">{vendor.name} · {formatPaise(item.pricePaise)}</p></div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
