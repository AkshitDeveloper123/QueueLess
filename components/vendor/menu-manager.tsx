'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import type { MenuCategory, MenuItem, Vendor } from '@/lib/types';
import { addCategoryAction, deleteMenuItemAction, saveMenuItemAction, toggleMenuItemAction } from '@/app/actions/vendor';
import { FoodImage } from '@/components/food-image';
import { Button } from '@/components/ui/button';
import { Field, Input, Notice, Select, Switch, Textarea } from '@/components/ui/primitives';
import { Modal as Dialog } from '@/components/ui/modal';
import { itemScheduleLabel } from '@/lib/schedule';
import { formatPaise } from '@/lib/utils';

type FormState = {
  name: string;
  description: string;
  pricePaise: number;
  categoryId: string;
  image: string;
  veg: boolean;
  prepMinutes: number;
  popular: boolean;
  vendorId: string;
  subcategory: string;
  portionLabel: string;
  sortOrder: number;
  availableFromMinute: number | null;
  availableToMinute: number | null;
  optionGroups: MenuItem['optionGroups'];
};

const blank = (vendorId: string, categoryId: string): FormState => ({
  name: '', description: '', pricePaise: 15000, categoryId,
  image: '', veg: true, prepMinutes: 15, popular: false, vendorId,
  subcategory: '', portionLabel: '', sortOrder: 0,
  availableFromMinute: null, availableToMinute: null, optionGroups: [],
});

function newId(prefix: string): string {
  return `${prefix}_${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Date.now().toString(36)}`;
}

function minuteToTime(minute: number | null): string {
  if (minute === null) return '';
  const normalized = ((minute % 1440) + 1440) % 1440;
  return `${Math.floor(normalized / 60).toString().padStart(2, '0')}:${(normalized % 60).toString().padStart(2, '0')}`;
}

function timeToMinute(value: string): number | null {
  if (!value) return null;
  const [hour, minute] = value.split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return hour * 60 + minute;
}

function cloneGroups(groups: MenuItem['optionGroups']): MenuItem['optionGroups'] {
  return groups.map((group) => ({ ...group, options: group.options.map((option) => ({ ...option })) }));
}

export function MenuManager({ vendor, items, startNew = false }: { vendor: Vendor; items: MenuItem[]; startNew?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [editing, setEditing] = useState<MenuItem | 'new' | null>(startNew ? 'new' : null);
  const [form, setForm] = useState<FormState>(blank(vendor.id, vendor.categories[0]?.id ?? ''));
  const [categoryName, setCategoryName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  function openEditor(item?: MenuItem) {
    setEditing(item ?? 'new');
    setForm(item ? {
      name: item.name, description: item.description, pricePaise: item.pricePaise,
      categoryId: item.categoryId, image: item.image, veg: item.veg,
      prepMinutes: item.prepMinutes, popular: item.popular, vendorId: vendor.id,
      subcategory: item.subcategory, portionLabel: item.portionLabel, sortOrder: item.sortOrder,
      availableFromMinute: item.availableFromMinute, availableToMinute: item.availableToMinute,
      optionGroups: cloneGroups(item.optionGroups),
    } : blank(vendor.id, vendor.categories[0]?.id ?? ''));
  }

  async function handleImage(file?: File) {
    if (!file) return;
    if (file.size > 5_000_000) { setFeedback('Choose an image smaller than 5 MB.'); return; }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 720 / image.width);
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          const context = canvas.getContext('2d');
          if (!context) { reject(new Error('Canvas unavailable')); return; }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        image.onerror = () => reject(new Error('Invalid image'));
        image.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error('Read failed'));
      reader.readAsDataURL(file);
    });
    setForm((current) => ({ ...current, image: dataUrl }));
  }

  function save() {
    startTransition(async () => {
      const result = await saveMenuItemAction(vendor.id, {
        name: form.name, description: form.description, pricePaise: Number(form.pricePaise),
        categoryId: form.categoryId, image: form.image, veg: form.veg,
        prepMinutes: Number(form.prepMinutes), popular: form.popular,
        subcategory: form.subcategory, portionLabel: form.portionLabel, sortOrder: Number(form.sortOrder),
        availableFromMinute: form.availableFromMinute, availableToMinute: form.availableToMinute,
        optionGroups: form.optionGroups,
      }, editing && editing !== 'new' ? editing.id : undefined);
      setFeedback(result.ok ? 'Menu item saved.' : result.error);
      if (result.ok) { setEditing(null); router.refresh(); }
    });
  }

  function updateGroup(index: number, patch: Partial<FormState['optionGroups'][number]>) {
    setForm((current) => ({
      ...current,
      optionGroups: current.optionGroups.map((group, groupIndex) => groupIndex === index ? { ...group, ...patch } : group),
    }));
  }

  function updateOption(groupIndex: number, optionIndex: number, patch: Partial<FormState['optionGroups'][number]['options'][number]>) {
    setForm((current) => ({
      ...current,
      optionGroups: current.optionGroups.map((group, index) => index === groupIndex ? {
        ...group,
        options: group.options.map((option, optionIndexValue) => optionIndexValue === optionIndex ? { ...option, ...patch } : option),
      } : group),
    }));
  }

  function addGroup() {
    setForm((current) => ({
      ...current,
      optionGroups: [...current.optionGroups, {
        id: newId('g'), name: '', type: 'single', required: true, min: 1, max: 1, options: [],
      }],
    }));
  }

  function removeGroup(index: number) {
    setForm((current) => ({ ...current, optionGroups: current.optionGroups.filter((_, groupIndex) => groupIndex !== index) }));
  }

  function addOption(groupIndex: number) {
    setForm((current) => ({
      ...current,
      optionGroups: current.optionGroups.map((group, index) => index === groupIndex ? {
        ...group,
        options: [...group.options, { id: newId('o'), label: '', pricePaise: 0, available: true }],
      } : group),
    }));
  }

  function removeOption(groupIndex: number, optionIndex: number) {
    setForm((current) => ({
      ...current,
      optionGroups: current.optionGroups.map((group, index) => index === groupIndex ? {
        ...group,
        options: group.options.filter((_, optionIndexValue) => optionIndexValue !== optionIndex),
      } : group),
    }));
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[12px] text-muted"><span className="font-bold">{items.length} items</span> · {items.filter((item) => !item.available).length} sold out</div>
        <Button onClick={() => openEditor()}><Plus size={15} /> Add product</Button>
      </div>
      {feedback ? <Notice className="mt-4">{feedback}</Notice> : null}

      <div className="mt-5 overflow-hidden rounded-[24px] border border-line bg-surface">
        <div className="divide-y divide-line/70">
          {items.map((item) => (
            <article key={item.id} className="flex flex-wrap items-center gap-4 p-3.5 sm:p-4">
              <FoodImage src={item.image} alt={`Sample image of ${item.name}`} className="h-14 w-14 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{item.name}</p>
                <p className="mt-1 truncate text-[11px] text-muted">
                  {vendor.categories.find((category) => category.id === item.categoryId)?.name}
                  {item.subcategory ? ` · ${item.subcategory}` : ''}
                  {' · '}{item.veg ? 'Veg' : 'Non-veg'}{item.portionLabel ? ` · ${item.portionLabel}` : ''}
                  {itemScheduleLabel(item) ? ` · ${itemScheduleLabel(item)}` : ''}
                </p>
                <p className="mt-1 text-[10px] text-muted">{item.optionGroups.length} option group{item.optionGroups.length === 1 ? '' : 's'} · {item.optionGroups.reduce((sum, group) => sum + group.options.length, 0)} options</p>
              </div>
              <p className="w-20 shrink-0 text-sm font-bold tabular-nums">{formatPaise(item.pricePaise)}</p>
              <div className="flex items-center gap-2">
                <span className="hidden text-[11px] font-semibold text-muted sm:inline">{item.available ? 'Available' : 'Sold out'}</span>
                <Switch checked={item.available} onChange={(value) => startTransition(async () => {
                  const result = await toggleMenuItemAction(item.id, value);
                  if (!result.ok) setFeedback(result.error);
                  router.refresh();
                })} label={`${item.name} availability`} />
                <Button size="icon" variant="ghost" onClick={() => openEditor(item)} aria-label={`Edit ${item.name}`}><Pencil size={15} /></Button>
                <Button size="icon" variant="ghost" onClick={() => startTransition(async () => {
                  if (!window.confirm(`Delete ${item.name}? Past order records keep their snapshots.`)) return;
                  const result = await deleteMenuItemAction(item.id);
                  setFeedback(result.ok ? 'Item deleted. Historical orders are unchanged.' : result.error);
                  router.refresh();
                })} aria-label={`Delete ${item.name}`}><Trash2 size={15} className="text-red-600" /></Button>
              </div>
            </article>
          ))}
          {!items.length ? <p className="p-10 text-center text-sm text-muted">No products yet. Add your first item to start the menu.</p> : null}
        </div>
      </div>

      <section className="mt-6 rounded-[22px] border border-line bg-surface p-5">
        <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Categories</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {vendor.categories.map((category: MenuCategory) => <span key={category.id} className="rounded-full bg-warm px-3 py-1.5 text-xs font-bold">{category.name}</span>)}
        </div>
        <div className="mt-4 flex max-w-md gap-2">
          <Input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="New category name" />
          <Button variant="outline" disabled={pending} onClick={() => startTransition(async () => {
            const result = await addCategoryAction(vendor.id, categoryName);
            setFeedback(result.ok ? 'Category added.' : result.error);
            if (result.ok) setCategoryName('');
            router.refresh();
          })}>Add</Button>
        </div>
      </section>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)} title={editing === 'new' ? 'Add a product' : 'Edit product'} description="Changes apply to future orders only. Historical orders keep their price and option snapshots.">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
            <Field label="Price (rupees)"><Input type="number" min={1} value={form.pricePaise / 100} onChange={(event) => setForm({ ...form, pricePaise: Math.round(Number(event.target.value) * 100) })} /></Field>
          </div>
          <Field label="Description"><Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Category"><Select value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })}>{vendor.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></Field>
            <Field label="Prep minutes"><Input type="number" min={5} max={180} value={form.prepMinutes} onChange={(event) => setForm({ ...form, prepMinutes: Number(event.target.value) })} /></Field>
            <Field label="Diet label"><Select value={form.veg ? 'veg' : 'nonveg'} onChange={(event) => setForm({ ...form, veg: event.target.value === 'veg' })}><option value="veg">Vegetarian</option><option value="nonveg">Non-vegetarian</option></Select></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Subcategory"><Input value={form.subcategory} maxLength={80} onChange={(event) => setForm({ ...form, subcategory: event.target.value })} /></Field>
            <Field label="Portion label"><Input value={form.portionLabel} maxLength={80} onChange={(event) => setForm({ ...form, portionLabel: event.target.value })} /></Field>
            <Field label="Display order"><Input type="number" min={0} max={10000} value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: Number(event.target.value) })} /></Field>
          </div>
          <div className="rounded-2xl border border-line p-3">
            <p className="text-[13px] font-bold">Item serving window</p>
            <p className="mt-1 text-[11px] text-muted">Times are IST. Clear both times to use the vendor&apos;s hours only. An end time of 00:00 means “from the start time onward”.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="From"><Input type="time" value={minuteToTime(form.availableFromMinute)} onChange={(event) => {
                const from = timeToMinute(event.target.value);
                setForm({ ...form, availableFromMinute: from, availableToMinute: from === null ? null : (form.availableToMinute ?? 0) });
              }} /></Field>
              <Field label="To"><Input type="time" value={minuteToTime(form.availableToMinute)} onChange={(event) => {
                const to = timeToMinute(event.target.value);
                setForm({ ...form, availableFromMinute: to === null ? null : (form.availableFromMinute ?? 0), availableToMinute: to });
              }} /></Field>
            </div>
          </div>

          <div className="rounded-2xl border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-bold">Variants, add-ons and prices</p>
                <p className="mt-1 text-[11px] text-muted">Variant option prices are additions to the base price. Option availability and veg labels are preserved in order snapshots.</p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={addGroup}><Plus size={14} /> Add group</Button>
            </div>
            <div className="mt-4 space-y-4">
              {form.optionGroups.map((group, groupIndex) => (
                <div key={group.id} className="rounded-xl bg-warm/60 p-3">
                  <div className="grid gap-3 sm:grid-cols-[1.4fr_0.7fr_0.7fr_0.7fr_auto]">
                    <Field label="Group name"><Input value={group.name} maxLength={80} onChange={(event) => updateGroup(groupIndex, { name: event.target.value })} /></Field>
                    <Field label="Type"><Select value={group.type} onChange={(event) => updateGroup(groupIndex, {
                      type: event.target.value as 'single' | 'multi',
                      max: event.target.value === 'single' ? 1 : Math.max(group.min, group.max),
                    })}><option value="single">Single</option><option value="multi">Multi</option></Select></Field>
                    <Field label="Min"><Input type="number" min={0} max={20} value={group.min} onChange={(event) => updateGroup(groupIndex, { min: Number(event.target.value) })} /></Field>
                    <Field label="Max"><Input type="number" min={0} max={20} value={group.max} onChange={(event) => updateGroup(groupIndex, { max: Number(event.target.value) })} /></Field>
                    <div className="flex items-end gap-2">
                      <Switch checked={group.required} onChange={(value) => updateGroup(groupIndex, { required: value, min: value ? Math.max(1, group.min) : 0 })} label={`Required ${group.name || 'group'}`} />
                      <Button type="button" size="icon" variant="ghost" onClick={() => removeGroup(groupIndex)} aria-label={`Remove group ${groupIndex + 1}`}><Trash2 size={15} className="text-red-600" /></Button>
                    </div>
                  </div>
                  <div className="mt-3 space-y-2">
                    {group.options.map((option, optionIndex) => (
                      <div key={option.id} className="grid gap-2 rounded-lg border border-line bg-surface p-2 sm:grid-cols-[1.4fr_0.7fr_0.7fr_auto_auto]">
                        <Input aria-label={`Group ${groupIndex + 1} option label`} value={option.label} maxLength={80} placeholder="Option label" onChange={(event) => updateOption(groupIndex, optionIndex, { label: event.target.value })} />
                        <Input aria-label={`Group ${groupIndex + 1} option price`} type="number" min={0} value={option.pricePaise / 100} onChange={(event) => updateOption(groupIndex, optionIndex, { pricePaise: Math.round(Number(event.target.value) * 100) })} />
                        <Select aria-label={`Group ${groupIndex + 1} option diet`} value={option.veg === undefined ? 'neutral' : option.veg ? 'veg' : 'nonveg'} onChange={(event) => updateOption(groupIndex, optionIndex, {
                          veg: event.target.value === 'neutral' ? undefined : event.target.value === 'veg',
                        })}>
                          <option value="neutral">Neutral</option><option value="veg">Veg</option><option value="nonveg">Non-veg</option>
                        </Select>
                        <Switch checked={option.available} onChange={(value) => updateOption(groupIndex, optionIndex, { available: value })} label={`Available ${option.label || optionIndex + 1}`} />
                        <Button type="button" size="icon" variant="ghost" onClick={() => removeOption(groupIndex, optionIndex)} aria-label={`Remove option ${optionIndex + 1} from group ${groupIndex + 1}`}><Trash2 size={15} className="text-red-600" /></Button>
                      </div>
                    ))}
                  </div>
                  <Button type="button" size="sm" variant="ghost" className="mt-2" onClick={() => addOption(groupIndex)}><Plus size={14} /> Add option</Button>
                </div>
              ))}
              {!form.optionGroups.length ? <p className="text-[11px] text-muted">No variants or add-ons on this item yet.</p> : null}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-line p-3">
            <div><p className="text-sm font-bold">Mark as popular</p><p className="text-[11px] text-muted">Shown in featured dishes when data supports it.</p></div>
            <Switch checked={form.popular} onChange={(value) => setForm({ ...form, popular: value })} label="Mark as popular" />
          </div>
          <div>
            <p className="text-[13px] font-semibold">Product image</p>
            <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(event) => void handleImage(event.target.files?.[0])} />
            <div className="mt-2 flex items-center gap-3">
              {form.image ? <FoodImage src={form.image} alt="Selected product preview" className="h-16 w-20 rounded-xl" /> : <div className="flex h-16 w-20 items-center justify-center rounded-xl bg-warm text-muted"><ImagePlus size={18} /></div>}
              <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>Choose image</Button>
            </div>
            <p className="mt-2 text-[11px] text-muted">The supplied Snackers menu has no photography. An empty image uses the neutral placeholder; uploads are resized locally in demo mode.</p>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button disabled={pending || form.name.trim().length < 2 || form.optionGroups.some((group) => !group.name.trim() || group.options.some((option) => !option.label.trim()))} onClick={save}>{pending ? 'Saving…' : 'Save product'}</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
