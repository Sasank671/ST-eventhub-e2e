import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { formatWhen } from '../format.js';
import Alert from '../components/Alert.jsx';

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      setBookings((await api('/bookings/me')).bookings);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function cancel(b) {
    setError('');
    setMessage('');
    try {
      await api(`/bookings/${b.id}/cancel`, { method: 'POST' });
      setMessage(`Cancelled your booking for ${b.title}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <h1>My bookings</h1>
      <Alert kind="success">{message}</Alert>
      <Alert>{error}</Alert>
      {bookings === null && !error && <p className="muted">Loading…</p>}
      {bookings?.length === 0 && <p className="muted">No bookings yet. <Link to="/">Browse events</Link>.</p>}
      {bookings?.length > 0 && (
        <table className="bookings">
          <thead><tr><th>Event</th><th>When</th><th>Tickets</th><th>Status</th><th /></tr></thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id} data-testid="booking-row">
                <td><Link to={`/events/${b.event_id}`}>{b.title}</Link></td>
                <td>{formatWhen(b.starts_at)}</td>
                <td>{b.quantity}</td>
                <td><span className={`status ${b.status}`}>{b.status}</span></td>
                <td>{b.status === 'confirmed' && <button type="button" className="link" onClick={() => cancel(b)}>Cancel</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
