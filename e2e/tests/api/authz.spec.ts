/**
 * Unauthorized-access tests at the HTTP level: missing, malformed, expired and forged tokens,
 * wrong role, and acting on another user's records (R3, R7, R9, R10, R14).
 */
import { expect, test } from '@playwright/test';
import jwt from 'jsonwebtoken';
import { API, JWT_SECRET } from '../../helpers/env';
import { SEED, eventInput } from '../../helpers/data';
import { bearer, book, createEvent, login, register } from '../../helpers/api';
import { one } from '../../helpers/db';

test('TC-U07 protected endpoints reject requests with no or malformed token', async ({ request }) => {
  const calls = [
    () => request.post(`${API}/events`, { data: eventInput() }),
    () => request.put(`${API}/events/1`, { data: eventInput() }),
    () => request.delete(`${API}/events/1`),
    () => request.post(`${API}/events/1/bookings`, { data: { quantity: 1 } }),
    () => request.get(`${API}/bookings/me`),
    () => request.post(`${API}/bookings/1/cancel`),
    () => request.get(`${API}/auth/me`),
  ];
  for (const call of calls) expect.soft((await call()).status()).toBe(401);

  for (const header of ['Bearer', 'Bearer ', 'Token abc', 'Bearer not.a.jwt', 'bearer ' + 'x'.repeat(20)]) {
    const res = await request.get(`${API}/bookings/me`, { headers: { Authorization: header } });
    expect.soft(res.status(), header).toBe(401);
  }
});

test('TC-U08 expired and forged tokens are rejected', async ({ request }) => {
  const att = await login(request, SEED.attendee.email);
  const expired = jwt.sign({ sub: att.user.id, name: att.user.name, role: 'attendee', exp: Math.floor(Date.now() / 1000) - 60 }, JWT_SECRET);
  const wrongKey = jwt.sign({ sub: att.user.id, name: att.user.name, role: 'organizer' }, 'guessed-secret');
  const [h, , s] = att.token.split('.');
  const payload = Buffer.from(JSON.stringify({ sub: att.user.id, name: att.user.name, role: 'organizer' })).toString('base64url');
  const tampered = `${h}.${payload}.${s}`;
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: att.user.id, role: 'organizer' })}.`;

  for (const [label, token] of [['expired', expired], ['wrong key', wrongKey], ['tampered payload', tampered], ['alg none', unsigned]]) {
    const res = await request.post(`${API}/events`, { data: eventInput(), headers: bearer(token) });
    expect.soft(res.status(), label).toBe(401);
  }
});

test('TC-U09 only the owning organizer can edit or delete an event', async ({ request }) => {
  const owner = await register(request, 'organizer');
  const other = await register(request, 'organizer');
  const att = await register(request, 'attendee');
  const ev = await createEvent(request, owner.token);

  const edit = { ...eventInput(), title: 'Hijacked title' };
  expect((await request.put(`${API}/events/${ev.id}`, { data: edit, headers: bearer(other.token) })).status()).toBe(403);
  expect((await request.put(`${API}/events/${ev.id}`, { data: edit, headers: bearer(att.token) })).status()).toBe(403);
  expect((await request.delete(`${API}/events/${ev.id}`, { headers: bearer(other.token) })).status()).toBe(403);
  expect((await request.delete(`${API}/events/${ev.id}`, { headers: bearer(att.token) })).status()).toBe(403);

  const row = await one('SELECT title FROM events WHERE id = $1', [ev.id]);
  expect(row?.title).toBe(ev.title);
});

test('TC-U10 an attendee cannot cancel someone else\'s booking', async ({ request }) => {
  const org = await register(request, 'organizer');
  const ev = await createEvent(request, org.token);
  const victim = await register(request);
  const attacker = await register(request);
  const bookingId = (await (await book(request, victim.token, ev.id, 2)).json()).booking.id;

  const res = await request.post(`${API}/bookings/${bookingId}/cancel`, { headers: bearer(attacker.token) });
  expect([403, 404]).toContain(res.status());
  expect((await one('SELECT status FROM bookings WHERE id = $1', [bookingId])).status).toBe('confirmed');
  expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(2);
});

test('TC-U11 organizers cannot book and attendees cannot create events', async ({ request }) => {
  const org = await register(request, 'organizer');
  const att = await register(request, 'attendee');
  const ev = await createEvent(request, org.token);
  expect((await book(request, org.token, ev.id, 1)).status()).toBe(403);
  expect((await request.post(`${API}/events`, { data: eventInput(), headers: bearer(att.token) })).status()).toBe(403);
});
