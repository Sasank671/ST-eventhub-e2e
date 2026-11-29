import { Page, expect } from '@playwright/test';
import { Session } from './api';

/** Log in through the real login form. */
export async function loginViaUI(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByTestId('current-user')).toBeVisible();
}

/** Start the page already logged in by writing the session the app keeps in localStorage. */
export async function useSession(page: Page, session: Pick<Session, 'token' | 'user'>) {
  await page.addInitScript(([token, user]) => {
    if (!sessionStorage.getItem('eventhub.seeded')) {
      localStorage.setItem('eventhub.token', token);
      localStorage.setItem('eventhub.user', user);
      sessionStorage.setItem('eventhub.seeded', '1');
    }
  }, [session.token, JSON.stringify(session.user)]);
}

export async function fillEventForm(page: Page, f: { title: string; description?: string; venue: string; category: string; startsLocal: string; capacity: string | number }) {
  await page.getByLabel('Title').fill(f.title);
  if (f.description !== undefined) await page.getByLabel('Description').fill(f.description);
  await page.getByLabel('Venue').fill(f.venue);
  await page.getByLabel('Category').selectOption(f.category);
  await page.getByLabel('Starts at').fill(f.startsLocal);
  await page.getByLabel('Capacity').fill(String(f.capacity));
}
