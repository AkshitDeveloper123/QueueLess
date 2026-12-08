'use server';

import { revalidatePath } from 'next/cache';
import { requireViewer } from '@/server/auth';
import {
  addToCart, clearCart, createOrder, getOrderSnapshot, markNotificationsRead,
  openDispute, removeCartItem, reorder, studentCancelOrder, toggleFavourite,
  updateCartQuantity, updateStudentProfile,
} from '@/server/services';
import type { CartItem, Order } from '@/lib/types';
import { runAction, type ActionResult } from './result';

const refresh = () => revalidatePath('/', 'layout');

export async function addToCartAction(entry: Omit<CartItem, 'id'>): Promise<ActionResult<CartItem[]>> {
  return runAction(async () => {
    const result = await addToCart(await requireViewer(), entry);
    refresh();
    return result;
  });
}

export async function updateCartQuantityAction(id: string, quantity: number): Promise<ActionResult<CartItem[]>> {
  return runAction(async () => {
    const result = await updateCartQuantity(await requireViewer(), id, quantity);
    refresh();
    return result;
  });
}

export async function removeCartItemAction(id: string): Promise<ActionResult<CartItem[]>> {
  return runAction(async () => {
    const result = await removeCartItem(await requireViewer(), id);
    refresh();
    return result;
  });
}

export async function clearCartAction(): Promise<ActionResult> {
  return runAction(async () => { await clearCart(await requireViewer()); refresh(); });
}

export async function createOrderAction(input: unknown): Promise<ActionResult<string>> {
  return runAction(async () => {
    const id = await createOrder(await requireViewer(), input);
    refresh();
    return id;
  });
}

export async function cancelOrderAction(orderId: string, reason: string): Promise<ActionResult> {
  return runAction(async () => { await studentCancelOrder(await requireViewer(), orderId, reason); refresh(); });
}

export async function markNotificationsReadAction(ids?: string[]): Promise<ActionResult> {
  return runAction(async () => { await markNotificationsRead(await requireViewer(), ids); refresh(); });
}

export async function openDisputeAction(orderId: string, reason: string): Promise<ActionResult> {
  return runAction(async () => { await openDispute(await requireViewer(), orderId, reason); refresh(); });
}

export async function getOrderSnapshotAction(orderId: string): Promise<ActionResult<Order>> {
  return runAction(async () => getOrderSnapshot(await requireViewer(), orderId));
}

export async function reorderAction(orderId: string): Promise<ActionResult<{ count: number; skipped: string[] }>> {
  return runAction(async () => {
    const result = await reorder(await requireViewer(), orderId);
    refresh();
    return result;
  });
}

export async function toggleFavouriteAction(kind: 'vendor' | 'item', id: string): Promise<ActionResult> {
  return runAction(async () => { await toggleFavourite(await requireViewer(), kind, id); refresh(); });
}

export async function updateStudentProfileAction(input: { name: string; phone: string; contactConsent: boolean }): Promise<ActionResult> {
  return runAction(async () => { await updateStudentProfile(await requireViewer(), input); refresh(); });
}
