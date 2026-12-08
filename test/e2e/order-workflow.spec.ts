import { expect, test } from '@playwright/test';
import { placeSnackersOrder, resetDemo, switchRole } from './helpers';

test.describe('complete demonstration order', () => {
  test('student, vendor, and rider complete a tracked OTP handoff', async ({ page }) => {
    await page.goto('/');
    await resetDemo(page);

    // Student: browse, customise, check out, and receive an order id.
    const { orderId, code } = await placeSnackersOrder(page);
    await expect(page.getByText('Order placed.', { exact: false })).toBeVisible();
    await expect(page.getByText(`Order #${code}`)).toBeVisible();
    await expect(page.getByTestId('delivery-otp')).toHaveCount(0);

    // Vendor: accept, prepare, mark ready, and assign the vendor-owned rider.
    await switchRole(page, 'snackers');
    await page.goto(`/vendor/orders/${orderId}`);
    await expect(page.getByText(`#${code}`)).toBeVisible();
    await page.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Start preparing' })).toBeVisible();
    await page.getByRole('button', { name: 'Start preparing' }).click();
    await expect(page.getByRole('button', { name: 'Mark ready' })).toBeVisible();
    await page.getByRole('button', { name: 'Mark ready' }).click();
    await expect(page.getByText('Ready for pickup', { exact: true }).first()).toBeVisible();
    await page.getByLabel('Assign rider').selectOption('r_snackers');
    await page.getByRole('button', { name: 'Send offer' }).click();
    await expect(page.getByText('Karan').first()).toBeVisible();

    // Rider: accept and manually record each progress milestone. The OTP is never rendered here.
    await switchRole(page, 'rider-snackers');
    await page.goto(`/rider/deliveries/${orderId}`);
    await expect(page.getByTestId('rider-accept')).toBeVisible();
    await expect(page.getByTestId('delivery-otp')).toHaveCount(0);
    await page.getByTestId('rider-accept').click();
    await expect(page.getByTestId('rider-pickup')).toBeVisible();
    await page.getByTestId('rider-pickup').click();
    await expect(page.getByTestId('rider-on-the-way')).toBeVisible();
    await page.getByTestId('rider-on-the-way').click();
    await expect(page.getByTestId('rider-arrived')).toBeVisible();
    await page.getByTestId('rider-arrived').click();
    await expect(page.getByTestId('rider-otp-input')).toBeVisible();
    await expect(page.getByTestId('delivery-otp')).toHaveCount(0);

    // Student: the code becomes visible only after pickup and is read from the DOM.
    await switchRole(page, 'student');
    await page.goto(`/orders/${orderId}`);
    await expect(page.getByTestId('delivery-otp')).toBeVisible();
    const otp = (await page.getByTestId('delivery-otp').textContent())?.trim() ?? '';
    expect(otp).toMatch(/^\d{6}$/);

    // Rider: type the code spoken by the student; the app never discloses it to the rider.
    await switchRole(page, 'rider-snackers');
    await page.goto(`/rider/deliveries/${orderId}`);
    await page.getByTestId('rider-otp-input').fill(otp);
    await page.getByTestId('rider-complete').click();
    await expect(page.getByText(/Handoff complete/)).toBeVisible();

    // Student: the terminal state is visible and the code disappears.
    await switchRole(page, 'student');
    await page.goto(`/orders/${orderId}`);
    await expect(page.getByText('Delivered', { exact: true }).first()).toBeVisible();
    await expect(page.getByTestId('delivery-otp')).toHaveCount(0);
  });
});
