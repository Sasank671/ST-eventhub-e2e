/**
 * Network failure handling (R12): requests are aborted, delayed or answered with server errors via
 * page.route, or the whole browser context goes offline. The UI must say what happened, keep the
 * user's input, recover on retry, and never create duplicate records.
 */
import { expect, test } from '@playwright/test';
import { PASSWORD, SEED, futureTime, uid, uniqueEmail } from '../../helpers/data';
import { createEvent, register } from '../../helpers/api';
import { one, query } from '../../helpers/db';
import { fillEventForm, useSession } from '../../helpers/ui';

const NETWORK_MSG = 'Could not reach the server. Check your connection and try again.';

test('TC-N01 login while the API is unreachable, then retry', async ({ page }) => {
  await page.route('**/api/auth/login', (r) => r.abort('connectionrefused'));
  await page.goto('/login');
  await page.getByLabel('Email').fill(SEED.attendee.email);
  await page.getByLabel('Password').fill(SEED.attendee.password);
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByTestId('alert-error')).toHaveText(NETWORK_MSG);
  await expect(page.getByLabel('Email')).toHaveValue(SEED.attendee.email);
  await expect(page.getByRole('button', { name: 'Log in' })).toBeEnabled();

  await page.unroute('**/api/auth/login');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByTestId('current-user')).toHaveText('Arjun Attendee · attendee');
});

test('TC-N02 event list shows an error with Retry when the API returns 500', async ({ page }) => {
  const listCall = (url: URL) => url.pathname === '/api/events';
  await page.route(listCall, (r) => r.fulfill({ status: 500, contentType: 'text/html', body: '<h1>Internal Server Error</h1>' }));
  await page.goto('/');
  await expect(page.getByTestId('alert-error')).toContainText('Something went wrong on the server');

  await page.unroute(listCall);
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByTestId('event-card').first()).toBeVisible();
  await expect(page.getByTestId('alert-error')).toHaveCount(0);
});

test('TC-N03 create event survives a dropped request and is saved once on retry', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  await useSession(page, org);
  const title = `Network Drop ${uid()}`;
  await page.route('**/api/events', (r) => (r.request().method() === 'POST' ? r.abort('failed') : r.continue()));

  await page.goto('/events/new');
  await fillEventForm(page, { title, description: 'Keep me', venue: 'Hall E', category: 'Cultural', startsLocal: futureTime(6).local, capacity: 15 });
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('alert-error')).toHaveText(NETWORK_MSG);
  await expect(page.getByLabel('Title')).toHaveValue(title);
  await expect(page.getByLabel('Description')).toHaveValue('Keep me');
  expect(await query('SELECT id FROM events WHERE title = $1', [title])).toHaveLength(0);

  await page.unroute('**/api/events');
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByTestId('event-title')).toHaveText(title);
  expect(await query('SELECT id FROM events WHERE title = $1', [title])).toHaveLength(1);
});

test('TC-N04 booking answered with 503 leaves seats untouched', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  const ev = await createEvent(request, org.token, { capacity: 8 });
  const att = await register(request);
  await useSession(page, att);
  await page.route('**/api/events/*/bookings', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Service temporarily unavailable"}' }));

  await page.goto(`/events/${ev.id}`);
  await page.getByRole('button', { name: 'Book tickets' }).click();
  await expect(page.getByTestId('alert-error')).toHaveText('Service temporarily unavailable');
  await expect(page.getByRole('button', { name: 'Book tickets' })).toBeEnabled();
  expect(await query('SELECT id FROM bookings WHERE user_id = $1', [att.user.id])).toHaveLength(0);
  expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(0);
});

test('TC-N05 response lost after the server booked: retry does not double-book', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  const ev = await createEvent(request, org.token, { capacity: 8 });
  const att = await register(request);
  await useSession(page, att);
  // Let the request reach the server, then drop the connection before the browser sees the reply.
  await page.route('**/api/events/*/bookings', async (r) => { await r.fetch(); await r.abort('connectionreset'); }, { times: 1 });

  await page.goto(`/events/${ev.id}`);
  await page.getByLabel('Tickets').selectOption('2');
  await page.getByRole('button', { name: 'Book tickets' }).click();
  await expect(page.getByTestId('alert-error')).toHaveText(NETWORK_MSG);

  await page.getByRole('button', { name: 'Book tickets' }).click();
  await expect(page.getByTestId('alert-error')).toHaveText('You already have a booking for this event');
  expect(await query("SELECT id FROM bookings WHERE user_id = $1 AND status = 'confirmed'", [att.user.id])).toHaveLength(1);
  expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(2);
});

test('TC-N06 slow network: double-clicking Book sends one request', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  const ev = await createEvent(request, org.token, { capacity: 8 });
  const att = await register(request);
  await useSession(page, att);
  let posts = 0;
  await page.route('**/api/events/*/bookings', async (r) => {
    posts += 1;
    await new Promise((res) => setTimeout(res, 1500));
    await r.continue();
  });

  await page.goto(`/events/${ev.id}`);
  await page.getByRole('button', { name: 'Book tickets' }).dblclick();
  await expect(page.getByRole('button', { name: 'Booking…' })).toBeDisabled();
  await expect(page.getByTestId('alert-success')).toContainText('Booked 1 ticket');
  await expect(page.getByTestId('alert-error')).toHaveCount(0);
  expect(posts).toBe(1);
  expect(await query('SELECT id FROM bookings WHERE user_id = $1', [att.user.id])).toHaveLength(1);
});

test('TC-N07 going offline during registration, then back online', async ({ page, context }) => {
  const email = uniqueEmail();
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Offline Olga');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByTestId('alert-error')).toHaveText(NETWORK_MSG);
  expect(await one('SELECT id FROM users WHERE email = $1', [email])).toBeUndefined();

  await context.setOffline(false);
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByTestId('current-user')).toHaveText('Offline Olga · attendee');
  expect(await query('SELECT id FROM users WHERE email = $1', [email])).toHaveLength(1);
});
