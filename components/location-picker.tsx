'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { MapPin, Loader2 } from 'lucide-react';
import { setSelectedLocationAction } from '@/app/actions/location';
import { cn } from '@/lib/utils';
import type { CampusLocation } from '@/lib/types';

export function LocationPicker({
  locations,
  selectedId,
  variant = 'header',
}: {
  locations: Array<Pick<CampusLocation, 'id' | 'name' | 'kind'>>;
  selectedId: string;
  variant?: 'header' | 'hero';
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(selectedId);

  return (
    <label className={cn(
      'inline-flex items-center gap-2 rounded-full border font-semibold transition-colors',
      variant === 'hero'
        ? 'h-12 border-white/20 bg-white/10 px-4 text-sm text-white hover:bg-white/15'
        : 'h-10 border-line bg-surface px-3 text-[12px] text-ink hover:border-ink/25',
    )}>
      <MapPin size={variant === 'hero' ? 17 : 15} aria-hidden="true" />
      <span className="sr-only">Delivery location</span>
      {pending ? <Loader2 size={14} className="animate-spin" /> : null}
      <select
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          setValue(next);
          startTransition(async () => {
            await setSelectedLocationAction(next);
            router.refresh();
          });
        }}
        className="max-w-[130px] cursor-pointer appearance-none bg-transparent pr-1 outline-none [&>option]:text-ink"
      >
        {locations.filter((location) => location.kind !== 'other' || location.id === selectedId).map((location) => (
          <option key={location.id} value={location.id} className="text-ink">{location.name}</option>
        ))}
      </select>
    </label>
  );
}
