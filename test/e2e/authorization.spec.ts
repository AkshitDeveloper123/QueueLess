import { expect, test } from '@playwright/test';
import { resetDemo, switchRole } from './helpers';

test.describe('negative authorization', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await resetDemo(page);
  });

  test('students cannot open vendor, rider, or admin consoles', async ({ page }) => {
    for (const path of ['/vendor', '/rider', '/admin']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();
      await expect(page.getByText(/Permissions are enforced by the server/)).toBeVisible();
    }
  });

  test('a vendor cannot inspect another vendor’s order', async ({ page }) => {
    await switchRole(page, 'nescafe');
    await page.goto('/vendor/orders/o_201');
    await expect(page.locator('body')).toContainText('404');
  });

  test('a rider cannot inspect another vendor’s assignment', async ({ page }) => {
    await switchRole(page, 'rider-nescafe');
    await page.goto('/rider/deliveries/o_201');
    await expect(page.locator('body')).toContainText('404');
  });

  test('OTP codes are absent from rider and admin projections', async ({ page }) => {
    await switchRole(page, 'rider-snackers');
    await page.goto('/rider/deliveries/o_101');
    await expect(page.getByTestId('delivery-otp')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Delivery code' })).toHaveCount(0);

    await switchRole(page, 'admin');
    await page.goto('/orders/o_101');
    await expect(page.getByTestId('delivery-otp')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Delivery code' })).toHaveCount(0);
  });
});
