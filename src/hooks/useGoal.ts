import { useEffect, useRef, useState } from 'preact/hooks';
import type { Match } from '../types';
import { competitionById } from '../config/competitions';
import { favKey, getFavorites } from '../lib/favorites';

export const GOAL_MS = 6000;

/** Une équipe favorite vient de marquer sous les yeux : le côté concerné, pendant quelques secondes. */
export function useGoal(m: Match | undefined): 'home' | 'away' | null {
  const [side, setSide] = useState<'home' | 'away' | null>(null);
  const prev = useRef<{ id: string; h: number; a: number } | null>(null);
  const h = m?.homeScore;
  const a = m?.awayScore;
  useEffect(() => {
    if (!m || m.status !== 'live') {
      prev.current = null;
      return;
    }
    const before = prev.current;
    prev.current = { id: m.id, h: h ?? 0, a: a ?? 0 };
    if (!before || before.id !== m.id) return;
    const sport = competitionById(m.competitionId)?.sport ?? 'football';
    const fav = (id: string) => getFavorites().some((f) => f.key === favKey(sport, id));
    if ((h ?? 0) > before.h && fav(m.home.id)) setSide('home');
    else if ((a ?? 0) > before.a && fav(m.away.id)) setSide('away');
    else if ((h ?? 0) < before.h || (a ?? 0) < before.a) setSide(null); // but annulé
  }, [m?.id, m?.status, h, a]);
  // Nouveau but pendant l'effet : le délai repart
  useEffect(() => {
    if (!side) return;
    const t = setTimeout(() => setSide(null), GOAL_MS);
    return () => clearTimeout(t);
  }, [side, h, a]);
  return side;
}
