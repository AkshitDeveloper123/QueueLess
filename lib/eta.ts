import type { EtaWindow, Order, Vendor } from './types';

export interface EtaInputs {
  vendor: Vendor;
  travelMinutes: number;
  queueAhead: number;
  now?: Date;
  manualPrepMinutes?: number;
  riderStatus?: 'OFFERED' | 'ACCEPTED' | 'PICKED_UP' | 'ON_THE_WAY' | 'ARRIVED' | undefined;
}

/**
 * Deterministic, explainable ETA. No random component and no claim of a guarantee.
 * The window widens with queue depth and is re-computed on every operational update.
 */
export function computeEtaWindow(inputs: EtaInputs): EtaWindow {
  const now = inputs.now ?? new Date();
  const prep = inputs.manualPrepMinutes ?? inputs.vendor.prepTimeMinutes;
  const queueLoad = Math.min(inputs.queueAhead, 6) * 4;
  const riderBuffer = inputs.riderStatus === 'OFFERED' ? 8 : inputs.riderStatus === 'ACCEPTED' ? 3 : 0;
  const estimateMinutes = Math.max(10, prep + queueLoad + inputs.travelMinutes + riderBuffer);
  const spread = Math.max(5, Math.round(estimateMinutes * 0.15));
  const basis = [
    `Vendor prep estimate: ${prep} min`,
    queueLoad ? `Queue ahead: ${Math.min(inputs.queueAhead, 6)} orders` : 'No queue delay detected',
    `Campus travel estimate: ${inputs.travelMinutes} min`,
  ];
  if (riderBuffer) basis.push(`Rider state: ${inputs.riderStatus?.toLowerCase()}`);
  return {
    earliest: new Date(now.getTime() + (estimateMinutes - spread) * 60000).toISOString(),
    latest: new Date(now.getTime() + (estimateMinutes + spread) * 60000).toISOString(),
    updatedAt: now.toISOString(),
    basis,
    estimateMinutes,
  };
}

export function formatEtaWindow(eta: EtaWindow): string {
  const format = (iso: string) =>
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  return `${format(eta.earliest)} – ${format(eta.latest)}`;
}

export function refreshOrderEta(order: Order, vendor: Vendor, travelMinutes: number, now = new Date()): EtaWindow {
  const status = order.status;
  if (status === 'DELIVERED' || status === 'CANCELLED' || status === 'REJECTED' || status === 'DELIVERY_FAILED') {
    return order.eta;
  }
  return computeEtaWindow({
    vendor,
    travelMinutes,
    queueAhead: 0,
    now,
    manualPrepMinutes: order.prepMinutes,
    riderStatus: order.status === 'PICKED_UP' || order.status === 'ON_THE_WAY' ? 'ON_THE_WAY' : undefined,
  });
}
