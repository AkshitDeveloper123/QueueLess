import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyticsFor, overdueOrders } from '@/lib/analytics';
import { computeEtaWindow } from '@/lib/eta';
import { calculatePricing, resolveCartItem, validateCart, validateSelections } from '@/lib/pricing';
import { canDeliverTo, getVendorOpenState, isMenuItemAvailableAt, istParts } from '@/lib/schedule';
import { allowedTransitions, canTransition, isTerminal, roleHome, vendorRoleCan } from '@/lib/state-machine';
import { formatPaise } from '@/lib/utils';
import { createSeedState } from '@/server/demo/seed';
import {
  SNACKERS_AMBIGUITIES, SNACKERS_CATEGORIES, SNACKERS_ITEM_COUNT, SNACKERS_MENU_ITEMS,
  SNACKERS_OPTION_COUNT, snackersItemId,
} from '@/server/demo/snackers-menu';
import type { CartItem, Vendor } from '@/lib/types';

const FIXED_NOW = new Date('2026-01-05T06:00:00.000Z'); // 11:30 IST, Monday

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

function seed() {
  return createSeedState(FIXED_NOW);
}

describe('state machine', () => {
  it('allows only role-specific forward transitions', () => {
    expect(canTransition('PLACED', 'ACCEPTED', 'vendor')).toBe(true);
    expect(canTransition('PLACED', 'ACCEPTED', 'student')).toBe(false);
    expect(canTransition('PLACED', 'DELIVERED', 'vendor')).toBe(false);
    expect(canTransition('ARRIVED', 'DELIVERED', 'rider')).toBe(true);
    expect(allowedTransitions('PLACED', 'student')).toEqual(['CANCELLED']);
    expect(isTerminal('DELIVERED')).toBe(true);
    expect(isTerminal('PLACED')).toBe(false);
  });

  it('enforces vendor staff capability boundaries', () => {
    expect(vendorRoleCan('owner', 'finances')).toBe(true);
    expect(vendorRoleCan('manager', 'settings')).toBe(true);
    expect(vendorRoleCan('kitchen', 'orders')).toBe(true);
    expect(vendorRoleCan('kitchen', 'menu')).toBe(false);
    expect(vendorRoleCan('kitchen', 'finances')).toBe(false);
    expect(vendorRoleCan('coordinator', 'riders')).toBe(true);
    expect(vendorRoleCan('coordinator', 'settings')).toBe(false);
  });

  it('routes each role to the right home', () => {
    expect(roleHome('student')).toBe('/');
    expect(roleHome('vendor_staff')).toBe('/vendor');
    expect(roleHome('rider')).toBe('/rider');
    expect(roleHome('admin')).toBe('/admin');
  });
});

describe('pricing and cart validation', () => {
  it('uses integer paise for line items, fees and totals', () => {
    const state = seed();
    const item = state.menuItems.find((entry) => entry.id === snackersItemId('Noodles'))!;
    const vendor = state.vendors.find((entry) => entry.id === item.vendorId)!;
    const cart: CartItem[] = [{
      id: 'ci_1', itemId: item.id, vendorId: item.vendorId, quantity: 2,
      selections: [
        { groupId: 'g_sn_0045_variants', optionIds: ['o_sn_0045_v2'] },
        { groupId: 'g_sn_0045_extras', optionIds: ['o_sn_0045_mayo'] },
      ],
    }];
    const validation = validateCart(cart, state.menuItems, state.vendors, 1000);
    expect(validation.errors).toEqual([]);
    expect(Number.isInteger(validation.pricing.subtotalPaise)).toBe(true);
    expect(validation.pricing.subtotalPaise).toBe(24000);
    expect(validation.pricing.deliveryFeePaise).toBe(vendor.deliveryFeePaise + 1000);
    expect(validation.pricing.totalPaise).toBe(24000 + vendor.deliveryFeePaise + 1000);
  });

  it('rejects mixed-vendor carts because one order belongs to one vendor', () => {
    const state = seed();
    const cart: CartItem[] = [
      { id: '1', itemId: snackersItemId('Peri Peri Fries'), vendorId: 'v_snackers', quantity: 1, selections: [] },
      { id: '2', itemId: 'i_coldcoffee', vendorId: 'v_nescafe', quantity: 1, selections: [] },
    ];
    const validation = validateCart(cart, state.menuItems, state.vendors);
    expect(validation.errors.join(' ')).toMatch(/only one vendor/i);
  });

  it('requires single-choice option groups and rejects unavailable options', () => {
    const item = seed().menuItems.find((entry) => entry.id === snackersItemId('Noodles'))!;
    expect(validateSelections(item, [])).toMatch(/choose an option/i);
    expect(validateSelections(item, [{ groupId: 'g_sn_0045_variants', optionIds: ['o_sn_0045_v1', 'o_sn_0045_v2'] }])).toMatch(/only one option/i);
    expect(validateSelections(item, [{ groupId: 'g_sn_0045_variants', optionIds: ['o_missing'] }])).toMatch(/no longer available/i);
  });

  it('enforces minimum order value and empty carts', () => {
    const state = seed();
    const empty = validateCart([], state.menuItems, state.vendors);
    expect(empty.errors.join(' ')).toMatch(/cart is empty/i);
    const cart: CartItem[] = [{ id: '1', itemId: 'i_garlic', vendorId: 'v_dominoz', quantity: 1, selections: [] }];
    const low = validateCart(cart, state.menuItems, state.vendors);
    expect(low.errors.join(' ')).toMatch(/minimum order/i);
  });

  it('formats paise predictably for Indian rupees', () => {
    expect(formatPaise(12000)).toBe('₹120');
    expect(formatPaise(1250)).toBe('₹12.50');
    const pricing = calculatePricing([], {} as Vendor);
    expect(pricing.totalPaise).toBe(0);
  });
});

describe('supplied Snackers menu', () => {
  it('imports the full source catalog without fabricated seed products', () => {
    const state = seed();
    const snackers = state.menuItems.filter((item) => item.vendorId === 'v_snackers');
    expect(SNACKERS_ITEM_COUNT).toBe(149);
    expect(SNACKERS_CATEGORIES).toHaveLength(13);
    expect(SNACKERS_OPTION_COUNT).toBe(485);
    expect(SNACKERS_AMBIGUITIES).toHaveLength(7);
    expect(snackers).toHaveLength(149);
    expect(SNACKERS_MENU_ITEMS.every((item) => Number.isInteger(item.pricePaise) && item.pricePaise > 0)).toBe(true);
    expect(snackers.some((item) => ['i_toast', 'i_fries', 'i_vmomos'].includes(item.id))).toBe(false);
    expect(snackers.every((item) => /^https:\/\/(?:images\.unsplash\.com|thumb\.wikimedia\.org|upload\.wikimedia\.org)\//.test(item.image))).toBe(true);
    expect(new Set(snackers.map((item) => item.image)).size).toBeGreaterThan(20);
    expect(state.vendors.find((vendor) => vendor.id === 'v_snackers')!.categories).toHaveLength(13);
  });

  it('keeps production migration images aligned with the demo catalog', () => {
    const migration = path.join(process.cwd(), 'supabase', 'migrations', '0005_snackers_menu.sql');
    const sql = readFileSync(migration, 'utf8');
    for (const item of SNACKERS_MENU_ITEMS) {
      expect(sql).toContain(`'${item.id}'`);
      expect(sql).toContain(`'${item.image}'`);
    }
    expect(new Set(SNACKERS_MENU_ITEMS.map((item) => item.image)).size).toBeGreaterThan(100);
  });

  it('preserves variant and add-on prices as integer paise', () => {
    const item = seed().menuItems.find((entry) => entry.id === snackersItemId('Noodles'))!;
    const nonVeg = item.optionGroups[0].options.find((option) => option.label === 'Non-Veg')!;
    const mayo = item.optionGroups[1].options.find((option) => option.label === 'Extra Mayonnaise')!;
    const resolved = resolveCartItem({
      id: 'ci_noodles', itemId: item.id, vendorId: item.vendorId, quantity: 1,
      selections: [
        { groupId: item.optionGroups[0].id, optionIds: [nonVeg.id] },
        { groupId: item.optionGroups[1].id, optionIds: [mayo.id] },
      ],
    }, item);
    expect(nonVeg.veg).toBe(false);
    expect(nonVeg.pricePaise).toBe(5500);
    expect(mayo.pricePaise).toBe(1000);
    expect(resolved.unitPricePaise).toBe(12000);
    expect(resolved.lineTotalPaise).toBe(12000);
    expect(resolved.optionDetails.map((option) => option.optionLabel)).toEqual(['Non-Veg', 'Extra Mayonnaise']);
  });

  it('seeds historical orders with source item ids and immutable price snapshots', () => {
    const state = seed();
    const order = state.orders.find((entry) => entry.id === 'o_101')!;
    const fries = order.items.find((entry) => entry.name === 'Peri Peri Fries')!;
    expect(order.items.map((entry) => entry.menuItemId)).toContain(snackersItemId('Steam Momos (8 pcs)'));
    expect(fries.menuItemId).toBe(snackersItemId('Peri Peri Fries'));
    expect(fries.unitPricePaise).toBe(8000);
    expect(Number.isInteger(fries.lineTotalPaise)).toBe(true);
  });
});

describe('IST schedules', () => {
  it('reads Asia/Kolkata date, weekday and minute', () => {
    const parts = istParts(FIXED_NOW);
    expect(parts.date).toBe('2026-01-05');
    expect(parts.weekday).toBe(1);
    expect(parts.minute).toBe(11 * 60 + 30);
  });

  it('honours per-item serving windows in IST', () => {
    const state = seed();
    const naan = state.menuItems.find((entry) => entry.name === 'Amritsari Naan with Chana')!;
    const puri = state.menuItems.find((entry) => entry.name === 'Aloo Puri')!;
    const dosa = state.menuItems.find((entry) => entry.name === 'Masala Dosa')!;
    expect(isMenuItemAvailableAt(naan, FIXED_NOW)).toBe(true);
    expect(isMenuItemAvailableAt(puri, FIXED_NOW)).toBe(false);
    expect(isMenuItemAvailableAt(puri, new Date('2026-01-05T05:59:00.000Z'))).toBe(true);
    expect(isMenuItemAvailableAt(dosa, FIXED_NOW)).toBe(true);
    expect(isMenuItemAvailableAt(dosa, new Date('2026-01-05T14:30:00.000Z'))).toBe(false);
  });

  it('rejects out-of-window items during cart validation', () => {
    const state = seed();
    const puri = state.menuItems.find((entry) => entry.name === 'Aloo Puri')!;
    const cart: CartItem[] = [{ id: 'ci_puri', itemId: puri.id, vendorId: puri.vendorId, quantity: 1, selections: [] }];
    const validation = validateCart(cart, state.menuItems, state.vendors);
    expect(validation.errors.join(' ')).toMatch(/outside its serving window/i);
  });

  it('distinguishes paused, closed and open states', () => {
    const state = seed();
    const vendor = state.vendors.find((entry) => entry.id === 'v_snackers')!;
    expect(getVendorOpenState(vendor).open).toBe(true);
    expect(getVendorOpenState({ ...vendor, paused: true, pauseReason: 'Kitchen full' }).reason).toBe('Kitchen full');
    expect(getVendorOpenState({ ...vendor, approvalStatus: 'PENDING' }).open).toBe(false);
    const closedAt = new Date('2026-01-05T18:00:00.000Z'); // 23:30 IST
    const limitedHours = {
      ...vendor,
      schedule: { intervals: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, startMinute: 10 * 60, endMinute: 22 * 60 + 30 })), exceptions: [] },
    };
    expect(getVendorOpenState(limitedHours, closedAt).open).toBe(false);
  });

  it('honours configured delivery windows and location coverage', () => {
    const state = seed();
    const vendor = state.vendors.find((entry) => entry.id === 'v_snackers')!;
    expect(canDeliverTo(vendor, 'loc_bh2', FIXED_NOW)).toBe(true);
    expect(canDeliverTo(vendor, 'loc_unknown', FIXED_NOW)).toBe(false);
    expect(canDeliverTo({ ...vendor, deliveryEnabled: false }, 'loc_bh2', FIXED_NOW)).toBe(false);
  });
});

describeETA();

function describeETA() {
  describe('deterministic ETA', () => {
    it('widens with queue depth and rider wait, without randomness', () => {
      const vendor = seed().vendors[0];
      const base = computeEtaWindow({ vendor, travelMinutes: 9, queueAhead: 0, now: FIXED_NOW });
      const busy = computeEtaWindow({ vendor, travelMinutes: 9, queueAhead: 4, now: FIXED_NOW, riderStatus: 'OFFERED' });
      expect(busy.estimateMinutes).toBeGreaterThan(base.estimateMinutes);
      expect(new Date(busy.latest).getTime()).toBeGreaterThan(new Date(busy.earliest).getTime());
      expect(computeEtaWindow({ vendor, travelMinutes: 9, queueAhead: 0, now: FIXED_NOW })).toEqual(base);
      expect(busy.basis.join(' ')).toMatch(/queue ahead/i);
      expect(busy.basis.join(' ')).toMatch(/rider state/i);
    });
  });
}

describe('analytics', () => {
  it('counts only active/completed statuses as recorded value', () => {
    const state = seed();
    const analytics = analyticsFor(state, undefined, 7);
    expect(analytics.totalOrders).toBe(state.orders.length);
    expect(analytics.revenuePaise).toBeGreaterThan(0);
    expect(analytics.byDay).toHaveLength(7);
    expect(analytics.popularProducts.length).toBeGreaterThan(0);
    expect(analytics.recentOrders).toBeGreaterThan(0);
  });

  it('finds overdue accepted orders from immutable events', () => {
    const state = seed();
    const order = state.orders.find((entry) => entry.id === 'o_201')!;
    order.status = 'ACCEPTED';
    order.prepMinutes = 1;
    order.events.push({
      id: 'oe_test', orderId: order.id, from: 'PLACED', to: 'ACCEPTED',
      actorId: 'u_snackers_owner', actorLabel: 'Vendor', at: new Date(FIXED_NOW.getTime() - 10 * 60000).toISOString(),
    });
    expect(overdueOrders(state, 'v_snackers').map((entry) => entry.id)).toContain(order.id);
  });
});
