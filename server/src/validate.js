export const CATEGORIES = ['Tech', 'Cultural', 'Sports', 'Workshop'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegistration(body) {
  const errors = {};
  const { password, role } = body;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (name.length < 2 || name.length > 50) errors.name = 'Name must be 2-50 characters';
  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email';
  if (typeof password !== 'string' || password.length < 8 || password.length > 64 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.password = 'Password must be 8-64 characters with a letter and a digit';
  }
  if (role && !['attendee', 'organizer'].includes(role)) errors.role = 'Invalid role';
  return errors;
}

export function validateEvent(body) {
  const errors = {};
  const { description, category, startsAt, capacity } = body;
  const title = typeof body.title === 'string' ? body.title : '';
  const venue = typeof body.venue === 'string' ? body.venue : '';
  if (title.trim().length < 3 || title.length > 100) errors.title = 'Title must be 3-100 characters';
  if (description !== undefined && (typeof description !== 'string' || description.length > 1000)) errors.description = 'Description is limited to 1000 characters';
  if (venue.trim().length < 2 || venue.length > 100) errors.venue = 'Venue must be 2-100 characters';
  if (!CATEGORIES.includes(category)) errors.category = 'Pick a category';
  const when = new Date(startsAt);
  if (typeof startsAt !== 'string' || Number.isNaN(when.getTime())) errors.startsAt = 'Start time is required';
  else if (when <= new Date()) errors.startsAt = 'Start time must be in the future';
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) errors.capacity = 'Capacity must be a whole number from 1 to 500';
  return errors;
}

export function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}

// BUG-06: ids in the URL must be positive integers; anything else is simply "not found".
export function idParam(label) {
  return (req, res, next, id) => (/^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647
    ? next()
    : res.status(404).json({ error: `${label} not found` }));
}
