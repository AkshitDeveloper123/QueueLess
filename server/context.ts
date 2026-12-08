import 'server-only';
import { AppError } from '@/lib/errors';
import type { Vendor, VendorMembership, Viewer } from '@/lib/types';
import { getState } from './data';

export async function getVendorContext(viewer: Viewer): Promise<{ vendorId: string; vendor: Vendor; membership: VendorMembership }> {
  const membership = viewer.memberships.find((entry) => entry.active);
  if (!membership) throw new AppError('No active vendor membership is associated with this account.', 'FORBIDDEN', 403);
  const state = await getState();
  const vendor = state.vendors.find((entry) => entry.id === membership.vendorId);
  if (!vendor) throw new AppError('Vendor not found.', 'NOT_FOUND', 404);
  return { vendorId: membership.vendorId, vendor, membership };
}
