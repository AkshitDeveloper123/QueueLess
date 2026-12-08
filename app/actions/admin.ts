'use server';

import { revalidatePath } from 'next/cache';
import { requireViewer } from '@/server/auth';
import {
  adminSaveLocation, adminSetRiderStatus, adminSetVendorStatus,
  adminToggleLocation, resolveDispute,
} from '@/server/services';
import type { Rider, Vendor } from '@/lib/types';
import { runAction, type ActionResult } from './result';

const refresh = () => revalidatePath('/', 'layout');

export async function adminSetVendorStatusAction(vendorId: string, status: Vendor['approvalStatus']): Promise<ActionResult> {
  return runAction(async () => { await adminSetVendorStatus(await requireViewer(), vendorId, status); refresh(); });
}

export async function adminSetRiderStatusAction(riderId: string, status: Rider['approvalStatus']): Promise<ActionResult> {
  return runAction(async () => { await adminSetRiderStatus(await requireViewer(), riderId, status); refresh(); });
}

export async function adminSaveLocationAction(input: { id?: string; name: string; kind: 'hostel' | 'academic' | 'other'; travelMinutes: number; extraFeePaise: number; handoffLabel: string }): Promise<ActionResult> {
  return runAction(async () => { await adminSaveLocation(await requireViewer(), input); refresh(); });
}

export async function adminToggleLocationAction(locationId: string, active: boolean): Promise<ActionResult> {
  return runAction(async () => { await adminToggleLocation(await requireViewer(), locationId, active); refresh(); });
}

export async function resolveDisputeAction(disputeId: string, resolution: string): Promise<ActionResult> {
  return runAction(async () => { await resolveDispute(await requireViewer(), disputeId, resolution); refresh(); });
}
