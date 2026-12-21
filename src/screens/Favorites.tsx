import { usePlayers } from '../lib/players';
import { fixLogo } from '../lib/logos';
import { useMemo, useState } from 'preact/hooks';
import { COMPETITIONS } from '../config/competitions';
import { useFavorites, isFavMatch, toFav, type Fav } from '../lib/favorites';
import { useFollowedMatches } from '../lib/followedMatches';
import { useMatch } from '../lib/matchStore';
import type { Match } from '../types';
import { useTeams } from '../hooks/useTeams';
import { useUpcoming } from '../hooks/useUpcoming';
import { Crest, Empty, ScoreCard, sizedLogo } from '../components/ui';
import { Group, Row } from '../components/ios';
import { pushSheet } from '../lib/matchStore';
import { isNationalTeam } from '../lib/teams';
import { IconPlus, IconSearch, IconStar } from '../components/icons';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const sportLabel = (f: { sport: string }) => (f.sport === 'rugby' ? 'Rugby' : 'Foot');

function TeamLogo({ logo, name }: { logo?: string; name: string }) {
  return logo ? <img class="crest" style={{ '--s': '34px' }} src={sizedLogo(logo, 34)} width={34} height={34} alt="" loading="lazy" decoding="async" crossOrigin="anonymous" /> : <span class="crest crest-fallback" style={{ '--s': '34px' }}>{name.slice(0, 3).toUpperCase()}</span>;
}

function StarButton({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button class={`star-btn${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} onClick={onClick}>
      <IconStar filled={on} />
    </button>
  );
}

/** Feuille plein écran : recherche et choix des équipes favorites. */
function TeamPicker({ onClose }: { onClose: () => void }) {
  const { teams, error, retry } = useTeams(true);
  const { keys, toggle } = useFavorites();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const n = norm(q.trim());
    return (teams ?? []).filter((e) => !n || norm(`${e.team.name} ${e.alias ?? ''}`).includes(n));
  }, [teams, q]);

  return (
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Ajouter une équipe">
      <div class="sheet-head">
        <h2>Ajouter une équipe</h2>
        <button class="pill-btn glass" onClick={onClose}>
          Terminé
        </button>
      </div>
      <label class="search glass">
        <IconSearch />
        <input type="search" placeholder="Rechercher une équipe" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} autocapitalize="off" autocomplete="off" autocorrect="off" enterkeyhint="search" />
      </label>
      <div class="sheet-body">
        {error && <Empty error title="Impossible de charger les équipes" text="Vérifie ta connexion, puis réessaie." action="Réessayer" onAction={retry} />}
        {!error && !teams && (
          <ul class="cards" aria-busy="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <li class="card team-row" key={i}>
                <div class="skeleton skeleton-line" style={{ margin: 0 }} />
              </li>
            ))}
          </ul>
        )}
        {teams && list.length === 0 && <Empty title="Aucune équipe" text="Essaie un autre nom." />}
        {teams && list.length > 0 && (
          <ul class="cards">
            {list.map((e) => {
              const f = toFav(e.sport, e.team);
              const on = keys.has(f.key);
              return (
                <li class="card team-row" key={f.key}>
                  <TeamLogo logo={fixLogo(f.sport, f.id, f.logo, isNationalTeam(f.sport, f.id))} name={f.name} />
                  <div class="team-row-text">
                    <span class="team-name">{f.name}</span>
                    <span class="muted small">{sportLabel(f)}</span>
                  </div>
                  <StarButton on={on} label={on ? `Retirer ${f.name} des favoris` : `Ajouter ${f.name} aux favoris`} onClick={() => toggle(f)} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Match suivi : version en direct si elle est chargée, sinon celle enregistrée au moment du suivi. */
function FollowedCard({ m }: { m: Match }) {
  const live = useMatch(m.id);
  return <ScoreCard m={live ?? m} />;
}

export function Favorites() {
  const { favs, keys, toggle } = useFavorites();
  const { players, toggle: togglePlayer } = usePlayers();
  const [picking, setPicking] = useState(false);
  const followed = useFollowedMatches();
  const upcoming = useUpcoming(favs.length > 0 || players.length > 0);
  const nextFav = (upcoming ?? []).filter((m) => isFavMatch(m, keys) && !followed.ids.has(m.id)).slice(0, 6);
  const openTeam = (f: Fav) => pushSheet({ type: 'team', sport: f.sport, team: { id: f.id, name: f.name, short: f.name.slice(0, 3).toUpperCase(), logo: fixLogo(f.sport, f.id, f.logo, isNationalTeam(f.sport, f.id)), color: f.color }, national: isNationalTeam(f.sport, f.id) });
  const chevron = (
    <svg class="ig-chev" width="9" height="15" viewBox="0 0 9 15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M1.5 1.5l6 6-6 6" />
    </svg>
  );

  return (
    <main class="screen screen-plain favorites">
      <div class="large-title">
        <h1>Favoris</h1>
      </div>

      {followed.matches.length > 0 && (
        <section class="section">
          <h2 class="section-title">Matchs suivis</h2>
          <ul class="live-list">
            {followed.matches.map((m) => (
              <FollowedCard key={m.id} m={m} />
            ))}
          </ul>
          <p class="ig-foot">Buts uniquement, en notification silencieuse. Retire un match avec la cloche, sur sa page.</p>
        </section>
      )}

      {favs.length === 0 && players.length === 0 ? (
        <Empty title="Aucun favori" text="Choisis tes équipes : leurs matchs remontent en premier sur l'écran Scores, et tu peux recevoir leurs alertes." action="Ajouter une équipe" onAction={() => setPicking(true)} />
      ) : (
        <>
          {nextFav.length > 0 && (
            <section class="section">
              <h2 class="section-title">Prochains matchs</h2>
              <ul class="live-list">
                {nextFav.map((m) => (
                  <ScoreCard key={m.id} m={m} />
                ))}
              </ul>
            </section>
          )}

          <Group title={`Mes équipes · ${favs.length}`}>
            {favs.map((f: Fav) => (
              <Row
                key={f.key}
                icon={<TeamLogo logo={fixLogo(f.sport, f.id, f.logo, isNationalTeam(f.sport, f.id))} name={f.name} />}
                label={f.name}
                detail={sportLabel(f)}
                onClick={() => openTeam(f)}
                right={
                  <span class="ig-right" onClick={(e) => e.stopPropagation()}>
                    <StarButton on label={`Retirer ${f.name} des favoris`} onClick={() => toggle(f)} />
                  </span>
                }
              />
            ))}
            <Row
              icon={
                <span class="ig-ico" style={{ background: '#0a84ff' }} aria-hidden="true">
                  <IconPlus />
                </span>
              }
              label="Ajouter une équipe"
              tone="action"
              onClick={() => setPicking(true)}
            />
          </Group>

          <Group title={`Mes joueurs · ${players.length}`} footer={players.length === 0 ? 'Pour suivre un joueur, touche-le sur une composition, dans un effectif ou parmi les meilleurs buteurs.' : 'Tu es alerté de leurs buts et essais, même quand tu ne suis pas leur équipe.'}>
            {players.length === 0 ? (
              <Row icon={<span class="ig-ico" style={{ background: '#636366' }} aria-hidden="true">{chevron}</span>} label="Aucun joueur suivi" />
            ) : (
              players.map((pl) => (
                <Row
                  key={pl.key}
                  icon={<Crest team={pl.team} size={30} />}
                  label={pl.name}
                  detail={pl.team.name}
                  onClick={() => pushSheet({ type: 'player', sport: pl.sport, id: pl.id, name: pl.name, team: pl.team })}
                  right={
                    <span class="ig-right" onClick={(e) => e.stopPropagation()}>
                      <StarButton on label={`Ne plus suivre ${pl.name}`} onClick={() => togglePlayer(pl)} />
                    </span>
                  }
                />
              ))
            )}
          </Group>
        </>
      )}

      {picking && <TeamPicker onClose={() => setPicking(false)} />}
    </main>
  );
}
