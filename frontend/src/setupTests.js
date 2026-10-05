/**
 * Vitest storage polyfill — jsdom's localStorage can be incomplete under
 * some Node/workspace hoists; tests call .clear() in beforeEach.
 */
class MemoryStorage {
  constructor() {
    this.store = Object.create(null);
  }
  getItem(key) {
    const k = String(key);
    return Object.prototype.hasOwnProperty.call(this.store, k) ? this.store[k] : null;
  }
  setItem(key, value) {
    this.store[String(key)] = String(value);
  }
  removeItem(key) {
    delete this.store[String(key)];
  }
  clear() {
    this.store = Object.create(null);
  }
  key(index) {
    return Object.keys(this.store)[index] ?? null;
  }
  get length() {
    return Object.keys(this.store).length;
  }
}

const local = new MemoryStorage();
const session = new MemoryStorage();

Object.defineProperty(globalThis, 'localStorage', {
  value: local,
  configurable: true,
  writable: true,
});
Object.defineProperty(globalThis, 'sessionStorage', {
  value: session,
  configurable: true,
  writable: true,
});
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'localStorage', { value: local, configurable: true });
  Object.defineProperty(window, 'sessionStorage', { value: session, configurable: true });
}
