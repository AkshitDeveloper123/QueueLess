'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Bike, Plus } from 'lucide-react';
import type { DeliveryAssignment, Rider } from '@/lib/types';
import { vendorSaveRiderAction, vendorToggleRiderAction } from '@/app/actions/vendor';
import { Button } from '@/components/ui/button';
import { Field, Input, Notice, Switch } from '@/components/ui/primitives';

export function RiderManager({ vendorId, riders, assignments }: {
  vendorId: string;
  riders: Rider[];
  assignments: DeliveryAssignment[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', active: true, available: true });

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_0.7fr]">
      <div>
        {feedback ? <Notice className="mb-5">{feedback}</Notice> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {riders.map((rider) => {
            const active = assignments.filter((entry) => entry.riderId === rider.id && ['OFFERED', 'ACCEPTED', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(entry.status));
            const completed = assignments.filter((entry) => entry.riderId === rider.id && entry.status === 'COMPLETED').length;
            return (
              <article key={rider.id} className="rounded-[22px] border border-line bg-surface p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink text-sm font-bold text-white">{rider.name[0]}</div>
                  <div className="flex-1"><p className="text-sm font-bold">{rider.name}</p><p className="text-[11px] text-muted">{rider.phone ?? 'No contact on file'}</p></div>
                  <Bike size={17} className="text-tomato" />
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{rider.approvalStatus} · {active.length} active · {completed} completed</span>
                  <Switch checked={rider.active} onChange={(value) => startTransition(async () => {
                    const result = await vendorToggleRiderAction(rider.id, value);
                    setFeedback(result.ok ? 'Rider status updated.' : result.error);
                    router.refresh();
                  })} label={`${rider.name} active`} />
                </div>
              </article>
            );
          })}
          {!riders.length ? <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">No riders registered for this vendor.</p> : null}
        </div>
      </div>
      <aside className="h-fit rounded-[24px] border border-line bg-surface p-5">
        <h2 className="font-display text-xl font-semibold">Add a delivery partner</h2>
        <p className="mt-2 text-[12px] leading-relaxed text-muted">Demo registration creates a rider account owned by this vendor. Production onboarding requires an authorised staff creation flow and admin approval.</p>
        <div className="mt-5 space-y-4">
          <Field label="Name"><Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
          <Field label="Phone (optional)"><Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
          <Button disabled={pending || !form.name.trim() || !form.email.includes('@')} onClick={() => startTransition(async () => {
            const result = await vendorSaveRiderAction(vendorId, form);
            setFeedback(result.ok ? 'Rider added to this vendor.' : result.error);
            if (result.ok) setForm({ name: '', email: '', phone: '', active: true, available: true });
            router.refresh();
          })}><Plus size={15} /> Add rider</Button>
        </div>
      </aside>
    </div>
  );
}
