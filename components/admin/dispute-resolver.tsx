'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, CircleAlert } from 'lucide-react';
import { resolveDisputeAction } from '@/app/actions/admin';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Field, Notice, Textarea } from '@/components/ui/primitives';
import { Pill } from '@/components/admin/admin-ui';
import { formatDateTime } from '@/lib/utils';
import type { Dispute } from '@/lib/types';

export type AdminDisputeRow = Pick<
  Dispute,
  'id' | 'orderId' | 'reason' | 'status' | 'resolution' | 'createdAt' | 'resolvedAt' | 'openedBy'
> & { orderCode: string; openedByLabel: string };

export function DisputeResolver({ disputes }: { disputes: AdminDisputeRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<AdminDisputeRow | null>(null);
  const [resolution, setResolution] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const openCount = disputes.filter((entry) => entry.status === 'OPEN').length;

  function submit() {
    if (!selected) return;
    const disputeId = selected.id;
    startTransition(async () => {
      const result = await resolveDisputeAction(disputeId, resolution.trim());
      setFailed(!result.ok);
      setFeedback(result.ok ? `Dispute ${disputeId} marked as resolved.` : result.error);
      if (result.ok) {
        setSelected(null);
        setResolution('');
      }
      router.refresh();
    });
  }

  return (
    <section id="disputes" data-testid="admin-disputes" className="mt-7 rounded-[22px] border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">Order disputes & support requests</h2>
          <p className="mt-1 text-[12px] text-muted">Reports are created from the student timeline or by riders after a failed delivery.</p>
        </div>
        <Pill tone={openCount ? 'bad' : 'good'}>{openCount} open</Pill>
      </div>

      {feedback ? <Notice tone={failed ? 'error' : 'success'} className="mt-4">{feedback}</Notice> : null}

      {!disputes.length ? (
        <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          No support requests recorded in the sample state.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line/70">
          {disputes.map((dispute) => (
            <li key={dispute.id} className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold">Order #{dispute.orderCode}</span>
                  <Pill tone={dispute.status === 'OPEN' ? 'bad' : 'good'}>
                    {dispute.status === 'OPEN' ? <CircleAlert size={11} className="mr-1" aria-hidden="true" /> : <CheckCircle2 size={11} className="mr-1" aria-hidden="true" />}
                    {dispute.status}
                  </Pill>
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">{dispute.reason}</p>
                <p className="mt-1 text-[11px] text-muted">
                  Opened by {dispute.openedByLabel} · {formatDateTime(dispute.createdAt)}
                  {dispute.resolvedAt ? ` · Resolved ${formatDateTime(dispute.resolvedAt)}` : ''}
                </p>
                {dispute.resolution ? (
                  <p className="mt-2 rounded-lg bg-sage/40 px-3 py-2 text-[12px] leading-relaxed text-ink-soft">
                    <span className="font-bold">Resolution:</span> {dispute.resolution}
                  </p>
                ) : null}
              </div>
              {dispute.status === 'OPEN' ? (
                <Button
                  size="sm"
                  variant="outline"
                  data-testid={`admin-dispute-open-${dispute.id}`}
                  onClick={() => { setSelected(dispute); setResolution(''); setFeedback(null); }}
                >
                  Resolve…
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={Boolean(selected)}
        onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={`Resolve dispute · #${selected?.orderCode ?? ''}`}
        description="The resolution is stored with the dispute and written to the audit log."
      >
        <Field label="Resolution note" hint="Describe the outcome for operations. At least 5 characters are required.">
          <Textarea
            value={resolution}
            onChange={(event) => setResolution(event.target.value)}
            placeholder="e.g. Refund arranged directly with the vendor; rider coached on handoff procedure"
            minLength={5}
          />
        </Field>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setSelected(null)}>Cancel</Button>
          <Button data-testid="admin-dispute-resolve" disabled={pending || resolution.trim().length < 5} onClick={submit}>
            {pending ? 'Saving…' : 'Confirm resolution'}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
