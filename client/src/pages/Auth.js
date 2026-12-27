import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Wordmark } from '../components/AppShell';
import Icon from '../components/Icon';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { afterAuth } from '../lib/draft';
import { forgetInvite, invitedBy } from '../lib/site';

function AuthLayout({ children }) {
  return (
    <div className="auth-wrap">
      <div className="blob" style={{ width: 420, height: 420, background: '#fb7185', top: -160, right: -100, opacity: 0.35 }} />
      <div className="blob" style={{ width: 380, height: 380, background: '#6366f1', bottom: -140, left: -120, opacity: 0.25 }} />
      <motion.div className="card auth-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <Link to="/"><Wordmark /></Link>
        {children}
      </motion.div>
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    const next = afterAuth(location.state?.from); // read first: the composer picks the draft up as soon as we're in
    try {
      const u = await login(identifier, password);
      navigate(u.onboarded ? next : '/welcome', { replace: true });
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <AuthLayout>
      <h1>Welcome back</h1>
      <p className="muted mt-4">Good to see you again.</p>
      <form className="stack gap-12 mt-24" onSubmit={submit}>
        {err && <div className="form-error" role="alert"><Icon name="alert" size={18} />{err}</div>}
        <div className="field"><label htmlFor="id">Email or username</label><input id="id" className="input" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required /></div>
        <div className="field">
          <div className="row between"><label htmlFor="pw">Password</label><Link to="/forgot-password" className="tiny bold muted">Forgot?</Link></div>
          <div style={{ position: 'relative' }}>
            <input id="pw" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required style={{ paddingRight: 44 }} />
            <button type="button" className="icon-btn sm" style={{ position: 'absolute', right: 4, top: 4 }} onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}><Icon name={show ? 'eyeOff' : 'eye'} size={18} /></button>
          </div>
        </div>
        <button className="btn btn-primary btn-lg btn-block mt-8" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="small muted mt-24" style={{ textAlign: 'center' }}>New to TIMU? <Link to="/signup" className="bold" style={{ color: 'var(--ink)' }}>Create an account</Link></p>
    </AuthLayout>
  );
}

export function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ email: '', password: '', username: '', displayName: '', birthDate: '', acceptTerms: false });
  const [err, setErr] = useState('');
  const [field, setField] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setField('');
    setBusy(true);
    try {
      await signup({ ...f, username: f.username.trim().toLowerCase(), ...(inviter ? { invitedBy: inviter } : {}) });
      forgetInvite();
      navigate('/welcome', { replace: true });
    } catch (e2) { setErr(e2.message); setField(e2.body?.field || ''); } finally { setBusy(false); }
  };
  const inviter = invitedBy();
  const maxDate = new Date(Date.now() - 13 * 365.25 * 864e5).toISOString().slice(0, 10);
  return (
    <AuthLayout>
      <h1>Join TIMU</h1>
      <p className="muted mt-4">{inviter ? <>👋 <b>@{inviter}</b> invited you.</> : 'Your life. Your stories. Your people.'}</p>
      <form className="stack gap-12 mt-24" onSubmit={submit} noValidate>
        {err && <div className="form-error" role="alert"><Icon name="alert" size={18} />{err}</div>}
        <div className="grid-2">
          <div className="field"><label htmlFor="dn">Display name</label><input id="dn" className="input" value={f.displayName} onChange={set('displayName')} maxLength={40} required /></div>
          <div className="field"><label htmlFor="un">Username</label><input id="un" className="input" value={f.username} onChange={set('username')} maxLength={20} autoCapitalize="none" placeholder="e.g. sky.writes" aria-invalid={field === 'username'} required /></div>
        </div>
        <div className="field"><label htmlFor="em">Email</label><input id="em" className="input" type="email" autoComplete="email" value={f.email} onChange={set('email')} required /></div>
        <div className="field"><label htmlFor="pw2">Password</label><input id="pw2" className="input" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} minLength={8} required /><span className="hint">8+ characters with at least one letter and one number.</span></div>
        <div className="field">
          <label htmlFor="bd">Date of birth</label>
          <input id="bd" className="input" type="date" max={maxDate} value={f.birthDate} onChange={set('birthDate')} aria-invalid={field === 'birthDate'} required />
          <span className="hint">TIMU is for ages 13–22. We use this to keep age-appropriate safety settings on — it’s never shown on your profile.</span>
        </div>
        <label className="checkbox"><input type="checkbox" checked={f.acceptTerms} onChange={set('acceptTerms')} /><span>I agree to the <Link to="/guidelines" target="_blank" className="bold">Community Guidelines</Link>, <Link to="/terms" target="_blank" className="bold">Terms</Link> and <Link to="/privacy" target="_blank" className="bold">Privacy Policy</Link>.</span></label>
        <button className="btn btn-primary btn-lg btn-block mt-8" disabled={busy || !f.acceptTerms}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="small muted mt-24" style={{ textAlign: 'center' }}>Already have an account? <Link to="/login" className="bold" style={{ color: 'var(--ink)' }}>Log in</Link></p>
    </AuthLayout>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try { await api.post('/auth/forgot', { email }); setSent(true); } catch (e2) { setErr(e2.message); }
  };
  return (
    <AuthLayout>
      <h1>Reset password</h1>
      {sent ? <div className="form-ok mt-16">If that email has an account, we’ve sent a reset link. Check your inbox (and spam).</div> : (
        <form className="stack gap-12 mt-16" onSubmit={submit}>
          {err && <div className="form-error">{err}</div>}
          <p className="muted small">Enter the email you signed up with and we’ll send you a link.</p>
          <div className="field"><label htmlFor="fe">Email</label><input id="fe" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <button className="btn btn-primary btn-block btn-lg">Send reset link</button>
        </form>
      )}
      <p className="small mt-24" style={{ textAlign: 'center' }}><Link to="/login" className="bold">Back to log in</Link></p>
    </AuthLayout>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try { await api.post('/auth/reset', { token: params.get('token'), password }); navigate('/login', { replace: true }); } catch (e2) { setErr(e2.message); }
  };
  return (
    <AuthLayout>
      <h1>Choose a new password</h1>
      <form className="stack gap-12 mt-16" onSubmit={submit}>
        {err && <div className="form-error">{err}</div>}
        <div className="field"><label htmlFor="np">New password</label><input id="np" type="password" className="input" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} /></div>
        <button className="btn btn-primary btn-block btn-lg">Update password</button>
      </form>
    </AuthLayout>
  );
}
