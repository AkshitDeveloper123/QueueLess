'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CircleAlert } from 'lucide-react';
import type { Order } from '@/lib/types';
import { vendorUpdateOrderAction } from '@/app/actions/vendor';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/primitives';
import { formatTime } from '@/lib/utils';

const columns = [
  { key: 'incoming', label: 'Incoming', statuses: ['PLACED'] },
  { key: 'preparing', label: 'Preparing', statuses: ['ACCEPTED', 'PREPARING'] },
  { key: 'ready', label: 'Ready', statuses: ['READY_FOR_PICKUP'] },
  { key: 'dispatched', label: 'Dispatched', statuses: ['PICKED_UP', 'ON_THE_WAY', 'ARRIVED'] },
] as const;

export function KitchenBoard({ orders }: { orders: Order[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const move = (order: Order, status: 'ACCEPTED' | 'PREPARING' | 'READY_FOR_PICKUP') => startTransition(async () => {
    const result = await vendorUpdateOrderAction(order.id, status);
    setFeedback(result.ok ? `Order #${order.code} moved forward.` : result.error);
    router.refresh();
  });

  return (
    <div>
      {feedback ? <Notice className="mb-5">{feedback}</Notice> : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {columns.map((column) => {
          const columnOrders = orders.filter((order) => (column.statuses as readonly string[]).includes(order.status));
          return (
            <section key={column.key} className="rounded-[22px] border border-line bg-[#efede6] p-3">
              <div className="flex items-center justify-between px-1 pb-3">
                <h2 className="text-[11px] font-black uppercase tracking-[0.14em] text-ink-soft">{column.label}</h2>
                <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold tabular-nums">{columnOrders.length}</span>
              </div>
              <div className="space-y-2.5">
                {columnOrders.map((order) => {
                  const started = order.events.find((event) => event.to === 'ACCEPTED')?.at ?? order.createdAt;
                  const overdue = ['ACCEPTED', 'PREPARING'].includes(order.status) && Date.now() - new Date(started).getTime() > order.prepMinutes * 60000;
                  return (
                    <article key={order.id} className="rounded-2xl border border-line bg-surface p-3 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/vendor/orders/${order.id}`} className="text-sm font-bold hover:text-tomato">#{order.code}</Link>
                        <span className="text-[10px] text-muted">{formatTime(order.createdAt)}</span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[12px] text-ink-soft">{order.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}</p>
                      {overdue ? <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-1 text-[10px] font-bold text-red-700"><CircleAlert size={11} /> Past prep time</p> : null}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {order.status === 'PLACED' ? <Button size="sm" disabled={pending} onClick={() => move(order, 'ACCEPTED')}>Accept</Button> : null}
                        {order.status === 'ACCEPTED' ? <Button size="sm" disabled={pending} onClick={() => move(order, 'PREPARING')}>Start</Button> : null}
                        {order.status === 'PREPARING' ? <Button size="sm" disabled={pending} onClick={() => move(order, 'READY_FOR_PICKUP')}>Ready</Button> : null}
                        {order.status === 'READY_FOR_PICKUP' ? <Link href={`/vendor/orders/${order.id}`} className="inline-flex h-9 items-center rounded-full border border-line px-3 text-[12px] font-bold hover:border-ink/25">Assign rider</Link> : null}
                        {['PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(order.status) ? <Link href={`/vendor/orders/${order.id}`} className="text-[11px] font-bold text-tomato hover:underline">Track delivery →</Link> : null}
                      </div>
                    </article>
                  );
                })}
                {!columnOrders.length ? <p className="rounded-2xl border border-dashed border-line p-5 text-center text-[11px] text-muted">Nothing here</p> : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
