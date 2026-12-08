'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Bike, Check, CircleAlert, Clock3, Headphones, MapPin, Phone,
  RefreshCw, ShieldCheck, Store, Wallet,
} from 'lucide-react';
import type { DeliveryAssignment, Order, Rider, Vendor, CampusLocation } from '@/lib/types';
import { CUSTOMER_FACING_STATUSES, STATUS_LABELS, isTerminal } from '@/lib/state-machine';
import { cancelOrderAction, getOrderSnapshotAction, openDisputeAction } from '@/app/actions/student';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { OrderStatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Field, Notice, Textarea } from '@/components/ui/primitives';
import { formatDateTime, formatTime } from '@/lib/utils';
import { formatEtaWindow } from '@/lib/eta';
import { cn } from '@/lib/utils';

export function OrderTracker({
  initialOrder, vendor, location, assignment, rider, mode, isOwner, isNew,
}: {
  initialOrder: Order;
  vendor: Vendor;
  location: CampusLocation;
  assignment?: DeliveryAssignment;
  rider?: Rider;
  mode: 'demo' | 'production';
  isOwner: boolean;
  isNew?: boolean;
}) {
  const [order, setOrder] = useState(initialOrder);
  const [syncState, setSyncState] = useState<'live' | 'refreshing' | 'offline'>(mode === 'demo' ? 'live' : 'offline');
  const [pending, startTransition] = useTransition();
  const [supportOpen, setSupportOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setSyncState('refreshing');
    const result = await getOrderSnapshotAction(initialOrder.id);
    if (result.ok) { setOrder(result.data); setSyncState('live'); }
    else setSyncState('offline');
  }, [initialOrder.id]);

  useEffect(() => {
    if (mode === 'demo') {
      const timer = window.setInterval(refresh, 5000);
      return () => window.clearInterval(timer);
    }
    let channel: ReturnType<ReturnType<typeof getSupabaseBrowserClient>['channel']> | null = null;
    try {
      const supabase = getSupabaseBrowserClient();
      channel = supabase
        .channel(`order:${initialOrder.id}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${initialOrder.id}` }, refresh)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_status_events', filter: `order_id=eq.${initialOrder.id}` }, refresh)
        .subscribe((status: string) => setSyncState(status === 'SUBSCRIBED' ? 'live' : 'offline'));
    } catch {
      // Browser realtime is optional; the tracker stays in its offline state.
    }
    return () => { if (channel) void channel.unsubscribe(); };
  }, [mode, refresh, initialOrder.id]);

  const eventFor = (status: string) => order.events.find((event) => event.to === status);
  const currentIndex = CUSTOMER_FACING_STATUSES.indexOf(order.status);
  const handoff = location.handoffPoints.find((point) => point.id === order.handoffPointId);
  const showOtp = isOwner && ['PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(order.status);

  function submitSupport() {
    startTransition(async () => {
      const result = await openDisputeAction(order.id, reason);
      if (result.ok) { setFeedback('Support request recorded. The operations team can inspect this order.'); setReason(''); setSupportOpen(false); }
      else setFeedback(result.error);
    });
  }

  function cancel() {
    startTransition(async () => {
      const result = await cancelOrderAction(order.id, 'Cancelled by customer');
      if (result.ok) { setFeedback('Order cancelled.'); void refresh(); }
      else setFeedback(result.error);
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.35fr_0.75fr]">
      <div className="space-y-5">
        {isNew ? (
          <Notice tone="success" className="flex items-center justify-between">
            <span><strong>Order placed.</strong> The backend confirmed and stored your order. Delivery code and milestones appear below.</span>
            <Link href="/orders" className="shrink-0 font-bold underline">All orders</Link>
          </Notice>
        ) : null}
        {feedback ? <Notice>{feedback}</Notice> : null}

        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Order #{order.code}</p>
              <h1 className="mt-1 font-display text-2xl font-semibold sm:text-3xl">{vendor.name}</h1>
              <p className="mt-1 text-xs text-muted">Placed {formatDateTime(order.createdAt)}</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <OrderStatusBadge status={order.status} />
              <button type="button" onClick={refresh} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-tomato">
                <RefreshCw size={12} className={syncState === 'refreshing' ? 'animate-spin' : ''} />
                {syncState === 'offline' ? 'Updates unavailable · refresh' : syncState === 'refreshing' ? 'Checking for updates…' : mode === 'demo' ? 'Auto-refreshing' : 'Live updates'}
              </button>
            </div>
          </div>

          <div className="mt-7 rounded-2xl bg-warm/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Estimated arrival window</p>
                <p className="mt-1 font-display text-xl font-semibold">{formatEtaWindow(order.eta)}</p>
              </div>
              <span className="rounded-full bg-surface px-3 py-1.5 text-[11px] font-bold text-ink-soft">Not guaranteed</span>
            </div>
            <p className="mt-3 text-[11px] text-muted">Updated {formatTime(order.eta.updatedAt)} · {order.eta.basis.join(' · ')}</p>
          </div>

          <ol className="mt-7">
            {CUSTOMER_FACING_STATUSES.map((status, index) => {
              const event = eventFor(status);
              const done = Boolean(event);
              const current = order.status === status;
              const failed = ['REJECTED', 'CANCELLED', 'DELIVERY_FAILED'].includes(order.status) && index === currentIndex;
              return (
                <li key={status} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <span className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white transition-colors',
                      done ? 'bg-sage-deep' : current ? 'bg-tomato' : 'bg-line',
                    )}>
                      {done ? <Check size={13} /> : failed ? <CircleAlert size={13} /> : <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </span>
                    {index < CUSTOMER_FACING_STATUSES.length - 1 ? <span className={cn('h-9 w-0.5', done ? 'bg-sage-deep/50' : 'bg-line')} /> : null}
                  </div>
                  <div className="flex flex-1 items-start justify-between gap-4 pb-8 pt-0.5">
                    <div>
                      <p className={cn('text-[13px] font-semibold', done || current ? 'text-ink' : 'text-muted')}>{STATUS_LABELS[status]}</p>
                      {event?.note ? <p className="mt-1 text-[11px] italic text-muted">{event.note}</p> : null}
                    </div>
                    <p className="shrink-0 text-[11px] text-muted">{event ? formatTime(event.at) : '—'}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          {['REJECTED', 'CANCELLED', 'DELIVERY_FAILED'].includes(order.status) ? (
            <Notice tone="error">{STATUS_LABELS[order.status]}{order.cancellationReason ? ` — ${order.cancellationReason}` : ''}</Notice>
          ) : null}
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold">Items in this order</h2>
          <div className="mt-4 space-y-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-4 border-b border-line/70 pb-3 last:border-0">
                <div>
                  <p className="text-sm font-bold">{item.quantity} × {item.name}</p>
                  {item.options.length ? <p className="mt-1 text-[11px] text-muted">{item.options.map((option) => option.optionLabel).join(', ')}</p> : null}
                  {item.instructions ? <p className="mt-1 text-[11px] italic text-muted">“{item.instructions}”</p> : null}
                </div>
                <p className="shrink-0 text-sm font-bold tabular-nums">₹{(item.lineTotalPaise / 100).toFixed(0)}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <aside className="space-y-5">
        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Handoff</h2>
          <div className="mt-4 space-y-4 text-[13px]">
            <div className="flex gap-3"><MapPin size={17} className="mt-0.5 shrink-0 text-tomato" /><div><p className="font-bold">{location.name}</p><p className="text-[12px] text-muted">{handoff?.label ?? 'Approved handoff point'}</p><p className="mt-1 text-[11px] leading-relaxed text-muted">{handoff?.instructions}</p></div></div>
            {order.deliveryInstructions ? <div className="flex gap-3"><Clock3 size={17} className="shrink-0 text-tomato" /><p className="text-muted">{order.deliveryInstructions}</p></div> : null}
          </div>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Delivery partner</h2>
          {rider && assignment && ['ACCEPTED', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(assignment.status) ? (
            <div className="mt-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">{rider.name[0]}</div>
                <div><p className="text-sm font-bold">{rider.name}</p><p className="text-[11px] text-muted">{vendor.name} delivery partner</p></div>
                <Bike size={17} className="ml-auto text-tomato" />
              </div>
              <div className="mt-4 rounded-xl bg-warm/60 p-3 text-[11px] leading-relaxed text-ink-soft">
                <Phone size={13} className="mb-1 inline" /> Consent-based contact: {rider.phone ?? 'Not provided'}
                <p className="mt-1 text-muted">Sample contact details are masked and not dialable in demonstration mode.</p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-[13px] text-muted">A rider will appear here after the vendor assigns and the rider accepts this delivery.</p>
          )}
        </section>

        {showOtp ? (
          <section className="rounded-[24px] border border-tomato/30 bg-[#fff7f3] p-5">
            <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-tomato" /><h2 className="text-sm font-bold uppercase tracking-wider">Delivery code</h2></div>
            <p className="mt-3 font-display text-4xl font-semibold tracking-[0.28em] text-ink" data-testid="delivery-otp">{order.otp.code}</p>
            <p className="mt-3 text-[11px] leading-relaxed text-ink-soft">Share this code only with your assigned rider at the handoff point. It is never shown to riders or other customers.</p>
          </section>
        ) : null}

        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Payment</h2>
          <div className="mt-3 flex items-center gap-2"><Wallet size={16} className="text-tomato" /><p className="text-sm font-bold">{order.paymentMethod === 'cash' ? 'Cash at handoff' : 'UPI to vendor'}</p></div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">{order.payment.note}</p>
          <p className="mt-3 inline-flex rounded-full bg-warm px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-soft">{order.payment.status.replaceAll('_', ' ')}</p>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Need help?</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setSupportOpen(true)}><Headphones size={14} /> Report a problem</Button>
            {isOwner && !isTerminal(order.status) && ['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status) ? (
              <Button size="sm" variant="danger" disabled={pending} onClick={cancel}><Store size={14} /> Cancel order</Button>
            ) : null}
          </div>
          <p className="mt-3 text-[11px] text-muted">Last update {formatDateTime(order.updatedAt)}</p>
        </section>
      </aside>

      <Modal open={supportOpen} onOpenChange={setSupportOpen} title="Report a problem" description="An operations record will be created for this order.">
        <Field label="What went wrong?">
          <Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Describe the issue with this delivery" minLength={5} />
        </Field>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setSupportOpen(false)}>Back</Button>
          <Button disabled={pending || reason.trim().length < 5} onClick={submitSupport}>{pending ? 'Sending…' : 'Submit report'}</Button>
        </div>
      </Modal>
    </div>
  );
}
