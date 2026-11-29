/**
 * Bypass testing through the browser: the user fills the form with valid data so the client-side
 * checks pass, then the outgoing request is rewritten in flight (page.route) or the DOM is tampered
 * with. The server must reject the request and the UI must report the rejection (R12, R14).
 */
import { expect, test, Page, Route } from '@playwright/test';
import { PASSWORD, futureTime, uid, uniqueEmail } from '../../helpers/data';
import { createEvent, register } from '../../helpers/api';
import { one } from '../../helpers/db';
import { fillEventForm, useSession } from '../../helpers/ui';

/** Rewrite the JSON body of the next matching request before it reaches the server. */
async function tamper(page: Page, urlPart: string, change: (body: any) => any) {
  await page.route(`**${urlPart}`, async (route: Route) => {
    if (route.request().method() === 'GET') return route.continue();
    const body = change(route.request().postDataJSON());
    await route.continue({ postData: JSON.stringify(body) });
  });
}

test('TC-BU01 role tampered to "admin" during registration is refused', async ({ page }) => {
  const email = uniqueEmail();
  await tamper(page, '/api/auth/register', (b) => ({ ...b, role: 'admin' }));
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Mallory Admin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Register' }).click();

  await expect(page.getByTestId('alert-error')).toBeVisible();
  await expect(page.getByTestId('current-user')).toHaveCount(0);
  expect(await one('SELECT id FROM users WHERE email = $1', [email])).toBeUndefined();
});

test('TC-BU02 event values tampered after client validation are refused', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  await useSession(page, org);
  const title = `Tampered ${uid()}`;
  await tamper(page, '/api/events', (b) => ({ ...b, capacity: -10, startsAt: '2001-01-01T00:00:00.000Z' }));

  await page.goto('/events/new');
  await fillEventForm(page, { title, venue: 'Hall C', category: 'Tech', startsLocal: futureTime(4).local, capacity: 25 });
  await page.getByRole('button', { name: 'Create event' }).click();

  await expect(page.getByTestId('alert-error')).toHaveText('Please fix the highlighted fields');
  await expect(page.locator('#capacity-error')).toBeVisible();
  await expect(page.locator('#startsAt-error')).toHaveText('Start time must be in the future');
  expect(await one('SELECT id FROM events WHERE title = $1', [title])).toBeUndefined();
});

test('TC-BU03 ticket quantity tampered to 50 is refused', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  const ev = await createEvent(request, org.token, { capacity: 100 });
  const att = await register(request);
  await useSession(page, att);
  await tamper(page, `/api/events/${ev.id}/bookings`, (b) => ({ ...b, quantity: 50 }));

  await page.goto(`/events/${ev.id}`);
  await page.getByRole('button', { name: 'Book tickets' }).click();
  await expect(page.getByTestId('alert-error')).toHaveText('You can book 1 to 4 tickets');
  await expect(page.getByTestId('seats-left')).toHaveText('100 of 100 seats left');
  expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(0);
});

test('TC-BU04 DOM tampering: injected category option and stripped maxlength are caught', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  await useSession(page, org);
  await page.goto('/events/new');
  await page.locator('#category').evaluate((el) => el.insertAdjacentHTML('beforeend', '<option value="Party">Party</option>'));
  await page.locator('#title').evaluate((el) => el.removeAttribute('maxlength'));
  await fillEventForm(page, { title: 'T'.repeat(150), venue: 'Hall D', category: 'Party', startsLocal: futureTime(4).local, capacity: 10 });
  await page.getByRole('button', { name: 'Create event' }).click();

  await expect(page.locator('#title-error')).toHaveText('Title must be 3-100 characters');
  await expect(page.locator('#category-error')).toHaveText('Pick a category');
});

test('TC-BU05 script in an event title is shown as text, not executed', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  const payload = `<img src=x onerror="window.__xss=1"> ${uid()}`;
  const ev = await createEvent(request, org.token, { title: payload, description: '<script>window.__xss=2</script>' });

  await page.goto(`/events/${ev.id}`);
  await expect(page.getByTestId('event-title')).toHaveText(payload);
  await page.goto('/');
  await expect(page.getByTestId('event-card').filter({ hasText: payload })).toBeVisible();
  expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
});
