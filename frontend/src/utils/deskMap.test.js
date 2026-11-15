import { FAMILIES, MODULES, NAV_SECTIONS, HOTKEY_MAP, familyOf, moduleOf, familyHome, isInFamily, nextModules } from './deskMap';

describe('deskMap IA', () => {
  it('groups every module into exactly one family', () => {
    const ids = MODULES.map((m) => m.id);
    const nested = NAV_SECTIONS.flatMap((s) => s.items.map((i) => i.id));
    expect(nested.sort()).toEqual([...ids].sort());
    expect(FAMILIES).toHaveLength(5);
  });

  it('keeps stable section ids for hotkeys', () => {
    expect(HOTKEY_MAP.m).toBe('main');
    expect(HOTKEY_MAP.t).toBe('bubbles');
    expect(HOTKEY_MAP.n).toBe('notifications');
    expect(MODULES.some((m) => m.id === 'notifications')).toBe(false);
    expect(HOTKEY_MAP.h).toBe('heatmaps');
    expect(HOTKEY_MAP.v).toBe('stream');
    expect(HOTKEY_MAP.d).toBe('data');
    expect(HOTKEY_MAP.g).toBe('screener');
    expect(HOTKEY_MAP.l).toBe('glossary');
    expect(moduleOf('glossary').family).toBe('analyze');
    expect(moduleOf('data').family).toBe('desk');
  });

  it('maps families to homes a new trader can find', () => {
    expect(familyHome('trade')).toBe('main');
    expect(familyHome('intelligence')).toBe('bubbles');
    expect(familyHome('analyze')).toBe('quant');
    expect(familyOf('flow').id).toBe('trade');
    expect(familyOf('heatmaps').id).toBe('intelligence');
    expect(familyOf('quant').id).toBe('analyze');
    expect(isInFamily('chats', 'live')).toBe(true);
    expect(moduleOf('notebook').label).toBe('Notebook');
  });

  it('exposes next-step modules so no screen is a dead end', () => {
    MODULES.forEach((m) => {
      expect(nextModules(m.id).length).toBeGreaterThan(0);
    });
  });
});
