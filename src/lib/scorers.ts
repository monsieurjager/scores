import type { MatchEvent } from '../types';

type Sport = 'football' | 'rugby';

/** Buteurs (ou marqueurs d'essais) sous le score : « O. Dembélé 23', 64' ». */
export function scorers(events: MatchEvent[], teamId: string, sport: Sport): string[] {
  const keep = (e: MatchEvent) => e.teamId === teamId && (sport === 'rugby' ? e.kind === 'try' || e.kind === 'penaltytry' || e.kind === 'dropgoal' : e.kind === 'goal' || e.kind === 'penalty' || e.kind === 'owngoal');
  const by = new Map<string, string[]>();
  for (const e of events.filter(keep)) {
    const who = e.player ?? (e.kind === 'penaltytry' ? 'Essai de pénalité' : '—');
    const tag = e.kind === 'penalty' ? ' (pen.)' : e.kind === 'owngoal' ? ' (csc)' : e.kind === 'dropgoal' ? ' (drop)' : '';
    by.set(who, [...(by.get(who) ?? []), `${e.clock}${tag}`]);
  }
  return [...by].map(([who, mins]) => `${who} ${mins.join(', ')}`);
}

