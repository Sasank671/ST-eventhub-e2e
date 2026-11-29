import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../auth.js';
import { idParam } from '../validate.js';

const router = Router();
router.param('id', idParam('Booking'));

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT b.id, b.quantity, b.status, b.created_at, e.id AS event_id, e.title, e.venue, e.starts_at
       FROM bookings b JOIN events e ON e.id = b.event_id
       WHERE b.user_id = $1 ORDER BY b.created_at DESC`, [req.user.id]);
    res.json({ bookings: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', requireAuth, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [req.params.id]);
    const booking = rows[0];
    if (!booking || booking.user_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Booking not found' });
    }
    if (booking.status !== 'confirmed') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This booking is already cancelled' });
    }
    await client.query("UPDATE bookings SET status = 'cancelled' WHERE id = $1", [booking.id]);
    await client.query('UPDATE events SET seats_booked = seats_booked - $1 WHERE id = $2',
      [booking.quantity, booking.event_id]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

export default router;
