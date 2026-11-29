import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { checkLogin } from '../validation.js';
import Field from '../components/Field.jsx';
import Alert from '../components/Alert.jsx';

export default function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [params] = useSearchParams();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setServerError('');
    const found = checkLogin(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      signIn(await api('/auth/login', { method: 'POST', body: { email: form.email.trim(), password: form.password } }));
      const next = params.get('next');
      navigate(next && next.startsWith('/') ? next : '/', { replace: true });
    } catch (err) {
      setServerError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card narrow">
      <h1>Log in</h1>
      {params.get('expired') && <Alert kind="info">Your session has expired. Please log in again.</Alert>}
      <Alert>{serverError}</Alert>
      <form onSubmit={submit} noValidate>
        <Field label="Email" name="email" error={errors.email}>
          <input id="email" type="email" autoComplete="username" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Password" name="password" error={errors.password}>
          <input id="password" type="password" autoComplete="current-password" value={form.password} onChange={set('password')} />
        </Field>
        <button type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="muted">New here? <Link to="/register">Create an account</Link></p>
    </section>
  );
}
