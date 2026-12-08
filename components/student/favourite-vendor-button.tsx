'use client';

import { useState, useTransition } from 'react';
import { Heart } from 'lucide-react';
import { toggleFavouriteAction } from '@/app/actions/student';
import { Button } from '@/components/ui/button';

export function FavouriteVendorButton({ vendorId, initial, disabled }: { vendorId: string; initial: boolean; disabled?: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={disabled || pending}
      onClick={() => startTransition(async () => {
        const result = await toggleFavouriteAction('vendor', vendorId);
        if (result.ok) setSaved((value) => !value);
      })}
    >
      <Heart size={16} fill={saved ? 'currentColor' : 'none'} className={saved ? 'text-tomato' : ''} />
      {saved ? 'Saved' : 'Save vendor'}
    </Button>
  );
}
