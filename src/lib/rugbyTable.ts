// Top 14 : ESPN met une journée de retard (ou plus) à compter les résultats dans son classement.
// On ajoute les matchs terminés qui y manquent, avec les règles de points du championnat.
import type { Match, StandingRow, StandingsTable } from '../types';
import { matchPoints } from './liveTable';

/** Résultat ramené au strict nécessaire (gardé sur l'appareil pour les mois passés). */
export interface TeamResult {
  t: string;
  k: string;
  us: number;
  them: number;
  pts: number;
}

export function resultsOf(matches: Match[], compId: string): TeamResult[] {
  return matches.flatMap((m) => {
    if (m.status !== 'finished' || m.homeScore == null || m.awayScore == null) return [];
    const tries = (id: string) => (m.events ?? []).filter((e) => e.teamId === id && (e.kind === 'try' || e.kind === 'penaltytry')).length;
    const line = (a: string, b: string, us: number, them: number): TeamResult => ({ t: a, k: m.kickoff, us, them, pts: matchPoints('rugby', us, them, { compId, triesUs: tries(a), triesThem: tries(b) }) });
    return [line(m.home.id, m.away.id, m.homeScore, m.awayScore), line(m.away.id, m.home.id, m.awayScore, m.homeScore)];
  });
}

const num = (d: string) => Number(String(d).replace('−', '-').replace('+', '')) || 0;

/** Complète le classement : pour chaque équipe, ses derniers matchs au-delà de ceux qu'ESPN a comptés. */
export function completeTable(table: StandingsTable, results: TeamResult[]): StandingsTable {
  let changed = false;
  const rows = table.rows.map((r): StandingRow => {
    if (r.played == null || r.points == null) return r;
    const mine = results.filter((x) => x.t === r.team.id).sort((a, b) => a.k.localeCompare(b.k));
    const missing = mine.slice(r.played);
    if (!missing.length) return r;
    changed = true;
    const count = (f: (x: TeamResult) => boolean) => missing.filter(f).length;
    const diff = num(r.diff) + missing.reduce((s, x) => s + x.us - x.them, 0);
    return {
      ...r,
      played: r.played + missing.length,
      won: r.won == null ? null : r.won + count((x) => x.us > x.them),
      drawn: r.drawn == null ? null : r.drawn + count((x) => x.us === x.them),
      lost: r.lost == null ? null : r.lost + count((x) => x.us < x.them),
      diff: diff > 0 ? `+${diff}` : String(diff),
      points: r.points + missing.reduce((s, x) => s + x.pts, 0),
    };
  });
  if (!changed) return table;
  // À égalité de points, on garde l'ordre d'ESPN (la règle officielle regarde d'abord les confrontations directes)
  const sorted = [...rows].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.rank - b.rank);
  return { ...table, rows: sorted.map((r, i) => ({ ...r, rank: i + 1 })) };
}
