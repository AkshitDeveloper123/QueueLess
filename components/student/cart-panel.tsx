'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { Minus, Plus, Trash2 } from 'lucide-react';
import type { CartItem, MenuItem, Vendor } from '@/lib/types';
import { removeCartItemAction, updateCartQuantityAction } from '@/app/actions/student';
import { Button } from '@/components/ui/button';
import { FoodImage } from '@/components/food-image';
import { formatPaise } from '@/lib/utils';
import { resolveCartItem, calculatePricing } from '@/lib/pricing';
import { isMenuItemAvailableAt, itemScheduleLabel } from '@/lib/schedule';

export function CartPanel({ cart, items, vendors, extraFeePaise, nowIso }: {
  cart: CartItem[];
  items: MenuItem[];
  vendors: Vendor[];
  extraFeePaise: number;
  nowIso: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const resolved = cart.flatMap((entry) => {
    const item = items.find((candidate) => candidate.id === entry.itemId);
    return item ? [resolveCartItem(entry, item)] : [];
  });
  const unavailable = resolved.filter((entry) => !entry.item.available || !isMenuItemAvailableAt(entry.item, now));
  const vendor = vendors.find((entry) => entry.id === cart[0]?.vendorId);
  const pricing = calculatePricing(resolved, vendor ?? ({} as Vendor), extraFeePaise);

  function mutate(id: string, quantity: number) {
    startTransition(async () => {
      const result = quantity < 1
        ? await removeCartItemAction(id)
        : await updateCartQuantityAction(id, quantity);
      if (!result.ok) setError(result.error);
    });
  }

  if (!cart.length) {
    return (
      <div className="rounded-[24px] border border-dashed border-line bg-surface px-6 py-16 text-center">
        <h2 className="font-display text-2xl font-semibold">Your cart is waiting</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted">Browse the sample menus and add something you fancy. One checkout covers one vendor.</p>
        <Button asChild className="mt-6"><Link href="/explore">Explore vendors</Link></Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_0.8fr]">
      <div className="space-y-3">
        {vendor ? (
          <div className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3">
            <div><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Ordering from</p><p className="text-sm font-bold">{vendor.name}</p></div>
            <Link href={`/vendors/${vendor.slug}`} className="text-xs font-bold text-tomato hover:underline">Add more items</Link>
          </div>
        ) : null}
        {unavailable.length ? (
          <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-[12px] font-medium text-amber-900" role="alert">
            {unavailable.length} item{unavailable.length === 1 ? '' : 's'} in your cart cannot be ordered right now because they are sold out or outside their serving window. Remove them or try again during the listed hours.
          </p>
        ) : null}
        {resolved.map((entry) => (
          <article key={entry.cartItem.id} className="flex gap-4 rounded-2xl border border-line bg-surface p-3 sm:p-4">
            <FoodImage src={entry.item.image} alt={`Sample image of ${entry.item.name}`} className="h-20 w-20 shrink-0 rounded-xl sm:h-24 sm:w-24" />
            <div className="flex flex-1 flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">{entry.item.name}</h3>
                  {!entry.item.available || !isMenuItemAvailableAt(entry.item, now) ? (
                    <p className="mt-1 text-[11px] font-bold text-amber-800">
                      {!entry.item.available ? 'Sold out' : `Outside serving window${itemScheduleLabel(entry.item) ? ` (${itemScheduleLabel(entry.item)})` : ''}`}
                    </p>
                  ) : null}
                  {entry.optionDetails.length ? (
                    <p className="mt-1 text-[11px] text-muted">{entry.optionDetails.map((option) => option.optionLabel).join(', ')}</p>
                  ) : null}
                  {entry.cartItem.instructions ? <p className="mt-1 text-[11px] italic text-muted">“{entry.cartItem.instructions}”</p> : null}
                </div>
                <button type="button" onClick={() => mutate(entry.cartItem.id, 0)} disabled={pending} aria-label={`Remove ${entry.item.name}`} className="rounded-full p-2 text-muted transition-colors hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex h-9 items-center rounded-full border border-line">
                  <button type="button" onClick={() => mutate(entry.cartItem.id, entry.cartItem.quantity - 1)} disabled={pending} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-warm" aria-label="Decrease quantity"><Minus size={13} /></button>
                  <span className="w-7 text-center text-xs font-bold tabular-nums">{entry.cartItem.quantity}</span>
                  <button type="button" onClick={() => mutate(entry.cartItem.id, entry.cartItem.quantity + 1)} disabled={pending} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-warm" aria-label="Increase quantity"><Plus size={13} /></button>
                </div>
                <span className="text-sm font-bold">{formatPaise(entry.lineTotalPaise)}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
      <aside className="h-fit rounded-[24px] border border-line bg-surface p-5 shadow-card lg:sticky lg:top-24">
        <h2 className="font-display text-xl font-semibold">Bill details</h2>
        <dl className="mt-5 space-y-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Item total</dt><dd className="font-semibold tabular-nums">{formatPaise(pricing.subtotalPaise)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Delivery fee</dt><dd className="font-semibold tabular-nums">{formatPaise(pricing.deliveryFeePaise)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Discounts</dt><dd className="font-semibold text-muted">{pricing.discountPaise ? formatPaise(pricing.discountPaise) : 'None active'}</dd></div>
          <div className="flex justify-between border-t border-line pt-4 text-base font-bold"><dt>To pay</dt><dd className="tabular-nums">{formatPaise(pricing.totalPaise)}</dd></div>
        </dl>
        <p className="mt-4 text-[11px] leading-relaxed text-muted">Final prices and fees are recalculated by the server when the order is created. Payment is settled directly with the vendor at handoff.</p>
        {error ? <p className="mt-3 text-xs font-medium text-red-700" role="alert">{error}</p> : null}
        {unavailable.length ? (
          <Button className="mt-5 w-full" size="lg" disabled>Resolve unavailable items</Button>
        ) : (
          <Button asChild className="mt-5 w-full" size="lg"><Link href="/checkout">Continue to checkout</Link></Button>
        )}
      </aside>
    </div>
  );
}
