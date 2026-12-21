import type { Match, MatchEvent, SportId } from '../types';

type Side = 'home' | 'away';
const FOOT: Partial<Record<MatchEvent['kind'], string>> = { goal: 'But !', penalty: 'But sur penalty !', owngoal: 'But contre son camp !' };
const RUGBY: Partial<Record<MatchEvent['kind'], string>> = { try: 'Essai !', penaltytry: 'Essai de pénalité !', conversion: 'Transformation !', penaltygoal: 'Pénalité !', dropgoal: 'Drop !' };

/**
 * Texte du moment fort : « But ! A. Gouiri 57' ».
 * Le nom n'est donné que si les actions connues expliquent tout le score : ESPN met souvent à jour le score
 * avant le détail, et l'on afficherait alors le buteur précédent.
 */
export function goalText(m: Match, side: Side, sport: SportId): string {
  const labels = sport === 'rugby' ? RUGBY : FOOT;
  const list = (m.events ?? []).filter((e) => e.teamId === m[side].id && labels[e.kind]);
  const known = list.reduce((s, e) => s + e.points, 0);
  const last = list[list.length - 1];
  if (!last || known !== (side === 'home' ? m.homeScore : m.awayScore)) return sport === 'rugby' ? `${m[side].name} marque !` : 'But !';
  return [labels[last.kind], last.player, last.clock].filter(Boolean).join(' ');
}

const rgb = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const isHex = (c?: string): c is string => !!c && /^[0-9a-f]{6}$/i.test(c);

/** Couleur de club trop claire pour du texte blanc (jaune de Dortmund…) : texte noir. */
export function needsDarkText(hex?: string): boolean {
  if (!isHex(hex)) return false;
  const [r, g, b] = rgb(hex).map((v) => (v / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
}
