import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import OpenbbNewsStrip from './OpenbbNewsStrip';

let container;
let root;

afterEach(() => {
  if (root) act(() => root.unmount());
  if (container) container.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
});

test('renders only http and https news links', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const headlines = [
    { outlet: 'a', title: 'Secure headline', url: 'https://example.test/a' },
    { outlet: 'b', title: 'Script headline', url: 'javascript:alert(1)' },
    { outlet: 'c', title: 'Data headline', url: 'data:text/html,hello' },
    { outlet: 'd', title: 'Missing headline', url: null },
  ];
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve({ headlines }),
  })));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<OpenbbNewsStrip />);
  });

  const links = container.querySelectorAll('a');
  expect(links).toHaveLength(1);
  expect(links[0].getAttribute('href')).toBe('https://example.test/a');
  expect(links[0].getAttribute('target')).toBe('_blank');
  expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
  for (const title of ['Script headline', 'Data headline', 'Missing headline']) {
    const plain = Array.from(container.querySelectorAll('span')).find((el) => el.textContent === title);
    expect(plain).toBeTruthy();
    expect(plain.closest('a')).toBeNull();
  }
});

test('allows http news links', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve({
      headlines: [{ outlet: 'a', title: 'HTTP headline', url: 'http://example.test/a' }],
    }),
  })));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<OpenbbNewsStrip />);
  });
  expect(container.querySelector('a').getAttribute('href')).toBe('http://example.test/a');
});
