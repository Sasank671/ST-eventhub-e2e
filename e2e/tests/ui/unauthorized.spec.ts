/**
 * Unauthorized access through the UI (R3, R4, R7, R14), including session-data tampering:
 * the session lives in localStorage, so the tests forge, expire and edit it the way an attacker could.
 */
import { expect, test } from '@playwright/test';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../../helpers/env';
import { SEED, futureTime, uid } from '../../helpers/data';
import { createEvent, login, register } from '../../helpers/api';
import { one } from '../../helpers/db';
import { fillEventForm, loginViaUI, useSession } from '../../helpers/ui';

test('TC-U01 anonymous visitor to /events/new is sent to login and back', async ({ page }) => {
  await page.goto('/events/new');
  await expect(page).toHaveURL('/login?next=%2Fevents%2Fnew');
  await page.getByLabel('Email').fill(SEED.organizer.email);
  await page.getByLabel('Password').fill(SEED.organizer.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL('/events/new');
  await expect(page.getByRole('heading', { name: 'New event' })).toBeVisible();
});

test('TC-U02 attendee cannot open the create-event page', async ({ page, request }) => {
  await useSession(page, await register(request, 'attendee'));
  await page.goto('/events/new');
  await expect(page.getByTestId('alert-error')).toHaveText('Only organizers can create or edit events.');
  await expect(page.getByLabel('Title')).toHaveCount(0);
});

test('TC-U03 another organizer cannot edit or delete my event', async ({ page, request }) => {
  const owner = await register(request, 'organizer');
  const ev = await createEvent(request, owner.token);
  await useSession(page, await register(request, 'organizer'));

  await page.goto(`/events/${ev.id}`);
  await expect(page.getByTestId('event-title')).toHaveText(ev.title);
  await expect(page.getByRole('link', { name: 'Edit event' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete event' })).toHaveCount(0);

  await page.goto(`/events/${ev.id}/edit`);
  await expect(page.getByTestId('alert-error')).toHaveText('You can only edit your own events.');
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
});

test('TC-U04 expired session token sends the user to login with a notice', async ({ page, request }) => {
  const att = await login(request, SEED.attendee.email);
  const expired = jwt.sign({ sub: att.user.id, name: att.user.name, role: 'attendee', exp: Math.floor(Date.now() / 1000) - 30 }, JWT_SECRET);
  await useSession(page, { token: expired, user: att.user });

  await page.goto('/bookings');
  await expect(page).toHaveURL('/login?expired=1');
  await expect(page.getByTestId('alert-info')).toHaveText('Your session has expired. Please log in again.');
  expect(await page.evaluate(() => localStorage.getItem('eventhub.token'))).toBeNull();
});

test('TC-U05 forged token payload (attendee -> organizer) is rejected', async ({ page, request }) => {
  const att = await register(request, 'attendee');
  const [h, , s] = att.token.split('.');
  const forgedPayload = Buffer.from(JSON.stringify({ sub: att.user.id, name: att.user.name, role: 'organizer' })).toString('base64url');
  await useSession(page, { token: `${h}.${forgedPayload}.${s}`, user: { ...att.user, role: 'organizer' } });

  await page.goto('/');
  await expect(page).toHaveURL('/login?expired=1');
  await expect(page.getByTestId('current-user')).toHaveCount(0);
});

test('TC-U06 role edited in stored session data: UI unlocks but server refuses', async ({ page, request }) => {
  const att = await register(request, 'attendee');
  await useSession(page, { token: att.token, user: { ...att.user, role: 'organizer' } });
  const title = `Escalation ${uid()}`;

  await page.goto('/events/new');
  await expect(page.getByRole('heading', { name: 'New event' })).toBeVisible(); // client trusts its own copy
  await fillEventForm(page, { title, venue: 'Hall F', category: 'Sports', startsLocal: futureTime(5).local, capacity: 10 });
  await page.getByRole('button', { name: 'Create event' }).click();

  await expect(page.getByTestId('alert-error')).toHaveText('Only organizers can do this');
  expect(await one('SELECT id FROM events WHERE title = $1', [title])).toBeUndefined();
});

test('TC-U12 after logout the Back button does not reveal bookings', async ({ page }) => {
  await loginViaUI(page, SEED.attendee.email, SEED.attendee.password);
  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL('/login');

  await page.goBack();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('heading', { name: 'My bookings' })).toHaveCount(0);
});
