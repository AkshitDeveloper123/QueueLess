'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CircleAlert, Clock3, PackageCheck, UserPlus, XCircle } from 'lucide-react';
import type { Order, Rider } from '@/lib/types';
import { assignRiderAction, vendorRejectOrderAction, vendorUpdateOrderAction } from '@/app/actions/vendor';
import { OrderStatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Field, Notice, Select, Textarea } from '@/components/ui/primitives';
import { formatDateTime, formatPaise } from '@/lib/utils';
import { cn } from '@/lib/utils';

const filters = [
  { key: 'all', label: 'All' },
  { key: 'incoming', label: 'Incoming' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready' },
  { key: 'out', label: 'Out for delivery' },
  { key: 'done', label: 'Closed' },
] as const;

export function OrderQueue({ orders, riders }: { orders: Order[]; riders: Rider[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof filters)[number]['key']>('all');
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [rejectOrder, setRejectOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [assignOrder, setAssignOrder] = useState<Order | null>(null);
  const [riderId, setRiderId] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
      router.refresh();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [router]);

  const shown = orders.filter((order) => {
    if (filter === 'incoming') return order.status === 'PLACED';
    if (filter === 'preparing') return ['ACCEPTED', 'PREPARING'].includes(order.status);
    if (filter === 'ready') return order.status === 'READY_FOR_PICKUP';
    if (filter === 'out') return ['PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(order.status);
    if (filter === 'done') return ['DELIVERED', 'REJECTED', 'CANCELLED', 'DELIVERY_FAILED'].includes(order.status);
    return true;
  });

  function act(order: Order, action: () => Promise<{ ok: boolean; error?: string }>, message: string) {
    setFeedback(null);
    startTransition(async () => {
      const result = await action();
      setFeedback(result.ok ? message : result.error ?? 'Action failed.');
      router.refresh();
    });
  }

  function overdue(order: Order) {
    if (!['ACCEPTED', 'PREPARING'].includes(order.status)) return false;
    const started = order.events.find((event) => event.to === 'ACCEPTED')?.at ?? order.createdAt;
    return now - new Date(started).getTime() > order.prepMinutes * 60000;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {filters.map((entry) => (
            <button key={entry.key} type="button" onClick={() => setFilter(entry.key)} aria-pressed={filter === entry.key} className={cn('shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition-colors', filter === entry.key ? 'bg-ink text-white' : 'border border-line bg-surface text-ink-soft hover:border-ink/25')}>{entry.label}</button>
          ))}
        </div>
        <span className="flex items-center gap-1.5 text-[11px] text-muted"><span className="h-2 w-2 rounded-full bg-sage-deep animate-soft-pulse" /> Queue refreshes automatically</span>
      </div>
      {feedback ? <Notice className="mt-4">{feedback}</Notice> : null}

      <div className="mt-5 overflow-hidden rounded-[24px] border border-line bg-surface">
        <div className="divide-y divide-line/70">
          {shown.map((order) => (
            <article key={order.id} className="p-4 sm:p-5" data-testid={`vendor-order-${order.code}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/vendor/orders/${order.id}`} className="font-display text-lg font-semibold hover:text-tomato">#{order.code}</Link>
                    <OrderStatusBadge status={order.status} />
                    {overdue(order) ? <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-1 text-[10px] font-bold text-red-700"><CircleAlert size={11} /> Overdue</span> : null}
                  </div>
                  <p className="mt-1.5 text-[13px] text-ink-soft">{order.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}</p>
                  <p className="mt-1 flex items-center gap-2 text-[11px] text-muted"><Clock3 size={12} /> {formatDateTime(order.createdAt)} · {order.prepMinutes} min prep · {formatPaise(order.pricing.totalPaise)} · {order.paymentMethod === 'cash' ? 'Cash at handoff' : 'UPI to vendor'}</p>
                </div>
                <Link href={`/vendor/orders/${order.id}`} className="text-xs font-bold text-tomato hover:underline">Inspect →</Link>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line/70 pt-3.5">
                {order.status === 'PLACED' ? (
                  <>
                    <Button size="sm" disabled={pending} onClick={() => act(order, () => vendorUpdateOrderAction(order.id, 'ACCEPTED'), 'Order accepted.')}>Accept order</Button>
                    <Button size="sm" variant="danger" disabled={pending} onClick={() => { setRejectOrder(order); setRejectReason(''); }}><XCircle size={13} /> Reject</Button>
                  </>
                ) : null}
                {order.status === 'ACCEPTED' ? (
                  <Button size="sm" disabled={pending} onClick={() => act(order, () => vendorUpdateOrderAction(order.id, 'PREPARING'), 'Kitchen preparation started.')}>Start preparation</Button>
                ) : null}
                {order.status === 'PREPARING' ? (
                  <Button size="sm" disabled={pending} onClick={() => act(order, () => vendorUpdateOrderAction(order.id, 'READY_FOR_PICKUP'), 'Order marked ready for pickup.')}><PackageCheck size={14} /> Mark ready</Button>
                ) : null}
                {['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(order.status) ? (
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => { setAssignOrder(order); setRiderId(''); }}><UserPlus size={14} /> {order.assignmentId ? 'Reassign rider' : 'Assign rider'}</Button>
                ) : null}
                {['DELIVERED', 'REJECTED', 'CANCELLED', 'DELIVERY_FAILED'].includes(order.status) ? <span className="text-[11px] text-muted">No further actions available.</span> : null}
              </div>
            </article>
          ))}
          {!shown.length ? <p className="px-5 py-12 text-center text-sm text-muted">No orders in this view.</p> : null}
        </div>
      </div>

      <Modal open={Boolean(rejectOrder)} onOpenChange={(open) => !open && setRejectOrder(null)} title={`Reject order #${rejectOrder?.code ?? ''}`} description="The reason is recorded in the order timeline and shown to the customer.">
        <Field label="Reason"><Textarea value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} placeholder="e.g. Kitchen is at capacity this evening" /></Field>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRejectOrder(null)}>Keep order</Button>
          <Button variant="danger" disabled={pending || rejectReason.trim().length < 3} onClick={() => {
            if (!rejectOrder) return;
            const id = rejectOrder.id;
            setRejectOrder(null);
            act(rejectOrder, () => vendorRejectOrderAction(id, rejectReason), 'Order rejected with reason.');
          }}>Confirm rejection</Button>
        </div>
      </Modal>

      <Modal open={Boolean(assignOrder)} onOpenChange={(open) => !open && setAssignOrder(null)} title={`Assign rider to #${assignOrder?.code ?? ''}`} description="Only active, approved delivery partners employed by this vendor can be selected.">
        <Field label="Delivery partner" hint="The rider receives an offer and must accept it before customer contact details are disclosed.">
          <Select value={riderId} onChange={(event) => setRiderId(event.target.value)}>
            <option value="">Choose a rider…</option>
            {riders.filter((rider) => rider.active && rider.approvalStatus === 'APPROVED').map((rider) => <option key={rider.id} value={rider.id}>{rider.name} · {rider.available ? 'Available' : 'Busy'}</option>)}
          </Select>
        </Field>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setAssignOrder(null)}>Cancel</Button>
          <Button disabled={pending || !riderId} onClick={() => {
            if (!assignOrder || !riderId) return;
            const id = assignOrder.id;
            setAssignOrder(null);
            act(assignOrder, () => assignRiderAction(id, riderId), 'Rider offered the assignment.');
          }}>Send offer</Button>
        </div>
      </Modal>
    </div>
  );
}
