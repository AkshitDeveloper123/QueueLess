'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Banknote, Bike, CircleCheck, MapPin, Smartphone } from 'lucide-react';
import type { CampusLocation, CartItem, MenuItem, Vendor } from '@/lib/types';
import { createOrderAction } from '@/app/actions/student';
import { Button } from '@/components/ui/button';
import { Field, Notice, Select, Textarea } from '@/components/ui/primitives';
import { formatPaise, cn } from '@/lib/utils';
import { validateCart } from '@/lib/pricing';

export function CheckoutForm({
  cart, items, vendors, locations, selectedLocation,
}: {
  cart: CartItem[];
  items: MenuItem[];
  vendors: Vendor[];
  locations: CampusLocation[];
  selectedLocation: CampusLocation;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [handoffOverride, setHandoffOverride] = useState<string | null>(null);
  const [locationId, setLocationId] = useState(selectedLocation.id);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi'>('cash');
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState<string | null>(null);
  const vendor = vendors.find((entry) => entry.id === cart[0]?.vendorId);
  const activeLocation = locations.find((entry) => entry.id === locationId) ?? selectedLocation;
  const validation = validateCart(cart, items, vendors, activeLocation.extraDeliveryFeePaise);
  const finalPricing = validation.pricing;
  const handoffPointId = handoffOverride
    ?? activeLocation.handoffPoints.find((point) => point.active)?.id
    ?? '';

  function submit() {
    setError(null);
    let key = sessionStorage.getItem('ql_checkout_key');
    if (!key) {
      key = crypto.randomUUID();
      sessionStorage.setItem('ql_checkout_key', key);
    }
    startTransition(async () => {
      const result = await createOrderAction({
        locationId, handoffPointId, paymentMethod,
        deliveryInstructions: instructions,
        idempotencyKey: key!,
      });
      if (result.ok) {
        sessionStorage.removeItem('ql_checkout_key');
        router.push(`/orders/${result.data}?new=1`);
      } else setError(result.error);
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_0.8fr]">
      <div className="space-y-5">
        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">1</span>
            <h2 className="font-display text-xl font-semibold">Delivery location</h2>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            Choose an approved campus location and handoff point. Delivery personnel do not enter hostel buildings.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Campus location">
              <Select value={locationId} onChange={(event) => { setLocationId(event.target.value); setHandoffOverride(null); }}>
                {locations.filter((entry) => entry.active).map((entry) => (
                  <option key={entry.id} value={entry.id}>{entry.name} · {entry.kind}</option>
                ))}
              </Select>
            </Field>
            <Field label="Approved handoff point">
              <Select value={handoffPointId} onChange={(event) => setHandoffOverride(event.target.value)}>
                {activeLocation.handoffPoints.filter((point) => point.active).map((point) => (
                  <option key={point.id} value={point.id}>{point.label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Notice className="mt-4">
            <span className="inline-flex items-start gap-2"><MapPin size={15} className="mt-0.5 shrink-0" />
              {activeLocation.handoffPoints.find((point) => point.id === handoffPointId)?.instructions ?? 'Select a handoff point.'}
            </span>
          </Notice>
          <Field label="Delivery instructions (optional)" hint="Do not share room numbers or private contact details here." className="mt-5">
            <Textarea maxLength={240} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="e.g. Call when you reach the handoff point" />
          </Field>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">2</span>
            <h2 className="font-display text-xl font-semibold">Payment at handoff</h2>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            QueueLess does not collect payment, process UPI transactions or store payment credentials. These are direct transactions with the vendor.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              { id: 'cash' as const, label: 'Cash at handoff', detail: 'Pay the vendor when food is handed over.', icon: Banknote, allowed: vendor?.paymentMethods.includes('cash') },
              { id: 'upi' as const, label: 'UPI to vendor', detail: 'Pay the vendor directly using their UPI ID.', icon: Smartphone, allowed: vendor?.paymentMethods.includes('upi') },
            ].map((method) => (
              <button
                key={method.id}
                type="button"
                disabled={!method.allowed}
                onClick={() => setPaymentMethod(method.id)}
                aria-pressed={paymentMethod === method.id}
                className={cn(
                  'rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                  paymentMethod === method.id ? 'border-tomato bg-tomato/5' : 'border-line hover:border-ink/25',
                )}
              >
                <method.icon size={19} className="text-tomato" />
                <p className="mt-3 text-sm font-bold">{method.label}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{method.allowed ? method.detail : 'Not configured by this sample vendor'}</p>
              </button>
            ))}
          </div>
          <Notice tone="warn" className="mt-4">
            Payment status starts as <strong>awaiting verification</strong>. Only the vendor can mark a direct payment as received. No payment confirmation is simulated by QueueLess.
          </Notice>
        </section>
      </div>

      <aside className="h-fit rounded-[24px] border border-line bg-surface p-5 shadow-card lg:sticky lg:top-24">
        <h2 className="font-display text-xl font-semibold">Order summary</h2>
        <div className="mt-4 space-y-3">
          {cart.map((entry) => {
            const item = items.find((candidate) => candidate.id === entry.itemId);
            if (!item) return null;
            return (
              <div key={entry.id} className="flex justify-between gap-3 text-[13px]">
                <span className="text-ink-soft">{entry.quantity} × {item.name}</span>
                <span className="shrink-0 font-semibold tabular-nums">{formatPaise(item.pricePaise * entry.quantity)}</span>
              </div>
            );
          })}
        </div>
        <dl className="mt-5 space-y-2.5 border-t border-line pt-4 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{formatPaise(finalPricing.subtotalPaise)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Delivery</dt><dd className="tabular-nums">{formatPaise(finalPricing.deliveryFeePaise)}</dd></div>
          <div className="flex justify-between border-t border-line pt-3 text-base font-bold"><dt>Total</dt><dd className="tabular-nums">{formatPaise(finalPricing.totalPaise)}</dd></div>
        </dl>
        {error ? <Notice tone="error" className="mt-4">{error}</Notice> : null}
        {validation.errors.length ? <Notice tone="error" className="mt-4">{validation.errors.join(' ')}</Notice> : null}
        <Button className="mt-5 w-full" size="lg" disabled={pending || Boolean(validation.errors.length)} onClick={submit}>
          {pending ? 'Placing order…' : <>Place order <CircleCheck size={16} /></>}
        </Button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted"><Bike size={13} /> One vendor · one handoff · clear milestones</p>
      </aside>
    </div>
  );
}
