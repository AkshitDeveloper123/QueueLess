'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Bike, Check, ClipboardList, History, Inbox, X } from 'lucide-react';
import { riderRespondAction } from '@/app/actions/rider';
import { OrderStatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Notice, Stat } from '@/components/ui/primitives';
import { formatPaise } from '@/lib/utils';
import type { RiderDeliveryView } from './rider-data';

export function RiderDashboard({
  name,
  vendorName,
  current,
  offer,
  offersCount,
  activeCount,
  completedToday,
}: {
  name: string;
  vendorName: string;
  current?: RiderDeliveryView;
  offer?: RiderDeliveryView;
  offersCount: number;
  activeCount: number;
  completedToday: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  function respond(accept: boolean) {
    if (!offer) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await riderRespondAction(offer.assignmentId, accept);
      setFeedback(result.ok
        ? { tone: 'success', text: accept ? 'Offer accepted — open Deliveries to start your pickup steps.' : 'Offer declined. The vendor can reassign it.' }
        : { tone: 'error', text: result.error });
      router.refresh();
    });
  }

  return (
    <div className="space-y-7">
      <div>
        <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Rider dashboard</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Ready when you are, {name.split(' ')[0]}.</h1>
        <p className="mt-2 text-sm text-muted">Your deliveries are scoped to {vendorName}. No shared fleet, no other vendors.</p>
      </div>

      {feedback ? <div role="status"><Notice tone={feedback.tone}>{feedback.text}</Notice></div> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pending offers" value={offersCount} detail="Need your answer" />
        <Stat label="Active deliveries" value={activeCount} detail="Accepted and in progress" />
        <Stat label="Completed today" value={completedToday} detail="Verified handoffs" />
        <Stat label="Weekly earnings" value="—" detail="Sample data — no payments processed by QueueLess" />
      </div>

      <section aria-labelledby="rider-current-heading" className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-tomato">Right now</p>
            <h2 id="rider-current-heading" className="mt-1 font-display text-2xl font-semibold">Current delivery</h2>
          </div>
          <Bike size={22} className="text-tomato" aria-hidden="true" />
        </div>
        {current ? (
          <div className="mt-5 rounded-2xl border border-line/80 bg-warm/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-display text-xl font-semibold">#{current.code} · {current.vendorName}</p>
                <p className="mt-1 text-[12px] text-ink-soft">{current.locationName} · {current.handoffLabel}</p>
                <p className="mt-1 text-[11px] text-muted">Window {current.etaWindow}</p>
              </div>
              <OrderStatusBadge status={current.orderStatus} />
            </div>
            <Button asChild size="lg" className="mt-5 w-full sm:w-auto">
              <Link href={`/rider/deliveries/${current.orderId}`}>Open delivery <ArrowRight size={16} /></Link>
            </Button>
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-line px-4 py-8 text-center">
            <Inbox size={22} className="mx-auto text-muted" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold">No delivery in progress</p>
            <p className="mt-1 text-[12px] text-muted">New offers from {vendorName} will appear on the Deliveries page.</p>
          </div>
        )}
      </section>

      {offer ? (
        <section aria-labelledby="rider-dashboard-offer-heading" className="rounded-[24px] border border-tomato/25 bg-[#fff9f6] p-5 sm:p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-tomato">New offer</p>
          <h2 id="rider-dashboard-offer-heading" className="mt-1 font-display text-2xl font-semibold">#{offer.code} · {offer.vendorName}</h2>
          <p className="mt-2 text-[13px] text-ink-soft">
            {offer.items.map((item) => `${item.quantity}× ${item.name}`).join(', ') || 'Order details pending'}
          </p>
          <p className="mt-1 text-[12px] text-muted">{offer.locationName} · {formatPaise(offer.totalPaise)} · Window {offer.etaWindow}</p>
          <p className="mt-2 text-[11px] text-muted">Customer contact is revealed only after you accept.</p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row" data-testid={`rider-offer-${offer.code}`}>
            <Button size="lg" data-testid="rider-accept" disabled={pending} onClick={() => respond(true)} className="min-h-12 flex-1">
              <Check size={18} /> Accept
            </Button>
            <Button size="lg" variant="outline" data-testid="rider-decline" disabled={pending} onClick={() => respond(false)} className="min-h-12 flex-1">
              <X size={18} /> Decline
            </Button>
          </div>
          {offersCount > 1 ? <p className="mt-3 text-[11px] text-muted">+{offersCount - 1} more waiting on Deliveries.</p> : null}
        </section>
      ) : null}

      <section aria-labelledby="rider-quick-actions-heading">
        <h2 id="rider-quick-actions-heading" className="font-display text-xl font-semibold">Quick actions</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Button asChild size="lg" variant="dark" className="min-h-12 w-full">
            <Link href="/rider/deliveries"><Bike size={17} /> Deliveries</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="min-h-12 w-full">
            <Link href="/rider/history"><History size={17} /> History</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="min-h-12 w-full">
            <Link href="/rider/profile"><ClipboardList size={17} /> My profile</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
