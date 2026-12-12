import { describe, expect, it } from 'vitest';
import { rugbyMinute } from './rugbyClock';

const K = Date.parse('2026-12-12T20:00:00Z');
const at = (min: number) => K + min * 60_000;

describe('minute estimée du rugby (ESPN ne la donne pas)', () => {
  it('1re mi-temps : minutes écoulées depuis le coup d\'envoi', () => {
    expect(rugbyMinute(1, K, at(0))).toBe("1'");
    expect(rugbyMinute(1, K, at(23))).toBe("23'");
  });
  it('1re mi-temps terminée sur le terrain mais pas encore en pause : « 40+ »', () => {
    expect(rugbyMinute(1, K, at(44))).toBe('40+');
  });
  it('2e mi-temps : démarre vers 41 après la pause estimée', () => {
    expect(rugbyMinute(2, K, at(58))).toBe("41'");
    expect(rugbyMinute(2, K, at(78))).toBe("59'");
    expect(rugbyMinute(2, K, at(115))).toBe('80+');
  });
  it('la minute du dernier fait de match sert de plancher', () => {
    expect(rugbyMinute(2, K, at(60), 49)).toBe("49'");
    expect(rugbyMinute(1, K, at(5), 12)).toBe("12'");
  });
});
