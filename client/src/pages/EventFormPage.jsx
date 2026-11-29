import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { toLocalInput } from '../format.js';
import { CATEGORIES, checkEvent } from '../validation.js';
import Field from '../components/Field.jsx';
import Alert from '../components/Alert.jsx';

const EMPTY = { title: '', description: '', venue: '', category: '', startsAt: '', capacity: '' };

export default function EventFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [forbidden, setForbidden] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(!editing);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    if (!editing) return;
    api(`/events/${id}`).then(({ event }) => {
      if (event.organizer_id !== user.id) setForbidden('You can only edit your own events.');
      setForm({
        title: event.title, description: event.description, venue: event.venue, category: event.category,
        startsAt: toLocalInput(event.starts_at), capacity: String(event.capacity),
      });
      setLoaded(true);
    }).catch((err) => setServerError(err.message));
  }, [editing, id, user.id]);

  if (user.role !== 'organizer') return <Alert>Only organizers can create or edit events.</Alert>;
  if (forbidden) return <Alert>{forbidden}</Alert>;

  async function submit(e) {
    e.preventDefault();
    setServerError('');
    const found = checkEvent(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const body = { ...form, startsAt: new Date(form.startsAt).toISOString(), capacity: Number(form.capacity) };
      const res = editing
        ? await api(`/events/${id}`, { method: 'PUT', body })
        : await api('/events', { method: 'POST', body });
      navigate(`/events/${res.id}`);
    } catch (err) {
      setServerError(err.message);
      setErrors(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h1>{editing ? 'Edit event' : 'New event'}</h1>
      <Alert>{serverError}</Alert>
      {loaded && (
        <form onSubmit={submit} noValidate>
          <Field label="Title" name="title" error={errors.title}>
            <input id="title" maxLength={100} value={form.title} onChange={set('title')} />
          </Field>
          <Field label="Description" name="description" error={errors.description}>
            <textarea id="description" rows={4} maxLength={1000} value={form.description} onChange={set('description')} />
          </Field>
          <div className="row">
            <Field label="Venue" name="venue" error={errors.venue}>
              <input id="venue" maxLength={100} value={form.venue} onChange={set('venue')} />
            </Field>
            <Field label="Category" name="category" error={errors.category}>
              <select id="category" value={form.category} onChange={set('category')}>
                <option value="">Choose…</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
          </div>
          <div className="row">
            <Field label="Starts at" name="startsAt" error={errors.startsAt}>
              <input id="startsAt" type="datetime-local" value={form.startsAt} onChange={set('startsAt')} />
            </Field>
            <Field label="Capacity" name="capacity" error={errors.capacity}>
              <input id="capacity" type="number" min={1} max={500} step={1} value={form.capacity} onChange={set('capacity')} />
            </Field>
          </div>
          <button type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create event'}</button>
        </form>
      )}
    </section>
  );
}
