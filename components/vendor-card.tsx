import Link from 'next/link';
import { ArrowUpRight, Bike, Clock3, MapPinOff, PauseCircle } from 'lucide-react';
import { FoodImage } from '@/components/food-image';
import { OpenStatusBadge } from '@/components/status-badge';
import { canDeliverTo, getVendorOpenState } from '@/lib/schedule';
import type { CampusLocation, Vendor } from '@/lib/types';

export function VendorCard({ vendor, location, featured = false }: {
  vendor: Vendor;
  location: CampusLocation;
  featured?: boolean;
}) {
  const status = getVendorOpenState(vendor);
  const delivers = canDeliverTo(vendor, location.id);
  return (
    <Link
      href={`/vendors/${vendor.slug}`}
      data-testid={`vendor-card-${vendor.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-[24px] border border-line/80 bg-surface shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-lift"
    >
      <div className="relative">
        <FoodImage src={vendor.image} alt={`Sample food image for ${vendor.name}`} className="aspect-[16/10] w-full" />
        <div className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink shadow-sm">
          Sample listing
        </div>
        <div className="absolute right-3 top-3"><OpenStatusBadge state={status} compact /></div>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-semibold tracking-tight">{vendor.name}</h3>
            <p className="mt-0.5 text-xs text-muted">{vendor.cuisine}</p>
          </div>
          <ArrowUpRight size={18} className="mt-1 shrink-0 text-muted transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-tomato" />
        </div>
        <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-ink-soft">{vendor.tagline}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-semibold text-ink-soft">
          <span className="inline-flex items-center gap-1.5"><Clock3 size={13} /> {vendor.prepTimeMinutes} min prep</span>
          <span className="inline-flex items-center gap-1.5">
            {delivers ? <Bike size={13} /> : <MapPinOff size={13} />}
            {delivers ? `₹${(vendor.deliveryFeePaise / 100).toFixed(0)} delivery` : `No delivery to ${location.name}`}
          </span>
          {vendor.paused ? <span className="inline-flex items-center gap-1.5 text-amber-800"><PauseCircle size={13} /> Paused</span> : null}
        </div>
        <div className="mt-auto flex items-center justify-between border-t border-line/70 pt-4 text-[11px] text-muted">
          <span>Min. ₹{(vendor.minOrderPaise / 100).toFixed(0)}</span>
          <span>{status.open ? (featured ? 'Ready when you are' : 'Accepting orders') : status.reason}</span>
        </div>
      </div>
    </Link>
  );
}
