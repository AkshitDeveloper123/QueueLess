'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CircleCheck, Clock3, MapPin, UserRound, Wallet } from 'lucide-react';
import type { CampusLocation, DeliveryAssignment, Order, Rider, UserProfile, Vendor } from '@/lib/types';
import { assignRiderAction, vendorUpdateOrderAction, verifyPaymentAction } from '@/app/actions/vendor';
import { OrderStatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Field, Notice, Select } from '@/components/ui/primitives';
import { formatDateTime, formatPaise, formatTime } from '@/lib/utils';

export function VendorOrderDetail({
  order, vendor, location, student, assignment, rider, riders, canManageFinances,
}: {
  order: Order;
  vendor: Vendor;
  location: CampusLocation;
  student?: UserProfile;
  assignment?: DeliveryAssignment;
  rider?: Rider;
  riders: Rider[];
  canManageFinances: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [riderId, setRiderId] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  function run(action: () => Promise<{ ok: boolean; error?: string }>, message: string) {
    setFeedback(null);
    startTransition(async () => {
      const result = await action();
      setFeedback(result.ok ? message : result.error ?? 'Action failed.');
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
      <div className="space-y-5">
        {feedback ? <Notice>{feedback}</Notice> : null}
        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><p className="text-[11px] font-bold uppercase tracking-wider text-muted">Order #{order.code}</p><h1 className="mt-1 font-display text-3xl font-semibold">{vendor.name}</h1><p className="mt-1 text-xs text-muted">Placed {formatDateTime(order.createdAt)}</p></div>
            <OrderStatusBadge status={order.status} />
          </div>
          <div className="mt-6 space-y-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-4 rounded-2xl bg-warm/40 p-3.5">
                <div><p className="text-sm font-bold">{item.quantity} × {item.name}</p>{item.options.length ? <p className="mt-1 text-[11px] text-muted">{item.options.map((option) => option.optionLabel).join(', ')}</p> : null}{item.instructions ? <p className="mt-1 text-[11px] italic text-muted">“{item.instructions}”</p> : null}</div>
                <p className="text-sm font-bold tabular-nums">{formatPaise(item.lineTotalPaise)}</p>
              </div>
            ))}
          </div>
          <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{formatPaise(order.pricing.subtotalPaise)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Delivery</dt><dd className="tabular-nums">{formatPaise(order.pricing.deliveryFeePaise)}</dd></div>
            <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd className="tabular-nums">{formatPaise(order.pricing.totalPaise)}</dd></div>
          </dl>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold">Event history</h2>
          <p className="mt-1 text-[12px] text-muted">Append-only. Each transition records its actor and timestamp.</p>
          <ol className="mt-5 space-y-4">
            {[...order.events].reverse().map((event) => (
              <li key={event.id} className="flex gap-3">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-tomato" />
                <div className="flex-1"><p className="text-[13px] font-bold">{event.to.replaceAll('_', ' ')}</p><p className="text-[11px] text-muted">{event.actorLabel} · {formatDateTime(event.at)}{event.note ? ` · ${event.note}` : ''}</p></div>
                <span className="text-[11px] text-muted">{formatTime(event.at)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <aside className="space-y-5">
        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Handoff</h2>
          <div className="mt-4 space-y-3 text-[13px]">
            <p className="flex gap-2"><MapPin size={16} className="shrink-0 text-tomato" />{location.name} · {location.handoffPoints.find((point) => point.id === order.handoffPointId)?.label}</p>
            {order.deliveryInstructions ? <p className="flex gap-2"><Clock3 size={16} className="shrink-0 text-tomato" />{order.deliveryInstructions}</p> : null}
            <p className="flex gap-2"><UserRound size={16} className="shrink-0 text-tomato" />{student?.name ?? 'Student'} · order contact consent {student?.contactConsent ? 'given' : 'not given'}</p>
          </div>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Delivery partner</h2>
          {rider ? <div className="mt-3"><p className="text-sm font-bold">{rider.name}</p><p className="text-[11px] text-muted">{assignment?.status.replaceAll('_', ' ') ?? 'Assigned'}</p></div> : <p className="mt-3 text-[13px] text-muted">No rider assigned yet.</p>}
          {['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status) ? (
            <div className="mt-4">
              <Field label={rider ? 'Reassign rider' : 'Assign rider'}>
                <Select value={riderId} onChange={(event) => setRiderId(event.target.value)}>
                  <option value="">Choose a rider…</option>
                  {riders.filter((entry) => entry.active && entry.approvalStatus === 'APPROVED').map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
                </Select>
              </Field>
              <Button size="sm" className="mt-3" disabled={pending || !riderId} onClick={() => run(() => assignRiderAction(order.id, riderId), 'Assignment offered.')}>Send offer</Button>
            </div>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            {order.status === 'PLACED' ? <Button size="sm" disabled={pending} onClick={() => run(() => vendorUpdateOrderAction(order.id, 'ACCEPTED'), 'Order accepted.')}>Accept</Button> : null}
            {order.status === 'ACCEPTED' ? <Button size="sm" disabled={pending} onClick={() => run(() => vendorUpdateOrderAction(order.id, 'PREPARING'), 'Preparation started.')}>Start preparing</Button> : null}
            {order.status === 'PREPARING' ? <Button size="sm" disabled={pending} onClick={() => run(() => vendorUpdateOrderAction(order.id, 'READY_FOR_PICKUP'), 'Marked ready.')}>Mark ready</Button> : null}
          </div>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Payment record</h2>
          <div className="mt-3"><p className="flex items-center gap-2 text-sm font-bold"><Wallet size={16} className="text-tomato" />{order.paymentMethod === 'cash' ? 'Cash at handoff' : 'UPI to vendor'}</p><p className="mt-2 inline-flex rounded-full bg-warm px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">{order.payment.status.replaceAll('_', ' ')}</p><p className="mt-3 text-[11px] leading-relaxed text-muted">{order.payment.note}</p></div>
          {canManageFinances && order.payment.status === 'PENDING_VERIFICATION' && ['DELIVERED', 'ARRIVED'].includes(order.status) ? (
            <Button size="sm" className="mt-4" disabled={pending} onClick={() => run(() => verifyPaymentAction(order.id), 'Payment verified and recorded.')}><CircleCheck size={14} /> Verify receipt</Button>
          ) : null}
        </section>
        <Link href="/vendor/orders" className="inline-flex text-xs font-bold text-tomato hover:underline">← Back to order queue</Link>
      </aside>
    </div>
  );
}
