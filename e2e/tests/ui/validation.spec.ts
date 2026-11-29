/**
 * Form validation errors shown in the browser (R1, R6, R9, R13), including boundary values.
 * Where the client should block the submit, the test also checks that no API request left the page.
 */
import { expect, test, Page } from '@playwright/test';
import { PASSWORD, SEED, futureTime, uid, uniqueEmail } from '../../helpers/data';
import { book, createEvent, register } from '../../helpers/api';
import { one } from '../../helpers/db';
import { fillEventForm, useSession } from '../../helpers/ui';

function countApiCalls(page: Page, pathPart: string) {
  const seen: string[] = [];
  page.on('request', (r) => { if (r.url().includes(pathPart) && r.method() !== 'GET') seen.push(r.url()); });
  return seen;
}

const fieldError = (page: Page, id: string) => page.locator(`#${id}-error`);

test('TC-V01 empty registration shows every required-field message and sends nothing', async ({ page }) => {
  const calls = countApiCalls(page, '/api/auth/register');
  await page.goto('/register');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(fieldError(page, 'name')).toHaveText('Name is required');
  await expect(fieldError(page, 'email')).toHaveText('Email is required');
  await expect(fieldError(page, 'password')).toHaveText('Password is required');
  expect(calls).toHaveLength(0);
});

test('TC-V02 malformed emails are flagged', async ({ page }) => {
  await page.goto('/register');
  for (const email of ['plainaddress', 'a@b', 'a b@c.com', '@missing.org']) {
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Register' }).click();
    await expect(fieldError(page, 'email'), email).toHaveText('Enter a valid email address');
  }
});

test('TC-V03 password policy and confirmation are enforced', async ({ page }) => {
  await page.goto('/register');
  const pw = page.getByLabel('Password', { exact: true });
  const cases: [string, string][] = [
    ['Short12', 'Password must be 8-64 characters'], // 7 chars, boundary below minimum
    ['lettersonly', 'Password needs a letter and a digit'],
    ['12345678', 'Password needs a letter and a digit'],
  ];
  for (const [value, message] of cases) {
    await pw.fill(value);
    await page.getByRole('button', { name: 'Register' }).click();
    await expect(fieldError(page, 'password'), value).toHaveText(message);
  }
  await pw.fill('Exactl8y'); // 8 chars, boundary at minimum: valid
  await page.getByLabel('Confirm password').fill('Different9');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(fieldError(page, 'password')).toHaveCount(0);
  await expect(fieldError(page, 'confirm')).toHaveText('Passwords do not match');
});

test('TC-V04 duplicate email is reported from the server', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Arjun Again');
  await page.getByLabel('Email').fill(SEED.attendee.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByTestId('alert-error')).toHaveText('Email already registered');
  await expect(page).toHaveURL('/register');
  await expect(page.getByLabel('Full name')).toHaveValue('Arjun Again');
});

test('TC-V05 login with empty fields shows required messages', async ({ page }) => {
  const calls = countApiCalls(page, '/api/auth/login');
  await page.goto('/login');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(fieldError(page, 'email')).toHaveText('Email is required');
  await expect(fieldError(page, 'password')).toHaveText('Password is required');
  expect(calls).toHaveLength(0);
});

test('TC-V06 invalid event form shows a message per field and sends nothing', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  await useSession(page, org);
  const calls = countApiCalls(page, '/api/events');
  await page.goto('/events/new');
  await page.getByLabel('Title').fill('ab');
  await page.getByLabel('Venue').fill('x');
  await page.getByLabel('Starts at').fill(futureTime(-2).local);
  await page.getByLabel('Capacity').fill('0');
  await page.getByRole('button', { name: 'Create event' }).click();

  await expect(fieldError(page, 'title')).toHaveText('Title must be 3-100 characters');
  await expect(fieldError(page, 'venue')).toHaveText('Venue must be 2-100 characters');
  await expect(fieldError(page, 'category')).toHaveText('Pick a category');
  await expect(fieldError(page, 'startsAt')).toHaveText('Start time must be in the future');
  await expect(fieldError(page, 'capacity')).toHaveText('Capacity must be a whole number from 1 to 500');
  expect(calls).toHaveLength(0);
});

test('TC-V07 capacity boundaries: 0 and 501 rejected, 1 and 500 accepted', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  await useSession(page, org);
  for (const [capacity, valid] of [[0, false], [1, true], [500, true], [501, false]] as const) {
    const title = `Boundary ${capacity} ${uid()}`;
    await page.goto('/events/new');
    await fillEventForm(page, { title, venue: 'Hall B', category: 'Workshop', startsLocal: futureTime(3).local, capacity });
    await page.getByRole('button', { name: 'Create event' }).click();
    if (valid) {
      await expect(page.getByTestId('seats-left'), `capacity ${capacity}`).toHaveText(`${capacity} of ${capacity} seats left`);
      expect((await one('SELECT capacity FROM events WHERE title = $1', [title]))?.capacity).toBe(capacity);
    } else {
      await expect(fieldError(page, 'capacity'), `capacity ${capacity}`).toBeVisible();
      expect(await one('SELECT id FROM events WHERE title = $1', [title])).toBeUndefined();
    }
  }
});

test('TC-V08 ticket picker never offers more than 4 or more than the seats left', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  const roomy = await createEvent(request, org.token, { capacity: 50 });
  const tight = await createEvent(request, org.token, { capacity: 5 });
  const other = await register(request);
  expect((await book(request, other.token, tight.id, 3)).status()).toBe(201);
  const att = await register(request);
  await useSession(page, att);

  await page.goto(`/events/${roomy.id}`);
  await expect(page.getByLabel('Tickets').locator('option')).toHaveText(['1', '2', '3', '4']);
  await page.goto(`/events/${tight.id}`);
  await expect(page.getByLabel('Tickets').locator('option')).toHaveText(['1', '2']);
  await page.goto(`/events/${SEED.soldOutEventId}`);
  await expect(page.getByText('This event is sold out.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Book tickets' })).toHaveCount(0);
});
