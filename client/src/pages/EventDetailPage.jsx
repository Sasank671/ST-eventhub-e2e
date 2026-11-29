import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { formatWhen } from '../format.js';
import Alert from '../components/Alert.jsx';

export default function EventDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setEvent((await api(`/events/${id}`)).event);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function book(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await api(`/events/${id}/bookings`, { method: 'POST', body: { quantity } });
      setMessage(`Booked ${quantity} ticket${quantity > 1 ? 's' : ''}. See them under My bookings.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Delete this event? All of its bookings will be cancelled.')) return;
    setError('');
    try {
      await api(`/events/${id}`, { method: 'DELETE' });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  if (loadError) return <Alert>{loadError}</Alert>;
  if (!event) return <p className="muted">Loading…</p>;

  const isOwner = user && user.id === event.organizer_id;
  const upcoming = new Date(event.starts_at) > new Date();
  const maxQty = Math.min(4, event.seats_left);

  return (
    <article className="card">
      <span className={`tag ${event.category.toLowerCase()}`}>{event.category}</span>
      <h1 data-testid="event-title">{event.title}</h1>
      <p className="muted">{formatWhen(event.starts_at)} · {event.venue} · hosted by {event.organizer_name}</p>
      <p className="description">{event.description}</p>
      <p className="seats" data-testid="seats-left">{event.seats_left} of {event.capacity} seats left</p>

      <Alert kind="success">{message}</Alert>
      <Alert>{error}</Alert>

      {isOwner && (
        <div className="actions">
          <Link className="button secondary" to={`/events/${event.id}/edit`}>Edit event</Link>
          <button type="button" className="danger" onClick={remove}>Delete event</button>
        </div>
      )}

      {!user && upcoming && <p><Link to={`/login?next=/events/${event.id}`}>Log in</Link> to book tickets.</p>}
      {user?.role === 'attendee' && upcoming && (
        event.seats_left > 0 ? (
          <form className="book" onSubmit={book}>
            <label htmlFor="quantity">Tickets</label>
            <select id="quantity" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
              {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <button type="submit" disabled={busy}>{busy ? 'Booking…' : 'Book tickets'}</button>
          </form>
        ) : <p className="muted">This event is sold out.</p>
      )}
      {!upcoming && <p className="muted">This event has already taken place.</p>}
    </article>
  );
}
