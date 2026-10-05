import {
  loadSession,
  clearSession,
  startGuestSession,
  isGuestSession,
} from './session';

const SESSION_KEY = 'dn_session';
const GUEST_ID_KEY = 'dn_guest_id';
const WATCHLIST_KEY = 'qnv_watchlist';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('guest session', () => {
  it('creates a stable anonymous id for the tab', () => {
    const a = startGuestSession();
    expect(a.isGuest).toBe(true);
    expect(a.name).toBe('Invitado');
    expect(a.email).toMatch(/^guest_/);
    expect(isGuestSession(a)).toBe(true);
    expect(loadSession()?.email).toBe(a.email);

    const b = startGuestSession();
    expect(b.email).toBe(a.email);
    expect(sessionStorage.getItem(GUEST_ID_KEY)).toBe(a.email);
  });

  it('keeps guest in sessionStorage only (reload-safe, not multi-tab)', () => {
    startGuestSession();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(sessionStorage.getItem(SESSION_KEY)).toBeTruthy();
    expect(JSON.parse(sessionStorage.getItem(SESSION_KEY)).isGuest).toBe(true);
  });

  it('does not wipe the local watchlist on guest start or logout', () => {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify([{ symbol: 'BTCUSD' }]));
    startGuestSession();
    expect(JSON.parse(localStorage.getItem(WATCHLIST_KEY))[0].symbol).toBe('BTCUSD');
    clearSession();
    expect(loadSession()).toBeNull();
    expect(JSON.parse(localStorage.getItem(WATCHLIST_KEY))[0].symbol).toBe('BTCUSD');
  });

  it('clearSession drops guest id so the next guest is a new desk', () => {
    const first = startGuestSession();
    clearSession();
    expect(sessionStorage.getItem(GUEST_ID_KEY)).toBeNull();
    const second = startGuestSession();
    expect(second.email).not.toBe(first.email);
  });

  it('loadSession ignores records without email (no fake auth)', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ name: 'x', isGuest: true }));
    expect(loadSession()).toBeNull();
  });
});
