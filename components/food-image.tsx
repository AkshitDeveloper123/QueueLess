'use client';

import Image from 'next/image';
import { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { cn } from '@/lib/utils';

export function FoodImage({
  src,
  alt,
  className,
  sizes = '(max-width: 640px) 100vw, 400px',
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  loading?: 'lazy' | 'eager';
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn('relative overflow-hidden bg-warm', className)}>
      {failed || !src ? (
        <div className="flex h-full w-full items-center justify-center bg-[linear-gradient(135deg,#eae5db,#dde8dc)] text-ink-soft/50">
          <UtensilsCrossed size={28} aria-hidden="true" />
          <span className="sr-only">{alt} image unavailable</span>
        </div>
      ) : (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          loading={loading}
          className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
