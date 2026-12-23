import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('code de sauvegarde', () => {
  beforeEach(() => {
    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) });
    vi.stubGlobal('window', { dispatchEvent: () => true });
    vi.stubGlobal('document', { documentElement: { setAttribute() {}, removeAttribute() {} } });
    vi.resetModules();
  });
  it('aller-retour, accents compris, alertes laissées dans leur état', async () => {
    const b = await import('./backup');
    const f = await import('./favorites');
    const s = await import('./settings');
    f.replaceFavorites([{ key: 'football:83', id: '83', sport: 'football', name: 'Barça' }]);
    s.updateSettings({ hiddenComps: ['eft'], alerts: { ...s.getSettings().alerts, enabled: false, red: true, teams: { 'football:83': 'final' } } });
    const code = b.makeCode();
    f.replaceFavorites([]);
    s.updateSettings({ hiddenComps: [], alerts: { ...s.getSettings().alerts, enabled: true, red: false, teams: {} } });
    const d = b.readCode(` ${code.slice(0, 40)}\n${code.slice(40)} `)!;
    b.restore(d);
    expect(f.getFavorites().map((x) => x.name)).toEqual(['Barça']);
    expect(s.getSettings()).toMatchObject({ hiddenComps: ['eft'], alerts: { enabled: true, red: true, teams: { 'football:83': 'final' } } });
  });
  it('code abîmé, ou logo venu d\'ailleurs : refusé', async () => {
    const b = await import('./backup');
    expect(b.readCode('bonjour')).toBeNull();
    expect(b.readCode(b.makeCode().slice(0, 60))).toBeNull();
    expect(b.readCode(`SCORES1.${btoa(JSON.stringify({ f: [{ key: 'football:1', id: '1', sport: 'football', name: 'x', logo: 'https://ailleurs.test/x.png' }], p: [], h: [], r: 5, a: {} }))}`)).toBeNull();
  });
});
