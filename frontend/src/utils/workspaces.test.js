import { loadWorkspaces, saveWorkspaces, snapshotWorkspace, resolveWorkspace, WORKSPACE_PRESETS } from './workspaces';

describe('workspaces', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('has scalping / swing / research presets', () => {
    expect(WORKSPACE_PRESETS.map((p) => p.id)).toEqual(['scalping', 'swing', 'research']);
  });

  it('persists custom snapshot for accounts', () => {
    const custom = snapshotWorkspace({ section: 'quant', symbol: 'ETHUSD' });
    saveWorkspaces({ active: 'custom', custom }, false);
    const loaded = loadWorkspaces(false);
    expect(loaded.custom.symbol).toBe('ETHUSD');
    expect(resolveWorkspace('custom', loaded).section).toBe('quant');
  });

  it('guest uses sessionStorage', () => {
    saveWorkspaces({ active: 'research', custom: null }, true);
    expect(sessionStorage.getItem('qnv_workspaces_guest')).toBeTruthy();
    expect(localStorage.getItem('qnv_workspaces')).toBeFalsy();
  });
});
