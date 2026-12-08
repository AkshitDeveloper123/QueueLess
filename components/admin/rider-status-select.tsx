'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { adminSetRiderStatusAction } from '@/app/actions/admin';
import { Notice, Select } from '@/components/ui/primitives';
import type { Rider } from '@/lib/types';

const statuses: Rider['approvalStatus'][] = ['PENDING', 'APPROVED', 'SUSPENDED'];

export function RiderStatusSelect({
  riderId,
  riderName,
  status,
}: {
  riderId: string;
  riderName: string;
  status: Rider['approvalStatus'];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  function change(next: Rider['approvalStatus']) {
    if (next === status) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await adminSetRiderStatusAction(riderId, next);
      setFailed(!result.ok);
      setFeedback(result.ok ? `Approval set to ${next.toLowerCase()}.` : result.error);
      router.refresh();
    });
  }

  return (
    <div className="space-y-1.5">
      <Select
        aria-label={`Approval status for ${riderName}`}
        value={status}
        disabled={pending}
        onChange={(event) => change(event.target.value as Rider['approvalStatus'])}
        data-testid={`admin-rider-status-${riderId}`}
        className="h-9 w-[134px] px-2.5 text-[12px]"
      >
        {statuses.map((entry) => (
          <option key={entry} value={entry}>{entry[0] + entry.slice(1).toLowerCase()}</option>
        ))}
      </Select>
      {feedback ? (
        <Notice tone={failed ? 'error' : 'success'} className="max-w-[150px] px-2 py-1.5 text-[11px] leading-snug">
          {feedback}
        </Notice>
      ) : null}
    </div>
  );
}
