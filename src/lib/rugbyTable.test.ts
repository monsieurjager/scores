import { describe, expect, it } from 'vitest';
import type { StandingsTable } from '../types';
import { completeTable, type TeamResult } from './rugbyTable';

const r = (rank: number, id: string, played: number, points: number) => ({ rank, team: { id, name: id, short: id }, played, won: 1, drawn: 0, lost: 1, diff: '+3', points });
const x = (t: string, k: string, us: number, them: number, pts: number): TeamResult => ({ t, k, us, them, pts });

describe('Top 14 : classement en retard', () => {
  const table: StandingsTable = { title: 'Top 14', rows: [r(1, 'a', 2, 9), r(2, 'b', 2, 8)] };
  it('ajoute seulement les matchs qui manquent, et reclasse', () => {
    const res = [x('a', '1', 9, 0, 4), x('a', '2', 9, 0, 5), x('a', '3', 0, 20, 0), x('b', '1', 9, 0, 4), x('b', '2', 9, 0, 4), x('b', '3', 20, 0, 5)];
    const t = completeTable(table, res);
    expect(t.rows.map((q) => [q.rank, q.team.id, q.played, q.points, q.diff])).toEqual([[1, 'b', 3, 13, '+23'], [2, 'a', 3, 9, '-17']]);
  });
  it('à jour : tableau inchangé', () => expect(completeTable(table, [x('a', '1', 9, 0, 4)])).toBe(table));
});
