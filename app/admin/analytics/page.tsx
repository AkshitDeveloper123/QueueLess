import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { AccessDenied } from '@/components/access-denied';
import { AdminHeading, EmptyRow, Pill, TableFrame, tdClass, thClass } from '@/components/admin/admin-ui';
import { Notice, Stat } from '@/components/ui/primitives';
import { OrdersChart } from '@/components/vendor/orders-chart';
import { analyticsFor } from '@/lib/analytics';
import { formatPaise } from '@/lib/utils';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Analytics' };

export default async function AdminAnalyticsPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  const state = await getState();
  const analytics = analyticsFor(state);
  const counted = Math.max(1, analytics.totalOrders);
  const acceptedOrders = state.orders.filter((order) => order.events.some((event) => event.to === 'ACCEPTED')).length;
  const verifiedHandoffs = state.orders.filter((order) => order.status === 'DELIVERED' && order.otp.used).length;
  const completionRate = Math.round((analytics.completed / counted) * 100);
  const acceptanceRate = Math.round((acceptedOrders / counted) * 100);
  const exceptionRate = Math.round(((analytics.cancelled + analytics.rejected) / counted) * 100);
  const vendorRows = state.vendors.map((vendor) => {
    const scoped = analyticsFor(state, vendor.id);
    return {
      vendor,
      analytics: scoped,
      pipeline: scoped.pending + scoped.preparing + scoped.ready + scoped.outForDelivery,
    };
  });

  return (
    <div>
      <AdminHeading
        eyebrow="Platform reporting"
        title="Analytics"
        description="Aggregates computed directly from stored demonstration orders — no external data, attribution model or payment feed."
      >
        <Link href="/admin/orders" className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold hover:border-ink/30">
          Order board <ArrowUpRight size={14} />
        </Link>
      </AdminHeading>

      <Notice tone="warn" className="mt-6">
        Recorded order value is the sum of stored sample order snapshots for countable statuses. It is not revenue, a payout figure or proof of financial settlement; QueueLess does not process or verify payments in this environment.
      </Notice>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders · all time" value={analytics.totalOrders} detail="Stored sample records" />
        <Stat label="Orders · 7 days" value={analytics.recentOrders} detail="By created date (IST)" />
        <Stat label="Recorded order value" value={formatPaise(analytics.revenuePaise)} detail="Snapshot sum · not settled" />
        <Stat label="Average order" value={formatPaise(analytics.averageOrderPaise)} detail="Recorded snapshots" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Acceptance rate" value={`${acceptanceRate}%`} detail="Orders with a recorded acceptance event" />
        <Stat label="Completion rate" value={`${completionRate}%`} detail="Delivered / all stored orders" />
        <Stat label="Cancel + reject rate" value={`${exceptionRate}%`} detail="Cancelled or rejected / all orders" />
        <Stat label="Verified handoffs" value={verifiedHandoffs} detail="Delivered records with a used handoff code" />
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <section className="rounded-[22px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold">Order volume & recorded value</h2>
              <p className="mt-1 text-[12px] text-muted">Last 7 calendar days (Asia/Kolkata) · derived from stored demo orders</p>
            </div>
            <Pill tone="info">Sample data</Pill>
          </div>
          <div className="mt-5"><OrdersChart data={analytics.byDay} /></div>
        </section>

        <section className="rounded-[22px] border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold">Operational timings</h2>
          <p className="mt-1 text-[12px] text-muted">Averages from order events that actually recorded both milestones.</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Stat label="Avg prep" value={analytics.averagePrepMinutes || '—'} detail="Accepted → ready (min)" />
            <Stat label="Avg delivery" value={analytics.averageDeliveryMinutes || '—'} detail="Picked up → delivered (min)" />
            <Stat label="In pipeline" value={analytics.pending + analytics.preparing + analytics.ready + analytics.outForDelivery} detail="Not yet closed" />
            <Stat label="Closed" value={analytics.completed + analytics.cancelled + analytics.rejected} detail="Delivered / cancelled / rejected" />
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">Most recorded items</h3>
            <ol className="mt-3 space-y-2">
              {analytics.popularProducts.map((product, index) => (
                <li key={product.name} className="flex items-center gap-2 text-[12px]">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-warm text-[10px] font-bold">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{product.name}</span>
                  <span className="font-bold tabular-nums">{product.count} sold</span>
                </li>
              ))}
              {!analytics.popularProducts.length ? <li className="text-[12px] text-muted">No recorded item sales yet.</li> : null}
            </ol>
          </div>
        </section>
      </div>

      <section className="mt-7">
        <h2 className="font-display text-xl font-semibold">Vendor breakdown</h2>
        <p className="mt-1 text-[12px] text-muted">Per-vendor figures use the same calculation and the same stored orders as the platform totals.</p>
        <TableFrame>
          <table className="w-full min-w-[900px] text-left text-[13px]">
            <thead>
              <tr>
                <th scope="col" className={thClass}>Vendor</th>
                <th scope="col" className={thClass}>Approval</th>
                <th scope="col" className={thClass}>Orders</th>
                <th scope="col" className={thClass}>7 days</th>
                <th scope="col" className={thClass}>In pipeline</th>
                <th scope="col" className={thClass}>Delivered</th>
                <th scope="col" className={thClass}>Recorded value</th>
              </tr>
            </thead>
            <tbody>
              {vendorRows.map(({ vendor, analytics: scoped, pipeline }) => (
                <tr key={vendor.id} className="hover:bg-warm/25">
                  <th scope="row" className={`${tdClass} whitespace-nowrap font-bold`}>
                    {vendor.name}
                    <span className="mt-0.5 block text-[11px] font-normal text-muted">{vendor.slug}</span>
                  </th>
                  <td className={tdClass}>
                    <Pill tone={vendor.approvalStatus === 'APPROVED' ? 'good' : vendor.approvalStatus === 'PENDING' ? 'warn' : 'bad'}>{vendor.approvalStatus}</Pill>
                  </td>
                  <td className={`${tdClass} tabular-nums`}>{scoped.totalOrders}</td>
                  <td className={`${tdClass} tabular-nums`}>{scoped.recentOrders}</td>
                  <td className={`${tdClass} tabular-nums`}>{pipeline}</td>
                  <td className={`${tdClass} tabular-nums`}>{scoped.completed}</td>
                  <td className={`${tdClass} whitespace-nowrap font-bold tabular-nums`}>{formatPaise(scoped.revenuePaise)}</td>
                </tr>
              ))}
              {!vendorRows.length ? <EmptyRow colSpan={7}>No vendors to report.</EmptyRow> : null}
            </tbody>
          </table>
        </TableFrame>
      </section>
    </div>
  );
}
