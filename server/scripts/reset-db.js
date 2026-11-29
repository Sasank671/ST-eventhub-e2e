// Recreates the database named in DATABASE_URL (creating it if missing) and loads demo data.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const url = new URL(process.env.DATABASE_URL);
const dbName = url.pathname.slice(1);

async function ensureDatabase() {
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (rowCount === 0) await client.query(`CREATE DATABASE "${dbName}"`);
  await client.end();
}

function daysFromNow(days, hour = 18) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

async function main() {
  await ensureDatabase();
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query(fs.readFileSync(path.join(here, '../db/schema.sql'), 'utf8'));

  const hash = await bcrypt.hash('Passw0rd1', 10);
  const users = [
    ['Olivia Organizer', 'olivia@eventhub.test', 'organizer'],
    ['Omar Organizer', 'omar@eventhub.test', 'organizer'],
    ['Arjun Attendee', 'arjun@eventhub.test', 'attendee'],
    ['Bela Attendee', 'bela@eventhub.test', 'attendee'],
  ];
  for (const [name, email, role] of users) {
    await client.query('INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
      [name, email, hash, role]);
  }

  const events = [
    // organizer_id, title, venue, category, starts_at, capacity, seats_booked
    [1, 'Intro to Playwright', 'Ramanujan Hall', 'Workshop', daysFromNow(5), 40, 0],
    [1, 'Freshers Night', 'Open Air Theatre', 'Cultural', daysFromNow(9), 300, 0],
    [2, 'Inter-hostel Football Final', 'Main Ground', 'Sports', daysFromNow(12), 200, 0],
    [2, 'Hackathon Kickoff', 'Seminar Room 1', 'Tech', daysFromNow(3), 2, 2],
    [1, 'Alumni Talk (past)', 'Auditorium', 'Tech', daysFromNow(-10), 100, 0],
  ];
  for (const [org, title, venue, category, startsAt, capacity, booked] of events) {
    await client.query(
      `INSERT INTO events (organizer_id, title, description, venue, category, starts_at, capacity, seats_booked)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [org, title, `${title} at ${venue}.`, venue, category, startsAt, capacity, booked]);
  }
  // The sold-out hackathon: Bela holds both seats.
  await client.query("INSERT INTO bookings (user_id, event_id, quantity) VALUES (4, 4, 2)");

  await client.end();
  console.log(`Reset ${dbName}: ${users.length} users, ${events.length} events.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
