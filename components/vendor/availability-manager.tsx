'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarOff, Clock3 } from 'lucide-react';
import type { Vendor } from '@/lib/types';
import { addScheduleExceptionAction, updateVendorScheduleAction, updateVendorSettingsAction } from '@/app/actions/vendor';
import { Button } from '@/components/ui/button';
import { Field, Input, Notice, Switch } from '@/components/ui/primitives';
import { getVendorOpenState, weekdayLabels } from '@/lib/schedule';

const toTime = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const toMinute = (value: string) => {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
};

export function AvailabilityManager({ vendor }: { vendor: Vendor }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [settings, setSettings] = useState({
    acceptingOrders: vendor.acceptingOrders,
    paused: vendor.paused,
    pauseReason: vendor.pauseReason ?? '',
    deliveryEnabled: vendor.deliveryEnabled,
    minOrderPaise: vendor.minOrderPaise,
    deliveryFeePaise: vendor.deliveryFeePaise,
    prepTimeMinutes: vendor.prepTimeMinutes,
    capacity: vendor.capacity,
    cash: vendor.paymentMethods.includes('cash'),
    upi: vendor.paymentMethods.includes('upi'),
  });
  const [intervals, setIntervals] = useState(() => weekdayLabels().map((day) => {
    const existing = vendor.schedule.intervals.find((entry) => entry.day === day.value);
    return { day: day.value, start: toTime(existing?.startMinute ?? 600), end: toTime(existing?.endMinute ?? 1320) };
  }));
  const [exception, setException] = useState({ date: '', closed: true, label: '' });
  const preview = getVendorOpenState({ ...vendor, ...settings, paymentMethods: [] } as Vendor);

  function saveSettings() {
    startTransition(async () => {
      const result = await updateVendorSettingsAction(vendor.id, settings);
      setFeedback(result.ok ? 'Availability settings saved.' : result.error);
      router.refresh();
    });
  }

  function saveSchedule() {
    startTransition(async () => {
      const result = await updateVendorScheduleAction(vendor.id, intervals.map((entry) => ({ day: entry.day, startMinute: toMinute(entry.start), endMinute: toMinute(entry.end) })));
      setFeedback(result.ok ? 'Weekly hours saved in Asia/Kolkata.' : result.error);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_0.8fr]">
      <div className="space-y-6">
        {feedback ? <Notice>{feedback}</Notice> : null}
        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold">Order controls</h2>
          <p className="mt-1 text-[12px] text-muted">A paused shop is different from a closed shop. Customers see the distinction.</p>
          <div className="mt-5 divide-y divide-line/70">
            {[
              { key: 'acceptingOrders' as const, title: 'Accepting orders', detail: 'Allow new orders during configured hours.' },
              { key: 'paused' as const, title: 'Temporarily paused', detail: 'Kitchen is overloaded — stop new orders without changing hours.' },
              { key: 'deliveryEnabled' as const, title: 'Delivery enabled', detail: 'Allow delivery to configured campus locations.' },
            ].map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-4 py-4">
                <div><p className="text-sm font-bold">{row.title}</p><p className="mt-1 text-[12px] text-muted">{row.detail}</p></div>
                <Switch checked={settings[row.key]} onChange={(value) => setSettings({ ...settings, [row.key]: value })} label={row.title} />
              </div>
            ))}
          </div>
          {settings.paused ? <Field label="Pause reason (shown to customers)" className="mt-4"><Input value={settings.pauseReason} onChange={(event) => setSettings({ ...settings, pauseReason: event.target.value })} placeholder="e.g. Kitchen at capacity until 8 PM" /></Field> : null}
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Min order (₹)"><Input type="number" min={0} value={settings.minOrderPaise / 100} onChange={(event) => setSettings({ ...settings, minOrderPaise: Math.round(Number(event.target.value) * 100) })} /></Field>
            <Field label="Delivery fee (₹)"><Input type="number" min={0} value={settings.deliveryFeePaise / 100} onChange={(event) => setSettings({ ...settings, deliveryFeePaise: Math.round(Number(event.target.value) * 100) })} /></Field>
            <Field label="Prep estimate (min)"><Input type="number" min={5} max={180} value={settings.prepTimeMinutes} onChange={(event) => setSettings({ ...settings, prepTimeMinutes: Number(event.target.value) })} /></Field>
            <Field label="Order capacity"><Input type="number" min={0} max={500} value={settings.capacity} onChange={(event) => setSettings({ ...settings, capacity: Number(event.target.value) })} /></Field>
          </div>
          <div className="mt-5 flex gap-5 border-t border-line pt-4">
            {[{ key: 'cash' as const, label: 'Cash at handoff' }, { key: 'upi' as const, label: 'UPI paid to vendor' }].map((method) => (
              <label key={method.key} className="flex items-center gap-2 text-[13px] font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#E65B3D]" checked={settings[method.key]} onChange={(event) => setSettings({ ...settings, [method.key]: event.target.checked })} />{method.label}</label>
            ))}
          </div>
          <Button className="mt-5" disabled={pending} onClick={saveSettings}>Save order controls</Button>
        </section>

        <section className="rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-2"><Clock3 size={18} className="text-tomato" /><h2 className="font-display text-xl font-semibold">Weekly hours</h2></div>
          <p className="mt-1 text-[12px] text-muted">All values use Asia/Kolkata. An end time earlier than the start time represents an overnight window.</p>
          <div className="mt-5 space-y-2">
            {intervals.map((entry, index) => (
              <div key={entry.day} className="grid grid-cols-[70px_1fr_1fr] items-center gap-2">
                <span className="text-[12px] font-bold">{weekdayLabels()[index].label}</span>
                <Input type="time" aria-label={`${weekdayLabels()[index].label} opening time`} value={entry.start} onChange={(event) => setIntervals(intervals.map((row, rowIndex) => rowIndex === index ? { ...row, start: event.target.value } : row))} />
                <Input type="time" aria-label={`${weekdayLabels()[index].label} closing time`} value={entry.end} onChange={(event) => setIntervals(intervals.map((row, rowIndex) => rowIndex === index ? { ...row, end: event.target.value } : row))} />
              </div>
            ))}
          </div>
          <Button className="mt-5" variant="outline" disabled={pending} onClick={saveSchedule}>Save weekly hours</Button>
        </section>
      </div>

      <aside className="space-y-6">
        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Current customer view</h2>
          <p className="mt-3 font-display text-2xl font-semibold">{preview.open ? 'Open & accepting' : preview.paused ? 'Temporarily paused' : 'Closed'}</p>
          <p className="mt-2 text-[13px] text-muted">{preview.reason}</p>
          {preview.nextOpenAt ? <p className="mt-3 text-[11px] text-muted">Next configured opening: {new Date(preview.nextOpenAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })} IST</p> : null}
        </section>
        <section className="rounded-[24px] border border-line bg-surface p-5">
          <div className="flex items-center gap-2"><CalendarOff size={18} className="text-tomato" /><h2 className="font-display text-xl font-semibold">Date exception</h2></div>
          <p className="mt-1 text-[12px] text-muted">Close or alter service for a specific IST date.</p>
          <div className="mt-4 space-y-4">
            <Field label="Date"><Input type="date" value={exception.date} onChange={(event) => setException({ ...exception, date: event.target.value })} /></Field>
            <label className="flex items-center gap-2 text-[13px] font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#E65B3D]" checked={exception.closed} onChange={(event) => setException({ ...exception, closed: event.target.checked })} />Mark as closed</label>
            <Field label="Label (optional)"><Input value={exception.label} onChange={(event) => setException({ ...exception, label: event.target.value })} placeholder="e.g. Campus event" /></Field>
            <Button variant="outline" disabled={pending || !exception.date} onClick={() => startTransition(async () => {
              const result = await addScheduleExceptionAction(vendor.id, exception.date, exception.closed, exception.label);
              setFeedback(result.ok ? 'Exception saved.' : result.error);
              router.refresh();
            })}>Save exception</Button>
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Configured exceptions</p>
            {vendor.schedule.exceptions.length ? vendor.schedule.exceptions.map((entry) => <p key={entry.date} className="mt-2 text-[12px] text-ink-soft">{entry.date} · {entry.closed ? 'Closed' : 'Open'} {entry.label ? `· ${entry.label}` : ''}</p>) : <p className="mt-2 text-[12px] text-muted">None configured.</p>}
          </div>
        </section>
        <section className="rounded-[24px] border border-line bg-surface p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Service areas</h2>
          <p className="mt-3 text-[13px] leading-relaxed text-muted">Locations are managed by platform administrators. This vendor currently serves {vendor.serviceLocationIds.length} configured location(s).</p>
        </section>
      </aside>
    </div>
  );
}
