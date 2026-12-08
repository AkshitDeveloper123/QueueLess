import { BadgeCheck, Bike, Info, Map as MapIcon, ShieldCheck } from 'lucide-react';
import { AccessDenied } from '@/components/access-denied';
import { AvailabilityToggle } from '@/components/rider/availability-toggle';
import { Notice } from '@/components/ui/primitives';
import { initials } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Rider profile' };

const approvalClass: Record<string, string> = {
  APPROVED: 'bg-sage text-sage-deep',
  PENDING: 'bg-amber-50 text-amber-800',
  SUSPENDED: 'bg-red-50 text-red-700',
};

export default async function RiderProfilePage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'rider' || !viewer.rider) return <AccessDenied area="rider console" />;

  const rider = viewer.rider;
  const state = await getState();
  const vendor = state.vendors.find((entry) => entry.id === rider.vendorId);
  const user = state.users.find((entry) => entry.id === rider.userId);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Profile</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">Your rider account</h1>
      </div>

      <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ink font-display text-xl font-semibold text-white">{initials(rider.name)}</div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-semibold">{rider.name}</h2>
            <p className="text-[12px] text-muted">{user?.email ?? viewer.user.email}</p>
          </div>
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold', approvalClass[rider.approvalStatus] ?? approvalClass.PENDING)}>
            <BadgeCheck size={14} /> {rider.approvalStatus.toLowerCase()}
          </span>
        </div>
        <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Assigned vendor</p>
            <p className="mt-1 text-sm font-bold">{vendor?.name ?? 'Not assigned'}</p>
            <p className="mt-1 text-[11px] text-muted">Vendor-owned rider · no shared fleet</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Phone</p>
            <p className="mt-1 text-sm font-bold">{rider.phone ?? user?.phone ?? 'Not provided'}</p>
            <p className="mt-1 text-[11px] text-muted">Sample contact details are not dialable in the demo.</p>
          </div>
        </div>
      </section>

      <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold">Take a break or take offers</h2>
        <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted">Switch yourself off when you are busy. This does not change assignments already accepted — finish those first.</p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-warm/40 p-4">
          <div className="flex items-center gap-2 text-sm font-bold"><Bike size={17} className="text-tomato" /> {rider.available ? 'Available for new offers' : 'Currently unavailable'}</div>
          <AvailabilityToggle riderId={rider.id} available={rider.available} />
        </div>
      </section>

      <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold">How handoffs are verified</h2>
        <div className="mt-4 space-y-4 text-[13px] leading-relaxed text-ink-soft">
          <p className="flex gap-3"><MapIcon size={17} className="mt-0.5 shrink-0 text-tomato" /><span><strong>No GPS tracking.</strong> QueueLess does not track your location. You confirm pickup, on-the-way, and arrival milestones yourself at each step.</span></p>
          <p className="flex gap-3"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-tomato" /><span><strong>Customer-owned code.</strong> The customer reads out their 6-digit delivery code at handoff and you enter it to close the order. The code is never shown in the rider console.</span></p>
        </div>
        <div className="mt-4">
          <Notice>{viewer.mode === 'demo'
            ? 'Demo environment: only sample orders assigned to you by your vendor are visible. No payments are processed by QueueLess.'
            : 'Only assignments issued to you by your vendor are visible. No payments are processed by QueueLess.'}</Notice>
        </div>
        <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-muted"><Info size={14} className="mt-0.5 shrink-0" /> Approval and rider status are managed by the vendor and platform operations — they cannot be changed here.</p>
      </section>
    </div>
  );
}
