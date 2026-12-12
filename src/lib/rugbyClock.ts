/**
 * ESPN ne transmet pas la minute du rugby en direct : l'horloge reste figée à « 1' » (valeur 0).
 * On l'estime d'après l'heure du coup d'envoi et la mi-temps en cours (donnée, elle, fiable),
 * en s'appuyant sur la minute du dernier fait de match connu comme plancher.
 *  - 1re mi-temps : minutes écoulées depuis le coup d'envoi (40 au plus, puis « 40+ »)
 *  - 2e mi-temps : 40 + minutes écoulées depuis la reprise (pause estimée à 15 min, arrêts de jeu compris)
 */
const BREAK = 15; // mi-temps (10 à 15 min) + arrêts de jeu de la 1re mi-temps (~5 min) ≈ 20 min après la minute 40 ; on garde une valeur médiane
const FIRST_HALF_STOPPAGES = 4;

export function rugbyMinute(period: number, kickoffMs: number, nowMs: number, lastEventMinute = 0): string {
  const elapsed = Math.max(0, (nowMs - kickoffMs) / 60_000);
  let m: number;
  if (period <= 1) {
    m = Math.min(Math.max(1, Math.round(elapsed)), 40 + 1);
    m = Math.max(m, Math.min(lastEventMinute, 43));
    return m > 40 ? "40+" : `${m}'`;
  }
  m = 40 + Math.round(elapsed - 40 - FIRST_HALF_STOPPAGES - BREAK);
  m = Math.min(Math.max(41, m), 81);
  m = Math.max(m, Math.min(lastEventMinute, 83));
  return m > 80 ? "80+" : `${m}'`;
}
