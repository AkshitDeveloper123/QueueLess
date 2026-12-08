import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function AdminHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">{eyebrow}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info';

const tones: Record<Tone, string> = {
  neutral: 'bg-warm text-ink-soft',
  good: 'bg-sage text-sage-deep',
  warn: 'bg-amber-50 text-amber-800',
  bad: 'bg-red-50 text-red-700',
  info: 'bg-[#e9f1f5] text-[#315c70]',
};

export function Pill({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold', tones[tone], className)}>
      {children}
    </span>
  );
}

export function TableFrame({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mt-5 overflow-x-auto rounded-[20px] border border-line bg-surface', className)}>{children}</div>;
}

export const thClass =
  'whitespace-nowrap border-b border-line bg-warm/40 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-muted';
export const tdClass = 'border-b border-line/70 px-4 py-3 align-middle';

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-muted">
        {children}
      </td>
    </tr>
  );
}
