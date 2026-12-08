import Link from 'next/link';
import { ArrowUpRight, Info, ShieldCheck } from 'lucide-react';
import { AccessDenied } from '@/components/access-denied';
import { QueueMark } from '@/components/brand';
import { AvailabilityToggle } from '@/components/rider/availability-toggle';
import { RiderNav } from '@/components/rider/rider-nav';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';

export default async function RiderLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'rider' || !viewer.rider) return <AccessDenied area="rider console" />;

  const rider = viewer.rider;
  const state = await getState();
  const vendor = state.vendors.find((entry) => entry.id === rider.vendorId);

  return (
    <div className="min-h-screen bg-paper pb-10">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-ink text-white shadow-lift">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/rider" aria-label="Rider dashboard" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/10">
                <QueueMark className="h-9 w-9" />
              </Link>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-white/50">Rider console · {viewer.mode === 'demo' ? 'Demo' : 'Live'}</p>
                <p className="truncate text-sm font-bold">{rider.name}</p>
                <p className="truncate text-[11px] text-white/60">{vendor?.name ?? 'Assigned vendor'} · {rider.approvalStatus.toLowerCase()}</p>
              </div>
            </div>
            <AvailabilityToggle riderId={rider.id} available={rider.available} compact />
          </div>
          <RiderNav />
        </div>
      </header>

      <div className="border-b border-line bg-[#fffaf5]">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[11px] text-ink-soft sm:px-6">
          <p className="flex items-start gap-2">
            {viewer.mode === 'demo' ? <Info size={14} className="mt-0.5 shrink-0 text-tomato" /> : <ShieldCheck size={14} className="mt-0.5 shrink-0 text-sage-deep" />}
            {viewer.mode === 'demo'
              ? `Demo scope · only assignments from ${vendor?.name ?? 'your vendor'} that were issued to you are shown. Customer codes are never revealed to riders.`
              : `Vendor-scoped access · only assignments from ${vendor?.name ?? 'your vendor'} that were issued to you are shown.`}
          </p>
          <Link href="/" className="inline-flex min-h-11 shrink-0 items-center gap-1 font-bold text-tomato hover:underline">
            Student view <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>

      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
