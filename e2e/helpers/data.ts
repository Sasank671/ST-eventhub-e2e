export const PASSWORD = 'Passw0rd1';

export const SEED = {
  organizer: { name: 'Olivia Organizer', email: 'olivia@eventhub.test', password: PASSWORD },
  organizer2: { name: 'Omar Organizer', email: 'omar@eventhub.test', password: PASSWORD },
  attendee: { name: 'Arjun Attendee', email: 'arjun@eventhub.test', password: PASSWORD },
  soldOutEventId: 4, // "Hackathon Kickoff", capacity 2, fully booked
  pastEventId: 5, // "Alumni Talk (past)"
  openEventId: 1, // "Intro to Playwright"
};

let counter = 0;
export function uid(prefix = 'u') {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}${Math.floor(Math.random() * 1e4)}`;
}

export const uniqueEmail = () => `${uid('user')}@test.local`;

/** A start time `days` ahead: `iso` for the API, `local` for <input type="datetime-local">. */
export function futureTime(days = 7, hour = 18) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  const local = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return { iso: d.toISOString(), local };
}

export function eventInput(overrides: Record<string, unknown> = {}) {
  return {
    title: `Test Event ${uid('e')}`,
    description: 'Created by an automated test.',
    venue: 'Lecture Hall 2',
    category: 'Tech',
    startsAt: futureTime(10).iso,
    capacity: 20,
    ...overrides,
  };
}
