import { describe, expect, it } from 'vitest';
import type { Match, MatchEvent } from '../types';
import { goalText, needsDarkText } from './goal';

const ev = (kind: MatchEvent['kind'], player: string, clock: string, points = 1): MatchEvent => ({ id: clock, kind, player, clock, seconds: 0, teamId: '176', points });
const match = (awayScore: number, events: MatchEvent[]) => ({ home: { id: '1', name: 'A' }, away: { id: '176', name: 'Marseille' }, homeScore: 0, awayScore, events }) as unknown as Match;

describe('moment du but', () => {
  it('buteur et minute', () => expect(goalText(match(1, [ev('goal', 'A. Gouiri', "57'")]), 'away', 'football')).toBe("But ! A. Gouiri 57'"));
  it('score en avance sur le détail : jamais le buteur précédent', () => expect(goalText(match(2, [ev('goal', 'A. Gouiri', "57'")]), 'away', 'football')).toBe('But !'));
  it('rugby : les points doivent correspondre', () => {
    expect(goalText(match(5, [ev('try', 'A. Dupont', "12'", 5)]), 'away', 'rugby')).toBe("Essai ! A. Dupont 12'");
    expect(goalText(match(7, [ev('try', 'A. Dupont', "12'", 5)]), 'away', 'rugby')).toBe('Marseille marque !');
  });
  it('texte noir sur les couleurs claires seulement', () => {
    expect(needsDarkText('FDE100')).toBe(true);
    expect(needsDarkText('2FAEE0')).toBe(false);
    expect(needsDarkText(undefined)).toBe(false);
  });
});
