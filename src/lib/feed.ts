// Fil du match (football) : les actions décrites par ESPN en anglais, rendues en français et triées par importance.
import type { FeedItem, FeedKind } from '../types';

export interface EspnComment {
  sequence?: number;
  time?: { value?: number; displayValue?: string };
  text?: string;
  play?: { type?: { type?: string }; period?: { number?: number }; clock?: { value?: number }; team?: { displayName?: string }; participants?: { athlete?: { displayName?: string } }[] };
}
type Side = { id: string; name: string };

/** « de Lionel », « d'Isaac » */
const de = (n: string) => (/^[AEIOUÀÂÄÉÈÊËÎÏÔÖÛÜØÅ]/i.test(n) ? `d'${n}` : `de ${n}`);
const cut = (s?: string) => (s ?? '').replace("'+", '+');

const PLACES: [RegExp, string][] = [
  [/from more than \d+ yards/, 'de très loin'],
  [/difficult angle and long range/, 'de loin, angle fermé'],
  [/from a difficult angle/, 'angle fermé'],
  [/from long range/, 'de loin'],
  [/from outside the box/, 'hors de la surface'],
  [/from very close range/, 'à bout portant'],
  [/six yard box/, 'dans les six mètres'],
  [/from the centre of the box/, 'au cœur de la surface'],
  [/from the left side of the box/, 'côté gauche de la surface'],
  [/from the right side of the box/, 'côté droit de la surface'],
];
const ORIGINS: [RegExp, string][] = [
  [/following a corner/, 'sur corner'],
  [/direct free kick/, 'sur coup franc'],
  [/following a set piece/, 'sur coup de pied arrêté'],
  [/following a fast break/, 'en contre'],
  [/with a through ball/, 'passe en profondeur'],
  [/with a cross/, 'sur un centre'],
];
const first = (list: [RegExp, string][], t: string) => list.find(([r]) => r.test(t))?.[1];

/** « du droit, hors de la surface » */
function shot(t: string): string {
  const how = /right footed/.test(t) ? 'du droit' : /left footed/.test(t) ? 'du gauche' : /\bheader\b/.test(t) ? 'de la tête' : undefined;
  return [how, first(PLACES, t)].filter(Boolean).join(', ');
}

/** Décision de la VAR ; null : formulation inconnue, on n'invente rien. */
function varText(t: string): string {
  const d = /^VAR Decision: (.*)$/.exec(t)?.[1] ?? '';
  if (/^No Goal/.test(d)) return 'But refusé';
  if (/^Goal/.test(d)) return 'But validé';
  if (/^No Penalty/.test(d)) return 'Pas de penalty';
  if (/^Penalty/.test(d)) return 'Penalty accordé';
  if (/^No Red Card/.test(d)) return 'Pas de carton rouge';
  if (/^Red Card/.test(d)) return 'Carton rouge';
  if (/^Card (Upgraded|Changed)/i.test(d)) return 'Carton modifié';
  return 'Décision annulée';
}

const MAJOR = new Set<FeedKind>(['goal', 'shootout', 'penalty', 'penaltyMiss', 'post', 'save', 'var', 'yellow', 'red', 'phase']);

/**
 * Fil complet, du coup d'envoi à la fin. Renvoie null quand ESPN ne décrit pas le jeu
 * (petits matchs : seulement buts, cartons et changements, déjà dans le résumé).
 */
export function toFeed(list: EspnComment[] | undefined, home: Side, away: Side): FeedItem[] | null {
  if (!list?.length) return null;
  const sideId = (n?: string) => (n === home.name ? home.id : n === away.name ? away.id : undefined);
  const other = (id?: string) => (id === home.id ? away.id : id === away.id ? home.id : undefined);
  const nameOf = (id?: string) => (id === home.id ? home.name : id === away.id ? away.name : undefined);
  const out: FeedItem[] = [];
  const score = { [home.id]: 0, [away.id]: 0 };
  let rich = false;
  let period = 1;

  list.forEach((c, i) => {
    const t = c.text ?? '';
    const p = c.play;
    const type = p?.type?.type ?? '';
    const teamId = sideId(p?.team?.displayName);
    const [who, second] = (p?.participants ?? []).map((x) => x.athlete?.displayName);
    if (/^Second Half begins/.test(t)) period = 2;
    else if (/^First Half Extra Time begins/.test(t)) period = 3;
    else if (/^Second Half Extra Time begins/.test(t)) period = 4;
    else if (/^Penalty Shootout begins/.test(t)) period = 5;
    period = p?.period?.number ?? period;
    if (/^(foul|corner-awarded|shot-|offside|handball)/.test(type)) rich = true;

    const add = (kind: FeedKind, title: string, x: Partial<FeedItem> = {}) => {
      const detail = x.detail || undefined;
      out.push({ id: `f${c.sequence ?? i}-${i}`, kind, clock: cut(c.time?.displayValue), seconds: c.time?.value ?? p?.clock?.value ?? 0, period, teamId, player: who, title, major: MAJOR.has(kind), ...x, detail });
    };
    const pass = second && /Assisted by/.test(t) ? `passe ${de(second)}` : undefined;
    const line = (...xs: (string | undefined)[]) => xs.filter(Boolean).join(' · ');

    // Tirs au but
    if (period === 5 && /^penalty---/.test(type)) return add('shootout', type.endsWith('scored') ? 'Tir au but réussi' : /saved/i.test(t) ? 'Tir au but arrêté' : 'Tir au but manqué');
    if (/^goal/.test(type) || type === 'penalty---scored' || type === 'own-goal') {
      if (teamId) score[teamId]++;
      const after = `${score[home.id]}–${score[away.id]}`;
      if (type === 'own-goal') return add('goal', 'But contre son camp', { score: after });
      if (type === 'penalty---scored') return add('goal', 'But sur penalty', { score: after });
      return add('goal', 'But !', { score: after, detail: line(shot(t), pass, first(ORIGINS, t)) });
    }
    if (type === 'penalty---missed' || type === 'penalty---saved') {
      const keeper = /saved.*? by ([^(]+?) \(/.exec(t)?.[1];
      return add('penaltyMiss', keeper || type.endsWith('saved') ? 'Penalty arrêté' : 'Penalty manqué', { detail: keeper ? `par ${keeper}` : undefined });
    }
    if (/^Penalty conceded by/.test(t)) {
      const by = /^Penalty conceded by ([^(]+?) \(/.exec(t)?.[1];
      const to = other(teamId);
      return add('penalty', nameOf(to) ? 'Penalty accordé' : 'Penalty', { teamId: to, player: undefined, detail: by ? `${/handball/.test(t) ? 'main' : 'faute'} ${de(by)}` : undefined });
    }
    if (/^Penalty [^.]+\. .*draws a foul/.test(t)) return; // doublon de la ligne précédente
    if (type === 'shot-hit-woodwork') return add('post', /hits the (left|right) post/.test(t) ? 'Poteau !' : /hits the bar/.test(t) ? 'Barre !' : 'Montant !', { detail: line(shot(t), pass, first(ORIGINS, t)) });
    if (/^Attempt saved/.test(t) || type === 'shot-on-target') {
      const keeper = /saved.*? by ([^(]+?) \(/.exec(t)?.[1];
      return add('save', 'Tir cadré', { detail: line(shot(t), keeper && `arrêt ${de(keeper)}`, first(ORIGINS, t)) });
    }
    if (/^Attempt missed/.test(t) || type === 'shot-off-target') return add('miss', /is close/.test(t) ? 'Tir juste à côté' : /too high/.test(t) ? 'Tir au-dessus' : 'Tir à côté', { detail: line(shot(t), pass, first(ORIGINS, t)) });
    if (/^Attempt blocked/.test(t) || type === 'shot-blocked') return add('block', 'Tir contré', { detail: line(shot(t), first(ORIGINS, t)) });
    if (type === 'corner-awarded') return add('corner', 'Corner', { player: undefined });
    if (type === 'yellow-card') return add('yellow', 'Carton jaune');
    if (type === 'red-card') return add('red', /^Second yellow/.test(t) ? 'Second carton jaune, exclusion' : 'Carton rouge');
    if (type === 'substitution') return add('sub', 'Changement', { detail: second ? `remplace ${second}` : undefined });
    if (type === 'offside') return add('offside', 'Hors-jeu', { player: /\. (.+?) is caught offside/.exec(t)?.[1] ?? who });
    if (type === 'deleted-after-review') return add('var', 'VAR : but annulé');
    if (/^VAR Decision/.test(t)) {
      const label = varText(t);
      const prev = out[out.length - 1];
      if (label === 'But refusé' && out.slice(-6).some((x) => x.kind === 'var' && x.title === 'VAR : but annulé')) return; // même décision, annoncée deux fois
      if (label === 'Penalty accordé' && prev?.kind === 'penalty') return void (prev.detail = line(prev.detail, 'confirmé par la VAR'));
      return add('var', `VAR : ${label.charAt(0).toLowerCase()}${label.slice(1)}`, { player: /carton/i.test(label) ? /\bCard ([^(]+?) \(/.exec(t)?.[1] ?? who : undefined });
    }
    const added = /announced (\d+) minutes? of added time/.exec(t)?.[1];
    if (added === '0') return;
    if (added) return add('added', `${added} minute${added === '1' ? '' : 's'} de temps additionnel`, { teamId: undefined, player: undefined });
    if (/because of an injury/.test(t)) return add('injury', 'Jeu arrêté, joueur blessé', { teamId: sideId(/\(([^()]+)\)\.?$/.exec(t)?.[1]), player: /an injury ([^(]+?) \(/.exec(t)?.[1] });
    const phase =
      /^First Half begins/.test(t) ? "Coup d'envoi"
      : /^First Half ends/.test(t) ? 'Mi-temps'
      : /^Second Half begins/.test(t) ? 'Reprise'
      : /^Second Half ends/.test(t) ? 'Fin du temps réglementaire'
      : /^First Half Extra Time begins/.test(t) ? 'Prolongation'
      : /^First Half Extra Time ends/.test(t) ? 'Mi-temps de la prolongation'
      : /^Second Half Extra Time ends/.test(t) ? 'Fin de la prolongation'
      : /^Penalty Shootout begins/.test(t) ? 'Tirs au but'
      : /^Match ends/.test(t) ? 'Fin du match'
      : undefined;
    if (phase) add('phase', phase, { teamId: undefined, player: undefined, score: phase === "Coup d'envoi" ? undefined : `${score[home.id]}–${score[away.id]}` });
  });
  if (!rich) return null;
  // « Fin du temps réglementaire » suivi de « Fin du match » : une seule ligne
  return out.filter((x, i) => !(x.title === 'Fin du temps réglementaire' && out.slice(i + 1).some((y) => y.title === 'Fin du match') && !out.slice(i + 1).some((y) => y.period > 2)));
}

// ---------------------------------------------------------------- courbe de pression

const WEIGHT: Partial<Record<FeedKind, number>> = { goal: 4, penalty: 3, penaltyMiss: 3, post: 3.5, save: 3, miss: 2, block: 1.5, corner: 1, offside: 0.4 };

export interface Pressure {
  /** Par minute de jeu : > 0 domicile, < 0 extérieur, entre −1 et 1. */
  bins: number[];
  /** Longueur de l'axe, temps additionnel compris. */
  total: number;
  /** Fin de chaque période sur l'axe (mi-temps…). */
  breaks: number[];
  /** Part du domicile dans les actions dangereuses du match, en %. */
  homeShare: number;
  /** Position sur l'axe d'une action. */
  at: (x: { clock: string; seconds: number; period?: number }) => number;
}

const START = [0, 45, 90, 105];
const LEN = [45, 45, 15, 15];

/** Qui pousse, minute par minute : tirs, corners et hors-jeu pondérés, puis lissés sur quelques minutes. */
export function pressure(feed: FeedItem[], homeId: string, live: boolean): Pressure | null {
  const parse = (clock: string, seconds: number): [number, number] => {
    const m = /^(\d+)'?(?:\+(\d+))?/.exec(clock);
    return m ? [Number(m[1]), Number(m[2] ?? 0)] : [Math.ceil(seconds / 60), 0];
  };
  const periodOf = (min: number, extra: number) => (min <= 45 ? 1 : min <= 90 ? 2 : min <= 105 ? (extra || min > 90 ? 3 : 2) : 4);
  const played = feed.filter((x) => x.period <= 4);
  if (!played.length) return null;
  const last = Math.max(...played.map((x) => x.period));
  // Temps additionnel réellement joué, par période
  const extra = [0, 0, 0, 0];
  for (const x of played) {
    const [, e] = parse(x.clock, x.seconds);
    extra[x.period - 1] = Math.max(extra[x.period - 1], e);
  }
  const offset = (p: number) => LEN.slice(0, p - 1).reduce((s, l, i) => s + l + extra[i], 0);
  const at: Pressure['at'] = (x) => {
    const [min, e] = parse(x.clock, x.seconds);
    const p = Math.min(4, x.period ?? periodOf(min, e));
    return offset(p) + Math.min(LEN[p - 1], Math.max(0, min - START[p - 1])) + e;
  };
  const periods = Math.max(2, last);
  const total = offset(periods) + LEN[periods - 1] + extra[periods - 1];
  const now = live ? Math.max(...played.map(at)) : total;
  const raw = new Array<number>(Math.ceil(total)).fill(0);
  let up = 0;
  let down = 0;
  for (const x of played) {
    const w = WEIGHT[x.kind];
    if (!w || !x.teamId) continue;
    if (x.teamId === homeId) up += w;
    else down += w;
    raw[Math.min(raw.length - 1, Math.max(0, Math.ceil(at(x)) - 1))] += x.teamId === homeId ? w : -w;
  }
  if (!raw.some(Boolean)) return null;
  const SIGMA = 2.2;
  const smooth = raw.map((_, i) => raw.reduce((s, v, j) => (v ? s + v * Math.exp(-((i - j) ** 2) / (2 * SIGMA ** 2)) : s), 0));
  const max = Math.max(4, ...smooth.map(Math.abs));
  const bins = smooth.slice(0, Math.max(1, Math.ceil(now))).map((v) => v / max);
  return { bins, total, breaks: Array.from({ length: periods - 1 }, (_, i) => offset(i + 2)), homeShare: Math.round((up / (up + down || 1)) * 100), at };
}
