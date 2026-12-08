import { expect, type Page } from '@playwright/test';

export type DemoRoleKey =
  | 'student'
  | 'snackers'
  | 'nescafe'
  | 'dominoz'
  | 'rider-snackers'
  | 'rider-nescafe'
  | 'rider-dominoz'
  | 'admin';

const roleHome: Record<DemoRoleKey, string> = {
  student: '/',
  snackers: '/vendor',
  nescafe: '/vendor',
  dominoz: '/vendor',
  'rider-snackers': '/rider',
  'rider-nescafe': '/rider',
  'rider-dominoz': '/rider',
  admin: '/admin',
};

export async function switchRole(page: Page, key: DemoRoleKey): Promise<void> {
  await page.getByTestId('demo-role-switcher').click();
  await page.getByTestId(`demo-role-${key}`).click();
  await page.waitForURL((url) => url.pathname === roleHome[key]);
}

export async function resetDemo(page: Page): Promise<void> {
  await switchRole(page, 'student');
  await page.getByTestId('demo-reset').click();
  await expect(page.getByRole('link', { name: 'Cart, 0 items' })).toBeVisible();
}

export async function addFriesToCart(page: Page): Promise<void> {
  await page.goto('/vendors/snackers');
  const card = page.locator('article').filter({
    has: page.getByRole('heading', { name: 'Peri Peri Fries' }),
  });
  await card.getByRole('button', { name: 'Customise' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Add ₹/ }).click();
  await expect(page.getByRole('link', { name: /Cart, 1 item/ })).toBeVisible();
}

export async function placeSnackersOrder(page: Page): Promise<{ orderId: string; code: string }> {
  await addFriesToCart(page);
  await page.goto('/checkout');
  const place = page.getByRole('button', { name: /Place order/ });
  await expect(place).toBeEnabled();
  await place.click();
  await page.waitForURL(/\/orders\/o_[^?]+\?new=1/);
  const orderId = new URL(page.url()).pathname.split('/').pop();
  if (!orderId) throw new Error('Order id was not present in the tracker URL.');
  const heading = await page.getByText(/Order #\d+/).first().textContent();
  const code = heading?.replace(/\D/g, '') ?? '';
  expect(code).toMatch(/^\d+$/);
  return { orderId, code };
}
