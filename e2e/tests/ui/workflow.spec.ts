/** Critical end-to-end workflows; every step that writes data is checked in PostgreSQL (R5-R11). */
import { expect, test } from '@playwright/test';
import { API } from '../../helpers/env';
import { futureTime, uid } from '../../helpers/data';
import { book, createEvent, register } from '../../helpers/api';
import { one } from '../../helpers/db';
import { fillEventForm, useSession } from '../../helpers/ui';

test('TC-W01 organizer creates an event and it is listed and stored', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  await useSession(page, org);
  const title = `Robotics Expo ${uid()}`;
  const when = futureTime(14, 10);

  await page.goto('/events/new');
  await fillEventForm(page, { title, description: 'Demos from the robotics club.', venue: 'Innovation Lab', category: 'Tech', startsLocal: when.local, capacity: 40 });
  await page.getByRole('button', { name: 'Create event' }).click();

  await expect(page.getByTestId('event-title')).toHaveText(title);
  await expect(page.getByTestId('seats-left')).toHaveText('40 of 40 seats left');

  await page.goto('/');
  await page.getByLabel('Search events').fill(title);
  await expect(page.getByTestId('event-card')).toHaveCount(1);
  await expect(page.getByTestId('event-card')).toContainText(title);

  const row = await one('SELECT * FROM events WHERE title = $1', [title]);
  expect(row).toMatchObject({ organizer_id: org.user.id, venue: 'Innovation Lab', category: 'Tech', capacity: 40, seats_booked: 0 });
  expect(new Date(row.starts_at).toISOString()).toBe(when.iso);
});

test('TC-W02 organizer edits their event and the change is saved', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  const ev = await createEvent(request, org.token, { capacity: 30 });
  await useSession(page, org);

  await page.goto(`/events/${ev.id}`);
  await page.getByRole('link', { name: 'Edit event' }).click();
  await expect(page.getByLabel('Title')).toHaveValue(ev.title);
  await page.getByLabel('Title').fill(`${ev.title} (moved)`);
  await page.getByLabel('Venue').fill('Main Auditorium');
  await page.getByLabel('Capacity').fill('60');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(page.getByTestId('event-title')).toHaveText(`${ev.title} (moved)`);
  await expect(page.getByTestId('seats-left')).toHaveText('60 of 60 seats left');
  const row = await one('SELECT title, venue, capacity, updated_at > created_at AS touched FROM events WHERE id = $1', [ev.id]);
  expect(row).toEqual({ title: `${ev.title} (moved)`, venue: 'Main Auditorium', capacity: 60, touched: true });
});

test('TC-W03 attendee books tickets, sees them, and cancels', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  const ev = await createEvent(request, org.token, { capacity: 5 });
  const att = await register(request, 'attendee');
  await useSession(page, att);

  await page.goto(`/events/${ev.id}`);
  await expect(page.getByTestId('seats-left')).toHaveText('5 of 5 seats left');
  await page.getByLabel('Tickets').selectOption('2');
  await page.getByRole('button', { name: 'Book tickets' }).click();
  await expect(page.getByTestId('alert-success')).toContainText('Booked 2 tickets');
  await expect(page.getByTestId('seats-left')).toHaveText('3 of 5 seats left');

  let booking = await one('SELECT id, quantity, status FROM bookings WHERE user_id = $1 AND event_id = $2', [att.user.id, ev.id]);
  expect(booking).toMatchObject({ quantity: 2, status: 'confirmed' });
  expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(2);

  await page.getByRole('link', { name: 'My bookings' }).click();
  const row = page.getByTestId('booking-row').filter({ hasText: ev.title });
  await expect(row).toContainText('confirmed');
  await row.getByRole('button', { name: 'Cancel' }).click();
  await expect(row).toContainText('cancelled');
  await expect(page.getByTestId('alert-success')).toContainText(`Cancelled your booking for ${ev.title}`);

  booking = await one('SELECT status FROM bookings WHERE id = $1', [booking.id]);
  expect(booking.status).toBe('cancelled');
  expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(0);
  await page.goto(`/events/${ev.id}`);
  await expect(page.getByTestId('seats-left')).toHaveText('5 of 5 seats left');
});

test('TC-W04 deleting an event removes it and cancels its bookings', async ({ page, request }) => {
  const org = await register(request, 'organizer');
  const ev = await createEvent(request, org.token);
  const att = await register(request, 'attendee');
  expect((await book(request, att.token, ev.id, 1)).status()).toBe(201);
  await useSession(page, org);

  await page.goto(`/events/${ev.id}`);
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete event' }).click();
  await expect(page).toHaveURL('/');
  await page.getByLabel('Search events').fill(ev.title);
  await expect(page.getByText('No upcoming events match your search.')).toBeVisible();
  expect((await request.get(`${API}/events/${ev.id}`)).status()).toBe(404);

  // R8: the attendee's booking must still exist and read as cancelled, not vanish.
  const booking = await one('SELECT status FROM bookings WHERE user_id = $1', [att.user.id]);
  expect(booking?.status).toBe('cancelled');
});

test('TC-W05 listing hides past events, marks sold-out ones, and searches by title', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
  await expect(page.getByTestId('event-card').filter({ hasText: 'Intro to Playwright' })).toContainText('seats left');
  await expect(page.getByTestId('event-card').filter({ hasText: 'Hackathon Kickoff' })).toContainText('Sold out');
  await expect(page.getByText('Alumni Talk (past)')).toHaveCount(0);

  await page.getByLabel('Search events').fill('football');
  await expect(page.getByTestId('event-card')).toHaveCount(1);
  await expect(page.getByTestId('event-card')).toContainText('Inter-hostel Football Final');
});
