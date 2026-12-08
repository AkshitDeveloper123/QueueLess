import Link from 'next/link';
import { ArrowLeft, CircleAlert, Download, Info, TrendingUp } from 'lucide-react';
import { OrdersChart } from '@/components/vendor/orders-chart';
import { Notice, Stat } from '@/components/ui/primitives';
import { analyticsFor, overdueOrders } from '@/lib/analytics';
import { formatDateTime, formatPaise } from '@/lib/utils';
import { getViewer, requireVendorAccess } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Vendor analytics' };

const RANGES = [7, 14, 30] as const;

export default async function VendorAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendor, vendorId } = await getVendorContext(viewer);
  requireVendorAccess(viewer, vendorId, 'analytics');

  const requested = Number((await searchParams).days);
  const days = RANGES.includes(requested as (typeof RANGES)[number]) ? requested : 7;
  const state = await getState();
  const analytics = analyticsFor(state, vendorId, days);
  const overdue = overdueOrders(state, vendorId);
  const vendorOrders = state.orders.filter((order) => order.vendorId === vendorId);
  const completionRate = analytics.totalOrders
    ? Math.round((analytics.completed / analytics.totalOrders) * 100)
    : 0;
  const cancellationRate = analytics.totalOrders
    ? Math.round(((analytics.cancelled + analytics.rejected) / analytics.totalOrders) * 100)
    : 0;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/vendor" className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-tomato">
            <ArrowLeft size={13} /> Back to overview
          </Link>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Analytics</h1>
          <p className="mt-2 text-sm text-muted">
            Operational reporting for {vendor.name}, generated from stored sample orders.
          </p>
        </div>
        <div className="flex items-center gap-2" aria-label="Reporting period">
          {RANGES.map((range) => (
            <Link
              key={range}
              href={`/vendor/analytics?days=${range}`}
              aria-current={days === range ? 'page' : undefined}
              className={`rounded-full px-3.5 py-2 text-xs font-bold transition-colors ${
                days === range ? 'bg-ink text-white' : 'border border-line bg-surface text-ink-soft hover:border-ink/25'
              }`}
            >
              {range} days
            </Link>
          ))}
        </div>
      </div>

      <Notice tone="info" className="mt-6 flex items-start gap-2">
        <Info size={15} className="mt-0.5 shrink-0" />
        <span>
          Revenue figures are order snapshot totals from the demonstration dataset. QueueLess does not collect,
          settle or verify payments; vendor staff record payment verification separately.
        </span>
      </Notice>

      {overdue.length ? (
        <Notice tone="warn" className="mt-3 flex items-start gap-2">
          <CircleAlert size={15} className="mt-0.5 shrink-0" />
          {overdue.length} active order{overdue.length === 1 ? '' : 's'} have exceeded the expected preparation time.
          <Link href="/vendor/delivery" className="font-bold underline">Review kitchen board</Link>
        </Notice>
      ) : null}

      <div className="mt-7 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Orders in range" value={analytics.recentOrders} detail={`${analytics.totalOrders} all-time records`} />
        <Stat label="Recorded value" value={formatPaise(analytics.revenuePaise)} detail="Snapshot totals · not settled revenue" />
        <Stat label="Average order" value={formatPaise(analytics.averageOrderPaise)} detail="Across counted orders" />
        <Stat label="Completion rate" value={`${completionRate}%`} detail={`${cancellationRate}% cancelled or rejected`} />
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.45fr_0.75fr]">
        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">Orders &amp; recorded value</h2>
              <p className="mt-1 text-[12px] text-muted">Daily totals for the last {days} days, grouped by Asia/Kolkata calendar date.</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warm px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-soft">
              <TrendingUp size={12} /> Sample data
            </span>
          </div>
          <div className="mt-6">
            <OrdersChart data={analytics.byDay} />
          </div>
          <div className="mt-4 flex flex-wrap gap-4 border-t border-line pt-4 text-[11px] text-muted">
            <span><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#4f7358]" />Order count</span>
            <span><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-tomato" />Recorded value (₹)</span>
          </div>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold">Best sellers</h2>
          <p className="mt-1 text-[12px] text-muted">Ranked by quantity across counted orders.</p>
          <ol className="mt-5 space-y-3.5">
            {analytics.popularProducts.map((product, index) => (
              <li key={product.name} className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-warm text-[11px] font-bold">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold">{product.name}</p>
                  <p className="text-[11px] text-muted">{product.count} sold</p>
                </div>
                <span className="shrink-0 text-xs font-bold tabular-nums">{formatPaise(product.revenue)}</span>
              </li>
            ))}
            {!analytics.popularProducts.length ? <li className="text-sm text-muted">No counted sales in this dataset.</li> : null}
          </ol>
        </section>
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-3">
        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold">Fulfilment mix</h2>
          <dl className="mt-4 space-y-3 text-[13px]">
            {[
              ['Awaiting acceptance', analytics.pending],
              ['In preparation', analytics.preparing],
              ['Ready for pickup', analytics.ready],
              ['Out for delivery', analytics.outForDelivery],
              ['Delivered', analytics.completed],
              ['Cancelled', analytics.cancelled],
              ['Rejected', analytics.rejected],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between gap-4 border-b border-line/60 pb-2 last:border-0">
                <dt className="text-muted">{label}</dt>
                <dd className="font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold">Service timing</h2>
          <div className="mt-5 space-y-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Average preparation</p>
              <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{analytics.averagePrepMinutes || '—'}<span className="ml-1 text-sm font-sans font-normal text-muted">min</span></p>
              <p className="mt-1 text-[11px] text-muted">Accepted → ready for pickup events</p>
            </div>
            <div className="border-t border-line pt-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Average delivery</p>
              <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{analytics.averageDeliveryMinutes || '—'}<span className="ml-1 text-sm font-sans font-normal text-muted">min</span></p>
              <p className="mt-1 text-[11px] text-muted">Picked up → delivered events</p>
            </div>
          </div>
          <p className="mt-5 rounded-xl bg-warm/60 p-3 text-[11px] leading-relaxed text-muted">
            Milestone times are recorded manually in this environment. Nothing here is GPS-derived or a promised ETA.
          </p>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold">Recent activity</h2>
          <ol className="mt-4 space-y-3">
            {vendorOrders.slice(0, 6).map((order) => (
              <li key={order.id} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2.5 last:border-0">
                <div className="min-w-0">
                  <Link href={`/vendor/orders/${order.id}`} className="text-[12px] font-bold hover:text-tomato">#{order.code}</Link>
                  <p className="truncate text-[11px] text-muted">{order.status.replaceAll('_', ' ').toLowerCase()}</p>
                </div>
                <span className="shrink-0 text-[10px] text-muted">{formatDateTime(order.createdAt)}</span>
              </li>
            ))}
            {!vendorOrders.length ? <li className="text-sm text-muted">No activity recorded.</li> : null}
          </ol>
        </section>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-line bg-surface/60 px-5 py-4">
        <p className="text-[11px] leading-relaxed text-muted">
          Analytics are derived from immutable order events and pricing snapshots. Historical orders are not changed when menu prices change.
        </p>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-muted">
          <Download size={13} /> Export is intentionally not enabled in the demo
        </span>
      </div>
    </div>
  );
}
