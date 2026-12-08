import { describe, expect, it } from 'vitest';
import type { CartItem, DemoState } from '@/lib/types';
import { createSeedState, SEED_TIMESTAMP } from '@/server/demo/seed';
import { applyDemoPatch, diffDemoState } from '@/server/demo/store';

const fixedBase = () => createSeedState(new Date(SEED_TIMESTAMP));

describe('Vercel demo cookie overlay', () => {
  it('keeps cart changes while leaving the immutable catalog out of the patch', () => {
    const base = fixedBase();
    const next = structuredClone(base);
    const cartItem = {
      id: 'ci_test',
      itemId: base.menuItems[0].id,
      vendorId: 'v_snackers',
      quantity: 1,
      selections: [],
    } as CartItem;
    next.carts.u_student = [cartItem];

    const patch = diffDemoState(base, next);
    const restored = applyDemoPatch(base, patch);

    expect(patch.records.carts?.set.u_student).toEqual([cartItem]);
    expect(patch.arrays.menuItems).toBeUndefined();
    expect(restored.carts.u_student).toEqual([cartItem]);
    expect(restored.menuItems).toHaveLength(base.menuItems.length);
  });

  it('preserves array ordering for newly created orders and notifications', () => {
    const base = fixedBase();
    const next = structuredClone(base);
    const order = { ...next.orders[0], id: 'ord_test', code: 'QL-TEST' } as DemoState['orders'][number];
    next.orders.unshift(order);
    const notification = { ...next.notifications[0], id: 'n_test', orderId: order.id } as DemoState['notifications'][number];
    next.notifications.unshift(notification);

    const restored = applyDemoPatch(base, diffDemoState(base, next));

    expect(restored.orders[0].id).toBe('ord_test');
    expect(restored.notifications[0].id).toBe('n_test');
  });

  it('ignores a patch created from a different seed generation', () => {
    const base = fixedBase();
    const otherBase = createSeedState(new Date('2026-01-01T00:00:00.000Z'));
    const patch = diffDemoState(otherBase, otherBase);
    patch.base = 'a-different-seed';

    expect(applyDemoPatch(base, patch)).toEqual(base);
  });
});
