/**
 * Local account store + session for QuantumNeuronalView.
 * Accounts live in localStorage (browser). Passwords are SHA-256 hashed
 * with a per-user salt — never stored in plain text.
 *
 * TODO(integración real): reemplazar registerAccount / authenticate por
 * POST /api/auth/register y POST /api/auth/login en el backend.
 */

const SESSION_KEY = 'dn_session';
const ACCOUNTS_KEY = 'dn_accounts';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function loadAccounts() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function bytesToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(digest);
}

function findAccount(email) {
  const clean = String(email || '').trim().toLowerCase();
  return loadAccounts().find((a) => a.email === clean) || null;
}

export function accountCount() {
  return loadAccounts().length;
}

export function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    const s = raw ? JSON.parse(raw) : null;
    return s?.email ? s : null;
  } catch {
    return null;
  }
}

function writeSession(account, remember, extra = {}) {
  const session = {
    email: account.email,
    name: account.name,
    loggedInAt: Date.now(),
    mode: 'paper',
    isGuest: false,
    ...extra,
  };
  const store = remember ? localStorage : sessionStorage;
  (remember ? sessionStorage : localStorage).removeItem(SESSION_KEY);
  store.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function isGuestSession(session) {
  return Boolean(session?.isGuest);
}

function newGuestId() {
  const rnd =
    (typeof crypto !== 'undefined' && crypto.randomUUID && crypto.randomUUID()) ||
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `guest_${rnd}`;
}

/**
 * One-click anonymous desk. Session-scoped (tab). Watchlist stays in localStorage
 * so upgrading to an account does not wipe the tape the guest already built.
 */
export function startGuestSession() {
  const GUEST_ID_KEY = 'dn_guest_id';
  let id = sessionStorage.getItem(GUEST_ID_KEY);
  if (!id) {
    id = newGuestId();
    sessionStorage.setItem(GUEST_ID_KEY, id);
  }
  localStorage.removeItem(SESSION_KEY);
  const session = {
    email: id,
    name: 'Invitado',
    loggedInAt: Date.now(),
    mode: 'paper',
    isGuest: true,
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem('dn_guest_id');
}

/**
 * Create a local account. Rejects duplicates and weak passwords.
 */
export async function registerAccount({ name, email, password, confirm }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  const pass = String(password || '');
  const conf = String(confirm || '');

  if (cleanName.length < 2) {
    throw new Error('Enter a display name (min. 2 characters)');
  }
  if (!EMAIL_RE.test(cleanEmail)) {
    throw new Error('Enter a valid email address');
  }
  if (pass.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }
  if (pass !== conf) {
    throw new Error('Passwords do not match');
  }
  if (findAccount(cleanEmail)) {
    throw new Error('An account with this email already exists');
  }

  await new Promise((r) => setTimeout(r, 650));

  const salt = randomSalt();
  const passwordHash = await hashPassword(pass, salt);
  const account = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    email: cleanEmail,
    name: cleanName,
    salt,
    passwordHash,
    createdAt: Date.now(),
  };

  const next = [...loadAccounts(), account];
  saveAccounts(next);
  return { email: account.email, name: account.name };
}

/**
 * Sign in against a saved local account.
 */
export async function authenticate({ email, password, remember }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const pass = String(password || '');

  if (!EMAIL_RE.test(cleanEmail)) {
    throw new Error('Enter a valid email address');
  }
  if (pass.length < 6) {
    throw new Error('Password must be at least 6 characters');
  }

  await new Promise((r) => setTimeout(r, 700));

  const account = findAccount(cleanEmail);
  if (!account) {
    throw new Error('No account found — create one first');
  }

  const hash = await hashPassword(pass, account.salt);
  if (hash !== account.passwordHash) {
    throw new Error('Incorrect password');
  }

  return writeSession(account, remember);
}

/**
 * Register then open a session (used by Create account CTA).
 */
export async function registerAndSignIn({ name, email, password, confirm, remember }) {
  const created = await registerAccount({ name, email, password, confirm });
  return writeSession(
    { email: created.email, name: created.name },
    Boolean(remember)
  );
}
