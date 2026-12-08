import Link from 'next/link';
import { CalendarClock } from 'lucide-react';
import { AccessDenied } from '@/components/access-denied';
import { AdminHeading, Pill, thClass } from '@/components/admin/admin-ui';
import { Notice } from '@/components/ui/primitives';
import { formatMinute, weekdayLabels } from '@/lib/schedule';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Schedules' };

export default async function AdminSchedulesPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  const state = await getState();
  const days = weekdayLabels();
  const locationName = (id?: string) => (id ? state.locations.find((location) => location.id === id)?.name ?? id : 'All service locations');

  return (
    <div>
      <AdminHeading
        eyebrow="Availability"
        title="Vendor schedules"
        description="Read-only administration view of weekly intervals, delivery windows and date exceptions for every sample vendor."
      />

      <Notice tone="warn" className="mt-6">
        These are operator-configured sample schedules. QueueLess does not verify them against real business hours or external sources. Vendors edit their own hours in{' '}
        <Link href="/vendor/availability" className="font-bold underline">/vendor/availability</Link>; this console only observes the stored values.
      </Notice>

      <div className="mt-7 space-y-6">
        {state.vendors.map((vendor) => (
          <section key={vendor.id} data-testid={`admin-schedule-${vendor.slug}`} className="rounded-[22px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
                  <CalendarClock size={18} className="text-tomato" /> {vendor.name}
                </h2>
                <p className="mt-1 text-[12px] text-muted">
                  {vendor.slug} · {vendor.schedule.intervals.length} weekly interval(s) · {vendor.schedule.exceptions.length} exception(s) · Asia/Kolkata
                </p>
              </div>
              <Pill tone={vendor.approvalStatus === 'APPROVED' ? 'good' : vendor.approvalStatus === 'PENDING' ? 'warn' : 'bad'}>
                {vendor.approvalStatus}
              </Pill>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[760px] text-left text-[12px]">
                <thead>
                  <tr>
                    {days.map((day) => <th key={day.value} scope="col" className={thClass}>{day.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {days.map((day) => {
                      const intervals = vendor.schedule.intervals.filter((entry) => entry.day === day.value);
                      return (
                        <td key={day.value} className="border-b border-line/70 px-3 py-3 align-top">
                          {intervals.length ? intervals.map((interval, index) => (
                            <span key={`${interval.startMinute}-${index}`} className="block whitespace-nowrap font-semibold">
                              {formatMinute(interval.startMinute)}–{formatMinute(interval.endMinute)}
                              {interval.endMinute <= interval.startMinute ? <span className="ml-1 text-[10px] font-normal text-muted">(overnight)</span> : null}
                            </span>
                          )) : <span className="text-muted">—</span>}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">Date exceptions</h3>
                {vendor.schedule.exceptions.length ? (
                  <ul className="mt-2 space-y-2">
                    {vendor.schedule.exceptions.map((exception) => (
                      <li key={exception.date} className="flex flex-wrap items-center gap-2 rounded-xl bg-warm/45 px-3 py-2 text-[12px]">
                        <span className="font-bold tabular-nums">{exception.date}</span>
                        <Pill tone={exception.closed ? 'bad' : 'good'}>{exception.closed ? 'Closed' : 'Open'}</Pill>
                        {exception.label ? <span className="text-muted">{exception.label}</span> : null}
                        {!exception.closed && exception.intervals.length ? (
                          <span className="text-muted">{exception.intervals.map((entry) => `${formatMinute(entry.startMinute)}–${formatMinute(entry.endMinute)}`).join(', ')}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-[12px] text-muted">None configured.</p>}
              </div>
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">Delivery windows</h3>
                {vendor.deliveryWindows.length ? (
                  <ul className="mt-2 space-y-2">
                    {vendor.deliveryWindows.map((window, index) => (
                      <li key={`${window.day}-${window.startMinute}-${index}`} className="text-[12px] text-ink-soft">
                        <span className="font-semibold">{days[window.day]?.label ?? 'Unknown day'}</span>{' '}
                        {formatMinute(window.startMinute)}–{formatMinute(window.endMinute)}
                        <span className="ml-1 text-muted">· {locationName(window.locationId)}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-[12px] text-muted">No location-specific windows configured; all active service areas apply.</p>}
              </div>
            </div>
          </section>
        ))}
        {!state.vendors.length ? <p className="rounded-[22px] border border-dashed border-line bg-surface px-5 py-10 text-center text-sm text-muted">No vendor schedules recorded.</p> : null}
      </div>
    </div>
  );
}
