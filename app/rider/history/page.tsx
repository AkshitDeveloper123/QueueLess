import Link from 'next/link';
import { ArrowUpRight, Check, CircleAlert, History as HistoryIcon, X } from 'lucide-react';
import { AccessDenied } from '@/components/access-denied';
import { listRiderDeliveries, partitionDeliveries, type RiderOutcome } from '@/components/rider/rider-data';
import { formatDateTime } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Rider history' };

const outcomeMeta: Record<Exclude<RiderOutcome, 'offer' | 'active'>, { label: string; className: string; icon: typeof Check }> = {
  completed: { label: 'Delivered', className: 'bg-sage text-sage-deep', icon: Check },
  failed: { label: 'Delivery failed', className: 'bg-red-50 text-red-700', icon: CircleAlert },
  declined: { label: 'Offer declined', className: 'bg-warm text-ink-soft', icon: X },
  cancelled: { label: 'Closed before handoff', className: 'bg-warm text-ink-soft', icon: X },
};

export default async function RiderHistoryPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'rider' || !viewer.rider) return <AccessDenied area="rider console" />;

  const rider = viewer.rider;
  const state = await getState();
  const { history } = partitionDeliveries(
    listRiderDeliveries(state, rider.id, rider.vendorId, viewer.mode),
  );

  return (
    <div>
      <div>
        <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">History</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">Your closed deliveries</h1>
        <p className="mt-2 text-sm text-muted">Completed, failed, declined, and closed assignments from your vendor only.</p>
      </div>

      <div className="mt-6 overflow-hidden rounded-[24px] border border-line bg-surface">
        <div className="divide-y divide-line/70">
          {history.map((entry) => {
            const meta = outcomeMeta[entry.outcome as keyof typeof outcomeMeta] ?? outcomeMeta.cancelled;
            const Icon = meta.icon;
            const when = entry.outcome === 'completed' ? entry.completedAt : entry.createdAt;
            return (
              <article key={entry.assignmentId} data-testid={`rider-history-${entry.code}`} className="flex flex-wrap items-start justify-between gap-3 p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-semibold">#{entry.code}</span>
                    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold', meta.className)}>
                      <Icon size={12} /> {meta.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[13px] text-ink-soft">{entry.vendorName} → {entry.locationName}</p>
                  <p className="mt-1 text-[11px] text-muted">{formatDateTime(when)} · {entry.items.map((item) => `${item.quantity}× ${item.name}`).join(', ') || 'No item snapshots'}</p>
                </div>
                {entry.currentAssignment ? (
                  <Link
                    href={`/rider/deliveries/${entry.orderId}`}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-tomato hover:bg-warm"
                  >
                    View detail <ArrowUpRight size={14} />
                  </Link>
                ) : (
                  <span className="py-3 text-[11px] text-muted">Reassigned · no detail</span>
                )}
              </article>
            );
          })}
          {!history.length ? (
            <div className="px-5 py-12 text-center">
              <HistoryIcon size={22} className="mx-auto text-muted" />
              <p className="mt-3 text-sm font-semibold">No history yet</p>
              <p className="mt-1 text-[12px] text-muted">Completed and declined assignments will be listed here.</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
