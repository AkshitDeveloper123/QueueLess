import { notFound } from 'next/navigation';
import { Bike, Clock3, Info, MapPin, ShieldCheck, Wallet } from 'lucide-react';
import { FoodImage } from '@/components/food-image';
import { MenuBrowser } from '@/components/student/menu-browser';
import { FavouriteVendorButton } from '@/components/student/favourite-vendor-button';
import { OpenStatusBadge } from '@/components/status-badge';
import { Notice } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';
import { getSelectedLocation } from '@/server/location';
import { canDeliverTo, deliveryWindowLabel, getVendorOpenState } from '@/lib/schedule';

export const dynamic = 'force-dynamic';

export default async function VendorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [state, location, viewer] = await Promise.all([getState(), getSelectedLocation(), getViewer()]);
  const vendor = state.vendors.find((entry) => entry.slug === slug);
  if (!vendor) notFound();
  const items = state.menuItems.filter((item) => item.vendorId === vendor.id);
  const status = getVendorOpenState(vendor);
  const delivers = canDeliverTo(vendor, location.id);
  const favourites = viewer ? state.favourites[viewer.user.id] : undefined;

  return (
    <div>
      <section className="relative overflow-hidden border-b border-line/70 bg-surface/50">
        <FoodImage src={vendor.image} alt={`Sample image for ${vendor.name}`} className="absolute inset-0 h-full w-full opacity-[0.14]" />
        <div className="relative mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
          <div className="flex flex-col gap-7 md:flex-row md:items-end">
            <FoodImage src={vendor.image} alt={`Sample image for ${vendor.name}`} loading="eager" className="h-32 w-32 shrink-0 rounded-[26px] border-4 border-surface shadow-lift sm:h-40 sm:w-40" />
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <OpenStatusBadge state={status} />
                <span className="rounded-full bg-warm px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Sample listing</span>
              </div>
              <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{vendor.name}</h1>
              <p className="mt-2 text-sm text-muted">{vendor.cuisine} · {vendor.tagline}</p>
              <p className="mt-4 max-w-2xl text-[13px] leading-relaxed text-ink-soft">{vendor.description}</p>
            </div>
            <FavouriteVendorButton vendorId={vendor.id} initial={Boolean(favourites?.vendorIds.includes(vendor.id))} disabled={viewer?.user.role !== 'student'} />
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Clock3, label: 'Prep estimate', value: `${vendor.prepTimeMinutes} minutes` },
              { icon: Bike, label: 'Delivery', value: delivers ? `₹${(vendor.deliveryFeePaise / 100).toFixed(0)} to ${location.name}` : `Not available to ${location.name}` },
              { icon: Wallet, label: 'Payment', value: vendor.paymentMethods.map((method) => method === 'cash' ? 'Cash at handoff' : 'UPI to vendor').join(' · ') },
              { icon: MapPin, label: 'Pickup', value: vendor.pickupPoint },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-line bg-surface/80 p-4">
                <item.icon size={16} className="text-tomato" />
                <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-muted">{item.label}</p>
                <p className="mt-1 text-[13px] font-semibold leading-snug">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1400px] px-4 py-9 sm:px-6 lg:px-10">
        <Notice tone={status.open && delivers ? 'info' : 'warn'}>
          <span className="inline-flex items-start gap-2"><Info size={15} className="mt-0.5 shrink-0" />
            <span>
              {status.reason}. {delivers ? `Sample delivery windows: ${deliveryWindowLabel(vendor.deliveryWindows)}.` : `Delivery is not configured for ${location.name} in this demonstration.`}
              {' '}Minimum order ₹{(vendor.minOrderPaise / 100).toFixed(0)}. All hours are demo configuration, not verified business hours.
            </span>
          </span>
        </Notice>
        <div className="mt-10">
          <MenuBrowser vendor={vendor} items={items} isStudent={viewer?.user.role === 'student'} initialFavourites={favourites?.itemIds ?? []} nowIso={new Date().toISOString()} />
        </div>
        <p className="mt-12 flex items-center gap-2 text-[11px] text-muted"><ShieldCheck size={14} /> Prices are recalculated by the server when you place an order. Menu changes cannot alter past orders.</p>
      </div>
    </div>
  );
}
