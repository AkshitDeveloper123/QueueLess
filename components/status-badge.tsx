import { CircleCheck, CirclePause, Clock3, PackageCheck, Truck, XCircle } from 'lucide-react';
import type { OpenState } from '@/lib/types';
import type { OrderStatus } from '@/lib/types';
import { STATUS_LABELS } from '@/lib/state-machine';
import { cn } from '@/lib/utils';

const tones: Record<string, string> = {
  open: 'bg-sage text-sage-deep',
  paused: 'bg-amber-50 text-amber-800',
  closed: 'bg-warm text-ink-soft',
  active: 'bg-[#e8f0ea] text-[#35604a]',
  done: 'bg-[#e9f1f5] text-[#315c70]',
  bad: 'bg-red-50 text-red-700',
};

export function OpenStatusBadge({ state, compact = false }: { state: OpenState; compact?: boolean }) {
  const tone = state.open ? 'open' : state.paused ? 'paused' : 'closed';
  const label = state.open ? 'Open · accepting orders' : state.paused ? 'Temporarily paused' : 'Closed';
  const Icon = state.open ? CircleCheck : state.paused ? CirclePause : Clock3;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold', tones[tone])}>
      <Icon size={13} className="status-dot" aria-hidden="true" />
      {compact ? (state.open ? 'Open' : state.paused ? 'Paused' : 'Closed') : label}
    </span>
  );
}

const orderTones: Partial<Record<OrderStatus, keyof typeof tones>> = {
  PLACED: 'paused',
  ACCEPTED: 'active',
  PREPARING: 'paused',
  READY_FOR_PICKUP: 'done',
  PICKED_UP: 'done',
  ON_THE_WAY: 'done',
  ARRIVED: 'done',
  DELIVERED: 'open',
  REJECTED: 'bad',
  CANCELLED: 'bad',
  DELIVERY_FAILED: 'bad',
};

export function OrderStatusBadge({ status, showIcon = true }: { status: OrderStatus; showIcon?: boolean }) {
  const Icon = status === 'DELIVERED' ? CircleCheck
    : status === 'PLACED' ? Clock3
      : ['PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(status) ? Truck
        : status === 'READY_FOR_PICKUP' ? PackageCheck
          : ['REJECTED', 'CANCELLED', 'DELIVERY_FAILED'].includes(status) ? XCircle : Clock3;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold', tones[orderTones[status] ?? 'closed'])}>
      {showIcon ? <Icon size={13} aria-hidden="true" /> : null}
      {STATUS_LABELS[status]}
    </span>
  );
}
