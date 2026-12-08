import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DemoState, Viewer } from '@/lib/types';
import {
  addToCart, adminSetRiderStatus, adminSetVendorStatus, assignRider,
  createOrder, getOrderSnapshot, markNotificationsRead, riderComplete,
  riderPickup, riderProgress, riderRespond, saveMenuItem, setRiderAvailability,
  studentCancelOrder, updateStudentProfile, updateVendorSettings,
  vendorUpdateOrder, verifyPayment,
} from '@/server/demo/services';
import { readDemoState, resetDemoState } from '@/server/demo/store';
import { snackersItemId } from '@/server/demo/snackers-menu';

const FIXED_NOW = new Date('2026-01-05T06:00:00.000Z'); // 11:30 IST, Monday
let state: DemoState;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW);
  state = await resetDemoState();
});

afterEach(() => {
  vi.useRealTimers();
});

function viewerFor(userId: string): Viewer {
  const user = state.users.find((entry) => entry.id === userId)!;
  return {
    user,
    memberships: state.memberships.filter((entry) => entry.userId === userId && entry.active),
    rider: state.riders.find((entry) => entry.userId === userId && entry.active),
    mode: 'demo',
  };
}

async function placeSnackersOrder() {
  const student = viewerFor('u_student');
  await addToCart(student, {
    itemId: snackersItemId('Peri Peri Fries'),
    vendorId: 'v_snackers',
    quantity: 1,
    selections: [],
  });
  return createOrder(student, {
    locationId: 'loc_bh2',
    handoffPointId: 'hp_bh2_gate',
    paymentMethod: 'cash',
    deliveryInstructions: 'Hand off at the gate.',
    idempotencyKey: 'idem-integration-test-001',
  });
}

describe('demo order workflow', () => {
  it('creates an immutable, priced order and clears the cart', async () => {
    const student = viewerFor('u_student');
    const orderId = await placeSnackersOrder();
    const persisted = await readDemoState();
    const order = persisted.orders.find((entry) => entry.id === orderId)!;

    expect(order.status).toBe('PLACED');
    expect(order.vendorId).toBe('v_snackers');
    expect(order.items[0].name).toBe('Peri Peri Fries');
    expect(Number.isInteger(order.pricing.totalPaise)).toBe(true);
    expect(order.pricing.totalPaise).toBe(order.pricing.subtotalPaise + order.pricing.deliveryFeePaise);
    expect(order.events).toHaveLength(1);
    expect(order.events[0].to).toBe('PLACED');
    expect(persisted.carts[student.user.id]).toEqual([]);
    expect(persisted.notifications.some((entry) => entry.userId === student.user.id && entry.orderId === orderId)).toBe(true);
  });

  it('is idempotent for a repeated checkout key', async () => {
    const first = await placeSnackersOrder();
    const second = await placeSnackersOrder();
    expect(second).toBe(first);
    const persisted = await readDemoState();
    expect(persisted.orders.filter((entry) => entry.id === first)).toHaveLength(1);
  });

  it('rejects a cross-vendor cart', async () => {
    const student = viewerFor('u_student');
    await addToCart(student, { itemId: snackersItemId('Peri Peri Fries'), vendorId: 'v_snackers', quantity: 1, selections: [] });
    await expect(addToCart(student, {
      itemId: 'i_coldcoffee', vendorId: 'v_nescafe', quantity: 1, selections: [{ groupId: 'g_cc_size', optionIds: ['o_cc_reg'] }],
    })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('blocks items outside their source serving window', async () => {
    const student = viewerFor('u_student');
    const puri = state.menuItems.find((entry) => entry.name === 'Aloo Puri')!;
    const entry = { itemId: puri.id, vendorId: puri.vendorId, quantity: 1, selections: [] };
    await expect(addToCart(student, entry)).rejects.toMatchObject({ code: 'CONFLICT' });
    vi.setSystemTime(new Date('2026-01-05T05:59:00.000Z')); // 11:29 IST
    const cart = await addToCart(student, entry);
    expect(cart[0].itemId).toBe(puri.id);
  });

  it('allows only the owning vendor to edit source menu items and preserves snapshots', async () => {
    const itemId = snackersItemId('Peri Peri Fries');
    const item = state.menuItems.find((entry) => entry.id === itemId)!;
    const payload = {
      name: item.name, subcategory: item.subcategory, description: item.description,
      pricePaise: 9999, categoryId: item.categoryId, image: item.image, veg: item.veg,
      prepMinutes: item.prepMinutes, popular: item.popular, portionLabel: item.portionLabel,
      sortOrder: item.sortOrder, availableFromMinute: item.availableFromMinute,
      availableToMinute: item.availableToMinute, optionGroups: item.optionGroups,
    };
    await expect(saveMenuItem(viewerFor('u_nescafe_owner'), 'v_snackers', payload, itemId)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const saved = await saveMenuItem(viewerFor('u_snackers_owner'), 'v_snackers', payload, itemId);
    expect(saved.pricePaise).toBe(9999);
    const persisted = await readDemoState();
    const historical = persisted.orders.find((order) => order.id === 'o_101')!.items.find((entry) => entry.name === 'Peri Peri Fries')!;
    expect(historical.unitPricePaise).toBe(8000);
  });

  it('enforces vendor scope and role capabilities on mutations', async () => {
    const orderId = await placeSnackersOrder();
    const otherVendor = viewerFor('u_nescafe_owner');
    await expect(vendorUpdateOrder(otherVendor, orderId, 'ACCEPTED')).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const kitchenUser = {
      ...state.users.find((entry) => entry.id === 'u_snackers_owner')!,
      id: 'u_kitchen_test',
      name: 'Kitchen tester',
    };
    const kitchen: Viewer = {
      user: kitchenUser,
      memberships: [{ id: 'm_kitchen', userId: kitchenUser.id, vendorId: 'v_snackers', role: 'kitchen', active: true }],
      mode: 'demo',
    };
    await expect(updateVendorSettings(kitchen, 'v_snackers', {
      acceptingOrders: true, paused: false, pauseReason: '', deliveryEnabled: true,
      minOrderPaise: 0, deliveryFeePaise: 0, prepTimeMinutes: 10, capacity: 10, cash: true, upi: false,
    })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('walks the full vendor → rider → OTP lifecycle and records every event', async () => {
    const owner = viewerFor('u_snackers_owner');
    const riderUser = viewerFor('u_rider_snackers');
    const otherRider = viewerFor('u_rider_nescafe');
    const orderId = await placeSnackersOrder();

    await vendorUpdateOrder(owner, orderId, 'ACCEPTED');
    await vendorUpdateOrder(owner, orderId, 'PREPARING');
    await vendorUpdateOrder(owner, orderId, 'READY_FOR_PICKUP');
    const assignment = await assignRider(owner, orderId, 'r_snackers');

    await expect(riderPickup(otherRider, orderId)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(riderPickup(riderUser, orderId)).rejects.toMatchObject({ code: 'CONFLICT' });

    await riderRespond(riderUser, assignment.id, true);
    await riderPickup(riderUser, orderId);
    await riderProgress(riderUser, orderId, 'ON_THE_WAY');
    await riderProgress(riderUser, orderId, 'ARRIVED');

    const beforeOtp = await readDemoState();
    const otp = beforeOtp.orders.find((entry) => entry.id === orderId)!.otp.code;
    await expect(riderComplete(riderUser, { orderId, otp: '000000' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const afterFailure = await readDemoState();
    expect(afterFailure.orders.find((entry) => entry.id === orderId)!.otp.attempts).toBe(1);

    await riderComplete(riderUser, { orderId, otp });
    const delivered = await readDemoState();
    const finalOrder = delivered.orders.find((entry) => entry.id === orderId)!;
    expect(finalOrder.status).toBe('DELIVERED');
    expect(finalOrder.otp.used).toBe(true);
    expect(finalOrder.events.map((event) => event.to)).toEqual([
      'PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'DELIVERED',
    ]);
  });

  it('prevents illegal transitions and owner access to another student’s order', async () => {
    const owner = viewerFor('u_snackers_owner');
    const orderId = await placeSnackersOrder();
    await vendorUpdateOrder(owner, orderId, 'ACCEPTED');
    await expect(vendorUpdateOrder(owner, orderId, 'DELIVERED')).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });

    const otherStudent = viewerFor('u_student2');
    await expect(getOrderSnapshot(otherStudent, orderId)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(studentCancelOrder(otherStudent, orderId, 'not mine')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('gates payment verification to finance-capable vendor roles', async () => {
    const orderId = await placeSnackersOrder();
    const owner = viewerFor('u_snackers_owner');
    const payment = await verifyPayment(owner, orderId);
    expect(payment.status).toBe('PAID');
    expect(payment.verifiedBy).toBe(owner.user.id);
    await expect(verifyPayment(owner, orderId)).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('applies admin controls and rider availability with scoped authorization', async () => {
    const admin = viewerFor('u_admin');
    const rider = viewerFor('u_rider_snackers');
    const student = viewerFor('u_student');

    await expect(adminSetVendorStatus(student, 'v_snackers', 'SUSPENDED')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const vendor = await adminSetVendorStatus(admin, 'v_snackers', 'SUSPENDED');
    expect(vendor.approvalStatus).toBe('SUSPENDED');
    const updatedRider = await adminSetRiderStatus(admin, 'r_snackers', 'SUSPENDED');
    expect(updatedRider.approvalStatus).toBe('SUSPENDED');

    const available = await setRiderAvailability(rider, 'r_snackers', false);
    expect(available.available).toBe(false);
    await expect(setRiderAvailability(viewerFor('u_rider_nescafe'), 'r_snackers', true)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('updates student profile data without changing identity', async () => {
    const student = viewerFor('u_student');
    const profile = await updateStudentProfile(student, { name: 'Aarav K. Sharma', phone: '+91 98XXX XX100', contactConsent: false });
    expect(profile.name).toBe('Aarav K. Sharma');
    expect(profile.id).toBe('u_student');
  });

  it('marks only the caller’s notifications as read', async () => {
    const student = viewerFor('u_student');
    await markNotificationsRead(student);
    const persisted = await readDemoState();
    expect(persisted.notifications.filter((entry) => entry.userId === 'u_student').every((entry) => entry.read)).toBe(true);
    expect(persisted.notifications.filter((entry) => entry.userId === 'u_student2').some((entry) => !entry.read)).toBe(true);
  });
});
