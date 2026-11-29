import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { hasErrors, idParam, validateEvent } from '../validate.js';

const router = Router();
router.param('id', idParam('Event'));

const EVENT_COLUMNS = `e.id, e.organizer_id, e.title, e.description, e.venue, e.category, e.starts_at,
  e.capacity, e.seats_booked, (e.capacity - e.seats_booked) AS seats_left, u.name AS organizer_name`;

router.get('/', async (req, res, next) => {
  try {
    const q = `%${req.query.q || ''}%`;
    const { rows } = await pool.query(
      `SELECT ${EVENT_COLUMNS} FROM events e JOIN users u ON u.id = e.organizer_id
       WHERE e.deleted_at IS NULL AND e.starts_at > now() AND e.title ILIKE $1 ORDER BY e.starts_at`, [q]);
    res.json({ events: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${EVENT_COLUMNS} FROM events e JOIN users u ON u.id = e.organizer_id WHERE e.id = $1 AND e.deleted_at IS NULL`,
      [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Event not found' });
    res.json({ event: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('organizer'), async (req, res, next) => {
  try {
    const errors = validateEvent(req.body);
    if (hasErrors(errors)) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });
    const { title, description = '', venue, category, startsAt, capacity } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO events (organizer_id, title, description, venue, category, starts_at, capacity)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [req.user.id, title.trim(), description, venue.trim(), category, startsAt, capacity]);
    res.status(201).json({ id: rows[0].id });
  } catch (err) {
    next(err);
  }
});

async function loadOwnedEvent(req, res) {
  const { rows } = await pool.query('SELECT * FROM events WHERE id = $1 AND deleted_at IS NULL', [req.params.id]);
  if (!rows[0]) {
    res.status(404).json({ error: 'Event not found' });
    return null;
  }
  if (rows[0].organizer_id !== req.user.id) {
    res.status(403).json({ error: 'You can only change your own events' });
    return null;
  }
  return rows[0];
}

router.put('/:id', requireAuth, requireRole('organizer'), async (req, res, next) => {
  try {
    const event = await loadOwnedEvent(req, res);
    if (!event) return;
    const errors = validateEvent(req.body);
    if (hasErrors(errors)) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });
    const { title, description = '', venue, category, startsAt, capacity } = req.body;
    const updated = await pool.query(
      `UPDATE events SET title = $1, description = $2, venue = $3, category = $4, starts_at = $5, capacity = $6,
       updated_at = now() WHERE id = $7 AND seats_booked <= $6 RETURNING id`,
      [title.trim(), description, venue.trim(), category, startsAt, capacity, event.id]);
    if (updated.rowCount === 0) {
      const msg = `Capacity cannot be lower than the ${event.seats_booked} seats already booked`;
      return res.status(409).json({ error: msg, fields: { capacity: msg } });
    }
    res.json({ id: event.id });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('organizer'), async (req, res, next) => {
  try {
    const event = await loadOwnedEvent(req, res);
    if (!event) return;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("UPDATE bookings SET status = 'cancelled' WHERE event_id = $1 AND status = 'confirmed'", [event.id]);
      await client.query('UPDATE events SET deleted_at = now(), seats_booked = 0 WHERE id = $1', [event.id]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

router.post('/:id/bookings', requireAuth, requireRole('attendee'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { quantity } = req.body;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 4) {
      return res.status(400).json({ error: 'You can book 1 to 4 tickets' });
    }
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM events WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [req.params.id]);
    const event = rows[0];
    if (!event) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Event not found' });
    }
    if (new Date(event.starts_at) <= new Date()) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This event has already started' });
    }
    const dup = await client.query(
      "SELECT id FROM bookings WHERE user_id = $1 AND event_id = $2 AND status = 'confirmed'",
      [req.user.id, event.id]);
    if (dup.rowCount > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'You already have a booking for this event' });
    }
    if (event.seats_booked + quantity > event.capacity) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: `Only ${event.capacity - event.seats_booked} seats left` });
    }
    await client.query('UPDATE events SET seats_booked = seats_booked + $1 WHERE id = $2', [quantity, event.id]);
    const booking = await client.query(
      'INSERT INTO bookings (user_id, event_id, quantity) VALUES ($1, $2, $3) RETURNING *',
      [req.user.id, event.id, quantity]);
    await client.query('COMMIT');
    res.status(201).json({ booking: booking.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

export default router;
