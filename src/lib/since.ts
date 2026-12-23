// « Depuis ta dernière visite » : les matchs de mes équipes terminés sans que je les aie vus.
import type { Match } from '../types';
import { addDays, dayKeyOf, todayKey } from './date';

const KEY = 'since.v1';
export interface Memo {
  /** Matchs de mes équipes connus et pas encore vus terminés */
  watch: { id: string; comp: string; day: string; shown?: string }[];
  /** Dernière lecture du programme (ms) */
  at?: number;
}
export const readMemo = (): Memo => {
  try {
    return { watch: [], ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Memo>) };
  } catch {
    return { watch: [] };
  }
};
export const writeMemo = (m: Memo) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* stockage indisponible */
  }
};

/** Retient les matchs à venir ou en cours de mes équipes ; oublie ceux vus terminés, et ceux de plus de 10 jours. */
export function remember(memo: Memo, mine: Match[], today = todayKey()): Memo {
  const seen = new Set(mine.filter((m) => m.status === 'finished' || m.status === 'postponed').map((m) => m.id));
  const map = new Map(memo.watch.map((w) => [w.id, w]));
  for (const m of mine) if (m.status === 'scheduled' || m.status === 'live') map.set(m.id, { ...map.get(m.id), id: m.id, comp: m.competitionId, day: dayKeyOf(m.kickoff) });
  const min = addDays(today, -10);
  return { ...memo, watch: [...map.values()].filter((w) => !seen.has(w.id) && w.day >= min) };
}

/** Ce qu'il faut aller lire : jours passés, et leurs compétitions. Aujourd'hui est déjà à l'écran. */
export function toCheck(memo: Memo, today = todayKey()): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const w of memo.watch) if (w.day < today && (!w.shown || w.shown === today)) out.set(w.day, [...new Set([...(out.get(w.day) ?? []), w.comp])]);
  return out;
}

/** Résultat vu de mon équipe. */
export function outcome(m: Match, side: 'home' | 'away') {
  const flip = <T,>(h: T, a: T): [T, T] => (side === 'home' ? [h, a] : [a, h]);
  const [us, them] = flip(m.homeScore ?? 0, m.awayScore ?? 0);
  const [su, st] = m.shootout ? flip(m.shootout.home, m.shootout.away) : [0, 0];
  const d = us - them || su - st;
  return { us, them, shootout: !!m.shootout, result: d > 0 ? ('W' as const) : d < 0 ? ('L' as const) : ('D' as const) };
}
