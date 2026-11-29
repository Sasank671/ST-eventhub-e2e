/**
 * Bypass testing (Offutt et al.): send requests straight to the server, skipping every check the
 * React client makes, and confirm the server still rejects invalid input (R14).
 * Grouped by the three bypass levels: value, parameter and control flow.
 */
import { expect, test } from '@playwright/test';
import { API } from '../../helpers/env';
import { PASSWORD, SEED, eventInput, uniqueEmail } from '../../helpers/data';
import { bearer, book, createEvent, register } from '../../helpers/api';
import { one, query } from '../../helpers/db';

test.describe('Value-level bypass', () => {
  test('TC-B01 register rejects malformed emails', async ({ request }) => {
    for (const email of ['not-an-email', 'a@b', 'a b@c.com', '']) {
      const res = await request.post(`${API}/auth/register`, { data: { name: 'Val Test', email, password: PASSWORD } });
      expect.soft(res.status(), `email=${JSON.stringify(email)}`).toBe(400);
    }
  });

  test('TC-B02 register rejects passwords that break the policy', async ({ request }) => {
    for (const password of ['short1', 'lettersonly', '12345678', `a1${'x'.repeat(63)}`]) {
      const email = uniqueEmail();
      const res = await request.post(`${API}/auth/register`, { data: { name: 'Val Test', email, password } });
      expect.soft(res.status(), `password length ${password.length}`).toBe(400);
      expect.soft(await one('SELECT id FROM users WHERE email = $1', [email])).toBeUndefined();
    }
  });

  test('TC-B03 register rejects blank, too short and too long names', async ({ request }) => {
    for (const name of ['', '     ', 'A', 'N'.repeat(51)]) {
      const email = uniqueEmail();
      const res = await request.post(`${API}/auth/register`, { data: { name, email, password: PASSWORD } });
      expect.soft(res.status(), `name=${JSON.stringify(name)}`).toBe(400);
      expect.soft(res.status(), `name=${JSON.stringify(name)} must not cause a server error`).toBeLessThan(500);
    }
  });

  test('TC-B04 create event rejects out-of-range and non-integer capacity', async ({ request }) => {
    const org = await register(request, 'organizer');
    for (const capacity of [0, -5, 501, 2.5, 'abc', null, true, '']) {
      const res = await request.post(`${API}/events`, { data: eventInput({ capacity }), headers: bearer(org.token) });
      expect.soft(res.status(), `capacity=${JSON.stringify(capacity)}`).toBe(400);
    }
    const rows = await query('SELECT capacity FROM events WHERE organizer_id = $1', [org.user.id]);
    expect(rows, 'no event should have been stored').toHaveLength(0);
  });

  test('TC-B05 create event rejects bad title, venue and description lengths', async ({ request }) => {
    const org = await register(request, 'organizer');
    const cases = [
      { title: 'ab' }, { title: 'T'.repeat(101) }, { title: '     ' },
      { venue: 'x' }, { venue: 'V'.repeat(101) }, { description: 'd'.repeat(1001) },
    ];
    for (const c of cases) {
      const res = await request.post(`${API}/events`, { data: eventInput(c), headers: bearer(org.token) });
      expect.soft(res.status(), JSON.stringify(c).slice(0, 40)).toBe(400);
    }
  });

  test('TC-B06 create event rejects past, invalid and missing start times', async ({ request }) => {
    const org = await register(request, 'organizer');
    for (const startsAt of [new Date(Date.now() - 86_400_000).toISOString(), 'not-a-date', undefined]) {
      const res = await request.post(`${API}/events`, { data: eventInput({ startsAt }), headers: bearer(org.token) });
      expect.soft(res.status(), `startsAt=${startsAt}`).toBe(400);
    }
  });

  test('TC-B07 create event rejects categories outside the list', async ({ request }) => {
    const org = await register(request, 'organizer');
    for (const category of ['Party', 'tech', '', null]) {
      const res = await request.post(`${API}/events`, { data: eventInput({ category }), headers: bearer(org.token) });
      expect.soft(res.status(), `category=${JSON.stringify(category)}`).toBe(400);
    }
  });

  test('TC-B08 booking rejects quantities outside 1-4', async ({ request }) => {
    const org = await register(request, 'organizer');
    const ev = await createEvent(request, org.token, { capacity: 50 });
    const att = await register(request, 'attendee');
    for (const quantity of [0, -1, 5, 1.5, 'two', null]) {
      const res = await book(request, att.token, ev.id, quantity as number);
      expect.soft(res.status(), `quantity=${JSON.stringify(quantity)}`).toBe(400);
    }
    expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(0);
  });

  test('TC-B09 malformed JSON body gets 400, not 500', async ({ request }) => {
    const res = await request.post(`${API}/auth/login`, {
      headers: { 'Content-Type': 'application/json' }, data: '{"email": "x@y.z", "password": ',
    });
    expect(res.status()).toBe(400);
  });
});

test.describe('Parameter-level bypass', () => {
  test('TC-B10 register cannot pick a role outside attendee/organizer', async ({ request }) => {
    const email = uniqueEmail();
    const res = await request.post(`${API}/auth/register`, { data: { name: 'Role Test', email, password: PASSWORD, role: 'admin' } });
    expect(res.status()).toBe(400);
    expect(await one('SELECT id FROM users WHERE email = $1', [email])).toBeUndefined();

    const plain = await request.post(`${API}/auth/register`, { data: { name: 'Role Test', email: uniqueEmail(), password: PASSWORD } });
    expect(plain.status()).toBe(201);
    expect((await plain.json()).user.role).toBe('attendee');
  });

  test('TC-B11 email uniqueness ignores letter case', async ({ request }) => {
    const res = await request.post(`${API}/auth/register`, {
      data: { name: 'Case Test', email: SEED.attendee.email.toUpperCase(), password: PASSWORD },
    });
    expect(res.status()).toBe(409);
    const rows = await query('SELECT id FROM users WHERE lower(email) = lower($1)', [SEED.attendee.email]);
    expect(rows).toHaveLength(1);
  });

  test('TC-B12 hidden fields organizer_id and seats_booked are ignored on create', async ({ request }) => {
    const org = await register(request, 'organizer');
    const res = await request.post(`${API}/events`, {
      data: { ...eventInput(), organizer_id: 1, organizerId: 1, seats_booked: 50, seatsBooked: 50 },
      headers: bearer(org.token),
    });
    expect(res.status()).toBe(201);
    const row = await one('SELECT organizer_id, seats_booked FROM events WHERE id = $1', [(await res.json()).id]);
    expect(row).toEqual({ organizer_id: org.user.id, seats_booked: 0 });
  });

  test('TC-B13 cannot book more seats than are left', async ({ request }) => {
    const org = await register(request, 'organizer');
    const ev = await createEvent(request, org.token, { capacity: 3 });
    const a = await register(request);
    const b = await register(request);
    expect((await book(request, a.token, ev.id, 2)).status()).toBe(201);
    expect((await book(request, b.token, ev.id, 2)).status()).toBe(409);
    expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(2);
  });

  test('TC-B14 one active booking per attendee per event', async ({ request }) => {
    const org = await register(request, 'organizer');
    const ev = await createEvent(request, org.token);
    const att = await register(request);
    expect((await book(request, att.token, ev.id, 1)).status()).toBe(201);
    expect((await book(request, att.token, ev.id, 1)).status()).toBe(409);
    expect(await query("SELECT id FROM bookings WHERE user_id = $1 AND status = 'confirmed'", [att.user.id])).toHaveLength(1);
  });

  test('TC-B15 capacity cannot be edited below seats already booked', async ({ request }) => {
    const org = await register(request, 'organizer');
    const ev = await createEvent(request, org.token, { capacity: 10 });
    const att = await register(request);
    expect((await book(request, att.token, ev.id, 4)).status()).toBe(201);
    const res = await request.put(`${API}/events/${ev.id}`, { data: { ...ev, capacity: 2 }, headers: bearer(org.token) });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    const row = await one('SELECT capacity, seats_booked FROM events WHERE id = $1', [ev.id]);
    expect(row.capacity).toBeGreaterThanOrEqual(row.seats_booked);
  });

  test('TC-B16 a booking always belongs to the caller, whatever user_id is sent', async ({ request }) => {
    const org = await register(request, 'organizer');
    const ev = await createEvent(request, org.token);
    const att = await register(request);
    const res = await request.post(`${API}/events/${ev.id}/bookings`, {
      data: { quantity: 1, user_id: 3, userId: 3 }, headers: bearer(att.token),
    });
    expect(res.status()).toBe(201);
    expect((await res.json()).booking.user_id).toBe(att.user.id);
  });
});

test.describe('Control-flow-level bypass', () => {
  test('TC-B17 an event that already happened cannot be booked', async ({ request }) => {
    const att = await register(request);
    const res = await book(request, att.token, SEED.pastEventId, 1);
    expect(res.status()).toBe(400);
  });

  test('TC-B18 cancelling the same booking twice does not free seats twice', async ({ request }) => {
    const org = await register(request, 'organizer');
    const ev = await createEvent(request, org.token, { capacity: 10 });
    const a = await register(request);
    const b = await register(request);
    await book(request, a.token, ev.id, 2);
    const bRes = await book(request, b.token, ev.id, 3);
    const bookingId = (await bRes.json()).booking.id;
    expect((await request.post(`${API}/bookings/${bookingId}/cancel`, { headers: bearer(b.token) })).status()).toBe(200);
    const again = await request.post(`${API}/bookings/${bookingId}/cancel`, { headers: bearer(b.token) });
    expect(again.status()).toBe(409);
    expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(2);
  });

  test('TC-B19 SQL injection in the login form does not log anyone in', async ({ request }) => {
    for (const email of ["' OR '1'='1", "olivia@eventhub.test' --", "'; DROP TABLE users; --"]) {
      const res = await request.post(`${API}/auth/login`, { data: { email, password: "' OR '1'='1" } });
      expect.soft(res.status(), email).toBe(401);
    }
    expect((await query('SELECT id FROM users')).length).toBeGreaterThan(0);
  });

  test('TC-B20 concurrent bookings never oversell an event', async ({ request }) => {
    const org = await register(request, 'organizer');
    const ev = await createEvent(request, org.token, { capacity: 3 });
    const attendees = await Promise.all(Array.from({ length: 6 }, () => register(request)));
    const results = await Promise.all(attendees.map((a) => book(request, a.token, ev.id, 1)));
    const statuses = results.map((r) => r.status()).sort();
    expect(statuses).toEqual([201, 201, 201, 409, 409, 409]);
    expect((await one('SELECT seats_booked FROM events WHERE id = $1', [ev.id])).seats_booked).toBe(3);
  });

  test('TC-B21 tampered ids in the URL give 4xx, never 500', async ({ request }) => {
    const att = await register(request);
    const checks = [
      await request.get(`${API}/events/abc`),
      await request.get(`${API}/events/99999999`),
      await request.get(`${API}/events/1%20OR%201=1`),
      await book(request, att.token, 99999999, 1),
      await request.post(`${API}/events/xyz/bookings`, { data: { quantity: 1 }, headers: bearer(att.token) }),
      await request.post(`${API}/bookings/abc/cancel`, { headers: bearer(att.token) }),
    ];
    for (const res of checks) {
      expect.soft(res.status(), res.url()).toBeGreaterThanOrEqual(400);
      expect.soft(res.status(), res.url()).toBeLessThan(500);
    }
  });
});
