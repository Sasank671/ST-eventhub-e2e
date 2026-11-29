export const CATEGORIES = ['Tech', 'Cultural', 'Sports', 'Workshop'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkRegistration(f) {
  const e = {};
  const name = f.name.trim();
  if (!name) e.name = 'Name is required';
  else if (name.length < 2 || name.length > 50) e.name = 'Name must be 2-50 characters';
  if (!f.email.trim()) e.email = 'Email is required';
  else if (!EMAIL_RE.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (!f.password) e.password = 'Password is required';
  else if (f.password.length < 8 || f.password.length > 64) e.password = 'Password must be 8-64 characters';
  else if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'Password needs a letter and a digit';
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match';
  return e;
}

export function checkLogin(f) {
  const e = {};
  if (!f.email.trim()) e.email = 'Email is required';
  if (!f.password) e.password = 'Password is required';
  return e;
}

export function checkEvent(f) {
  const e = {};
  const title = f.title.trim();
  if (title.length < 3 || title.length > 100) e.title = 'Title must be 3-100 characters';
  if (f.description.length > 1000) e.description = 'Description is limited to 1000 characters';
  const venue = f.venue.trim();
  if (venue.length < 2 || venue.length > 100) e.venue = 'Venue must be 2-100 characters';
  if (!CATEGORIES.includes(f.category)) e.category = 'Pick a category';
  if (!f.startsAt) e.startsAt = 'Start time is required';
  else if (new Date(f.startsAt) <= new Date()) e.startsAt = 'Start time must be in the future';
  const cap = Number(f.capacity);
  if (f.capacity === '' || !Number.isInteger(cap) || cap < 1 || cap > 500) {
    e.capacity = 'Capacity must be a whole number from 1 to 500';
  }
  return e;
}
