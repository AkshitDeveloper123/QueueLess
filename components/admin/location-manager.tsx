'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Plus } from 'lucide-react';
import type { CampusLocation } from '@/lib/types';
import { adminSaveLocationAction, adminToggleLocationAction } from '@/app/actions/admin';
import { Button } from '@/components/ui/button';
import { Field, Input, Notice, Select, Switch } from '@/components/ui/primitives';
import { EmptyRow, Pill, tdClass, thClass } from '@/components/admin/admin-ui';
import { formatPaise } from '@/lib/utils';

type FormState = {
  name: string;
  kind: CampusLocation['kind'];
  travelMinutes: string;
  extraFee: string;
  handoffLabel: string;
};

const blankForm: FormState = { name: '', kind: 'hostel', travelMinutes: '10', extraFee: '0', handoffLabel: '' };

export function LocationManager({ locations, campusName }: { locations: CampusLocation[]; campusName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState<FormState>(blankForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.name.trim() || !form.handoffLabel.trim()) return;
    startTransition(async () => {
      const result = await adminSaveLocationAction({
        id: editingId ?? undefined,
        name: form.name.trim(),
        kind: form.kind,
        travelMinutes: Number(form.travelMinutes),
        extraFeePaise: Math.max(0, Math.round(Number(form.extraFee) * 100)),
        handoffLabel: form.handoffLabel.trim(),
      });
      setFailed(!result.ok);
      setFeedback(result.ok ? (editingId ? 'Location updated.' : 'Location created.') : result.error);
      if (result.ok) {
        setEditingId(null);
        setForm(blankForm);
      }
      router.refresh();
    });
  }

  function toggle(location: CampusLocation, active: boolean) {
    startTransition(async () => {
      const result = await adminToggleLocationAction(location.id, active);
      setFailed(!result.ok);
      setFeedback(result.ok ? `${location.name} is now ${active ? 'active' : 'inactive'}.` : result.error);
      router.refresh();
    });
  }

  function edit(location: CampusLocation) {
    setEditingId(location.id);
    setFeedback(null);
    setForm({
      name: location.name,
      kind: location.kind,
      travelMinutes: String(location.travelMinutesFromVendor),
      extraFee: (location.extraDeliveryFeePaise / 100).toFixed(2),
      handoffLabel: location.handoffPoints[0]?.label ?? '',
    });
  }

  return (
    <div>
      <form
        onSubmit={save}
        data-testid="admin-location-form"
        className="rounded-[22px] border border-line bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">{editingId ? 'Edit location' : 'Add a location'}</h2>
            <p className="mt-1 text-[12px] text-muted">Campus: {campusName} · times and fees are operator-configured sample values.</p>
          </div>
          {editingId ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => { setEditingId(null); setForm(blankForm); }}>
              <Plus size={14} /> New location
            </Button>
          ) : null}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Location name">
            <Input required minLength={2} value={form.name} onChange={(event) => set('name', event.target.value)} placeholder="e.g. BH3" />
          </Field>
          <Field label="Location type">
            <Select value={form.kind} onChange={(event) => set('kind', event.target.value as CampusLocation['kind'])}>
              <option value="hostel">Hostel</option>
              <option value="academic">Academic</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Handoff point label">
            <Input required value={form.handoffLabel} onChange={(event) => set('handoffLabel', event.target.value)} placeholder="e.g. BH3 main gate" />
          </Field>
          <Field label="Travel minutes from vendor">
            <Input required type="number" min={0} max={180} value={form.travelMinutes} onChange={(event) => set('travelMinutes', event.target.value)} />
          </Field>
          <Field label="Extra delivery fee (₹)">
            <Input required type="number" min={0} step="0.01" value={form.extraFee} onChange={(event) => set('extraFee', event.target.value)} />
          </Field>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={pending || !form.name.trim() || !form.handoffLabel.trim()} data-testid="admin-location-save">
            {pending ? 'Saving…' : editingId ? 'Save changes' : 'Create location'}
          </Button>
          <Button type="button" variant="ghost" disabled={pending} onClick={() => { setEditingId(null); setForm(blankForm); }}>
            Clear form
          </Button>
        </div>
        {feedback ? <Notice tone={failed ? 'error' : 'success'} className="mt-4">{feedback}</Notice> : null}
      </form>

      <div className="mt-7">
        <h2 className="font-display text-xl font-semibold">Configured locations</h2>
        <p className="mt-1 text-[12px] text-muted">
          Saving a location also adds it to every sample vendor&apos;s service areas. Inactive locations cannot be chosen at checkout.
        </p>
        <div className="overflow-x-auto rounded-[20px] border border-line bg-surface">
          <table className="w-full min-w-[780px] text-left text-[13px]">
            <thead>
              <tr>
                <th scope="col" className={thClass}>Location</th>
                <th scope="col" className={thClass}>Handoff point</th>
                <th scope="col" className={thClass}>Travel</th>
                <th scope="col" className={thClass}>Extra fee</th>
                <th scope="col" className={thClass}>Active</th>
                <th scope="col" className={thClass}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {locations.map((location) => (
                <tr key={location.id} data-testid={`admin-location-${location.id}`} className="hover:bg-warm/25">
                  <th scope="row" className={tdClass}>
                    <span className="font-bold">{location.name}</span>
                    <span className="mt-0.5 block"><Pill tone="neutral">{location.kind}</Pill></span>
                  </th>
                  <td className={tdClass}>{location.handoffPoints[0]?.label ?? <span className="text-muted">Not configured</span>}</td>
                  <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{location.travelMinutesFromVendor} min</td>
                  <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{formatPaise(location.extraDeliveryFeePaise)}</td>
                  <td className={tdClass}>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={location.active}
                        onChange={(value) => toggle(location, value)}
                        label={`${location.active ? 'Deactivate' : 'Activate'} ${location.name}`}
                      />
                      <span className="text-[11px] font-semibold text-muted">{location.active ? 'Active' : 'Inactive'}</span>
                    </div>
                  </td>
                  <td className={tdClass}>
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => edit(location)}>
                      <Pencil size={13} /> Edit
                    </Button>
                  </td>
                </tr>
              ))}
              {!locations.length ? <EmptyRow colSpan={6}>No locations configured.</EmptyRow> : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
