'use server';

import { revalidatePath } from 'next/cache';
import { requireViewer } from '@/server/auth';
import {
  addCategory, addScheduleException, assignRider, deleteMenuItem, saveMenuItem,
  updateMenuAvailability, updateVendorSchedule, updateVendorSettings, vendorRejectOrder,
  vendorSaveRider, vendorToggleRider, vendorUpdateOrder, verifyPayment,
} from '@/server/services';
import type { OrderStatus } from '@/lib/types';
import { runAction, type ActionResult } from './result';

const refresh = () => revalidatePath('/', 'layout');

export async function vendorUpdateOrderAction(orderId: string, status: OrderStatus, note?: string, prepMinutes?: number): Promise<ActionResult> {
  return runAction(async () => { await vendorUpdateOrder(await requireViewer(), orderId, status, note, prepMinutes); refresh(); });
}

export async function vendorRejectOrderAction(orderId: string, reason: string): Promise<ActionResult> {
  return runAction(async () => { await vendorRejectOrder(await requireViewer(), orderId, reason); refresh(); });
}

export async function assignRiderAction(orderId: string, riderId: string): Promise<ActionResult> {
  return runAction(async () => { await assignRider(await requireViewer(), orderId, riderId); refresh(); });
}

export async function verifyPaymentAction(orderId: string): Promise<ActionResult> {
  return runAction(async () => { await verifyPayment(await requireViewer(), orderId); refresh(); });
}

export async function toggleMenuItemAction(itemId: string, available: boolean): Promise<ActionResult> {
  return runAction(async () => { await updateMenuAvailability(await requireViewer(), itemId, available); refresh(); });
}

export async function saveMenuItemAction(vendorId: string, input: unknown, itemId?: string): Promise<ActionResult<string>> {
  return runAction(async () => {
    const item = await saveMenuItem(await requireViewer(), vendorId, input, itemId);
    refresh();
    return item.id;
  });
}

export async function deleteMenuItemAction(itemId: string): Promise<ActionResult> {
  return runAction(async () => { await deleteMenuItem(await requireViewer(), itemId); refresh(); });
}

export async function addCategoryAction(vendorId: string, name: string): Promise<ActionResult> {
  return runAction(async () => { await addCategory(await requireViewer(), vendorId, name); refresh(); });
}

export async function updateVendorSettingsAction(vendorId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => { await updateVendorSettings(await requireViewer(), vendorId, input); refresh(); });
}

export async function updateVendorScheduleAction(vendorId: string, intervals: Array<{ day: number; startMinute: number; endMinute: number }>): Promise<ActionResult> {
  return runAction(async () => { await updateVendorSchedule(await requireViewer(), vendorId, intervals); refresh(); });
}

export async function addScheduleExceptionAction(vendorId: string, date: string, closed: boolean, label: string): Promise<ActionResult> {
  return runAction(async () => { await addScheduleException(await requireViewer(), vendorId, date, closed, label); refresh(); });
}

export async function vendorSaveRiderAction(vendorId: string, input: { name: string; email: string; phone?: string; active: boolean; available: boolean }): Promise<ActionResult> {
  return runAction(async () => { await vendorSaveRider(await requireViewer(), vendorId, input); refresh(); });
}

export async function vendorToggleRiderAction(riderId: string, active: boolean): Promise<ActionResult> {
  return runAction(async () => { await vendorToggleRider(await requireViewer(), riderId, active); refresh(); });
}
