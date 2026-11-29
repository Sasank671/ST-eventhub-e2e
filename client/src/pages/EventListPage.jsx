import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { formatWhen } from '../format.js';
import Alert from '../components/Alert.jsx';

export default function EventListPage() {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');

  const load = useCallback(async (query) => {
    setError('');
    try {
      const data = await api(`/events?q=${encodeURIComponent(query)}`);
      setEvents(data.events);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(q), 250);
    return () => clearTimeout(t);
  }, [q, load]);

  return (
    <section>
      <div className="list-head">
        <h1>Upcoming events</h1>
        <input type="search" placeholder="Search by title" aria-label="Search events" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {error && (
        <Alert>
          {error} <button type="button" className="link" onClick={() => load(q)}>Retry</button>
        </Alert>
      )}
      {!error && events === null && <p className="muted">Loading events…</p>}
      {events && events.length === 0 && <p className="muted">No upcoming events match your search.</p>}
      <ul className="event-grid">
        {events?.map((ev) => (
          <li key={ev.id} className="card event-card" data-testid="event-card">
            <span className={`tag ${ev.category.toLowerCase()}`}>{ev.category}</span>
            <h2><Link to={`/events/${ev.id}`}>{ev.title}</Link></h2>
            <p className="muted">{formatWhen(ev.starts_at)} · {ev.venue}</p>
            <p className="seats">{ev.seats_left > 0 ? `${ev.seats_left} seats left` : 'Sold out'}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
