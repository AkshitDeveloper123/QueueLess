'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Bike, Check, CircleAlert, ClipboardList, LockKeyhole,
  MapPin, PackageCheck, RefreshCw, ShieldCheck, Store, UserRound, Wallet,
} from 'lucide-react';
import {
  riderCompleteAction, riderDeliveryFailedAction, riderPickupAction,
  riderProgressAction, riderRespondAction,
} from '@/app/actions/rider';
import { OrderStatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Field, Input, Notice, Textarea } from '@/components/ui/primitives';
import { formatDateTime, formatPaise } from '@/lib/utils';
import { cn } from '@/lib/utils';
import type { RiderDeliveryView, RiderMode } from './rider-data';

type Feedback = { tone: 'success' | 'error'; text: string };

export function DeliveryDetail({
  delivery,
  mode,
  autoRefresh,
}: {
  delivery: RiderDeliveryView;
  mode: RiderMode;
  autoRefresh: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [otp, setOtp] = useState('');
  const [failureOpen, setFailureOpen] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => router.refresh(), 8000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, router]);

  function finish(result: { ok: boolean; error?: string }, message: string, onSuccess?: () => void) {
    setFeedback(result.ok ? { tone: 'success', text: message } : { tone: 'error', text: result.error ?? 'Action failed.' });
    if (result.ok) onSuccess?.();
    router.refresh();
  }

  function respond(accept: boolean) {
    setFeedback(null);
    startTransition(async () => {
      const result = await riderRespondAction(delivery.assignmentId, accept);
      finish(
        result,
        accept ? 'Offer accepted. Pickup details and customer contact are now available.' : 'Offer declined. The vendor has been notified.',
      );
    });
  }

  function progress(status: 'ON_THE_WAY' | 'ARRIVED') {
    setFeedback(null);
    startTransition(async () => {
      const result = await riderProgressAction(delivery.orderId, status);
      finish(result, status === 'ON_THE_WAY' ? 'Marked on the way.' : 'Arrival recorded. Ask the customer for their 6-digit code.');
    });
  }

  function pickup() {
    setFeedback(null);
    startTransition(async () => {
      const result = await riderPickupAction(delivery.orderId);
      finish(result, 'Pickup confirmed.');
    });
  }

  function complete() {
    if (!/^\d{6}$/.test(otp)) {
      setFeedback({ tone: 'error', text: 'Enter the 6-digit code the customer reads out at handoff.' });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const result = await riderCompleteAction({ orderId: delivery.orderId, otp });
      finish(result, 'Delivery complete. Handoff verified with the customer code.', () => setOtp(''));
    });
  }

  function reportFailure() {
    setFeedback(null);
    startTransition(async () => {
      const result = await riderDeliveryFailedAction(delivery.orderId, reason.trim());
      if (result.ok) { setFailureOpen(false); setReason(''); }
      finish(result, 'Failure reported and support notified.');
    });
  }

  const terminal = ['completed', 'failed', 'declined', 'cancelled'].includes(delivery.outcome);
  const pickupReady = delivery.orderStatus === 'READY_FOR_PICKUP';
  const canReportFailure = ['PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(delivery.orderStatus);
  const firstPendingIndex = delivery.timeline.findIndex((step) => !step.at);

  function actionPanel() {
    if (delivery.outcome === 'offer') {
      return (
        <div className="space-y-3">
          <p className="text-[12px] leading-relaxed text-muted">You have not accepted this offer yet. Customer contact details stay hidden until you accept.</p>
          <Button data-testid="rider-accept" size="lg" disabled={pending} onClick={() => respond(true)} className="w-full">
            <Check size={18} /> Accept offer
          </Button>
          <Button data-testid="rider-decline" size="lg" variant="outline" disabled={pending} onClick={() => respond(false)} className="w-full">
            Decline offer
          </Button>
        </div>
      );
    }

    if (terminal) {
      const message = delivery.outcome === 'completed' ? 'Handoff complete. This delivery is closed.'
        : delivery.outcome === 'failed' ? 'This delivery was reported as failed and sent to support.'
          : delivery.outcome === 'declined' ? 'This offer was declined. It is closed for you.'
            : 'This order was closed before handoff.';
      return <Notice tone={delivery.outcome === 'failed' ? 'warn' : 'info'}>{message}</Notice>;
    }

    if (['ACCEPTED', 'READY_FOR_PICKUP'].includes(delivery.orderStatus)) {
      return (
        <div className="space-y-3">
          <p className="text-[12px] leading-relaxed text-muted">
            {pickupReady
              ? `The order is ready. Collect it from ${delivery.pickupPoint}.`
              : `Pickup unlocks when ${delivery.vendorName} marks the order ready. You can collect it from ${delivery.pickupPoint}.`}
          </p>
          <Button
            data-testid="rider-pickup"
            size="lg"
            disabled={pending || !pickupReady}
            onClick={pickup}
            className="w-full"
          >
            <PackageCheck size={18} /> Confirm pickup
          </Button>
          {!pickupReady ? <p className="text-[11px] text-muted">Waiting for the vendor to mark it ready…</p> : null}
        </div>
      );
    }

    if (delivery.orderStatus === 'PICKED_UP') {
      return (
        <Button data-testid="rider-on-the-way" size="lg" disabled={pending} onClick={() => progress('ON_THE_WAY')} className="w-full">
          <Bike size={18} /> Start delivery
        </Button>
      );
    }

    if (delivery.orderStatus === 'ON_THE_WAY') {
      return (
        <Button data-testid="rider-arrived" size="lg" disabled={pending} onClick={() => progress('ARRIVED')} className="w-full">
          <MapPin size={18} /> Mark arrived at handoff
        </Button>
      );
    }

    if (delivery.orderStatus === 'ARRIVED') {
      return (
        <form
          onSubmit={(event) => { event.preventDefault(); complete(); }}
          className="space-y-3"
        >
          <Field
            label="Customer's 6-digit code"
            hint="Ask the customer to read out their code. It is never shown in the rider console."
          >
            <Input
              data-testid="rider-otp-input"
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="••••••"
              aria-label="Six digit delivery code from the customer"
              className="h-14 text-center text-2xl font-bold tracking-[0.35em]"
            />
          </Field>
          <Button data-testid="rider-complete" type="submit" size="lg" disabled={pending} className="w-full">
            <ShieldCheck size={18} /> Complete delivery
          </Button>
        </form>
      );
    }

    return <Notice tone="warn">This order is not in a rider-actionable state.</Notice>;
  }

  return (
    <div className="space-y-6">
      <Link href="/rider/deliveries" className="inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-ink-soft hover:text-tomato">
        <ArrowLeft size={16} /> All deliveries
      </Link>

      {feedback ? <div role="status"><Notice tone={feedback.tone}>{feedback.text}</Notice></div> : null}

      <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-tomato">Delivery #{delivery.code}</p>
            <h1 className="mt-1 font-display text-2xl font-semibold sm:text-3xl">{delivery.vendorName}</h1>
            <p className="mt-1 text-[12px] text-muted">Assigned {formatDateTime(delivery.createdAt)} · Vendor-owned rider only</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <OrderStatusBadge status={delivery.orderStatus} />
            {autoRefresh ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                <RefreshCw size={12} className="animate-soft-pulse" /> Refreshing every 8s
              </span>
            ) : null}
          </div>
        </div>
        <div className="mt-5 rounded-2xl bg-warm/50 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Estimated handoff window</p>
          <p className="mt-1 font-display text-xl font-semibold">{delivery.etaWindow}</p>
          <p className="mt-2 text-[11px] text-muted">{delivery.etaBasis.join(' · ')}</p>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.75fr]">
        <div className="space-y-5">
          <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <h2 className="font-display text-xl font-semibold">Delivery progress</h2>
            <p className="mt-1 text-[12px] text-muted">QueueLess does not use GPS tracking. You confirm each milestone manually.</p>
            <ol className="mt-6">
              {delivery.timeline.map((step, index) => {
                const done = Boolean(step.at);
                const current = !done && index === firstPendingIndex;
                const failed = step.kind === 'failure' || step.kind === 'decline';
                return (
                  <li key={`${step.label}-${index}`} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <span className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors',
                        failed ? 'bg-red-50 text-red-700' : done ? 'bg-sage-deep text-white' : current ? 'bg-tomato text-white' : 'bg-line text-white',
                      )}>
                        {failed ? <CircleAlert size={15} /> : done ? <Check size={15} /> : <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      {index < delivery.timeline.length - 1 ? <span className={cn('h-8 w-0.5', done ? 'bg-sage-deep/40' : 'bg-line')} /> : null}
                    </div>
                    <div className="flex flex-1 items-start justify-between gap-3 pb-6 pt-1">
                      <div>
                        <p className={cn('text-[13px] font-semibold', done || current || failed ? 'text-ink' : 'text-muted')}>{step.label}</p>
                        {step.note ? <p className="mt-1 text-[11px] italic text-muted">{step.note}</p> : null}
                      </div>
                      <p className="shrink-0 text-[11px] tabular-nums text-muted">{step.at ? formatDateTime(step.at) : '—'}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <h2 className="font-display text-xl font-semibold">Order contents</h2>
            <div className="mt-4 space-y-3">
              {delivery.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-4 border-b border-line/70 pb-3 last:border-0">
                  <div>
                    <p className="text-[13px] font-bold">{item.quantity} × {item.name}</p>
                    {item.optionLabels.length ? <p className="mt-1 text-[11px] text-muted">{item.optionLabels.join(', ')}</p> : null}
                    {item.instructions ? <p className="mt-1 text-[11px] italic text-muted">“{item.instructions}”</p> : null}
                  </div>
                  <p className="shrink-0 text-[13px] font-bold tabular-nums">{formatPaise(item.lineTotalPaise)}</p>
                </div>
              ))}
              {!delivery.items.length ? <p className="text-sm text-muted">No item snapshots recorded.</p> : null}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm font-bold">
              <span>Order total</span><span className="tabular-nums">{formatPaise(delivery.totalPaise)}</span>
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-[24px] border border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted"><Store size={15} className="text-tomato" /> Pickup</h2>
            <p className="mt-3 text-sm font-bold">{delivery.vendorName}</p>
            <p className="mt-1 text-[12px] text-muted">{delivery.pickupPoint}</p>
          </section>

          <section className="rounded-[24px] border border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted"><MapPin size={15} className="text-tomato" /> Destination</h2>
            <p className="mt-3 text-sm font-bold">{delivery.locationName}</p>
            <p className="mt-1 text-[12px] font-semibold text-ink-soft">{delivery.handoffLabel}</p>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">{delivery.handoffInstructions}</p>
            {delivery.deliveryInstructions ? (
              <p className="mt-3 rounded-xl bg-warm/50 p-3 text-[11px] leading-relaxed text-ink-soft"><strong>Customer note:</strong> {delivery.deliveryInstructions}</p>
            ) : null}
          </section>

          <section className="rounded-[24px] border border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted"><UserRound size={15} className="text-tomato" /> Customer</h2>
            {delivery.contactUnlocked ? (
              <div className="mt-3 space-y-2 text-[13px]">
                <p className="font-bold">{delivery.customerName ?? 'Customer'}</p>
                <p className="text-muted">Contact: {delivery.customerPhone ?? 'Not provided'}</p>
                <p className="text-[11px] leading-relaxed text-muted">
                  {mode === 'demo'
                    ? 'Sample contact details are masked and not dialable in demonstration mode.'
                    : 'Contact details are shown for handoff only. QueueLess does not provide calling inside the console.'}
                </p>
              </div>
            ) : (
              <p className="mt-3 flex items-start gap-2 text-[12px] leading-relaxed text-muted">
                <LockKeyhole size={14} className="mt-0.5 shrink-0" /> Customer contact is hidden until you accept the assignment.
              </p>
            )}
          </section>

          <section className="rounded-[24px] border border-tomato/25 bg-surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted"><ClipboardList size={15} className="text-tomato" /> Your actions</h2>
            <div className="mt-4">{actionPanel()}</div>
            {canReportFailure ? (
              <Button size="md" variant="ghost" className="mt-3 w-full" disabled={pending} onClick={() => { setReason(''); setFailureOpen(true); }}>
                <CircleAlert size={15} /> Report a problem
              </Button>
            ) : null}
          </section>

          <section className="rounded-[24px] border border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted"><Wallet size={15} className="text-tomato" /> Payment note</h2>
            <p className="mt-3 text-[13px] font-bold">{delivery.paymentMethod === 'cash' ? 'Cash at handoff' : 'UPI to vendor'}</p>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">{delivery.paymentNote}</p>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">QueueLess does not collect, process, or confirm payments.</p>
          </section>
        </aside>
      </div>

      <Modal
        open={failureOpen}
        onOpenChange={(open) => { if (!open) setFailureOpen(false); }}
        title={`Report a problem · #${delivery.code}`}
        description="Support and the vendor are notified. This cannot be undone."
      >
        <Field label="What happened?">
          <Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Customer did not arrive at the handoff point" minLength={5} />
        </Field>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setFailureOpen(false)}>Back</Button>
          <Button variant="danger" disabled={pending || reason.trim().length < 5} onClick={reportFailure}>Submit report</Button>
        </div>
      </Modal>
    </div>
  );
}
