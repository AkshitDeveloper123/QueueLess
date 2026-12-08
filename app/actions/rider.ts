'use server';

import { revalidatePath } from 'next/cache';
import { requireViewer } from '@/server/auth';
import {
  riderComplete, riderDeliveryFailed, riderPickup, riderProgress,
  riderRespond, setRiderAvailability,
} from '@/server/services';
import { runAction, type ActionResult } from './result';

const refresh = () => revalidatePath('/', 'layout');

export async function riderRespondAction(assignmentId: string, accept: boolean): Promise<ActionResult> {
  return runAction(async () => { await riderRespond(await requireViewer(), assignmentId, accept); refresh(); });
}

export async function riderPickupAction(orderId: string): Promise<ActionResult> {
  return runAction(async () => { await riderPickup(await requireViewer(), orderId); refresh(); });
}

export async function riderProgressAction(orderId: string, status: 'ON_THE_WAY' | 'ARRIVED'): Promise<ActionResult> {
  return runAction(async () => { await riderProgress(await requireViewer(), orderId, status); refresh(); });
}

export async function riderDeliveryFailedAction(orderId: string, reason: string): Promise<ActionResult> {
  return runAction(async () => { await riderDeliveryFailed(await requireViewer(), orderId, reason); refresh(); });
}

export async function riderCompleteAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => { await riderComplete(await requireViewer(), input); refresh(); });
}

export async function setRiderAvailabilityAction(riderId: string, available: boolean): Promise<ActionResult> {
  return runAction(async () => { await setRiderAvailability(await requireViewer(), riderId, available); refresh(); });
}
