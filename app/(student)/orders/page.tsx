import Link from 'next/link';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { OrderStatusBadge } from '@/components/status-badge';
import { ReorderButton } from '@/components/student/reorder-button';
import { EmptyState, Notice } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';
import { formatDateTime, formatPaise } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Order history' };

export default async function OrdersPage() {
  const [state, viewer] = await Promise.all([getState(), getViewer()]);
  if (!viewer) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold">Your orders live here</h1>
        <p className="mt-3 text-sm text-muted">Sign in with the demonstration student role to see order history.</p>
        <Link href="/login" className="mt-6 inline-block rounded-full bg-ink px-6 py-3 text-sm font-bold text-white">Sign in</Link>
      </div>
    );
  }
  const orders = state.orders.filter((order) => order.studentId === viewer.user.id);

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-10 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Your history</p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Orders</h1>
      <p className="mt-3 text-sm text-muted">Every order, its milestones and a quick way to order again.</p>
      <div className="mt-8 space-y-3">
        {orders.map((order) => {
          const vendor = state.vendors.find((entry) => entry.id === order.vendorId)!;
          const location = state.locations.find((entry) => entry.id === order.locationId)!;
          return (
            <article key={order.id} className="rounded-[22px] border border-line bg-surface p-4 shadow-card sm:p-5" data-testid={`order-${order.code}`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warm text-ink-soft"><ShoppingBag size={17} /></div>
                  <div>
                    <p className="text-sm font-bold">{vendor.name} <span className="font-normal text-muted">· #{order.code}</span></p>
                    <p className="mt-1 text-[11px] text-muted">{formatDateTime(order.createdAt)} · {location.name} handoff</p>
                    <p className="mt-1 text-[12px] text-ink-soft">{order.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}</p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <OrderStatusBadge status={order.status} />
                  <p className="text-sm font-bold tabular-nums">{formatPaise(order.pricing.totalPaise)}</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3">
                <Link href={`/orders/${order.id}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-tomato hover:underline">Track & details <ArrowRight size={13} /></Link>
                <ReorderButton orderId={order.id} />
              </div>
            </article>
          );
        })}
        {!orders.length ? (
          <EmptyState icon={<ShoppingBag size={20} />} title="No orders yet" description="When you place your first sample order, you can follow every milestone from here." action={<Link href="/explore" className="text-sm font-bold text-tomato hover:underline">Browse vendors</Link>} />
        ) : null}
      </div>
      {orders.length ? <Notice className="mt-6">Order history shows demonstration records only. Payment status is recorded separately and is never inferred from delivery status.</Notice> : null}
    </div>
  );
}
