import React, { useEffect, useState } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { Eye, EyeOff, LogIn, Loader2, ShieldCheck, UserPlus, User } from 'lucide-react';
import BrandLogo, { BrandIcon } from '../Brand/BrandLogo';
import EmblemTheater from '../Brand/EmblemTheater';
import { authenticate, registerAndSignIn, startGuestSession } from '../../utils/session';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
`;

const shake = keyframes`
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-5px); }
  75% { transform: translateX(4px); }
`;

const bootPulse = keyframes`
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.05); opacity: 0.82; }
`;

const Screen = styled.div`
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(360px, 440px);
  background: var(--background);
  animation: ${fadeIn} 320ms ease both;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const Visual = styled.div`
  position: relative;
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--background);
  animation: ${fadeIn} 480ms ease both;

  @media (max-width: 900px) {
    display: none;
  }
`;

const Rail = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
  background: var(--surface);
  border-left: 1px solid var(--border);

  @media (max-width: 900px) {
    border-left: none;
  }
`;

const RailInner = styled.form`
  width: 100%;
  max-width: 360px;
  margin: auto;
  padding: 48px 36px 32px;
  animation: ${fadeUp} 420ms ease 60ms both;

  ${({ $error }) =>
    $error
      ? css`
          animation: ${shake} 340ms ease;
        `
      : ''}

  @media (max-width: 480px) {
    padding: 32px 20px 24px;
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Home = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
  margin-bottom: 28px;
  transition: color 160ms ease;
  &:hover { color: var(--text); }
`;

const Title = styled.h1`
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.6px;
  line-height: 1.15;
  margin: 16px 0 6px;
`;

const Sub = styled.p`
  font-size: 13px;
  line-height: 1.45;
  color: var(--text-secondary);
  margin: 0 0 28px;
`;

const Field = styled.div`
  margin-bottom: 16px;

  label {
    display: block;
    font-size: 11px;
    font-weight: 600;
    color: var(--text-secondary);
    margin-bottom: 7px;
  }

  .control {
    position: relative;
    display: flex;
    align-items: center;
  }

  input {
    width: 100%;
    height: 44px;
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: 4px;
    color: var(--text);
    font-size: 14px;
    padding: 0 40px 0 12px;
    outline: none;
    transition: border-color 160ms ease, box-shadow 160ms ease;

    &::placeholder { color: var(--text-muted); opacity: 0.55; }

    &:hover { border-color: color-mix(in srgb, var(--text-muted) 50%, var(--border)); }

    &:focus-visible {
      border-color: var(--primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 22%, transparent);
    }

    &[aria-invalid='true'] {
      border-color: var(--sell);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--sell) 18%, transparent);
    }
  }

  .hint {
    margin-top: 5px;
    font-size: 11px;
    color: var(--sell);
    font-weight: 600;
  }

  .peek {
    position: absolute;
    right: 8px;
    background: none;
    border: none;
    color: var(--text-muted);
    cursor: pointer;
    display: flex;
    padding: 6px;
    transition: color 160ms ease;
    svg { width: 16px; height: 16px; }
    &:hover { color: var(--text); }
  }
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 4px 0 20px;
  font-size: 12px;
  color: var(--text-secondary);

  label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    input {
      accent-color: var(--primary);
      width: 14px;
      height: 14px;
    }
  }

  button.link {
    background: none;
    border: none;
    color: var(--primary);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    padding: 0;
    transition: opacity 160ms ease;
    &:hover { opacity: 0.85; text-decoration: underline; }
  }
`;

const Banner = styled.div`
  margin-bottom: 16px;
  padding: 10px 12px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  border: 1px solid
    ${({ $ok }) =>
      $ok ? 'color-mix(in srgb, var(--buy) 50%, transparent)' : 'color-mix(in srgb, var(--sell) 50%, transparent)'};
  background: ${({ $ok }) =>
    $ok ? 'color-mix(in srgb, var(--buy) 10%, transparent)' : 'color-mix(in srgb, var(--sell) 10%, transparent)'};
  color: ${({ $ok }) => ($ok ? 'var(--buy)' : 'var(--sell)')};
`;

const Submit = styled.button`
  width: 100%;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: none;
  border-radius: 4px;
  background: var(--primary);
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: background 160ms ease, transform 160ms ease;
  svg { width: 16px; height: 16px; }
  .spin { animation: spin 800ms linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  &:hover:not(:disabled) { background: var(--primary-light, #5B8CFF); }
  &:active:not(:disabled) { transform: translateY(1px); }
  &:disabled { opacity: 0.72; cursor: wait; }
  &:focus-visible {
    outline: 2px solid var(--primary-light, #5B8CFF);
    outline-offset: 2px;
  }
`;

const Or = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 16px 0;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--border);
  }
`;

const Guest = styled.button`
  width: 100%;
  min-height: 52px;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: transparent;
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 160ms ease, background 160ms ease, color 160ms ease;

  .hint {
    font-size: 11px;
    font-weight: 500;
    color: var(--text-muted);
  }

  &:hover:not(:disabled) {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 8%, transparent);
  }
  &:disabled { opacity: 0.72; cursor: wait; }
`;

const Switch = styled.div`
  margin-top: 20px;
  text-align: center;
  font-size: 13px;
  color: var(--text-secondary);
  button {
    background: none;
    border: none;
    color: var(--primary);
    font-weight: 700;
    font-size: 13px;
    cursor: pointer;
    padding: 0 2px;
    &:hover { text-decoration: underline; }
  }
`;

const Micro = styled.div`
  margin-top: 28px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.3px;
  color: var(--text-muted);

  span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  svg { width: 11px; height: 11px; color: var(--buy); }
`;

const Legal = styled.p`
  margin: 12px 0 0;
  font-size: 10px;
  line-height: 1.45;
  color: var(--text-muted);
  a {
    color: var(--text-secondary);
    text-decoration: none;
    &:hover { color: var(--text); }
  }
`;

const Boot = styled.div`
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  backdrop-filter: blur(6px);
  .mark { animation: ${bootPulse} 1.1s ease-in-out infinite; }
  .lines {
    display: flex;
    flex-direction: column;
    gap: 7px;
    font-family: var(--font-family-mono);
    font-size: 11px;
    color: var(--text-secondary);
    min-height: 48px;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 8px;
    animation: ${fadeUp} 240ms ease both;
    &::before {
      content: '';
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--buy);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .mark { animation: none; }
  }
`;

const MobileBrand = styled.div`
  display: none;
  @media (max-width: 900px) {
    display: block;
    padding: 20px 20px 0;
  }
`;

const BOOT = {
  login: [
    'Session verified · paper desk',
    'Connecting market feed…',
    'Neural Tree online.',
  ],
  guest: [
    'Guest desk · no account',
    'Connecting live markets…',
    'Explore mode ready.',
  ],
};

export default function LoginGate({ onSuccess, initialMode = 'login', onBack }) {
  const [mode, setMode] = useState(initialMode === 'register' ? 'register' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [phase, setPhase] = useState('idle');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [passErr, setPassErr] = useState('');
  const [bootStep, setBootStep] = useState(0);
  const [bootKind, setBootKind] = useState('login');

  useEffect(() => {
    if (initialMode === 'register') setMode('register');
    else if (initialMode === 'login') setMode('login');
  }, [initialMode]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        const el = document.activeElement;
        if (el && typeof el.blur === 'function') el.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const lines = BOOT[bootKind] || BOOT.login;
  const busy = phase !== 'idle';
  const isRegister = mode === 'register';

  useEffect(() => {
    if (phase !== 'booting') return undefined;
    if (bootStep >= lines.length) {
      const t = setTimeout(() => onSuccess?.(), 280);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setBootStep((s) => s + 1), 300);
    return () => clearTimeout(t);
  }, [phase, bootStep, onSuccess, lines.length]);

  const switchMode = (next) => {
    if (busy) return;
    setMode(next);
    setError('');
    setInfo('');
    setEmailErr('');
    setPassErr('');
    setPassword('');
    setConfirm('');
    setShowPass(false);
  };

  const validateEmail = (value) => {
    const v = String(value || '').trim();
    if (!v) return 'Email is required';
    if (!EMAIL_RE.test(v)) return 'Enter a valid email';
    return '';
  };

  const validatePass = (value) => {
    if (!value) return 'Password is required';
    if (value.length < 6) return 'Minimum 6 characters';
    return '';
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const eErr = validateEmail(email);
    const pErr = validatePass(password);
    setEmailErr(eErr);
    setPassErr(pErr);
    if (eErr || pErr) {
      setError('');
      return;
    }
    setError('');
    setInfo('');
    setPhase('submitting');
    try {
      if (isRegister) {
        await registerAndSignIn({ name, email, password, confirm, remember });
      } else {
        await authenticate({ email, password, remember });
      }
      setBootKind('login');
      setPhase('booting');
      setBootStep(1);
    } catch (err) {
      setError(err.message || (isRegister ? 'Could not create account' : 'Sign in failed'));
      setPhase('idle');
    }
  };

  const continueGuest = () => {
    if (busy) return;
    setError('');
    setInfo('');
    setPhase('submitting');
    try {
      startGuestSession();
      setBootKind('guest');
      setPhase('booting');
      setBootStep(1);
    } catch (err) {
      setError(err.message || 'Could not open guest desk');
      setPhase('idle');
    }
  };

  const forgot = () => {
    setError('');
    setInfo(
      'Local accounts have no email recovery. Create a new account or continue as guest. TODO(auth): recovery endpoint.'
    );
  };

  return (
    <Screen>
      <Visual>
        <EmblemTheater />
      </Visual>

      <Rail>
        <MobileBrand>
          <BrandLogo size={32} tagline={false} />
        </MobileBrand>
        <RailInner
          onSubmit={submit}
          $error={Boolean(error)}
          noValidate
          aria-label={isRegister ? 'Create QuantumNeuronalView account' : 'Sign in to QuantumNeuronalView'}
        >
          {onBack && (
            <Home type="button" onClick={onBack}>
              ← Home
            </Home>
          )}
          <BrandLogo size={36} tagline={false} animated />
          <Title>{isRegister ? 'Create your desk' : 'Sign in to your desk'}</Title>
          <Sub>
            {isRegister
              ? 'Local account on this browser. You start in Market, on paper.'
              : 'Access live markets, neural intelligence, and order flow tools.'}
          </Sub>

          {error && <Banner role="alert">{error}</Banner>}
          {info && !error && (
            <Banner $ok role="status">
              {info}
            </Banner>
          )}

          {isRegister && (
            <Field>
              <label htmlFor="qnv-name">Display name</label>
              <div className="control">
                <input
                  id="qnv-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  disabled={busy}
                />
              </div>
            </Field>
          )}

          <Field>
            <label htmlFor="qnv-email">Email</label>
            <div className="control">
                <input
                id="qnv-email"
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailErr) setEmailErr(validateEmail(e.target.value));
                }}
                onBlur={() => setEmailErr(validateEmail(email))}
                aria-invalid={Boolean(emailErr)}
                aria-describedby={emailErr ? 'qnv-email-err' : undefined}
                disabled={busy}
              />
            </div>
            {emailErr && (
              <div className="hint" id="qnv-email-err">
                {emailErr}
              </div>
            )}
          </Field>

          <Field>
            <label htmlFor="qnv-pass">Password</label>
            <div className="control">
              <input
                id="qnv-pass"
                type={showPass ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passErr) setPassErr(validatePass(e.target.value));
                }}
                onBlur={() => setPassErr(validatePass(password))}
                aria-invalid={Boolean(passErr)}
                aria-describedby={passErr ? 'qnv-pass-err' : undefined}
                disabled={busy}
              />
              <button
                type="button"
                className="peek"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {passErr && (
              <div className="hint" id="qnv-pass-err">
                {passErr}
              </div>
            )}
          </Field>

          {isRegister && (
            <Field>
              <label htmlFor="qnv-confirm">Confirm password</label>
              <div className="control">
                <input
                  id="qnv-confirm"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  disabled={busy}
                />
              </div>
            </Field>
          )}

          <Row>
            <label>
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                disabled={busy}
              />
              Remember this device
            </label>
            {!isRegister && (
              <button type="button" className="link" onClick={forgot}>
                Forgot password?
              </button>
            )}
          </Row>

          <Submit type="submit" disabled={busy}>
            {phase === 'submitting' && bootKind !== 'guest' ? (
              <>
                <Loader2 className="spin" />
                {isRegister ? 'Creating desk…' : 'Signing in…'}
              </>
            ) : isRegister ? (
              <>
                <UserPlus />
                Create account
              </>
            ) : (
              <>
                <LogIn />
                Sign In
              </>
            )}
          </Submit>

          <Or>or</Or>

          <Guest type="button" onClick={continueGuest} disabled={busy} aria-label="Continue as Guest">
            {phase === 'submitting' && bootKind === 'guest' ? (
              'Opening desk…'
            ) : (
              <>
                <span>
                  <User size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                  Continue as Guest
                </span>
                <span className="hint">Explore the terminal without an account</span>
              </>
            )}
          </Guest>

          <Switch>
            {isRegister ? (
              <>
                Already have a desk?{' '}
                <button type="button" onClick={() => switchMode('login')}>
                  Sign in
                </button>
              </>
            ) : (
              <>
                New to QuantumNeuronalView?{' '}
                <button type="button" onClick={() => switchMode('register')}>
                  Create account
                </button>
              </>
            )}
          </Switch>

          <Micro>
            <span>
              <ShieldCheck /> Encrypted session
            </span>
            <span>LIVE / DELAYED labelled</span>
            <span>PAPER · local</span>
          </Micro>
          <Legal>
            Paper trading only. Not investment advice.{' '}
            <a href="#risk" onClick={(e) => e.preventDefault()}>
              Risk disclosure
            </a>
            .
          </Legal>

          {phase === 'booting' && (
            <Boot>
              <span className="mark">
                <BrandIcon size={48} animated />
              </span>
              <div className="lines">
                {lines.slice(0, bootStep).map((l) => (
                  <span key={l} className="line">
                    {l}
                  </span>
                ))}
              </div>
            </Boot>
          )}
        </RailInner>
      </Rail>
    </Screen>
  );
}
