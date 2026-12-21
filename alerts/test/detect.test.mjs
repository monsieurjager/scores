import assert from 'node:assert/strict';
import { detect, lineupsAlert, snapToStored } from '../src/detect.ts';
import { levelsOf, levelWants, matchIdsOf, recapFor, teamKeysOf } from '../src/recap.ts';

const base = (o = {}) => ({
  id: 'l1-1', sport: 'football', compName: 'Ligue 1', state: 'pre', statusName: 'STATUS_SCHEDULED', clock: "0'",
  home: { id: '160', name: 'Paris Saint-Germain' }, away: { id: '176', name: 'Marseille' }, hs: 0, as: 0, scoring: [], reds: [], ...o,
});

export default async function (test) {
  let failed = 0;
  const t = async (n, f) => {
    const before = process.exitCode;
    try { await f(); console.log('✓', n); } catch (e) { failed++; console.log('✗', n, '\n ', e.message); }
    process.exitCode = before;
  };

  await t('premier relevé : aucune notification (pas de rafale au démarrage)', () => {
    const { alerts } = detect(undefined, base({ state: 'in', hs: 2, as: 1 }));
    assert.equal(alerts.length, 0);
  });

  await t('match de foot complet : coup d\'envoi, but, mi-temps, carton rouge, fin', () => {
    let st = snapToStored(base());
    const step = (snap) => { const r = detect(st, snap); st = r.next; return r.alerts; };
    let a = step(base({ state: 'in', statusName: 'STATUS_FIRST_HALF', clock: "1'" }));
    assert.deepEqual(a.map((x) => x.kind), ['kickoff']);
    assert.equal(a[0].title, "🟢 Coup d'envoi");
    assert.equal(a[0].body, 'Paris Saint-Germain – Marseille\nLigue 1');
    a = step(base({ state: 'in', clock: "23'", hs: 1, scoring: [{ teamId: '160', kind: 'goal', player: 'O. Dembélé', clock: "23'" }] }));
    assert.deepEqual(a.map((x) => x.kind), ['score']);
    assert.equal(a[0].title, '⚽️ Paris Saint-Germain marque !');
    assert.equal(a[0].body, "23' O. Dembélé\nParis Saint-Germain 1 – 0 Marseille");
    assert.deepEqual(a[0].teamKeys, ['football:160', 'football:176']);
    a = step(base({ state: 'in', statusName: 'STATUS_HALFTIME', hs: 1, scoring: [{ teamId: '160', kind: 'goal', clock: "23'" }] }));
    assert.deepEqual(a.map((x) => x.kind), ['halftime']);
    a = step(base({ state: 'in', statusName: 'STATUS_SECOND_HALF', hs: 1, scoring: [{ teamId: '160', kind: 'goal', clock: "23'" }] }));
    assert.equal(a.length, 0, 'reprise : pas de nouvelle mi-temps');
    a = step(base({ state: 'in', hs: 1, scoring: [{ teamId: '160', kind: 'goal', clock: "23'" }], reds: [{ teamId: '176', player: 'L. Balerdi', clock: "61'" }] }));
    assert.deepEqual(a.map((x) => x.kind), ['red']);
    assert.equal(a[0].title, '🟥 Carton rouge · Marseille');
    assert.equal(a[0].body, "61' L. Balerdi\nParis Saint-Germain 1 – 0 Marseille");
    a = step(base({ state: 'in', hs: 1, as: 1, scoring: [{ teamId: '160', kind: 'goal', clock: "23'" }, { teamId: '176', kind: 'penalty', player: 'M. Greenwood', clock: "75'" }], reds: [{ teamId: '176', clock: "61'" }] }));
    assert.equal(a[0].title, '⚽️ Marseille marque sur penalty !');
    assert.equal(a[0].body, "75' M. Greenwood\nParis Saint-Germain 1 – 1 Marseille");
    a = step(base({ state: 'post', statusName: 'STATUS_FULL_TIME', hs: 1, as: 1, scoring: [{}, {}], reds: [{}] }));
    assert.deepEqual(a.map((x) => x.kind), ['fulltime']);
    assert.equal(a[0].title, '🏁 Fin du match');
    assert.equal(a[0].body, 'Paris Saint-Germain 1 – 1 Marseille\nLigue 1');
  });

  await t('coupe : fin de match aux tirs au but, séance indiquée', () => {
    const r = detect({ s: 'in', h: 1, a: 1, ht: false, red: 0, ev: 0 }, base({ state: 'post', statusName: 'STATUS_FINAL_PEN', hs: 1, as: 1, shootout: [4, 5], compName: "Coupe d'Italie" }));
    assert.equal(r.alerts[0].kind, 'fulltime');
    assert.equal(r.alerts[0].body, "Paris Saint-Germain 1 – 1 Marseille (t.a.b. 4–5)\nCoupe d'Italie");
  });

  await t('but annulé (VAR, score qui baisse) : aucune notification', () => {
    const { alerts } = detect({ s: 'in', h: 1, a: 0, ht: false, red: 0, ev: 1 }, base({ state: 'in', hs: 0 }));
    assert.equal(alerts.length, 0);
  });

  await t('rugby : essai + transformation relevés ensemble → une seule notification', () => {
    const r = base({ id: 'nations-9', sport: 'rugby', compName: 'Championnat des Nations', home: { id: '9', name: 'France' }, away: { id: '5', name: 'Afrique du Sud' } });
    const { alerts } = detect({ s: 'in', h: 0, a: 0, ht: false, red: 0, ev: 0 }, { ...r, state: 'in', hs: 7, scoring: [{ teamId: '9', kind: 'try', player: 'A. Grandidier-Nkanang', clock: "15'" }, { teamId: '9', kind: 'conversion', player: 'M. Lucu', clock: "16'" }] });
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].title, '🏉 Essai transformé · France');
    assert.equal(alerts[0].body, "15' A. Grandidier-Nkanang\nFrance 7 – 0 Afrique du Sud");
    assert.deepEqual(alerts[0].teamKeys, ['rugby:9', 'rugby:5']);
  });

  await t('but sans buteur : notification retenue au plus 20 s, puis envoyée sans le nom', () => {
    const T = 1_000_000;
    let r = detect({ s: 'in', h: 0, a: 0, ht: false, red: 0, ev: 0 }, base({ state: 'in', hs: 1 }), T);
    assert.equal(r.alerts.length, 0, 'on attend le nom');
    r = detect(r.next, base({ state: 'in', hs: 1 }), T + 10_000);
    assert.equal(r.alerts.length, 0, 'toujours dans le délai');
    r = detect(r.next, base({ state: 'in', hs: 1 }), T + 20_000);
    assert.equal(r.alerts.length, 1);
    assert.equal(r.alerts[0].title, '⚽️ Paris Saint-Germain marque !');
    assert.equal(r.alerts[0].body, 'Paris Saint-Germain 1 – 0 Marseille');
    assert.equal(r.alerts[0].update, undefined);
  });

  await t('buteur connu pendant l\'attente : une seule notification, complète', () => {
    const T = 1_000_000;
    let r = detect({ s: 'in', h: 0, a: 0, ht: false, red: 0, ev: 0 }, base({ state: 'in', hs: 1 }), T);
    assert.equal(r.alerts.length, 0);
    r = detect(r.next, base({ state: 'in', hs: 1, scoring: [{ teamId: '160', kind: 'goal', player: 'Junior Kroupi', clock: "80'" }] }), T + 5_000);
    assert.equal(r.alerts.length, 1);
    assert.equal(r.alerts[0].body, "80' Junior Kroupi\nParis Saint-Germain 1 – 0 Marseille");
    assert.equal(r.alerts[0].update, undefined);
    r = detect(r.next, base({ state: 'in', hs: 1, scoring: [{ teamId: '160', kind: 'goal', player: 'Junior Kroupi', clock: "80'" }] }), T + 10_000);
    assert.equal(r.alerts.length, 0, 'pas de doublon');
  });

  await t('but annulé pendant l\'attente : aucune notification', () => {
    const T = 1_000_000;
    let r = detect({ s: 'in', h: 0, a: 0, ht: false, red: 0, ev: 0 }, base({ state: 'in', hs: 1 }), T);
    r = detect(r.next, base({ state: 'in', hs: 0 }), T + 5_000);
    assert.equal(r.alerts.length, 0);
    r = detect(r.next, base({ state: 'in', hs: 0 }), T + 30_000);
    assert.equal(r.alerts.length, 0);
  });

  await t('buteur connu après le délai : mise à jour (remplacée sur l\'app iPhone, jamais envoyée en web)', () => {
    const T = 1_000_000;
    let st = { s: 'in', h: 0, a: 0, ht: false, red: 0, ev: 0 };
    let r = detect(st, base({ state: 'in', hs: 1 }), T);
    r = detect(r.next, base({ state: 'in', hs: 1 }), T + 25_000);
    assert.equal(r.alerts[0].body, 'Paris Saint-Germain 1 – 0 Marseille');
    const tag = r.alerts[0].tag;
    st = r.next;
    r = detect(st, base({ state: 'in', hs: 1, scoring: [{ teamId: '160', kind: 'goal', clock: "80'" }] }), T + 30_000);
    assert.equal(r.alerts.length, 0, 'action sans joueur : on attend encore');
    st = r.next;
    r = detect(st, base({ state: 'in', hs: 1, scoring: [{ teamId: '160', kind: 'goal', player: 'Junior Kroupi', clock: "80'" }] }), T + 35_000);
    assert.equal(r.alerts.length, 1);
    assert.equal(r.alerts[0].silent, true);
    assert.equal(r.alerts[0].update, true);
    assert.equal(r.alerts[0].tag, tag);
    assert.equal(r.alerts[0].body, "80' Junior Kroupi\nParis Saint-Germain 1 – 0 Marseille");
    r = detect(r.next, base({ state: 'in', hs: 1, scoring: [{ teamId: '160', kind: 'goal', player: 'Junior Kroupi', clock: "80'" }] }), T + 40_000);
    assert.equal(r.alerts.length, 0, 'une seule mise à jour');
  });

  await t('but contre son camp : équipe qui en profite + mention c.s.c.', () => {
    const { alerts } = detect({ s: 'in', h: 0, a: 0, ht: false, red: 0, ev: 0 }, base({ state: 'in', hs: 1, scoring: [{ teamId: '160', kind: 'owngoal', player: 'E. Topçu', clock: "49'" }] }));
    assert.equal(alerts[0].title, '⚽️ Paris Saint-Germain marque !');
    assert.equal(alerts[0].body, "49' E. Topçu (c.s.c.)\nParis Saint-Germain 1 – 0 Marseille");
  });
  await t('compositions officielles : chaque abonné reçoit le onze de son équipe', () => {
    const m = { id: 'ldn-1', sport: 'football', home: { id: '465', name: 'Turquie' }, away: { id: '478', name: 'France' } };
    const xi = (n) => Array.from({ length: 11 }, (_, i) => `${n}${i + 1}`);
    const a = lineupsAlert(m, [{ teamId: '465', name: 'Turquie', formation: '5-3-2', starters: xi('T') }, { teamId: '478', name: 'France', formation: '4-3-3', starters: xi('F') }]);
    assert.equal(a.title, '📋 Compositions · Turquie – France');
    assert.match(a.bodyByTeam['football:478'], /^France \(4-3-3\) : F1, F2/);
    assert.deepEqual(a.teamKeys, ['football:465', 'football:478']);
  });

  await t('compositions incomplètes : pas de notification', () => {
    const m = { id: 'x', sport: 'rugby', home: { id: '9', name: 'France' }, away: { id: '5', name: 'Afrique du Sud' } };
    assert.equal(lineupsAlert(m, [{ teamId: '9', name: 'France', starters: ['A', 'B'] }]), null);
  });
  await t('joueur suivi : le but porte son identifiant et un titre à son nom', () => {
    const { alerts } = detect({ s: 'in', h: 0, a: 0, ht: false, red: 0, ev: 0 }, base({ state: 'in', hs: 1, scoring: [{ teamId: '160', kind: 'goal', player: 'O. Dembélé', playerId: '231388', clock: "23'" }] }));
    assert.deepEqual(alerts[0].scorer, { key: 'football:231388', title: '⚽️ O. Dembélé marque !' });
  });

  await t('récap du matin : matchs des équipes favorites et des équipes des joueurs suivis', () => {
    const k = Date.parse('2026-11-21T20:10:00Z');
    const ms = [
      { kickoff: k, sport: 'rugby', comp: 'Championnat des Nations', home: { id: '9', name: 'France' }, away: { id: '10', name: 'Argentine' } },
      { kickoff: Date.parse('2026-11-21T14:00:00Z'), sport: 'football', comp: 'Ligue 1', home: { id: '6851', name: 'Paris FC' }, away: { id: '7', name: 'Angers' } },
      { kickoff: k, sport: 'football', comp: 'Ligue 1', home: { id: '1', name: 'Lens' }, away: { id: '2', name: 'Nice' } },
    ];
    const r = recapFor(['rugby:9', 'p:football:271137@football:6851'], ms);
    assert.equal(r.title, "📅 Aujourd'hui · 2 matchs");
    assert.equal(r.body, '15 h · Paris FC – Angers\n21 h 10 · France – Argentine (rugby)');
    assert.equal(recapFor(['football:999'], ms), null);
  });

  await t('match suivi à l\'unité : ni équipe ni récap, seulement son identifiant', () => {
    const entries = ['football:160', 'm:q-cdm-740123', 'p:football:1@football:6851'];
    assert.deepEqual([...teamKeysOf(entries)], ['football:160', 'football:6851']);
    assert.deepEqual([...matchIdsOf(entries)], ['q-cdm-740123']);
    assert.equal(recapFor(['m:l1-1'], [{ kickoff: 0, sport: 'football', comp: 'Ligue 1', home: { id: '1', name: 'A' }, away: { id: '2', name: 'B' } }]), null);
  });

  await t('niveaux par équipe : passent avant les préférences générales', () => {
    const entries = ['football:176', 'football:83', 'football:160', 'l:football:83=final', 'l:football:160=none', 'p:football:1@football:160'];
    const lv = levelsOf(entries);
    assert.equal(levelWants(lv.get('football:83'), 'score', true), false);
    assert.equal(levelWants(lv.get('football:83'), 'fulltime', false), true);
    assert.equal(levelWants(lv.get('football:176'), 'red', false), false);
    assert.equal(levelWants('goals', 'score', true), true);
    assert.equal(levelWants('goals', 'lineups', true), false);
    assert.equal(levelWants('none', 'fulltime', true), false);
    assert.deepEqual([...teamKeysOf(entries.slice(0, 5))], ['football:176', 'football:83']);
    assert.ok(teamKeysOf(entries).has('football:160')); // joueur suivi : son équipe reste surveillée
  });

  return failed;
}
