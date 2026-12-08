'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RotateCcw } from 'lucide-react';
import { reorderAction } from '@/app/actions/student';
import { Button } from '@/components/ui/button';

export function ReorderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="text-right">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => startTransition(async () => {
          const result = await reorderAction(orderId);
          if (result.ok) {
            if (result.data.skipped.length) setError(`${result.data.skipped.join(', ')} unavailable`);
            router.push('/cart');
          } else setError(result.error);
        })}
      >
        <RotateCcw size={13} /> {pending ? 'Adding…' : 'Reorder'}
      </Button>
      {error ? <p className="mt-1 max-w-[150px] text-[10px] text-amber-700" role="alert">{error}</p> : null}
    </div>
  );
}
