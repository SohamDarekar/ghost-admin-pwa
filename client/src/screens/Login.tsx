import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ghost, GhostError } from '../api/client';
import { useSite } from '../api/hooks';
import { Button, TextField } from '../components/ui';
import { useOnline } from '../lib/hooks';

type Step = 'credentials' | 'code';

function loginError(err: unknown): string {
  if (!(err instanceof GhostError)) return 'Something went wrong. Try again.';
  if (err.status === 0) return "You're offline. Connect to your tailnet and try again.";
  if (err.status === 429) return 'Too many sign-in attempts. Wait a few minutes, then try again.';
  if (err.status === 403 && /origin/i.test(err.message))
    return "Ghost rejected this app's origin. Check GHOST_PUBLIC_URL on the server.";
  if (err.status === 422 || err.status === 401 || err.status === 404) {
    if (/locked|suspended/i.test(err.message)) return 'This account is locked. Reset your password from Ghost, then try again.';
    return err.message || 'That email or password is wrong.';
  }
  return err.message;
}

export function Login() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const online = useOnline();
  const { data: site } = useSite();
  const [step, setStep] = useState<Step>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const done = async () => {
    // Drop everything cached while signed out; RequireAuth reloads the user.
    qc.removeQueries();
    const next = params.get('next') || sessionStorage.getItem('returnTo') || '/analytics';
    sessionStorage.removeItem('returnTo');
    navigate(next.startsWith('/') && !next.startsWith('/login') ? next : '/analytics', { replace: true });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (step === 'credentials') {
        await ghost('/session/', { method: 'POST', body: { username: email.trim(), password }, silent401: true });
        await done();
      } else {
        await ghost('/session/verify/', { method: 'PUT', body: { token: code.trim() }, silent401: true });
        await done();
      }
    } catch (err) {
      if (err instanceof GhostError && err.status === 403 && (err.code === '2FA_NEW_DEVICE_DETECTED' || err.code === '2FA_TOKEN_REQUIRED')) {
        setStep('code');
        setNotice(err.context || 'We sent a 6-digit sign-in code to your email.');
      } else if (step === 'code' && err instanceof GhostError && err.status === 401) {
        setError("That code didn't work. Check the latest email and try again.");
      } else {
        setError(loginError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    try {
      await ghost('/session/verify/', { method: 'POST', silent401: true });
      setNotice('A new code is on its way.');
    } catch (err) {
      setError(loginError(err));
    }
  };

  return (
    <main className="login">
      <div className="login-card">
        <div className="login-brand">
          {site?.icon ? <img src={site.icon} alt="" width={64} height={64} /> : <img src="/icons/ghost.svg" alt="" width={64} height={64} />}
          <h1>{site?.title || 'Ghost Admin'}</h1>
          <p className="muted">{step === 'credentials' ? 'Sign in with your Ghost staff account' : 'Check your email'}</p>
        </div>
        <form onSubmit={submit} noValidate>
          {step === 'credentials' ? (
            <>
              <TextField
                label="Email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="off"
                autoCorrect="off"
                value={email}
                onChange={setEmail}
                required
              />
              <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} required />
            </>
          ) : (
            <>
              {notice && <p className="login-notice" role="status">{notice}</p>}
              <TextField
                label="Verification code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                value={code}
                onChange={(v) => setCode(v.replace(/\D/g, ''))}
                autoFocus
              />
            </>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button
            tone="primary"
            block
            type="submit"
            loading={busy}
            disabled={!online || (step === 'credentials' ? !email || !password : code.length < 6)}
          >
            {step === 'credentials' ? 'Sign in' : 'Verify'}
          </Button>
          {step === 'code' && (
            <div className="login-secondary">
              <Button tone="ghost" type="button" onClick={resend}>
                Resend code
              </Button>
              <Button tone="ghost" type="button" onClick={() => (setStep('credentials'), setCode(''), setError(null))}>
                Use a different account
              </Button>
            </div>
          )}
          {!online && <p className="muted center">You're offline. Sign-in needs a connection.</p>}
        </form>
      </div>
    </main>
  );
}
