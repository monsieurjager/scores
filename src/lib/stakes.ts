// L'enjeu d'un match : ce que chaque résultat changerait au classement, tel qu'il est avant le coup d'envoi.
import type { Match, SportId, StandingRow, StandingsTable } from '../types';
import { matchPoints } from './liveTable';

/** Compétitions avec un vrai classement, et leur nombre de journées : au-delà (phases finales), plus d'enjeu au classement. */
const ROUNDS: Record<string, number> = { l1: 34, pl: 38, liga: 38, sa: 38, bl: 34, c1: 8, c3: 8, c4: 6, ldn: 6, cdm: 3, euro: 3, top14: 26, six: 5 };
/** À égalité de points, la différence départage d'abord dans ces compétitions. Ailleurs (confrontations directes…), on garde l'ordre actuel. */
const BY_DIFF = new Set(['l1', 'pl', 'bl', 'c1', 'c3', 'c4']);
export const hasStakes = (compId: string) => compId in ROUNDS;

export type Outcome = 'win' | 'draw' | 'loss';
export interface TeamStake {
  row: StandingRow;
  rank: Record<Outcome, number>;
}
export interface Stakes {
  home: TeamStake;
  away: TeamStake;
  table: StandingsTable;
  sport: SportId;
}

const num = (d: string) => Number(String(d).replace('−', '-').replace('+', '')) || 0;
const place = (n: number) => (n === 1 ? '1re place' : `${n}e place`);
export const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`);

/** Points et rang de chaque équipe après un résultat donné (écart minimal, sans bonus). */
function after(table: StandingsTable, m: Match, sport: SportId, home: number, away: number) {
  const rows = table.rows.map((r) => {
    const us = r.team.id === m.home.id ? home : r.team.id === m.away.id ? away : null;
    const them = us === null ? 0 : r.team.id === m.home.id ? away : home;
    const add = us === null ? 0 : sport === 'football' ? matchPoints(sport, us, them) : us > them ? 4 : us === them ? 2 : 0;
    return { id: r.team.id, rank: r.rank, points: (r.points ?? 0) + add, diff: num(r.diff) + (us === null ? 0 : us - them) };
  });
  rows.sort((a, b) => b.points - a.points || (BY_DIFF.has(m.competitionId) ? b.diff - a.diff : 0) || a.rank - b.rank);
  return new Map(rows.map((r, i) => [r.id, { rank: i + 1, points: r.points }]));
}

export function stakesOf(m: Match, table: StandingsTable | null | undefined, sport: SportId): Stakes | null {
  if (!table || m.status !== 'scheduled' || !hasStakes(m.competitionId)) return null;
  const h = table.rows.find((r) => r.team.id === m.home.id);
  const a = table.rows.find((r) => r.team.id === m.away.id);
  if (!h || !a || h.points == null || a.points == null) return null;
  // Saison pas commencée ou phase de classement terminée : le classement ne bouge pas, ou ne veut rien dire
  const done = [h, a].map((r) => r.played ?? 0);
  if (Math.max(...done) >= ROUNDS[m.competitionId] || Math.min(...done) < 1) return null;
  const homeWin = after(table, m, sport, 1, 0);
  const draw = after(table, m, sport, 0, 0);
  const awayWin = after(table, m, sport, 0, 1);
  const rank = (id: string, w: typeof draw, l: typeof draw) => ({ win: w.get(id)!.rank, draw: draw.get(id)!.rank, loss: l.get(id)!.rank });
  return { home: { row: h, rank: rank(h.team.id, homeWin, awayWin) }, away: { row: a, rank: rank(a.team.id, awayWin, homeWin) }, table, sport };
}

/** La phrase qui résume l'enjeu pour une équipe : « Une victoire et Marseille passe 2e. » */
export function stakeLine(s: Stakes, side: 'home' | 'away'): string {
  const { row, rank } = s[side];
  const n = row.team.mid ?? row.team.name;
  const label = (r: number) => s.table.rows[r - 1]?.zone?.label ?? '';
  const red = (z: string) => /rel[ée]gation|élimin/i.test(z);
  // Une zone « du haut » ne vaut que si elle se suit depuis la 1re place (un vainqueur de coupe 10e garde sa note européenne chez ESPN)
  const zone = (r: number) => (red(label(r)) || s.table.rows.slice(0, r).every((x) => x.zone && !red(x.zone.label)) ? label(r) : '');
  if (rank.win < row.rank) {
    if (rank.win === 1) return `Une victoire et ${n} prend la tête.`;
    if (red(zone(row.rank)) && !zone(rank.win)) return `Une victoire et ${n} passe ${ordinal(rank.win)}, hors de la zone rouge.`;
    if (zone(rank.win) && zone(rank.win) !== zone(row.rank) && !red(zone(rank.win))) return `Une victoire et ${n} passe ${ordinal(rank.win)} (${zone(rank.win)}).`;
    return `Une victoire et ${n} passe ${ordinal(rank.win)}.`;
  }
  const gain = s.sport === 'football' ? 3 : 4;
  const pts = (row.points ?? 0) + gain;
  if (row.rank === 1) {
    const chaser = Math.max(...s.table.rows.filter((r) => r.team.id !== row.team.id).map((r) => r.points ?? 0));
    if (rank.loss > 1) return `${n} joue sa place de leader.`;
    return `Une victoire et ${n} compte ${pts - chaser} points d'avance en tête.`;
  }
  if (rank.loss > row.rank) return `Une défaite et ${n} recule à la ${place(rank.loss)}.`;
  const above = s.table.rows.find((r) => r.rank === row.rank - 1);
  const gap = (above?.points ?? 0) - pts;
  return gap > 0 ? `Une victoire et ${n} revient à ${gap} point${gap > 1 ? 's' : ''} de la ${place(row.rank - 1)}.` : `Une victoire et ${n} revient à hauteur de la ${place(row.rank - 1)}.`;
}
