import Link from 'next/link';
import { appMode } from '@/lib/config';
import { DEMO_IDENTITIES } from '@/server/demo/seed';
import { getViewer } from '@/server/auth';
import { RoleSwitcher } from '@/components/demo/role-switcher';
import { Notice } from '@/components/ui/primitives';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Demo walkthrough' };

export default async function DemoPage() {
  if (appMode !== 'demo') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-20">
        <Notice tone="warn">The demonstration walkthrough is only available in demo mode.</Notice>
      </main>
    );
  }

  const viewer = await getViewer();
  const steps = [
    ['Student', 'Add a menu item, check out, and open the tracker.'],
    ['Snackers manager', 'Accept the order, prepare it, mark it ready, and assign Karan.'],
    ['Rider · Snackers', 'Accept the offer, record pickup and arrival, then ask the student for the code.'],
    ['Student', 'Read the delivery code from the tracker once the rider has arrived.'],
    ['Rider · Snackers', 'Enter that code to complete the handoff.'],
  ];

  return (
    <main className="mx-auto max-w-[1000px] px-4 py-12 sm:px-6">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Demonstration</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Role walkthrough</h1>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">
        Switch between the labelled sample identities below. The role switcher and reset control are also available in the
        bar at the top of every page. All vendors, prices, hours, riders, and orders are illustrative sample data.
      </p>

      <section className="mt-8 rounded-[24px] border border-line bg-surface p-5 shadow-card sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold">Current identity</h2>
            <p className="mt-1 text-[13px] text-muted">
              {viewer ? viewer.user.name : 'No identity selected'}
            </p>
          </div>
          <RoleSwitcher identities={DEMO_IDENTITIES} currentUserId={viewer?.user.id} compact />
        </div>
        <Notice className="mt-5">
          Reset sample data with the <strong>Reset</strong> button in the top bar. It restores every menu, cart, order,
          assignment, and notification to the seed state.
        </Notice>
      </section>

      <section className="mt-8 rounded-[24px] border border-line bg-surface p-5 sm:p-7">
        <h2 className="font-display text-xl font-semibold">Complete order script</h2>
        <ol className="mt-5 space-y-4">
          {steps.map(([role, detail], index) => (
            <li key={`${role}-${index}`} className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">{index + 1}</span>
              <div>
                <p className="text-sm font-bold">{role}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link href="/explore" className="mt-7 inline-flex rounded-full bg-ink px-5 py-3 text-sm font-bold text-white">
          Start as a student
        </Link>
      </section>

      <p className="mt-8 text-[11px] leading-relaxed text-muted">
        Dominoz is an explicitly unaffiliated illustrative listing. No real business, payment, verification, GPS feed, or
        partnership is connected to this demonstration.
      </p>
    </main>
  );
}
