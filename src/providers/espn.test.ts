import { describe, expect, it } from 'vitest';
import { competitionById } from '../config/competitions';
import { normalize, monthQueries, monthsAhead, worthShowing, type EspnEvent } from './espn';

const event = (o: { state?: 'pre' | 'in' | 'post'; name?: string; clock?: string; home?: [string, string, string]; away?: [string, string, string]; hs?: string; as?: string; details?: unknown[] } = {}): EspnEvent => ({
  id: '42',
  date: '2026-11-15T19:45Z',
  status: { displayClock: o.clock ?? "67'", type: { name: o.name ?? 'STATUS_SECOND_HALF', state: o.state ?? 'in' } },
  competitions: [
    {
      competitors: [
        { homeAway: 'home', score: o.hs ?? '1', team: { id: o.home?.[0] ?? '160', displayName: o.home?.[1] ?? 'Paris Saint-Germain', abbreviation: o.home?.[2] ?? 'PSG' } },
        { homeAway: 'away', score: o.as ?? '0', team: { id: o.away?.[0] ?? '176', displayName: o.away?.[1] ?? 'Marseille', abbreviation: o.away?.[2] ?? 'MAR' } },
      ],
      details: o.details as never,
    },
  ],
});

describe('lecture des données ESPN', () => {
  const l1 = competitionById('l1')!;
  it('match en cours : statut, minute, score', () => {
    const m = normalize(event(), l1)!;
    expect(m).toMatchObject({ id: 'l1-42', status: 'live', clock: "67'", homeScore: 1, awayScore: 0 });
  });
  it('mi-temps affichée « MT », temps additionnel « 45+2\' »', () => {
    expect(normalize(event({ name: 'STATUS_HALFTIME' }), l1)!.clock).toBe('MT');
    expect(normalize(event({ clock: "45'+2'" }), l1)!.clock).toBe("45+2'");
  });
  it('match à venir : pas de score', () => {
    const m = normalize(event({ state: 'pre', name: 'STATUS_SCHEDULED' }), l1)!;
    expect(m.status).toBe('scheduled');
    expect(m.homeScore).toBeUndefined();
  });
  it('match reporté', () => {
    expect(normalize(event({ state: 'pre', name: 'STATUS_POSTPONED' }), l1)!.status).toBe('postponed');
  });
  it('buts et cartons dans l\'ordre, but contre son camp et penalty reconnus', () => {
    const m = normalize(event({ details: [
      { type: { text: 'Goal' }, clock: { value: 4800, displayValue: "80'" }, team: { id: '176' }, scoringPlay: true, ownGoal: true, athletesInvolved: [{ shortName: 'A. Joueur' }] },
      { type: { text: 'Yellow Card' }, clock: { value: 600, displayValue: "10'" }, team: { id: '160' }, yellowCard: true },
      { type: { text: 'Penalty - Scored' }, clock: { value: 1800, displayValue: "30'" }, team: { id: '160' }, scoringPlay: true, penaltyKick: true },
    ] }), l1)!;
    expect(m.events!.map((e) => `${e.clock} ${e.kind}`)).toEqual(["10' yellow", "30' penalty", "80' owngoal"]);
  });
  it('sélections : noms en français, et seules les nations suivies sont gardées', () => {
    const ldn = competitionById('ldn')!;
    const m = normalize(event({ home: ['465', 'Türkiye', 'TUR'], away: ['478', 'France', 'FRA'] }), ldn)!;
    expect([m.home.name, m.away.name]).toEqual(['Turquie', 'France']);
    expect(normalize(event({ home: ['1', 'Cyprus', 'CYP'], away: ['2', 'Montenegro', 'MNE'] }), ldn)).toBeNull();
  });
  it('garde une couleur d\'équipe vive (bleu France #0000CC), écarte le noir', () => {
    const rugby = competitionById('nations')!;
    const e = event({ home: ['9', 'France', 'FRA'], away: ['5', 'South Africa', 'SOU'] });
    (e.competitions[0].competitors[0].team as { color?: string }).color = '0000CC';
    (e.competitions[0].competitors[1].team as { color?: string }).color = '000000';
    const m = normalize(e, rugby)!;
    expect(m.home.color).toBe('0000CC');
    expect(m.away.color).toBeUndefined();
  });
  it('coupes d\'Europe de rugby : seulement les matchs des clubs français', () => {
    const rcc = competitionById('rcc')!;
    const toulouseId = rcc.onlyTeamIds![0];
    expect(normalize(event({ home: ['999', 'Leinster', 'LEI'], away: ['998', 'Bulls', 'BUL'] }), rcc)).toBeNull();
    expect(normalize(event({ home: ['999', 'Leinster', 'LEI'], away: [toulouseId, 'Club FR', 'CFR'] }), rcc)).not.toBeNull();
  });
});

describe('chargement d\'une journée : championnats en échec', () => {
  const board = (id: string) => ({ events: [{ id, date: '2025-01-05T19:45Z', status: { displayClock: "90'", type: { name: 'STATUS_FULL_TIME', state: 'post' } }, competitions: [{ competitors: [{ homeAway: 'home', score: '1', team: { id: '1', displayName: 'A' } }, { homeAway: 'away', score: '0', team: { id: '2', displayName: 'B' } }] }] }] });
  const run = async (failing: (url: string, n: number) => boolean, status = 503, calls = new Map<string, number>()) => {
    const { espnProvider } = await import('./espn');
    const orig = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      const n = (calls.get(url) ?? 0) + 1;
      calls.set(url, n);
      if (failing(url, n)) return new Response('', { status });
      return new Response(JSON.stringify(board(url.includes('fra.1') ? '1' : '2')), { status: 200 });
    }) as typeof fetch;
    try {
      return await espnProvider.getMatches('2025-01-05', undefined);
    } finally {
      globalThis.fetch = orig;
    }
  };
  it('un championnat qui échoue une fois est relancé : la journée est complète', async () => {
    const r = await run((u, n) => u.includes('fra.1') && n === 1);
    expect((r as { partial?: boolean }).partial).toBeUndefined();
    expect(r.some((m) => m.competitionId === 'l1')).toBe(true);
  });
  it('un championnat qui échoue toujours : journée marquée incomplète (jamais mémorisée)', async () => {
    const r = await run((u) => u.includes('fra.1'));
    expect((r as { partial?: boolean }).partial).toBe(true);
    expect(r.some((m) => m.competitionId === 'l1')).toBe(false);
    expect(r.length).toBeGreaterThan(0);
  });
  it('compétition retirée par ESPN (HTTP 400) : journée complète sans elle, aucune relance', async () => {
    const calls = new Map<string, number>();
    const r = await run((u) => u.includes('fra.1'), 400, calls);
    expect((r as { partial?: boolean }).partial).toBeUndefined();
    expect(r.length).toBeGreaterThan(0);
    expect([...calls].filter(([u]) => u.includes('fra.1')).every(([, n]) => n === 1)).toBe(true);
  });
  it('tout est refusé : erreur affichée, pas une journée vide', async () => {
    await expect(run(() => true, 400)).rejects.toThrow();
  });
});

describe('rugby : horloge ESPN figée', () => {
  const rugby = competitionById('nations')!;
  const live = (period: number, clock: number, name: string) => ({
    ...event({ state: 'in', name, clock: "1'", home: ['9', 'France', 'FRA'], away: ['5', 'South Africa', 'SOU'] }),
    date: new Date(Date.now() - 78 * 60_000).toISOString(),
    status: { clock, period, displayClock: "1'", type: { name, state: 'in' as const } },
  });
  it('minute estimée et signalée quand ESPN laisse l\'horloge à 0', () => {
    const m = normalize(live(2, 0, 'STATUS_SECOND_HALF'), rugby)!;
    expect(m.clockApprox).toBe(true);
    expect(m.clock).toBe("59'");
  });
  it('mi-temps : « MT », jamais estimée', () => {
    const m = normalize(live(1, 0, 'STATUS_HALFTIME'), rugby)!;
    expect(m.clock).toBe('MT');
    expect(m.clockApprox).toBeUndefined();
  });
  it('horloge valide d\'ESPN : conservée telle quelle', () => {
    const m = normalize(live(2, 3300, 'STATUS_SECOND_HALF'), rugby)!;
    expect(m.clockApprox).toBeUndefined();
    expect(m.clock).toBe("1'");
  });
});

describe('coupes nationales : prolongation et tirs au but', () => {
  const cup = competitionById('ci')!;
  const final = (name: string, so?: [number, number]) => {
    const e = event({ state: 'post', name, home: ['114', 'Napoli', 'NAP'], away: ['109', 'Fiorentina', 'FIO'], hs: '1', as: '1' });
    if (so) {
      (e.competitions[0].competitors[0] as { shootoutScore?: number }).shootoutScore = so[0];
      (e.competitions[0].competitors[1] as { shootoutScore?: number }).shootoutScore = so[1];
    }
    return e;
  };
  it('tirs au but : score de la séance conservé', () => {
    const m = normalize(final('STATUS_FINAL_PEN', [4, 5]), cup)!;
    expect(m).toMatchObject({ status: 'finished', homeScore: 1, awayScore: 1, shootout: { home: 4, away: 5 } });
  });
  it('prolongation : signalée, sans tirs au but', () => {
    const m = normalize(final('STATUS_FINAL_AET'), cup)!;
    expect(m.extraTime).toBe(true);
    expect(m.shootout).toBeUndefined();
  });
  it('temps réglementaire : ni prolongation ni tirs au but', () => {
    const m = normalize(final('STATUS_FULL_TIME'), cup)!;
    expect(m.extraTime).toBeUndefined();
    expect(m.shootout).toBeUndefined();
  });
  it('les tirs de la séance ne sont pas des buts', () => {
    const e = final('STATUS_FINAL_PEN', [4, 5]);
    const mk = (shootout: boolean, clock: string) => ({ type: { id: '104', text: 'Penalty - Scored' }, clock: { displayValue: clock }, team: { id: '114' }, scoringPlay: true, penaltyKick: true, shootout, athletesInvolved: [{ displayName: 'X' }] });
    (e.competitions[0] as { details?: unknown[] }).details = [mk(false, "30'"), mk(true, "92'"), mk(true, "93'")];
    const m = normalize(e, cup)!;
    expect((m.events ?? []).filter((x) => x.kind !== 'yellow' && x.kind !== 'red')).toHaveLength(1);
  });
});

describe('petits matchs de coupe et mois à lire', () => {
  const cdf = competitionById('cdf')!;
  const tie = (home: [string, string, string], away: [string, string, string], slug: string) => {
    const e = event({ state: 'pre', name: 'STATUS_SCHEDULED', home, away });
    return normalize({ ...e, season: { year: 2026, slug } }, cdf)!;
  };
  const none = new Set<string>();
  it('gardé avec un club de première division, écarté sinon', () => {
    expect(worthShowing(cdf, tie(['999001', 'Castanet', 'CAS'], ['176', 'Marseille', 'OM'], 'round-of-64'), none)).toBe(true);
    expect(worthShowing(cdf, tie(['999001', 'Castanet', 'CAS'], ['999002', 'Bressuire', 'BRE'], 'round-of-64'), none)).toBe(false);
  });
  it('gardé pour une équipe favorite, et à partir des quarts', () => {
    const m = tie(['999001', 'Castanet', 'CAS'], ['999002', 'Bressuire', 'BRE'], 'round-of-64');
    expect(worthShowing(cdf, m, new Set(['football:999002']))).toBe(true);
    expect(worthShowing(cdf, tie(['999001', 'Castanet', 'CAS'], ['999002', 'Bressuire', 'BRE'], 'quarterfinals'), none)).toBe(true);
  });
  it('mois : le suivant dès le 10, passage à l’année suivante', () => {
    expect(monthsAhead('2026-11-05')).toEqual(['202611']);
    expect(monthsAhead('2026-12-21')).toEqual(['202612', '202701']);
  });
  it('rugby : le 31 est demandé à part (oublié par ESPN)', () => {
    expect(monthQueries('rugby', '202610')).toEqual(['?dates=202610&limit=400', '?dates=20261031']);
    expect(monthQueries('rugby', '202611')).toHaveLength(1);
    expect(monthQueries('football', '202610')).toHaveLength(1);
  });
  it('noms de clubs : Barça, nom court, adversaire à déterminer', () => {
    const m = tie(['83', 'Barcelona', 'BAR'], ['0', 'Quarterfinal 1 Winner', 'QF1'], 'semifinals');
    expect([m.home.name, m.away.name]).toEqual(['Barça', 'À déterminer']);
  });
});
