export const CATEGORIES = ['Tech', 'Cultural', 'Sports', 'Workshop'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegistration(body) {
  const errors = {};
  const { name, email, password, role } = body;
  if (!name || name.length < 2 || name.length > 50) errors.name = 'Name must be 2-50 characters';
  if (!email || !EMAIL_RE.test(email)) errors.email = 'Enter a valid email';
  if (!password || password.length < 8 || password.length > 64 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.password = 'Password must be 8-64 characters with a letter and a digit';
  }
  if (role && !['attendee', 'organizer'].includes(role)) errors.role = 'Invalid role';
  return errors;
}

export function validateEvent(body) {
  const errors = {};
  const { title, description, venue, category, startsAt, capacity } = body;
  if (!title || title.trim().length < 3 || title.length > 100) errors.title = 'Title must be 3-100 characters';
  if (description && description.length > 1000) errors.description = 'Description is limited to 1000 characters';
  if (!venue || venue.trim().length < 2 || venue.length > 100) errors.venue = 'Venue must be 2-100 characters';
  if (!CATEGORIES.includes(category)) errors.category = 'Pick a category';
  const when = new Date(startsAt);
  if (!startsAt || Number.isNaN(when.getTime())) errors.startsAt = 'Start time is required';
  else if (when <= new Date()) errors.startsAt = 'Start time must be in the future';
  const cap = Number(capacity);
  if (!Number.isInteger(cap) || cap < 1 || cap > 500) errors.capacity = 'Capacity must be a whole number from 1 to 500';
  return errors;
}

export function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}
