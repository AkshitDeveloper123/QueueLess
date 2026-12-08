import Link from 'next/link';
import { ArrowRight, CircleAlert, ClipboardList, CookingPot, PackageCheck, Truck } from 'lucide-react';
import { OrdersChart } from '@/components/vendor/orders-chart';
import { OrderStatusBadge } from '@/components/status-badge';
import { Notice, Stat } from '@/components/ui/primitives';
import { analyticsFor, overdueOrders } from '@/lib/analytics';
import { formatDateTime, formatPaise } from '@/lib/utils';
import { getVendorOpenState } from '@/lib/schedule';
import { getViewer } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Vendor overview' };

export default async function VendorOverviewPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendor, vendorId } = await getVendorContext(viewer);
  const state = await getState();
  const analytics = analyticsFor(state, vendorId);
  const overdue = overdueOrders(state, vendorId);
  const status = getVendorOpenState(vendor);
  const recent = state.orders.filter((order) => order.vendorId === vendorId).slice(0, 6);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Operations</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Good to see you, {viewer.user.name.split(' ')[0]}.</h1>
          <p className="mt-2 text-sm text-muted">Here is what is happening at {vendor.name} right now.</p>
        </div>
        <Link href="/vendor/orders" className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-bold text-white hover:bg-ink-soft">Open order queue <ArrowRight size={15} /></Link>
      </div>

      {overdue.length ? <Notice tone="warn" className="mt-6 flex items-start gap-2"><CircleAlert size={16} className="mt-0.5 shrink-0" />{overdue.length} order{overdue.length === 1 ? '' : 's'} have passed their expected preparation time. Review the kitchen board.</Notice> : null}
      {!status.open ? <Notice tone="warn" className="mt-3">{status.reason}. Customers cannot place new orders until this changes.</Notice> : null}

      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Incoming" value={analytics.pending} detail="Awaiting acceptance" />
        <Stat label="In preparation" value={analytics.preparing} detail="Accepted / cooking" />
        <Stat label="Ready for pickup" value={analytics.ready} detail="Awaiting rider" />
        <Stat label="Out for delivery" value={analytics.outForDelivery} detail="Picked up or arriving" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders · 7 days" value={analytics.recentOrders} detail={`${analytics.totalOrders} all time`} />
        <Stat label="Recorded revenue" value={formatPaise(analytics.revenuePaise)} detail="Demo records · pending verification where applicable" />
        <Stat label="Average order" value={formatPaise(analytics.averageOrderPaise)} detail="From recorded order snapshots" />
        <Stat label="Completed" value={analytics.completed} detail={`${analytics.cancelled + analytics.rejected} cancelled / rejected`} />
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.3fr_0.7fr]">
        <section className="rounded-[24px] border border-line bg-surface p-5">
          <div className="flex items-center justify-between"><div><h2 className="font-display text-xl font-semibold">Order volume & revenue</h2><p className="mt-1 text-[12px] text-muted">Last 7 days · generated from stored demo orders</p></div><Link href="/vendor/analytics" className="text-xs font-bold text-tomato hover:underline">Full analytics</Link></div>
          <div className="mt-5"><OrdersChart data={analytics.byDay} /></div>
        </section>
        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="font-display text-xl font-semibold">Most popular products</h2>
          <ol className="mt-4 space-y-3">
            {analytics.popularProducts.map((product, index) => (
              <li key={product.name} className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-warm text-[11px] font-bold">{index + 1}</span>
                <div className="flex-1"><p className="text-[13px] font-bold">{product.name}</p><p className="text-[11px] text-muted">{product.count} sold</p></div>
                <span className="text-xs font-bold tabular-nums">{formatPaise(product.revenue)}</span>
              </li>
            ))}
            {!analytics.popularProducts.length ? <li className="text-sm text-muted">No recorded sales yet.</li> : null}
          </ol>
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-line pt-5 text-[12px]">
            <div><p className="text-muted">Avg prep</p><p className="mt-1 font-bold">{analytics.averagePrepMinutes || '—'} min</p></div>
            <div><p className="text-muted">Avg delivery</p><p className="mt-1 font-bold">{analytics.averageDeliveryMinutes || '—'} min</p></div>
          </div>
        </section>
      </div>

      <section className="mt-6 overflow-hidden rounded-[24px] border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-5 py-4"><h2 className="font-display text-xl font-semibold">Recent orders</h2><Link href="/vendor/orders" className="text-xs font-bold text-tomato hover:underline">View all</Link></div>
        <div className="divide-y divide-line/70">
          {recent.map((order) => (
            <Link key={order.id} href={`/vendor/orders/${order.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3.5 transition-colors hover:bg-warm/40">
              <span className="w-20 shrink-0 text-xs font-bold">#{order.code}</span>
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink-soft">{order.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}</span>
              <span className="hidden text-[11px] text-muted sm:block">{formatDateTime(order.createdAt)}</span>
              <span className="w-28 text-right text-xs font-bold tabular-nums">{formatPaise(order.pricing.totalPaise)}</span>
              <span className="w-40 text-right"><OrderStatusBadge status={order.status} /></span>
            </Link>
          ))}
          {!recent.length ? <p className="px-5 py-8 text-center text-sm text-muted">No orders recorded for this vendor yet.</p> : null}
        </div>
      </section>
      <div className="mt-6 flex flex-wrap gap-3 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5"><ClipboardList size={13} /> Server-enforced order transitions</span>
        <span className="inline-flex items-center gap-1.5"><CookingPot size={13} /> Kitchen timeline</span>
        <span className="inline-flex items-center gap-1.5"><PackageCheck size={13} /> Handoff verification</span>
        <span className="inline-flex items-center gap-1.5"><Truck size={13} /> Vendor-owned riders</span>
      </div>
    </div>
  );
}
