import { APIRequestContext, expect } from '@playwright/test';
import { API } from './env';
import { PASSWORD, eventInput, uid, uniqueEmail } from './data';

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export type Session = { token: string; user: { id: number; name: string; email: string; role: string }; password: string };

export async function register(request: APIRequestContext, role: 'attendee' | 'organizer' = 'attendee'): Promise<Session> {
  const res = await request.post(`${API}/auth/register`, {
    data: { name: `Test ${role} ${uid('n')}`.slice(0, 50), email: uniqueEmail(), password: PASSWORD, role },
  });
  expect(res.status(), await res.text()).toBe(201);
  return { ...(await res.json()), password: PASSWORD };
}

export async function login(request: APIRequestContext, email: string, password = PASSWORD): Promise<Session> {
  const res = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(res.status()).toBe(200);
  return { ...(await res.json()), password };
}

export async function createEvent(request: APIRequestContext, token: string, overrides: Record<string, unknown> = {}) {
  const data = eventInput(overrides);
  const res = await request.post(`${API}/events`, { data, headers: bearer(token) });
  expect(res.status(), await res.text()).toBe(201);
  return { id: (await res.json()).id as number, ...data };
}

export async function book(request: APIRequestContext, token: string, eventId: number, quantity: number) {
  return request.post(`${API}/events/${eventId}/bookings`, { data: { quantity }, headers: bearer(token) });
}
