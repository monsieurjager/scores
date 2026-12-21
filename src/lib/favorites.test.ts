import { describe, expect, it } from 'vitest';
import type { Match } from '../types';
import { favKey, isFavMatch, lightOf } from './favorites';

const m = (competitionId: string, home: string, away: string): Match => ({ id: 'x', competitionId, kickoff: '2026-11-15T19:45:00Z', status: 'scheduled', home: { id: home, name: home, short: home }, away: { id: away, name: away, short: away } });

describe('favoris', () => {
  it('reconnaît un match d\'une équipe favorite, à domicile comme à l\'extérieur', () => {
    const keys = new Set([favKey('football', '478')]);
    expect(isFavMatch(m('ldn', '465', '478'), keys)).toBe(true);
    expect(isFavMatch(m('ldn', '478', '465'), keys)).toBe(true);
  });
  it('ne confond pas le même identifiant dans un autre sport', () => {
    // « 9 » = France au rugby ; un club de foot pourrait avoir le même identifiant ESPN
    expect(isFavMatch(m('l1', '9', '160'), new Set([favKey('rugby', '9')]))).toBe(false);
    expect(isFavMatch(m('nations', '9', '5'), new Set([favKey('rugby', '9')]))).toBe(true);
  });
});

describe('lumière de stade', () => {
  const g = (status: string, kickoff: string, id: string, color: string) => ({ id, competitionId: 'l1', status, kickoff, home: { id, name: id, color }, away: { id: 'x', name: 'x', color: '111111' } }) as never;
  const keys = new Set(['football:1', 'football:2', 'football:3']);
  it('direct, puis prochain match, puis dernier joué', () => {
    const done = g('finished', '2026-12-20T13:00Z', '1', 'AA0000');
    const next = g('scheduled', '2026-12-20T20:00Z', '2', '00AA00');
    const live = g('live', '2026-12-20T17:00Z', '3', '0000AA');
    expect(lightOf([done, next, live], keys)).toBe('0000AA');
    expect(lightOf([done, next], keys)).toBe('00AA00');
    expect(lightOf([done], keys)).toBe('AA0000');
    expect(lightOf([done, next, live], new Set(['football:9']))).toBeUndefined();
  });
});
