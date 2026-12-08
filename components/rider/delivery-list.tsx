'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Bike, Check, Clock3, Inbox, MapPin, X } from 'lucide-react';
import { riderRespondAction } from '@/app/actions/rider';
import { OrderStatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/primitives';
import { formatDateTime, formatPaise } from '@/lib/utils';
import type { RiderDeliveryView } from './rider-data';

export function DeliveryList({
  offers,
  active,
}: {
  offers: RiderDeliveryView[];
  active: RiderDeliveryView[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  function respond(assignmentId: string, accept: boolean) {
    setBusyId(assignmentId);
    setFeedback(null);
    startTransition(async () => {
      const result = await riderRespondAction(assignmentId, accept);
      setFeedback(result.ok
        ? {
          tone: 'success',
          text: accept
            ? 'Offer accepted. Customer contact details are now unlocked — open the delivery to begin.'
            : 'Offer declined. The vendor has been notified and can reassign it.',
        }
        : { tone: 'error', text: result.error });
      setBusyId(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      {feedback ? <div role="status"><Notice tone={feedback.tone}>{feedback.text}</Notice></div> : null}

      <section aria-labelledby="rider-offers-heading">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-tomato">Needs your answer</p>
            <h2 id="rider-offers-heading" className="mt-1 font-display text-2xl font-semibold">Pending offers</h2>
          </div>
          <span className="rounded-full bg-warm px-3 py-1.5 text-xs font-bold tabular-nums">{offers.length} open</span>
        </div>

        <div className="mt-4 space-y-4">
          {offers.map((offer) => (
            <article key={offer.assignmentId} data-testid={`rider-offer-${offer.code}`} className="rounded-[24px] border border-line bg-surface p-5 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Offer · order #{offer.code}</p>
                  <h3 className="mt-1 font-display text-xl font-semibold">{offer.vendorName}</h3>
                  <p className="mt-1 text-[13px] text-ink-soft">
                    {offer.items.map((item) => `${item.quantity}× ${item.name}`).join(', ') || 'Order details pending'}
                  </p>
                </div>
                <span className="font-display text-lg font-semibold tabular-nums">{formatPaise(offer.totalPaise)}</span>
              </div>

              <dl className="mt-4 grid gap-2 rounded-2xl bg-warm/45 p-3.5 text-[12px] sm:grid-cols-2">
                <div className="flex items-start gap-2"><Clock3 size={14} className="mt-0.5 shrink-0 text-tomato" /><div><dt className="font-semibold">Estimated window</dt><dd className="text-muted">{offer.etaWindow}</dd></div></div>
                <div className="flex items-start gap-2"><MapPin size={14} className="mt-0.5 shrink-0 text-tomato" /><div><dt className="font-semibold">Drop location</dt><dd className="text-muted">{offer.locationName} · {offer.handoffLabel}</dd></div></div>
              </dl>

              <p className="mt-3 text-[11px] leading-relaxed text-muted">Customer contact details unlock only after you accept this offer. Pickup from {offer.pickupPoint} opens when the vendor marks the order ready.</p>

              <div className="mt-5 flex flex-col gap-2 border-t border-line/70 pt-4 sm:flex-row">
                <Button
                  size="lg"
                  data-testid="rider-accept"
                  aria-label={`Accept delivery offer for order ${offer.code}`}
                  disabled={pending}
                  onClick={() => respond(offer.assignmentId, true)}
                  className="min-h-12 flex-1"
                >
                  <Check size={18} /> {busyId === offer.assignmentId && pending ? 'Working…' : 'Accept offer'}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  data-testid="rider-decline"
                  aria-label={`Decline delivery offer for order ${offer.code}`}
                  disabled={pending}
                  onClick={() => respond(offer.assignmentId, false)}
                  className="min-h-12 flex-1"
                >
                  <X size={18} /> Decline
                </Button>
              </div>
            </article>
          ))}
          {!offers.length ? (
            <div className="rounded-[24px] border border-dashed border-line bg-surface/60 px-5 py-10 text-center">
              <Inbox size={22} className="mx-auto text-muted" />
              <p className="mt-3 text-sm font-semibold">No pending offers</p>
              <p className="mt-1 text-[12px] text-muted">New offers from your vendor appear here. Keep availability on to receive them.</p>
            </div>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="rider-active-heading">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-tomato">In progress</p>
            <h2 id="rider-active-heading" className="mt-1 font-display text-2xl font-semibold">Active deliveries</h2>
          </div>
          <span className="rounded-full bg-sage px-3 py-1.5 text-xs font-bold tabular-nums text-sage-deep">{active.length} active</span>
        </div>

        <div className="mt-4 overflow-hidden rounded-[24px] border border-line bg-surface">
          <div className="divide-y divide-line/70">
            {active.map((delivery) => (
              <article key={delivery.assignmentId} data-testid={`rider-active-${delivery.code}`} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg font-semibold">#{delivery.code}</span>
                      <OrderStatusBadge status={delivery.orderStatus} />
                    </div>
                    <p className="mt-1.5 text-[13px] text-ink-soft">{delivery.vendorName} → {delivery.locationName}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted"><Bike size={12} /> Pickup: {delivery.pickupPoint} · Window {delivery.etaWindow}</p>
                    <p className="mt-1 text-[11px] text-muted">Assigned {formatDateTime(delivery.createdAt)}</p>
                  </div>
                  <Button asChild size="lg" variant="dark" className="min-h-12 w-full sm:w-auto">
                    <Link href={`/rider/deliveries/${delivery.orderId}`}>Open delivery <ArrowRight size={16} /></Link>
                  </Button>
                </div>
              </article>
            ))}
            {!active.length ? <p className="px-5 py-10 text-center text-sm text-muted">Nothing active right now. Enjoy the quiet — offers appear above.</p> : null}
          </div>
        </div>
      </section>
    </div>
  );
}
