'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import type { DemoIdentity } from '@/lib/types';
import { signInAs } from '@/app/actions/auth';
import { cn } from '@/lib/utils';

export function RoleSwitcher({ identities, currentUserId, compact = false }: {
  identities: DemoIdentity[];
  currentUserId?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const current = identities.find((identity) => identity.userId === currentUserId);

  function choose(userId: string) {
    setOpen(false);
    startTransition(async () => {
      const result = await signInAs(userId);
      if (result.ok) router.push(result.data.redirectTo);
      router.refresh();
    });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="listbox"
        data-testid="demo-role-switcher"
        className={cn(
          'inline-flex h-8 items-center gap-2 rounded-full border border-ink/15 bg-surface/80 px-3 text-[11px] font-bold text-ink transition-colors hover:bg-surface',
          compact && 'h-9 px-3 text-xs',
        )}
      >
        {pending ? <Loader2 size={13} className="animate-spin" /> : null}
        <span className="max-w-[150px] truncate">{current?.label ?? 'Switch role'}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="listbox"
          aria-label="Demonstration role"
          className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-lift"
        >
          {identities.map((identity) => (
            <button
              key={identity.key}
              type="button"
              role="option"
              aria-selected={identity.userId === currentUserId}
              onClick={() => choose(identity.userId)}
              data-testid={`demo-role-${identity.key}`}
              className={cn(
                'flex w-full flex-col items-start rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-warm/70',
                identity.userId === currentUserId && 'bg-sage/60',
              )}
            >
              <span className="text-[13px] font-bold">{identity.label}</span>
              <span className="text-[11px] text-muted">{identity.description}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
