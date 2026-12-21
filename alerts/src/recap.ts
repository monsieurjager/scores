// Récap du matin : les matchs du jour des équipes favorites et des équipes des joueurs suivis.

export interface RecapMatch {
  kickoff: number;
  sport: 'football' | 'rugby';
  comp: string;
  home: { id: string; name: string };
  away: { id: string; name: string };
}

const hhmm = (t: number) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(t)).replace(':', ' h ').replace(' h 00', ' h');

export type Level = 'goals' | 'final' | 'none';

/** Niveaux d'alerte propres à une équipe (« l:football:83=final »). Absent : préférences générales. */
export function levelsOf(entries: string[]): Map<string, Level> {
  return new Map(entries.filter((e) => e.startsWith('l:')).map((e) => e.slice(2).split('=') as [string, Level]));
}

/** Cette équipe favorite veut-elle ce type d'alerte ? Un niveau choisi pour l'équipe passe avant les préférences générales. */
export function levelWants(level: Level | undefined, kind: string, general: boolean): boolean {
  if (!level) return general;
  if (level === 'goals') return kind === 'score' || kind === 'fulltime';
  return level === 'final' && kind === 'fulltime';
}

/** Clés d'équipes d'un abonné : équipes favorites (sauf « aucune alerte ») + équipes des joueurs suivis (« p:football:1@football:160 »). */
export function teamKeysOf(entries: string[]): Set<string> {
  const levels = levelsOf(entries);
  return new Set(entries.filter((e) => !/^[ml]:/.test(e) && levels.get(e) !== 'none').map((e) => (e.startsWith('p:') ? e.split('@')[1] : e)).filter(Boolean));
}

/** Matchs suivis à l'unité (« m:l1-740123 ») : seuls leurs buts sont notifiés, sans son. */
export function matchIdsOf(entries: string[]): Set<string> {
  return new Set(entries.filter((e) => e.startsWith('m:')).map((e) => e.slice(2)));
}

/** Notification du récap, ou null s'il n'y a aucun match. */
export function recapFor(entries: string[], matches: RecapMatch[]): { title: string; body: string } | null {
  const keys = teamKeysOf(entries);
  const mine = matches.filter((m) => keys.has(`${m.sport}:${m.home.id}`) || keys.has(`${m.sport}:${m.away.id}`)).sort((a, b) => a.kickoff - b.kickoff);
  if (!mine.length) return null;
  const lines = mine.slice(0, 6).map((m) => `${hhmm(m.kickoff)} · ${m.home.name} – ${m.away.name}${m.sport === 'rugby' ? ' (rugby)' : ''}`);
  if (mine.length > 6) lines.push(`et ${mine.length - 6} autre${mine.length > 7 ? 's' : ''}`);
  return { title: mine.length === 1 ? "📅 Aujourd'hui" : `📅 Aujourd'hui · ${mine.length} matchs`, body: lines.join('\n') };
}
