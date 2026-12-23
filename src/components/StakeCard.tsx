import { useMemo } from 'preact/hooks';
import type { Match } from '../types';
import { competitionById } from '../config/competitions';
import { useStandings } from '../hooks/useStandings';
import { favKey, getFavorites } from '../lib/favorites';
import { hasStakes, stakeLine, stakesOf } from '../lib/stakes';
import { ScoreCard } from './ui';

/** Grande carte d'un match à venir, avec l'enjeu de mon équipe en une phrase. */
export function StakeCard({ m, withDate }: { m: Match; withDate: boolean }) {
  const comp = competitionById(m.competitionId);
  const ids = useMemo(() => [m.home.id, m.away.id], [m.home.id, m.away.id]);
  const table = useStandings(m.status === 'scheduled' && hasStakes(m.competitionId) ? comp : undefined, ids);
  const s = comp ? stakesOf(m, table, comp.sport) : null;
  const side = (['home', 'away'] as const).find((x) => comp && getFavorites().some((f) => f.key === favKey(comp.sport, m[x].id)));
  return <ScoreCard m={m} withDate={withDate} big foot={s && side ? stakeLine(s, side) : undefined} />;
}
