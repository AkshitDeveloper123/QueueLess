'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import type { OrderStatus, PaymentStatus } from '@/lib/types';
import { STATUS_LABELS } from '@/lib/state-machine';
import { Input, Select } from '@/components/ui/primitives';
import { EmptyRow, Pill, tdClass, thClass } from '@/components/admin/admin-ui';
import { formatDateTime, formatPaise } from '@/lib/utils';

export type AdminOrderRow = {
  id: string;
  code: string;
  createdAt: string;
  customer: string;
  vendorId: string;
  vendor: string;
  status: OrderStatus;
  totalPaise: number;
  paymentStatus: PaymentStatus;
  paymentMethod: 'cash' | 'upi';
  rider: string;
  disputeStatus: 'OPEN' | 'RESOLVED' | null;
};

const statusOptions = Object.keys(STATUS_LABELS) as OrderStatus[];

export function OrderFilters({
  rows,
  vendors,
}: {
  rows: AdminOrderRow[];
  vendors: Array<{ id: string; name: string }>;
}) {
  const [status, setStatus] = useState<'ALL' | OrderStatus>('ALL');
  const [vendorId, setVendorId] = useState('ALL');
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (status !== 'ALL' && row.status !== status) return false;
      if (vendorId !== 'ALL' && row.vendorId !== vendorId) return false;
      if (!needle) return true;
      return [row.code, row.customer, row.vendor, row.rider, row.id]
        .some((value) => value.toLowerCase().includes(needle));
    });
  }, [rows, status, vendorId, query]);

  return (
    <div data-testid="admin-orders-table">
      <div className="mt-5 flex flex-wrap items-end gap-3 rounded-[20px] border border-line bg-surface p-4">
        <label className="min-w-[180px] flex-1 space-y-1.5">
          <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-muted">Search orders</span>
          <span className="relative block">
            <Search size={15} className="pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Code, customer, vendor or rider"
              aria-label="Search orders by code, customer, vendor or rider"
              className="pl-9"
            />
          </span>
        </label>
        <label className="w-full space-y-1.5 sm:w-56">
          <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-muted">Status</span>
          <Select value={status} onChange={(event) => setStatus(event.target.value as 'ALL' | OrderStatus)} aria-label="Filter orders by status">
            <option value="ALL">All statuses</option>
            {statusOptions.map((entry) => <option key={entry} value={entry}>{STATUS_LABELS[entry]}</option>)}
          </Select>
        </label>
        <label className="w-full space-y-1.5 sm:w-56">
          <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-muted">Vendor</span>
          <Select value={vendorId} onChange={(event) => setVendorId(event.target.value)} aria-label="Filter orders by vendor">
            <option value="ALL">All vendors</option>
            {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
          </Select>
        </label>
        <p className="ml-auto pb-3 text-[12px] font-semibold text-muted" role="status">
          Showing {shown.length} of {rows.length} orders
        </p>
      </div>

      <div className="overflow-x-auto rounded-[20px] border border-line bg-surface">
        <table className="w-full min-w-[1120px] text-left text-[13px]">
          <thead>
            <tr>
              <th scope="col" className={thClass}>Order</th>
              <th scope="col" className={thClass}>Customer</th>
              <th scope="col" className={thClass}>Vendor</th>
              <th scope="col" className={thClass}>Status</th>
              <th scope="col" className={thClass}>Total</th>
              <th scope="col" className={thClass}>Payment</th>
              <th scope="col" className={thClass}>Rider</th>
              <th scope="col" className={thClass}>Dispute</th>
              <th scope="col" className={thClass}>Timeline</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id} data-testid={`admin-order-${row.code}`} className="hover:bg-warm/25">
                <th scope="row" className={`${tdClass} whitespace-nowrap`}>
                  <span className="font-bold">#{row.code}</span>
                  <span className="mt-0.5 block text-[11px] font-normal text-muted">{formatDateTime(row.createdAt)}</span>
                </th>
                <td className={tdClass}>{row.customer}</td>
                <td className={`${tdClass} min-w-[150px]`}>{row.vendor}</td>
                <td className={tdClass}><Pill tone={row.status === 'DELIVERED' ? 'good' : ['REJECTED', 'CANCELLED', 'DELIVERY_FAILED'].includes(row.status) ? 'bad' : 'info'}>{STATUS_LABELS[row.status]}</Pill></td>
                <td className={`${tdClass} whitespace-nowrap font-bold tabular-nums`}>{formatPaise(row.totalPaise)}</td>
                <td className={tdClass}>
                  <Pill tone={row.paymentStatus === 'PAID' ? 'good' : row.paymentStatus === 'PENDING_VERIFICATION' ? 'warn' : 'neutral'}>
                    {row.paymentStatus.replaceAll('_', ' ')}
                  </Pill>
                  <span className="mt-1 block text-[11px] text-muted">{row.paymentMethod === 'cash' ? 'Cash at handoff' : 'UPI to vendor'}</span>
                </td>
                <td className={tdClass}>{row.rider}</td>
                <td className={tdClass}>
                  {row.disputeStatus === 'OPEN' ? <Pill tone="bad">Open</Pill>
                    : row.disputeStatus === 'RESOLVED' ? <Pill tone="neutral">Resolved</Pill>
                      : <span className="text-muted">None</span>}
                </td>
                <td className={tdClass}>
                  <Link href={`/orders/${row.id}`} className="whitespace-nowrap text-xs font-bold text-tomato hover:underline" aria-label={`Open timeline for order ${row.code}`}>
                    Inspect →
                  </Link>
                </td>
              </tr>
            ))}
            {!shown.length ? <EmptyRow colSpan={9}>No orders match the current filters.</EmptyRow> : null}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        Timelines open the shared read-only order view available to admins. Delivery verification codes are deliberately not displayed in the admin console.
      </p>
    </div>
  );
}
