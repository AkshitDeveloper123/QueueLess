'use client';

import { useMemo, useState, useTransition } from 'react';
import { Heart, Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import type { CartSelection, MenuItem, Vendor } from '@/lib/types';
import { addToCartAction, toggleFavouriteAction } from '@/app/actions/student';
import { Button } from '@/components/ui/button';
import { Input, Notice } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/modal';
import { FoodImage } from '@/components/food-image';
import { formatPaise, cn } from '@/lib/utils';
import { validateSelections } from '@/lib/pricing';
import { isMenuItemAvailableAt, itemScheduleLabel } from '@/lib/schedule';
import { SNACKERS_IMAGE_NOTICE } from '@/server/demo/snackers-images';

export function MenuBrowser({
  vendor,
  items,
  isStudent,
  initialFavourites,
  nowIso,
}: {
  vendor: Vendor;
  items: MenuItem[];
  isStudent: boolean;
  initialFavourites: string[];
  nowIso: string;
}) {
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [active, setActive] = useState<MenuItem | null>(null);
  const [selections, setSelections] = useState<CartSelection[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [favourites, setFavourites] = useState(initialFavourites);
  const [pending, startTransition] = useTransition();

  const now = useMemo(() => new Date(nowIso), [nowIso]);

  const filtered = useMemo(() => items.filter((item) => {
    if (category !== 'all' && item.categoryId !== category) return false;
    if (vegOnly && !item.veg) return false;
    if (query) {
      const haystack = `${item.name} ${item.description} ${item.subcategory} ${item.portionLabel} ${itemScheduleLabel(item) ?? ''} ${item.tags.join(' ')}`.toLowerCase();
      if (!haystack.includes(query.toLowerCase())) return false;
    }
    return true;
  }), [items, category, vegOnly, query]);

  function openItem(item: MenuItem) {
    setActive(item);
    setSelections(item.optionGroups.map((group) => ({ groupId: group.id, optionIds: [] })));
    setQuantity(1);
    setInstructions('');
    setError(null);
  }

  function toggleOption(groupId: string, optionId: string, type: 'single' | 'multi', max: number) {
    setSelections((current) => current.map((entry) => {
      if (entry.groupId !== groupId) return entry;
      if (type === 'single') return { ...entry, optionIds: [optionId] };
      const exists = entry.optionIds.includes(optionId);
      const next = exists ? entry.optionIds.filter((id) => id !== optionId) : [...entry.optionIds, optionId];
      return { ...entry, optionIds: next.slice(0, max) };
    }));
  }

  function add() {
    if (!active) return;
    const validation = validateSelections(active, selections);
    if (validation) { setError(validation); return; }
    setError(null);
    startTransition(async () => {
      const result = await addToCartAction({
        itemId: active.id, vendorId: vendor.id, quantity,
        selections: selections.filter((entry) => entry.optionIds.length),
        instructions: instructions.trim() || undefined,
      });
      if (result.ok) {
        setFeedback(`${quantity} × ${active.name} added to your cart`);
        setActive(null);
      } else setError(result.error);
    });
  }

  function favourite(kind: 'vendor' | 'item', id: string) {
    if (!isStudent) return;
    startTransition(async () => {
      const result = await toggleFavouriteAction(kind, id);
      if (result.ok) setFavourites((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
    });
  }

  const unitPrice = active
    ? active.pricePaise + active.optionGroups.reduce((sum, group) => {
      const selected = selections.find((entry) => entry.groupId === group.id)?.optionIds ?? [];
      return sum + group.options.filter((option) => selected.includes(option.id)).reduce((inner, option) => inner + option.pricePaise, 0);
    }, 0)
    : 0;

  return (
    <section id="menu" className="scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">The menu</p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight">What sounds good?</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this menu" aria-label="Search this menu" className="h-10 w-48 pl-10" />
          </div>
          <button
            type="button"
            onClick={() => setVegOnly((value) => !value)}
            aria-pressed={vegOnly}
            className={cn('h-10 rounded-full border px-4 text-xs font-bold transition-colors', vegOnly ? 'border-sage-deep bg-sage text-sage-deep' : 'border-line bg-surface text-ink-soft hover:border-ink/25')}
          >
            Veg only
          </button>
        </div>
      </div>

      <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-2">
        <button type="button" onClick={() => setCategory('all')} className={cn('shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors', category === 'all' ? 'bg-ink text-white' : 'border border-line bg-surface text-ink-soft hover:border-ink/25')}>All items</button>
        {vendor.categories.map((entry) => (
          <button key={entry.id} type="button" onClick={() => setCategory(entry.id)} className={cn('shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors', category === entry.id ? 'bg-ink text-white' : 'border border-line bg-surface text-ink-soft hover:border-ink/25')}>{entry.name}</button>
        ))}
      </div>

      {vendor.slug === 'snackers' ? (
        <Notice className="mt-4">
          Supplied menu · unverified source. Names, prices, spellings and serving times are preserved as provided. Some curry thali prices and add-on associations remain ambiguous in the source; no values have been guessed. {SNACKERS_IMAGE_NOTICE}
        </Notice>
      ) : null}

      {feedback ? <Notice tone="success" className="mt-5 flex items-center justify-between">{feedback}<button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss"><X size={14} /></button></Notice> : null}

      {filtered.length ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const inWindow = isMenuItemAvailableAt(item, now);
            const canOrder = item.available && inWindow;
            return (
              <article key={item.id} className={cn('group flex flex-col overflow-hidden rounded-[20px] border border-line bg-surface transition-shadow hover:shadow-card', !canOrder && 'opacity-65')}>
              <button type="button" onClick={() => openItem(item)} disabled={!canOrder} className="relative text-left disabled:cursor-not-allowed" aria-label={`View ${item.name}`}>
                <FoodImage src={item.image} alt={`Sample image of ${item.name}`} className="aspect-[16/9] w-full" />
                {!item.available ? <span className="absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-[10px] font-bold text-white">Sold out</span> : null}
                {item.available && !inWindow ? <span className="absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-[10px] font-bold text-white">Outside serving window</span> : null}
              </button>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-3">
                  <button type="button" onClick={() => openItem(item)} disabled={!canOrder} className="text-left disabled:cursor-not-allowed">
                    <h3 className="text-sm font-bold leading-snug hover:text-tomato">{item.name}</h3>
                  </button>
                  <button
                    type="button"
                    onClick={() => favourite('item', item.id)}
                    disabled={!isStudent}
                    aria-label={favourites.includes(item.id) ? `Remove ${item.name} from favourites` : `Save ${item.name}`}
                    className="shrink-0 rounded-full p-1.5 text-muted transition-colors hover:bg-warm hover:text-tomato disabled:opacity-40"
                  >
                    <Heart size={16} fill={favourites.includes(item.id) ? 'currentColor' : 'none'} className={favourites.includes(item.id) ? 'text-tomato' : ''} />
                  </button>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-muted">{item.description}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-bold">
                  <span className={cn('rounded-full px-2 py-1', item.veg ? 'bg-sage text-sage-deep' : 'bg-[#f6e2dc] text-[#9b4533]')}>{item.veg ? 'Veg' : 'Non-veg'}</span>
                  <span className="rounded-full bg-warm text-ink-soft">{item.prepMinutes} min</span>
                  {item.subcategory ? <span className="rounded-full bg-warm text-ink-soft">{item.subcategory}</span> : null}
                  {item.portionLabel ? <span className="rounded-full bg-warm text-ink-soft">{item.portionLabel}</span> : null}
                  {itemScheduleLabel(item) ? <span className="rounded-full bg-warm text-ink-soft">{itemScheduleLabel(item)}</span> : null}
                  {item.popular ? <span className="rounded-full bg-[#f6e2dc] text-tomato">Popular</span> : null}
                </div>
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <span className="font-display text-lg font-semibold">{formatPaise(item.pricePaise)}</span>
                  <Button size="sm" disabled={!canOrder} onClick={() => openItem(item)}>{!item.available ? 'Sold out' : !inWindow ? 'Unavailable now' : 'Customise'}</Button>
                </div>
              </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface/70 p-10 text-center">
          <p className="font-display text-xl font-semibold">Nothing matched that filter</p>
          <p className="mt-2 text-sm text-muted">Try a different category or clear your search.</p>
          <Button variant="outline" size="sm" className="mt-5" onClick={() => { setQuery(''); setCategory('all'); setVegOnly(false); }}>Clear filters</Button>
        </div>
      )}

      <Modal
        open={Boolean(active)}
        onOpenChange={(open) => { if (!open) setActive(null); }}
        title={active?.name ?? ''}
        description={active?.description}
      >
        {active ? (
          <div>
            <FoodImage src={active.image} alt={`Sample image of ${active.name}`} className="mb-5 aspect-[16/8] w-full rounded-2xl" />
            <p className="font-display text-2xl font-semibold">{formatPaise(unitPrice)}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-bold">
              <span className={cn('rounded-full px-2 py-1', active.veg ? 'bg-sage text-sage-deep' : 'bg-[#f6e2dc] text-[#9b4533]')}>{active.veg ? 'Veg' : 'Non-veg'}</span>
              {active.subcategory ? <span className="rounded-full bg-warm text-ink-soft">{active.subcategory}</span> : null}
              {active.portionLabel ? <span className="rounded-full bg-warm text-ink-soft">{active.portionLabel}</span> : null}
              {itemScheduleLabel(active) ? <span className="rounded-full bg-warm text-ink-soft">{itemScheduleLabel(active)}</span> : null}
            </div>
            {active.tags.includes('source-ambiguity') ? (
              <Notice className="mt-3">This item has an unresolved source ambiguity. Values are reproduced exactly as supplied rather than guessed.</Notice>
            ) : null}
            {active.optionGroups.map((group) => {
              const selected = selections.find((entry) => entry.groupId === group.id)?.optionIds ?? [];
              return (
                <fieldset key={group.id} className="mt-5 border-t border-line pt-4">
                  <legend className="text-[13px] font-bold">
                    {group.name} {group.required ? <span className="text-tomato">*</span> : <span className="font-normal text-muted">(optional)</span>}
                  </legend>
                  <div className="mt-2 space-y-2">
                    {group.options.map((option) => {
                      const checked = selected.includes(option.id);
                      return (
                        <label key={option.id} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition-colors', checked ? 'border-tomato bg-tomato/5' : 'border-line hover:border-ink/25', !option.available && 'cursor-not-allowed opacity-50')}>
                          <input
                            type={group.type === 'single' ? 'radio' : 'checkbox'}
                            name={group.id}
                            checked={checked}
                            disabled={!option.available}
                            onChange={() => toggleOption(group.id, option.id, group.type, group.max)}
                            className="h-4 w-4 accent-[#E65B3D]"
                          />
                          <span className="flex flex-1 items-center gap-2 font-medium">
                            {option.label}
                            {option.veg === undefined ? null : (
                              <span className={cn('rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase', option.veg ? 'bg-sage text-sage-deep' : 'bg-[#f6e2dc] text-[#9b4533]')}>
                                {option.veg ? 'Veg' : 'Non-veg'}
                              </span>
                            )}
                          </span>
                          <span className="text-xs font-semibold text-muted">{option.pricePaise ? `+ ${formatPaise(option.pricePaise)}` : 'Included'}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
            <label className="mt-5 block space-y-2">
              <span className="text-[13px] font-bold">Instructions <span className="font-normal text-muted">(optional)</span></span>
              <Input value={instructions} maxLength={240} onChange={(event) => setInstructions(event.target.value)} placeholder="e.g. less spicy" />
            </label>
            {error ? <Notice tone="error" className="mt-4">{error}</Notice> : null}
            <div className="mt-6 flex items-center gap-3">
              <div className="flex h-11 items-center rounded-full border border-line">
                <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-warm" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Decrease quantity"><Minus size={15} /></button>
                <span className="w-8 text-center text-sm font-bold tabular-nums" aria-live="polite">{quantity}</span>
                <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-warm" onClick={() => setQuantity((value) => Math.min(20, value + 1))} aria-label="Increase quantity"><Plus size={15} /></button>
              </div>
              <Button className="flex-1" onClick={add} disabled={pending}>
                {pending ? 'Adding…' : <><ShoppingBag size={16} /> Add {formatPaise(unitPrice * quantity)}</>}
              </Button>
            </div>
            {!isStudent ? <p className="mt-3 text-center text-[11px] text-muted">Sign in as the demo student to add items to a cart.</p> : null}
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
