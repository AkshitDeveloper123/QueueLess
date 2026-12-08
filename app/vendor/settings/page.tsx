import Link from 'next/link';
import { ArrowLeft, LockKeyhole, ShieldCheck, Users } from 'lucide-react';
import { AvailabilityManager } from '@/components/vendor/availability-manager';
import { Notice } from '@/components/ui/primitives';
import { vendorRoleCan, type VendorCapability } from '@/lib/state-machine';
import { formatDateTime } from '@/lib/utils';
import { getViewer, requireVendorAccess } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Vendor settings' };

const CAPABILITIES: Array<{ key: VendorCapability; label: string; detail: string }> = [
  { key: 'orders', label: 'Order queue', detail: 'Accept, reject, progress and inspect orders.' },
  { key: 'menu', label: 'Menu', detail: 'Create, edit and disable menu items and categories.' },
  { key: 'riders', label: 'Delivery partners', detail: 'Add riders and assign them to this vendor’s deliveries.' },
  { key: 'finances', label: 'Payment verification', detail: 'Record manual payment verification for this vendor.' },
  { key: 'analytics', label: 'Analytics', detail: 'View operational reports derived from stored orders.' },
  { key: 'settings', label: 'Settings', detail: 'Change hours, pause state, fees and order controls.' },
];

export default async function VendorSettingsPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendor, vendorId, membership } = await getVendorContext(viewer);
  requireVendorAccess(viewer, vendorId, 'settings');
  const state = await getState();
  const team = state.memberships
    .filter((entry) => entry.vendorId === vendorId)
    .map((entry) => ({ membership: entry, user: state.users.find((user) => user.id === entry.userId) }))
    .filter((entry) => entry.user);
  const vendorLogs = state.auditLogs
    .filter((entry) => entry.entity === 'vendor' && entry.entityId === vendorId)
    .slice(0, 5);

  return (
    <div>
      <Link href="/vendor" className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-tomato">
        <ArrowLeft size={13} /> Back to overview
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Shop settings</h1>
          <p className="mt-2 text-sm text-muted">
            Order controls, service hours and operational permissions for {vendor.name}.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-[11px] font-bold capitalize text-ink-soft">
          <ShieldCheck size={13} className="text-sage-deep" /> Signed in as {membership.role}
        </span>
      </div>

      <Notice tone="info" className="mt-6">
        Changes apply only to {vendor.name}. Permissions are enforced by the server for every action — hiding a
        control in this console never grants access to the underlying operation.
      </Notice>

      <div className="mt-7">
        <AvailabilityManager vendor={vendor} />
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <LockKeyhole size={17} className="text-tomato" />
            <h2 className="font-display text-xl font-semibold">Your access</h2>
          </div>
          <p className="mt-1 text-[12px] text-muted">Capabilities granted to the {membership.role} role at this vendor.</p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {CAPABILITIES.map((capability) => {
              const allowed = vendorRoleCan(membership.role, capability.key);
              return (
                <li
                  key={capability.key}
                  className={`rounded-2xl border p-3.5 ${allowed ? 'border-sage bg-sage/30' : 'border-line bg-warm/40 opacity-70'}`}
                >
                  <p className="text-[13px] font-bold">{capability.label}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">{capability.detail}</p>
                  <p className={`mt-2 text-[10px] font-black uppercase tracking-wider ${allowed ? 'text-sage-deep' : 'text-muted'}`}>
                    {allowed ? 'Allowed' : 'Not allowed'}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="space-y-5">
          <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Users size={17} className="text-tomato" />
              <h2 className="font-display text-xl font-semibold">Vendor team</h2>
            </div>
            <ul className="mt-4 divide-y divide-line/70">
              {team.map(({ membership: entry, user }) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-[13px] font-bold">{user!.name}</p>
                    <p className="text-[11px] text-muted">{user!.email}</p>
                  </div>
                  <span className="rounded-full bg-warm px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider capitalize">{entry.role}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[11px] leading-relaxed text-muted">
              Staff invitations and role changes are performed by platform administration in production; this demo
              exposes a fixed sample team.
            </p>
          </section>

          <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold">Recent setting changes</h2>
            <ol className="mt-4 space-y-2.5">
              {vendorLogs.map((log) => (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-2 text-[11px] last:border-0">
                  <span className="font-semibold">{log.action.replaceAll('_', ' ').toLowerCase()}</span>
                  <span className="text-muted">{formatDateTime(log.at)} · {log.actorLabel}</span>
                </li>
              ))}
              {!vendorLogs.length ? <li className="text-[12px] text-muted">No setting changes recorded yet.</li> : null}
            </ol>
            <Link href="/vendor/riders" className="mt-4 inline-block text-xs font-bold text-tomato hover:underline">Manage delivery partners →</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
