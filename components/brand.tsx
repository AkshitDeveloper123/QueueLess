import Link from 'next/link';
import { cn } from '@/lib/utils';

export function QueueMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className={cn('h-9 w-9', className)}>
      <rect width="40" height="40" rx="12" fill="#20241F" />
      <path d="M11 13.5h18M11 20h13M11 26.5h8" stroke="#F8F6F0" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="28.5" cy="26.5" r="3.4" fill="#E65B3D" />
    </svg>
  );
}

export function Brand({
  href = '/',
  compact = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link href={href} className={cn('group inline-flex items-center gap-2.5', className)} aria-label="QueueLess home">
      <QueueMark className="transition-transform duration-300 group-hover:-rotate-6" />
      {!compact ? (
        <span className="font-display text-[21px] font-semibold tracking-[-0.03em] text-ink">
          Queue<span className="text-tomato">Less</span>
        </span>
      ) : null}
    </Link>
  );
}
