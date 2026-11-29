import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { checkRegistration } from '../validation.js';
import Field from '../components/Field.jsx';
import Alert from '../components/Alert.jsx';

export default function RegisterPage() {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', role: 'attendee' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setServerError('');
    const found = checkRegistration(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const body = { name: form.name.trim(), email: form.email.trim(), password: form.password, role: form.role };
      signIn(await api('/auth/register', { method: 'POST', body }));
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(err.message);
      setErrors(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card narrow">
      <h1>Create an account</h1>
      <Alert>{serverError}</Alert>
      <form onSubmit={submit} noValidate>
        <Field label="Full name" name="name" error={errors.name}>
          <input id="name" maxLength={50} value={form.name} onChange={set('name')} />
        </Field>
        <Field label="Email" name="email" error={errors.email}>
          <input id="email" type="email" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Password" name="password" error={errors.password}>
          <input id="password" type="password" maxLength={64} value={form.password} onChange={set('password')} />
        </Field>
        <Field label="Confirm password" name="confirm" error={errors.confirm}>
          <input id="confirm" type="password" maxLength={64} value={form.confirm} onChange={set('confirm')} />
        </Field>
        <fieldset className="roles">
          <legend>I want to</legend>
          <label><input type="radio" name="role" value="attendee" checked={form.role === 'attendee'} onChange={set('role')} /> Book events (attendee)</label>
          <label><input type="radio" name="role" value="organizer" checked={form.role === 'organizer'} onChange={set('role')} /> Host events (organizer)</label>
        </fieldset>
        <button type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Register'}</button>
      </form>
      <p className="muted">Already registered? <Link to="/login">Log in</Link></p>
    </section>
  );
}
