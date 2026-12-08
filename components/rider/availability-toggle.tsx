'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setRiderAvailabilityAction } from '@/app/actions/rider';
import { Notice } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

export function AvailabilityToggle({
  riderId,
  available,
  compact = false,
}: {
  riderId: string;
  available: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(available, (_current, next: boolean) => next);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  function toggle() {
    const next = !optimistic;
    setFeedback(null);
    startTransition(async () => {
      setOptimistic(next);
      const result = await setRiderAvailabilityAction(riderId, next);
      if (result.ok) {
        setFeedback({
          tone: 'success',
          text: next ? 'You are available for new offers.' : 'Offers are paused until you switch back on.',
        });
        router.refresh();
      } else {
        setFeedback({ tone: 'error', text: result.error });
      }
    });
  }

  return (
    <div className={cn('flex flex-col gap-2', compact ? 'items-end' : 'items-start')}>
      <div className="flex items-center gap-3">
        {!compact ? (
          <div>
            <p className="text-[13px] font-bold">Availability</p>
            <p className="text-[11px] text-muted">{optimistic ? 'New offers can reach you' : 'New offers are paused'}</p>
          </div>
        ) : null}
        <button
          type="button"
          role="switch"
          aria-checked={optimistic}
          aria-label={optimistic ? 'Set availability to unavailable' : 'Set availability to available'}
          disabled={pending}
          onClick={toggle}
          className={cn(
            'flex h-11 min-w-[78px] items-center rounded-full border p-1 transition-colors disabled:opacity-60',
            compact ? 'border-white/20 bg-white/10' : 'border-line bg-warm',
            optimistic ? 'justify-end border-sage-deep/40 bg-sage-deep/25' : 'justify-start',
          )}
        >
          <span className={cn(
            'flex h-9 w-9 items-center justify-center rounded-full text-[10px] font-black shadow transition-colors',
            optimistic ? 'bg-sage-deep text-white' : compact ? 'bg-white/80 text-ink' : 'bg-surface text-muted',
          )}>
            {optimistic ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>
      {feedback ? <div role="status" className="w-full max-w-xs"><Notice tone={feedback.tone}>{feedback.text}</Notice></div> : null}
    </div>
  );
}
