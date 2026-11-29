/** Registration and authentication workflows through the UI (R1-R4). */
import { expect, test } from '@playwright/test';
import { PASSWORD, SEED, uniqueEmail } from '../../helpers/data';
import { one } from '../../helpers/db';
import { loginViaUI } from '../../helpers/ui';

async function fillRegistration(page, { name, email, password = PASSWORD, confirm = password, role = 'attendee' }) {
  await page.goto('/register');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(confirm);
  await page.locator(`input[name="role"][value="${role}"]`).check();
}

test('TC-A01 a new attendee registers and is logged in', async ({ page }) => {
  const email = uniqueEmail();
  await fillRegistration(page, { name: 'Riya Sharma', email });
  await page.getByRole('button', { name: 'Register' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('current-user')).toHaveText('Riya Sharma · attendee');
  await expect(page.getByRole('link', { name: 'My bookings' })).toBeVisible();

  const row = await one('SELECT name, role, password_hash FROM users WHERE email = $1', [email]);
  expect(row).toMatchObject({ name: 'Riya Sharma', role: 'attendee' });
  expect(row.password_hash).not.toContain(PASSWORD);
  expect(row.password_hash).toMatch(/^\$2[aby]\$/); // bcrypt hash, not plain text
});

test('TC-A02 a new organizer registers and sees organizer navigation', async ({ page }) => {
  const email = uniqueEmail();
  await fillRegistration(page, { name: 'Kabir Rao', email, role: 'organizer' });
  await page.getByRole('button', { name: 'Register' }).click();

  await expect(page.getByTestId('current-user')).toHaveText('Kabir Rao · organizer');
  await expect(page.getByRole('link', { name: 'New event' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'My bookings' })).toHaveCount(0);
  expect((await one('SELECT role FROM users WHERE email = $1', [email])).role).toBe('organizer');
});

test('TC-A03 a registered user logs in', async ({ page }) => {
  await loginViaUI(page, SEED.attendee.email, SEED.attendee.password);
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('current-user')).toHaveText('Arjun Attendee · attendee');
  expect(await page.evaluate(() => localStorage.getItem('eventhub.token'))).toMatch(/^ey/);
});

test('TC-A04 wrong password is refused with a generic message', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(SEED.attendee.email);
  await page.getByLabel('Password').fill('WrongPass9');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByTestId('alert-error')).toHaveText('Invalid email or password');
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => localStorage.getItem('eventhub.token'))).toBeNull();
});

test('TC-A05 session survives a reload and logout ends it', async ({ page }) => {
  await loginViaUI(page, SEED.organizer.email, SEED.organizer.password);
  await page.reload();
  await expect(page.getByTestId('current-user')).toHaveText('Olivia Organizer · organizer');

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('eventhub.token'))).toBeNull();
});

test('TC-A06 anonymous visitor is sent to login and returned to the page afterwards', async ({ page }) => {
  await page.goto('/bookings');
  await expect(page).toHaveURL('/login?next=%2Fbookings');
  await page.getByLabel('Email').fill(SEED.attendee.email);
  await page.getByLabel('Password').fill(SEED.attendee.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL('/bookings');
  await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
});
