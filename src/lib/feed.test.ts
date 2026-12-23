import { describe, expect, it } from 'vitest';
import { pressure, toFeed, type EspnComment } from './feed';

const H = { id: '1', name: 'Lorient' };
const A = { id: '2', name: 'Lille' };
const c = (type: string, team: string | undefined, clock: string, text: string, who: string[] = [], period = 1): EspnComment => ({ time: { displayValue: clock, value: parseInt(clock, 10) * 60 }, text, play: { type: { type }, period: { number: period }, team: team ? { displayName: team } : undefined, participants: who.map((n) => ({ athlete: { displayName: n } })) } });
const only = (x: EspnComment) => toFeed([c('foul', 'Lille', "1'", 'Foul by X (Lille).'), x], H, A)!.at(-1)!;

describe('fil du match', () => {
  it('but : technique, endroit, passeur, score', () => {
    expect(only(c('goal', 'Lorient', "84'", 'Goal! Lorient 1, Lille 0. Noah Mbamba (Lorient) right footed shot from outside the box to the bottom left corner. Assisted by Aiyegun Tosin.', ['Noah Mbamba', 'Tosin Aiyegun']))).toMatchObject({ kind: 'goal', teamId: '1', title: 'But !', player: 'Noah Mbamba', score: '1–0', detail: 'du droit, hors de la surface · passe de Tosin Aiyegun', major: true });
  });
  it('but contre son camp : compté pour l\'autre équipe', () => {
    expect(only(c('own-goal', 'Lorient', "23'", 'Own Goal by Alfonso Herrero, Lille. Lorient 1, Lille 0.', ['Alfonso Herrero']))).toMatchObject({ title: 'But contre son camp', teamId: '1', score: '1–0' });
  });
  it('hors-jeu : le joueur vient du texte (ESPN se trompe de participant)', () => {
    expect(only(c('offside', 'Lille', "7'", 'Offside, Lille. Ayase Ueda is caught offside.', ['Hákon Haraldsson']))).toMatchObject({ player: 'Ayase Ueda', major: false });
  });
  it('but annulé par la VAR : une seule ligne, score inchangé', () => {
    const f = toFeed([c('deleted-after-review', 'Lille', "18'", 'GOAL OVERTURNED BY VAR: X (Lille) scores but the goal is ruled out after a VAR review.', ['X']), c('var---referee-decision-cancelled', 'Lille', "18'", 'VAR Decision: No Goal Lorient 0-0 Lille.', ['X']), c('corner-awarded', 'Lille', "19'", 'Corner, Lille.'), { time: { displayValue: "45'+3'" }, text: 'First Half ends, Lorient 0, Lille 0.' }], H, A)!;
    expect(f.map((x) => x.title)).toEqual(['VAR : but annulé', 'Corner', 'Mi-temps']);
    expect(f[2]).toMatchObject({ score: '0–0', clock: "45+3'" });
  });
  it('penalty : accordé à l\'adversaire du fautif, une seule ligne', () => {
    const f = toFeed([c('foul', 'Lille', "88'", 'Penalty conceded by Isaac Cossier (Lille) after a foul in the penalty area.', ['Isaac Cossier']), c('foul', 'Lorient', "88'", 'Penalty Lorient. Noah Mbamba draws a foul in the penalty area.'), c('var---referee-decision-cancelled', 'Lorient', "89'", 'VAR Decision: Penalty Lorient.')], H, A)!;
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ kind: 'penalty', teamId: '1', detail: 'faute d\'Isaac Cossier · confirmé par la VAR' });
  });
  it('petit match sans description du jeu : pas de fil', () => {
    expect(toFeed([c('goal', 'Lille', "21'", "Igor (Lille) Goal at 21'", ['Igor']), c('yellow-card', 'Lille', "86'", 'x')], H, A)).toBeNull();
  });
});

describe('courbe de pression', () => {
  const feed = toFeed([c('shot-on-target', 'Lorient', "10'", 'Attempt saved. X (Lorient) header.'), c('corner-awarded', 'Lille', "45'+3'", 'Corner, Lille.'), c('shot-off-target', 'Lille', "46'", 'Attempt missed. Y (Lille) header.', [], 2), { time: { displayValue: "90'+5'" }, text: 'Match ends, Lorient 0, Lille 0.' }], H, A)!;
  it('temps additionnel sur l\'axe, 45\'+3 avant 46\'', () => {
    const p = pressure(feed, '1', false)!;
    expect(p.total).toBe(98);
    expect(p.breaks).toEqual([48]);
    expect(p.at({ clock: "45'+3'", seconds: 0, period: 1 })).toBe(48);
    expect(p.at({ clock: "46'", seconds: 0, period: 2 })).toBe(49);
  });
  it('domicile vers le haut, extérieur vers le bas', () => {
    const p = pressure(feed, '1', false)!;
    expect(p.bins[9]).toBeGreaterThan(0.5);
    expect(p.bins[47]).toBeLessThan(0);
    expect(p.homeShare).toBe(50);
  });
});
