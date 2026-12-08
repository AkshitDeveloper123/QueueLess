import { expect, test } from '@playwright/test';
import { addFriesToCart, resetDemo, switchRole } from './helpers';

test.describe('demo mode controls', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await resetDemo(page);
  });

  test('shows demo labelling, switches roles, and resets sample state', async ({ page }) => {
    await expect(page.getByText('Sample data · sample vendors · no real businesses connected')).toBeVisible();
    await expect(page.getByTestId('demo-role-switcher')).toBeVisible();

    await addFriesToCart(page);
    await expect(page.getByRole('link', { name: /Cart, 1 item/ })).toBeVisible();

    await page.getByTestId('demo-reset').click();
    await expect(page.getByRole('link', { name: 'Cart, 0 items' })).toBeVisible();

    await switchRole(page, 'admin');
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByTestId('admin-nav')).toBeVisible();

    await switchRole(page, 'student');
    await expect(page).toHaveURL(/\/$/);
  });
});
