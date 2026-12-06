import { describe, expect, it } from 'vitest';
import { fixLogo, initials } from './logos';

describe('logos', () => {
  it('jamais de drapeau pour un club (erreurs ESPN : Perpignan, Vannes)', () => {
    expect(fixLogo('rugby', '25920', 'https://a.espncdn.com/i/teamlogos/countries/500/usa.png', false)).toBeUndefined();
    expect(fixLogo('rugby', '289337', 'https://a.espncdn.com/i/teamlogos/countries/500/van.png', false)).toBeUndefined();
  });
  it('les sélections gardent leur drapeau', () => {
    expect(fixLogo('football', '478', 'https://a.espncdn.com/i/teamlogos/countries/500/fra.png', true)).toBe('https://a.espncdn.com/i/teamlogos/countries/500/fra.png');
  });
  it('club en double chez ESPN : logo repris de son autre identifiant', () => {
    expect(fixLogo('rugby', '289546', undefined, false)).toBe('https://a.espncdn.com/i/teamlogos/rugby/teams/500/25922.png');
    expect(fixLogo('rugby', '289852', '', false)).toBe('https://a.espncdn.com/i/teamlogos/rugby/teams/500/143736.png');
  });
  it('logo normal inchangé (et en https)', () => {
    expect(fixLogo('football', '160', 'http://a.espncdn.com/i/teamlogos/soccer/500/160.png', false)).toBe('https://a.espncdn.com/i/teamlogos/soccer/500/160.png');
  });
  it('initiales des clubs sans logo', () => {
    expect(initials('US Montauban')).toBe('USM');
    expect(initials('RC Vannes')).toBe('RCV');
    expect(initials('Perpignan')).toBe('PER');
    expect(initials('Aviron Bayonnais')).toBe('AVI');
  });
});
