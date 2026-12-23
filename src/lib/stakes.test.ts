import { describe, expect, it } from 'vitest';
import type { Match, StandingsTable } from '../types';
import { stakeLine, stakesOf } from './stakes';

const row = (rank: number, id: string, points: number, diff = 0, zone?: string) => ({ rank, team: { id, name: `Club ${id}`, short: id }, played: 14, won: 0, drawn: 0, lost: 0, diff: String(diff), points, zone: zone ? { label: zone, color: '#fff' } : undefined });
const table: StandingsTable = { title: 'L1', rows: [row(1, 'a', 30, 20, 'Ligue des champions'), row(2, 'b', 28, 5, 'Ligue des champions'), row(3, 'c', 25, 5), row(4, 'd', 24, 4), row(5, 'e', 10, -9), row(6, 'f', 9, -20, 'Relégation')] };
const m = (h: string, a: string, competitionId = 'l1') => ({ competitionId, status: 'scheduled', home: { id: h, name: h }, away: { id: a, name: a } }) as unknown as Match;

describe('enjeu du match', () => {
  it('prendre la tête, reculer', () => {
    const s = stakesOf(m('b', 'd'), table, 'football')!;
    expect(s.home.rank).toEqual({ win: 1, draw: 2, loss: 2 });
    expect(stakeLine(s, 'home')).toBe('Une victoire et Club b prend la tête.');
    expect(stakeLine(s, 'away')).toBe('Une victoire et Club d passe 3e.');
  });
  it('zone gagnée ou quittée', () => {
    expect(stakeLine(stakesOf(m('c', 'b'), table, 'football')!, 'home')).toBe('Une victoire et Club c passe 2e (Ligue des champions).');
    expect(stakeLine(stakesOf(m('f', 'd'), table, 'football')!, 'home')).toBe('Une victoire et Club f passe 5e, hors de la zone rouge.');
  });
  it('sans mouvement : écart avec la place du dessus', () => {
    expect(stakeLine(stakesOf(m('e', 'a'), table, 'football')!, 'home')).toBe('Une victoire et Club e revient à 11 points de la 4e place.');
  });
  it('rien en coupe, ni phase de classement terminée', () => {
    expect(stakesOf(m('a', 'b', 'cdf'), table, 'football')).toBeNull();
    expect(stakesOf(m('a', 'b', 'c1'), table, 'football')).toBeNull(); // 14 matchs joués pour 8 journées
  });
});
