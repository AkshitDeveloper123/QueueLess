import Link from 'next/link';
import { ArrowRight, CircleAlert, ClipboardList, ScrollText } from 'lucide-react';
import { AccessDenied } from '@/components/access-denied';
import { AdminHeading, EmptyRow, Pill, TableFrame, tdClass, thClass } from '@/components/admin/admin-ui';
import { OrderStatusBadge } from '@/components/status-badge';
import { Notice, Stat } from '@/components/ui/primitives';
import { analyticsFor, overdueOrders } from '@/lib/analytics';
import type { Role, Vendor } from '@/lib/types';
import { formatDateTime, formatPaise } from '@/lib/utils';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Platform overview' };

const roles: Role[] = ['student', 'vendor_staff', 'rider', 'admin'];
const roleLabels: Record<Role, string> = {
  student: 'Students',
  vendor_staff: 'Vendor staff',
  rider: 'Riders',
  admin: 'Admins',
};
const approvals: Vendor['approvalStatus'][] = ['PENDING', 'APPROVED', 'SUSPENDED'];

export default async function AdminOverviewPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  const state = await getState();
  const analytics = analyticsFor(state);
  const overdue = overdueOrders(state);
  const openDisputes = state.disputes.filter((dispute) => dispute.status === 'OPEN');
  const roleCounts = Object.fromEntries(roles.map((role) => [role, state.users.filter((user) => user.role === role).length])) as Record<Role, number>;
  const approvalCounts = Object.fromEntries(approvals.map((status) => [status, state.vendors.filter((vendor) => vendor.approvalStatus === status).length])) as Record<Vendor['approvalStatus'], number>;
  const recentOrders = state.orders.slice(0, 6);
  const recentAudit = state.auditLogs.slice(0, 6);
  const userName = (id: string) => state.users.find((user) => user.id === id)?.name ?? 'Unknown user';
  const vendorName = (id: string) => state.vendors.find((vendor) => vendor.id === id)?.name ?? 'Unknown vendor';

  return (
    <div>
      <AdminHeading
        eyebrow="Operations"
        title="Platform overview"
        description="A live snapshot of the stored demonstration state: identities, approvals, orders, support load and recorded activity."
      >
        <Link href="/admin/orders" className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-bold text-white hover:bg-ink-soft">
          Open order board <ArrowRight size={14} />
        </Link>
      </AdminHeading>

      {overdue.length || openDisputes.length ? (
        <Notice tone="warn" className="mt-6 flex flex-wrap items-center gap-2">
          <CircleAlert size={15} className="shrink-0" />
          {overdue.length ? `${overdue.length} order${overdue.length === 1 ? '' : 's'} past expected prep time` : ''}
          {overdue.length && openDisputes.length ? ' · ' : ''}
          {openDisputes.length ? `${openDisputes.length} open dispute${openDisputes.length === 1 ? '' : 's'} awaiting review` : ''}
          <Link href="/admin/orders#disputes" className="font-bold underline">Review</Link>
        </Notice>
      ) : null}

      <section className="mt-7">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Identities</h2>
          <Link href="/admin/users" className="text-xs font-bold text-tomato hover:underline">All users</Link>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {roles.map((role) => <Stat key={role} label={roleLabels[role]} value={roleCounts[role]} detail="Demo profiles" />)}
        </div>
      </section>

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <section className="rounded-[22px] border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Vendor approvals</h2>
            <Link href="/admin/vendors" className="text-xs font-bold text-tomato hover:underline">Manage</Link>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {approvals.map((status) => (
              <div key={status} className="rounded-xl bg-warm/50 px-3 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">{status}</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{approvalCounts[status]}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">
            Illustrative sample listings. Approval status is the only vendor field admins change here.
          </p>
        </section>

        <section className="rounded-[22px] border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Queue health</h2>
            <Link href="/admin/orders" className="text-xs font-bold text-tomato hover:underline">Inspect orders</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Incoming" value={analytics.pending} detail="Awaiting acceptance" />
            <Stat label="Preparing" value={analytics.preparing} detail="Accepted / cooking" />
            <Stat label="Ready" value={analytics.ready} detail="Awaiting pickup" />
            <Stat label="On delivery" value={analytics.outForDelivery} detail="Picked up / arriving" />
          </div>
          <p className="mt-3 text-[11px] text-muted">
            {state.riders.length} vendor-owned riders ({state.riders.filter((rider) => rider.approvalStatus === 'APPROVED').length} approved) · {overdue.length} overdue
          </p>
        </section>
      </div>

      <section className="mt-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Orders · all time" value={analytics.totalOrders} detail="Stored sample orders" />
          <Stat label="Orders · 7 days" value={analytics.recentOrders} detail="By created date" />
          <Stat label="Recorded order value" value={formatPaise(analytics.revenuePaise)} detail="Not a settlement figure" />
          <Stat label="Delivered" value={analytics.completed} detail={`${analytics.cancelled + analytics.rejected} cancelled / rejected`} />
        </div>
      </section>

      <div className="mt-7 grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
        <section className="min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><ClipboardList size={18} className="text-tomato" /> Recent orders</h2>
            <Link href="/admin/orders" className="text-xs font-bold text-tomato hover:underline">View all</Link>
          </div>
          <TableFrame>
            <table className="w-full min-w-[660px] text-left text-[13px]">
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Order</th>
                  <th scope="col" className={thClass}>Customer</th>
                  <th scope="col" className={thClass}>Vendor</th>
                  <th scope="col" className={thClass}>Placed</th>
                  <th scope="col" className={thClass}>Total</th>
                  <th scope="col" className={thClass}>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-warm/25">
                    <th scope="row" className={`${tdClass} whitespace-nowrap font-bold`}>
                      <Link href={`/orders/${order.id}`} className="hover:text-tomato hover:underline">#{order.code}</Link>
                    </th>
                    <td className={tdClass}>{userName(order.studentId)}</td>
                    <td className={tdClass}>{vendorName(order.vendorId)}</td>
                    <td className={`${tdClass} whitespace-nowrap text-muted`}>{formatDateTime(order.createdAt)}</td>
                    <td className={`${tdClass} whitespace-nowrap font-bold tabular-nums`}>{formatPaise(order.pricing.totalPaise)}</td>
                    <td className={tdClass}><OrderStatusBadge status={order.status} /></td>
                  </tr>
                ))}
                {!recentOrders.length ? <EmptyRow colSpan={6}>No orders recorded yet.</EmptyRow> : null}
              </tbody>
            </table>
          </TableFrame>
        </section>

        <section>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><ScrollText size={18} className="text-tomato" /> Recent audit events</h2>
            <Link href="/admin/settings#audit-log" className="text-xs font-bold text-tomato hover:underline">Full log</Link>
          </div>
          <div className="mt-5 divide-y divide-line/70 rounded-[20px] border border-line bg-surface px-4">
            {recentAudit.map((entry) => (
              <div key={entry.id} className="py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12px] font-bold">{entry.action}</p>
                  <span className="text-[11px] text-muted">{formatDateTime(entry.at)}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {entry.actorLabel} · <Pill tone="info">{entry.entity}</Pill> {entry.entityId}
                </p>
              </div>
            ))}
            {!recentAudit.length ? <p className="py-8 text-center text-sm text-muted">No audit events recorded.</p> : null}
          </div>
        </section>
      </div>
    </div>
  );
}
