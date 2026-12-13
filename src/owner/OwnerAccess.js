import React, { useCallback, useEffect, useRef, useState } from 'react';
import { authErrorCategory } from '../lib/authErrorCategory';
import { supabase } from '../lib/supabaseClient';

const RESEND_SECONDS = 60;
const requestErrors = {
  send: 'We couldn’t send a code. Check the address and try again.',
  email: 'We couldn’t verify that code. Check your latest email and try again.',
  factors: 'We couldn’t check your authenticator. Try again.',
  enroll: 'We couldn’t set up your authenticator. Try again.',
  totp: 'We couldn’t verify that code. Try the next code from your app.',
};

function safeError(cause, action) {
  switch (authErrorCategory(cause)) {
    case 'rate-limited': return 'Too many requests. Wait a few minutes and try again.';
    case 'network': return 'Check your internet connection and try again.';
    case 'invalid-code': return 'That code is invalid or expired. Try a new code.';
    default: return requestErrors[action];
  }
}

function useAuthRequest() {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const active = useRef(null);
  useEffect(() => () => { active.current = null; }, []);

  const run = useCallback(async (action, request, onSuccess, onFailure) => {
    if (active.current) return;
    // A new stage or account invalidates pending work, including setup after a factor check.
    const current = () => active.current === current;
    active.current = current;
    setBusy(action);
    setError('');
    try {
      const data = await request(current);
      if (current()) onSuccess(data);
    } catch (cause) {
      if (current()) {
        setError(safeError(cause, action));
        onFailure?.(cause);
      }
    } finally {
      if (current()) {
        active.current = null;
        setBusy('');
      }
    }
  }, []);
  return { run, busy, error, setError };
}

function Alert({ message }) {
  return message ? <p id="owner-access-error" role="alert" className="occ-alert">{message}</p> : null;
}

function CodeForm({ action, factorId, email, onVerified }) {
  const { busy, error, setError, run } = action;
  const [code, setCode] = useState('');
  const input = useRef(null);
  const valid = factorId ? /^\d{6}$/.test(code) : /^\d{6,8}$/.test(code);
  const malformed = /\D/.test(code) || code.length > (factorId ? 6 : 8);
  const hint = factorId ? 'Enter six digits.' : 'Enter the 6–8 digits from your email.';
  const message = malformed ? hint : error;

  function verify(event) {
    event.preventDefault();
    if (!valid || busy) return;
    run(factorId ? 'totp' : 'email', async () => {
      const result = factorId
        ? await supabase.auth.mfa.challengeAndVerify({ factorId, code })
        : await supabase.auth.verifyOtp({ email, type: 'email', token: code });
      if (result.error) throw result.error;
      if (!(factorId ? result.data : result.data?.session)?.access_token) throw new Error();
    }, onVerified, () => {
      setCode('');
      input.current?.focus();
    });
  }

  return <form className="occ-otp" onSubmit={verify} noValidate aria-busy={!!busy}>
    <label>{factorId ? 'Authenticator code' : 'Email code'}
      <input ref={input} type="text" inputMode="numeric" autoComplete="one-time-code" required autoFocus
        value={code} readOnly={!!busy} placeholder={factorId ? '6-digit code' : 'Enter your code'}
        aria-invalid={!!message} aria-describedby={message ? 'owner-access-error' : 'owner-access-hint'}
        onChange={event => { setCode(event.target.value.replace(/[\s-]/g, '')); setError(''); }} />
    </label>
    <Alert message={message} />
    <button type="submit" className="occ-primary" disabled={!!busy || !valid}>
      {busy === 'email' || busy === 'totp' ? 'Verifying…' : 'Verify code'}
    </button>
  </form>;
}

function EmailStep() {
  const action = useAuthRequest();
  const { run, busy, error, setError } = action;
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [verified, setVerified] = useState(false);
  const [cooldown, setCooldown] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const input = useRef(null);
  const address = sentTo || email.trim();
  const wait = cooldown?.address === address.toLowerCase() ? seconds : 0;

  useEffect(() => {
    if (!cooldown) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((cooldown.until - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  function startCooldown() {
    setSeconds(RESEND_SECONDS);
    setCooldown({ address: address.toLowerCase(), until: Date.now() + RESEND_SECONDS * 1000 });
  }

  function send(event) {
    event.preventDefault();
    if (busy || wait) return;
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Enter a valid email address.');
      input.current?.focus();
      return;
    }
    run('send', async () => {
      const { error } = await supabase.auth.signInWithOtp({ email: address, options: { shouldCreateUser: false } });
      if (error) throw error;
    }, () => {
      setSentTo(address);
      startCooldown();
    }, cause => {
      if (authErrorCategory(cause) === 'rate-limited') startCooldown();
      input.current?.focus();
    });
  }

  if (verified) return <AccessStatus stage="checking" />;
  if (sentTo) return <>
    <h1>Check your email</h1>
    <p id="owner-access-hint">Enter the latest code sent to <strong dir="ltr">{sentTo}</strong>.</p>
    <CodeForm key={cooldown.until} action={action} email={sentTo} onVerified={() => setVerified(true)} />
    <div className="occ-access-links">
      <button type="button" className="occ-text-button" disabled={!!busy || !!wait} onClick={send}>
        {busy === 'send' ? 'Sending…' : wait ? `Resend in ${wait}s` : 'Resend code'}
      </button>
      <button type="button" className="occ-text-button" disabled={!!busy} onClick={() => { setSentTo(''); setError(''); }}>Change email</button>
    </div>
  </>;

  return <>
    <h1>Owner sign in</h1>
    <p id="owner-access-hint">Use your owner email to get a one-time code. You’ll also need your authenticator app.</p>
    <form onSubmit={send} noValidate aria-busy={!!busy}>
      <label>Email address
        <input ref={input} type="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
          required maxLength={254} placeholder="you@example.com" autoFocus={!!cooldown}
          value={email} readOnly={!!busy} aria-invalid={!!error}
          aria-describedby={error ? 'owner-access-error' : 'owner-access-hint'}
          onChange={event => { setEmail(event.target.value); setError(''); }} />
      </label>
      <Alert message={error} />
      <button type="submit" className="occ-primary" disabled={!!busy || !!wait}>
        {busy ? 'Sending…' : wait ? `Send again in ${wait}s` : 'Send email code'}
      </button>
    </form>
  </>;
}

async function findAuthenticator() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  if (!Array.isArray(data?.totp)) throw new Error();
  const verified = data.totp.find(factor => factor.status === 'verified');
  if (!verified) return null;
  if (typeof verified.id !== 'string' || !verified.id) throw new Error();
  return { id: verified.id };
}

async function setUpAuthenticator(current) {
  const existing = await findAuthenticator();
  if (existing || !current()) return existing;
  // Let Supabase name the factor so a previous unfinished setup cannot reserve a fixed name.
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
  if (error) throw error;
  const { qr_code: qr, secret } = data?.totp || {};
  if (typeof data?.id !== 'string' || !data.id || typeof qr !== 'string' || !qr.startsWith('data:image/svg+xml;utf-8,')) {
    throw new Error();
  }
  return { id: data.id, qr, secret: typeof secret === 'string' ? secret : '' };
}

function SetupKey({ secret }) {
  const [show, setShow] = useState(false);
  return <details className="occ-setup-key" onToggle={event => setShow(event.currentTarget.open)}>
    <summary>Enter a setup key instead</summary>
    {show && <code>{secret}</code>}
  </details>;
}

function AuthenticatorStep({ onSignOut }) {
  const action = useAuthRequest();
  const { busy, error, run } = action;
  const [factor, setFactor] = useState(undefined);
  const [verified, setVerified] = useState(false);
  const check = useCallback(() => run('factors', findAuthenticator, setFactor), [run]);
  useEffect(() => { check(); }, [check]);

  if (verified) return <AccessStatus stage="checking" />;
  return <>
    <h1>{factor === null || factor?.qr ? 'Set up your authenticator' : 'Verify your identity'}</h1>
    {factor === undefined ? <>
      {error ? <>
        <Alert message={error} />
        <button type="button" className="occ-primary" onClick={check}>Try again</button>
      </> : <p role="status">Checking your authenticator…</p>}
    </> : factor === null ? <>
      <p>Connect an authenticator app to generate a new code each time you sign in.</p>
      <Alert message={error} />
      <button type="button" className="occ-primary" disabled={!!busy} onClick={() => run('enroll', setUpAuthenticator, setFactor)}>
        {busy ? 'Setting up…' : 'Set up authenticator'}
      </button>
    </> : <>
      <p id="owner-access-hint">{factor.qr
        ? 'Scan this QR code in your authenticator app, then enter the six-digit code.'
        : 'Enter the six-digit code from your authenticator app.'}</p>
      {factor.qr && <img className="occ-qr" alt="Authenticator setup QR code" src={factor.qr} />}
      {factor.secret && <SetupKey secret={factor.secret} />}
      <CodeForm action={action} factorId={factor.id} onVerified={() => { setFactor(null); setVerified(true); }} />
    </>}
    <button type="button" className="occ-text-button" disabled={busy === 'totp' || busy === 'enroll'} onClick={onSignOut}>Sign out</button>
  </>;
}

const statuses = {
  checking: ['Checking access', 'Verifying your session and owner permissions…'],
  denied: ['Owner access required', 'This account doesn’t have owner access. Sign out to use a different account.'],
  expired: ['Session expired', 'Sign in again to continue to the owner console.'],
  unavailable: ['Access check unavailable', 'We couldn’t confirm your access. Check your connection and try again.'],
  unconfigured: ['Sign-in unavailable', 'Owner sign-in isn’t configured for this site.'],
};

function AccessStatus({ stage, onRetry, onSignOut }) {
  const [title, description] = statuses[stage];
  return <>
    <h1>{title}</h1>
    <p role={stage === 'checking' ? 'status' : 'alert'}>{description}</p>
    {stage === 'unavailable' && <>
      <button type="button" className="occ-primary" onClick={onRetry}>Try again</button>
      {onSignOut && <button type="button" className="occ-text-button" onClick={onSignOut}>Sign out</button>}
    </>}
    {(stage === 'expired' || stage === 'denied') && <button type="button" className="occ-primary" onClick={onSignOut}>
      {stage === 'expired' ? 'Sign in again' : 'Sign out'}
    </button>}
  </>;
}

/** Only the console's auth subscription and server access check can open the workspace. */
export default function OwnerAccess({ stage, onRetry, onSignOut }) {
  if (stage === 'email') return <EmailStep />;
  if (stage === 'mfa') return <AuthenticatorStep onSignOut={onSignOut} />;
  return <AccessStatus stage={stage} onRetry={onRetry} onSignOut={onSignOut} />;
}
