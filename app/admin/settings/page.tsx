import { AccessDenied } from '@/components/access-denied';
import { AdminHeading, EmptyRow, Pill, tdClass, thClass } from '@/components/admin/admin-ui';
import { Notice } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings & audit log' };

export default async function AdminSettingsPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  const state = await getState();
  const settings = state.settings;
  const rows = [
    { label: 'Campus name', value: settings.campusName, note: 'Name used across the student experience.' },
    { label: 'Campus selector label', value: settings.campusSelectorLabel, note: 'Label shown in the campus selector.' },
    { label: 'Demo notice', value: settings.demoNotice, note: 'Displayed to make the sample environment explicit.' },
    { label: 'Support email', value: settings.supportEmail, note: 'Illustrative support contact; not a live inbox.' },
    { label: 'Order idempotency TTL', value: `${settings.orderIdempotencyTtlMinutes} minutes`, note: 'Window used to deduplicate repeated checkout submissions.' },
  ];

  return (
    <div>
      <AdminHeading
        eyebrow="Platform configuration"
        title="Settings & audit log"
        description="Read-only view of platform configuration and the complete append-only record of actions in this demo state."
      />

      <Notice className="mt-6">
        These values live in the demonstration store today. In production they would be database-backed, environment-specific and role-checked, with every mutation authorized on the server and recorded in an immutable audit trail. This console has no form to rewrite them.
      </Notice>

      <section className="mt-7 rounded-[22px] border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">Platform settings</h2>
          <Pill tone="warn">Demo values</Pill>
        </div>
        <dl className="mt-5 divide-y divide-line/70">
          {rows.map((row) => (
            <div key={row.label} className="grid gap-1 py-4 sm:grid-cols-[220px_1fr] sm:gap-5">
              <dt className="text-[12px] font-bold text-ink-soft">{row.label}</dt>
              <dd>
                <p className="text-[13px] font-semibold break-words">{row.value}</p>
                <p className="mt-1 text-[11px] text-muted">{row.note}</p>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="audit-log" data-testid="admin-audit-log" className="mt-7 scroll-mt-6 rounded-[22px] border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">Audit log</h2>
            <p className="mt-1 text-[12px] text-muted">
              Immutable event record · {state.auditLogs.length} entr{state.auditLogs.length === 1 ? 'y' : 'ies'} · newest first
            </p>
          </div>
          <Pill tone="info">Append only</Pill>
        </div>

        <div className="mt-5 max-h-[620px] overflow-auto rounded-xl border border-line">
          <table className="w-full min-w-[1000px] text-left text-[12px]">
            <thead className="sticky top-0 z-10">
              <tr>
                <th scope="col" className={thClass}>Time</th>
                <th scope="col" className={thClass}>Actor</th>
                <th scope="col" className={thClass}>Action</th>
                <th scope="col" className={thClass}>Entity</th>
                <th scope="col" className={thClass}>Entity ID</th>
                <th scope="col" className={thClass}>Metadata</th>
              </tr>
            </thead>
            <tbody>
              {state.auditLogs.map((entry) => (
                <tr key={entry.id} className="hover:bg-warm/25">
                  <td className={`${tdClass} whitespace-nowrap`} title={entry.at}>{formatDateTime(entry.at)}</td>
                  <td className={tdClass}>
                    <span className="font-semibold">{entry.actorLabel}</span>
                    <span className="mt-0.5 block text-[11px] font-normal text-muted">{entry.actorId}</span>
                  </td>
                  <td className={`${tdClass} whitespace-nowrap font-bold`}>{entry.action}</td>
                  <td className={tdClass}><Pill tone="neutral">{entry.entity}</Pill></td>
                  <td className={`${tdClass} break-all font-mono text-[11px]`}>{entry.entityId}</td>
                  <td className={`${tdClass} break-all font-mono text-[11px] text-muted`}>
                    {entry.metadata && Object.keys(entry.metadata).length ? JSON.stringify(entry.metadata) : '—'}
                  </td>
                </tr>
              ))}
              {!state.auditLogs.length ? <EmptyRow colSpan={6}>No audit events recorded.</EmptyRow> : null}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Entries are generated by server actions (approvals, location changes, dispute resolutions and order events). They are shown as stored and cannot be edited from this console.
        </p>
      </section>
    </div>
  );
}
