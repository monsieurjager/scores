import { describe, expect, it } from 'vitest';
import type { Match } from '../types';
import { outcome, remember, toCheck } from './since';

const m = (id: string, status: string, day: string) => ({ id, competitionId: 'l1', status, kickoff: `${day}T19:00:00Z` }) as unknown as Match;
const memo = { watch: [] };

describe('depuis ta dernière visite', () => {
  it('retient les matchs à venir ; un match vu terminé est oublié', () => {
    const a = remember(memo, [m('1', 'scheduled', '2026-12-20'), m('2', 'live', '2026-12-19')], '2026-12-19');
    expect(a.watch.map((w) => w.id)).toEqual(['1', '2']);
    expect(remember(a, [m('2', 'finished', '2026-12-19')], '2026-12-19').watch.map((w) => w.id)).toEqual(['1']);
  });
  it('ne va lire que les jours passés, et une seule journée d\'affichage', () => {
    const a = remember(memo, [m('1', 'scheduled', '2026-12-20'), m('2', 'scheduled', '2026-12-27')], '2026-12-19');
    expect([...toCheck(a, '2026-12-22')]).toEqual([['2026-12-20', ['l1']]]);
    a.watch[0].shown = '2026-12-22';
    expect(toCheck(a, '2026-12-22').size).toBe(1);
    expect(toCheck(a, '2026-12-23').size).toBe(0);
  });
  it('résultat vu de mon équipe, tirs au but compris', () => {
    const x = (homeScore: number, awayScore: number, shootout?: { home: number; away: number }) => ({ homeScore, awayScore, shootout }) as unknown as Match;
    expect(outcome(x(0, 5), 'away')).toEqual({ us: 5, them: 0, shootout: false, result: 'W' });
    expect(outcome(x(32, 28), 'away')).toMatchObject({ us: 28, them: 32, result: 'L' });
    expect(outcome(x(1, 1), 'home').result).toBe('D');
    expect(outcome(x(1, 1, { home: 3, away: 4 }), 'away')).toMatchObject({ shootout: true, result: 'W' });
  });
});
