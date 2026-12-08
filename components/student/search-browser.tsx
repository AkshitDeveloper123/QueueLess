'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';
import type { MenuItem, Vendor } from '@/lib/types';
import { FoodImage } from '@/components/food-image';
import { Input, Select, EmptyState } from '@/components/ui/primitives';
import { formatPaise, cn } from '@/lib/utils';
import { isMenuItemAvailableAt, itemScheduleLabel } from '@/lib/schedule';
import { SNACKERS_IMAGE_NOTICE } from '@/server/demo/snackers-images';

export function SearchBrowser({
  items,
  vendors,
  initialQuery,
  nowIso,
}: {
  items: MenuItem[];
  vendors: Vendor[];
  initialQuery: string;
  nowIso: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [vendorId, setVendorId] = useState('all');
  const [category, setCategory] = useState('all');
  const [diet, setDiet] = useState('all');
  const [availability, setAvailability] = useState('available');
  const [maxPrice, setMaxPrice] = useState('all');
  const [kind, setKind] = useState('all');
  const now = useMemo(() => new Date(nowIso), [nowIso]);

  const allCategories = useMemo(() => [...new Set(vendors.flatMap((vendor) => vendor.categories.map((entry) => entry.name)))], [vendors]);

  const results = useMemo(() => items.filter((item) => {
    const vendor = vendors.find((entry) => entry.id === item.vendorId);
    const haystack = `${item.name} ${item.description} ${item.subcategory} ${item.portionLabel} ${itemScheduleLabel(item) ?? ''} ${vendor?.name ?? ''} ${item.tags.join(' ')} ${vendor?.cuisine ?? ''} ${vendor?.categories.find((entry) => entry.id === item.categoryId)?.name ?? ''}`.toLowerCase();
    if (query && !haystack.includes(query.toLowerCase())) return false;
    if (kind === 'vendor' ? !vendor?.name.toLowerCase().includes(query.toLowerCase()) : false) return false;
    if (vendorId !== 'all' && item.vendorId !== vendorId) return false;
    if (category !== 'all' && vendor?.categories.find((entry) => entry.id === item.categoryId)?.name !== category) return false;
    if (diet === 'veg' && !item.veg) return false;
    if (diet === 'nonveg' && item.veg) return false;
    if (availability === 'available' && (!item.available || !isMenuItemAvailableAt(item, now))) return false;
    if (maxPrice !== 'all' && item.pricePaise > Number(maxPrice)) return false;
    return true;
  }), [items, vendors, query, vendorId, category, diet, availability, maxPrice, kind, now]);

  const vendorResults = vendors.filter((vendor) => !query || `${vendor.name} ${vendor.cuisine} ${vendor.tagline}`.toLowerCase().includes(query.toLowerCase()));

  function clear() {
    setQuery(''); setVendorId('all'); setCategory('all'); setDiet('all'); setAvailability('all'); setMaxPrice('all'); setKind('all');
  }

  return (
    <div>
      <div className="rounded-[24px] border border-line bg-surface p-4 shadow-card sm:p-5">
        <div className="relative">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search dishes, vendors or keywords" aria-label="Search" className="h-12 pl-11" />
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Select aria-label="Result type" value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="all">Dishes & vendors</option><option value="dish">Dishes only</option><option value="vendor">Vendors only</option>
          </Select>
          <Select aria-label="Vendor" value={vendorId} onChange={(event) => setVendorId(event.target.value)}>
            <option value="all">All vendors</option>
            {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
          </Select>
          <Select aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="all">All categories</option>
            {allCategories.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
          </Select>
          <Select aria-label="Diet" value={diet} onChange={(event) => setDiet(event.target.value)}>
            <option value="all">Veg & non-veg</option><option value="veg">Veg only</option><option value="nonveg">Non-veg only</option>
          </Select>
          <Select aria-label="Maximum price" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)}>
            <option value="all">Any price</option><option value="10000">Under ₹100</option><option value="15000">Under ₹150</option><option value="25000">Under ₹250</option>
          </Select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setAvailability(availability === 'available' ? 'all' : 'available')} aria-pressed={availability === 'available'} className={`rounded-full border px-3 py-1.5 font-bold ${availability === 'available' ? 'border-sage-deep bg-sage text-sage-deep' : 'border-line text-muted'}`}>
              Available only
            </button>
            <span className="text-muted">{results.length} dish result{results.length === 1 ? '' : 's'}</span>
          </div>
          <button type="button" onClick={clear} className="font-bold text-tomato hover:underline">Clear filters</button>
        </div>
      </div>

      {items.some((item) => item.tags.includes('supplied-menu')) ? (
        <p className="mt-4 rounded-2xl border border-line bg-surface/70 px-4 py-3 text-[12px] leading-relaxed text-muted">
          Snackers uses a user-supplied, unverified menu. Names, prices and serving times are preserved as provided. {SNACKERS_IMAGE_NOTICE}
        </p>
      ) : null}

      {kind !== 'dish' && vendorResults.length && query ? (
        <div className="mt-8">
          <h2 className="font-display text-xl font-semibold">Matching vendors</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {vendorResults.map((vendor) => (
              <Link key={vendor.id} href={`/vendors/${vendor.slug}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-tomato/40">
                <FoodImage src={vendor.image} alt={`Sample image for ${vendor.name}`} className="h-14 w-14 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{vendor.name}</p><p className="truncate text-[11px] text-muted">{vendor.cuisine}</p></div>
                <ArrowUpRight size={16} className="text-muted" />
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {results.map((item) => {
          const vendor = vendors.find((entry) => entry.id === item.vendorId)!;
          const inWindow = isMenuItemAvailableAt(item, now);
          const canOrder = item.available && inWindow;
          const content = (
            <>
              <FoodImage src={item.image} alt={`Sample image of ${item.name}`} className="aspect-[4/3] w-full" />
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-bold leading-snug group-hover:text-tomato">{item.name}</h3>
                  <span className="shrink-0 text-sm font-bold">{formatPaise(item.pricePaise)}</span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[12px] text-muted">{item.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold">
                  {item.subcategory ? <span className="rounded-full bg-warm px-2 py-1 text-ink-soft">{item.subcategory}</span> : null}
                  {item.portionLabel ? <span className="rounded-full bg-warm px-2 py-1 text-ink-soft">{item.portionLabel}</span> : null}
                  {itemScheduleLabel(item) ? <span className="rounded-full bg-warm px-2 py-1 text-ink-soft">{itemScheduleLabel(item)}</span> : null}
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-ink-soft">{vendor.name}</span>
                  <span className={canOrder ? 'text-sage-deep' : 'text-muted'}>
                    {!item.available ? 'Sold out' : !inWindow ? 'Outside serving window' : 'Available'}
                  </span>
                </div>
              </div>
            </>
          );
          return canOrder ? (
            <Link key={item.id} href={`/vendors/${vendor.slug}#menu`} className="group overflow-hidden rounded-[20px] border border-line bg-surface transition-all hover:-translate-y-1 hover:shadow-lift">
              {content}
            </Link>
          ) : (
            <article key={item.id} className={cn('group cursor-not-allowed overflow-hidden rounded-[20px] border border-line bg-surface opacity-65')}>
              {content}
            </article>
          );
        })}
      </div>
      {!results.length ? (
        <div className="mt-8">
          <EmptyState icon={<Search size={20} />} title="No dishes found" description="We could not find a dish matching those filters. Try a broader search or clear the filters." action={<button onClick={clear} className="text-sm font-bold text-tomato hover:underline">Reset search</button>} />
        </div>
      ) : null}
    </div>
  );
}
