import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { COMPETITIONS, isNational } from '../config/competitions';
import { resetSettings, updateSettings, useSettings, type Settings as S } from '../lib/settings';
import { BUILD_DATE, checkForUpdate, clearOfflineCache } from '../lib/update';
import { makeCode, readCode, restore } from '../lib/backup';
import { useOnline } from '../hooks/useOnline';
import { useFavorites } from '../lib/favorites';
import { usePlayers } from '../lib/players';
import { CompLogo, Crest } from '../components/ui';
import { fixLogo } from '../lib/logos';
import { isNationalTeam } from '../lib/teams';
import { Group, Icon, Row, Switch } from '../components/ios';
import { alertsAvailable, disableAlerts, enableAlerts, isNative, isStandalone, pushSupported, sendTestAlert, syncAlerts } from '../lib/alerts';
import type { AlertLevel, AlertSettings } from '../lib/settings';

// ---------------------------------------------------------------- briques « Réglages iOS »

const I = {
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  lineup: 'M9 3h6v3H9zM6 5H5v16h14V5h-1M9 11h6M9 15h4',
  ball: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7.5l3.6 2.6-1.4 4.2H9.8L8.4 10.1z',
  play: 'M8 5v14l11-7z',
  pause: 'M8 5v14M16 5v14',
  flag: 'M5 21V4h12l-2.5 4L17 12H5',
  card: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1',
  phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2M11 18h2',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  send: 'M21 3L10 14M21 3l-7 18-4-8-8-4z',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 21h8M10 17h4v4h-4z',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
  wifi: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.1',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  reset: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v6M12 7.5v.1',
} as const;

// ---------------------------------------------------------------- alertes

const ALERT_PREFS: { key: Exclude<keyof AlertSettings, 'enabled' | 'live' | 'teams'>; label: string; detail?: string; icon: string; bg: string }[] = [
  { key: 'goals', label: 'Buts et essais', detail: 'Et ceux de tes joueurs suivis', icon: I.ball, bg: '#30d158' },
  { key: 'kickoff', label: "Coup d'envoi", icon: I.play, bg: '#0a84ff' },
  { key: 'halftime', label: 'Mi-temps', icon: I.pause, bg: '#5e5ce6' },
  { key: 'fulltime', label: 'Fin de match', icon: I.flag, bg: '#64d2ff' },
  { key: 'red', label: 'Cartons rouges', icon: I.card, bg: '#ff453a' },
  { key: 'lineups', label: 'Compositions officielles', detail: 'Environ 1 h avant le match', icon: I.lineup, bg: '#bf5af2' },
  { key: 'recap', label: 'Récap du matin', detail: 'À 9 h, les matchs du jour', icon: I.sun, bg: '#ff9f0a' },
];

const LEVELS: { id: AlertLevel; label: string }[] = [
  { id: 'all', label: 'Tout' },
  { id: 'goals', label: 'Buts et score final' },
  { id: 'final', label: 'Score final' },
  { id: 'none', label: 'Aucune' },
];

function Alerts() {
  const st = useSettings();
  const { favs } = useFavorites();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const a = st.alerts;
  const native = isNative();
  const canPush = native || (pushSupported() && isStandalone());
  const denied = !native && typeof Notification !== 'undefined' && Notification.permission === 'denied';

  const toggle = async (on: boolean) => {
    setBusy(true);
    setMsg('');
    if (on) {
      const r = await enableAlerts();
      setMsg(r === 'ok' ? 'Alertes activées.' : r === 'denied' ? 'Notifications refusées : autorise-les dans Réglages iPhone → Notifications → Scores.' : r === 'unsupported' ? 'Ton appareil ne permet pas les alertes web.' : 'Activation impossible pour le moment. Réessaie plus tard.');
    } else {
      await disableAlerts();
      setMsg('Alertes désactivées.');
    }
    setBusy(false);
  };
  const setLevel = (key: string, level: AlertLevel) => {
    updateSettings({ alerts: { ...a, teams: { ...a.teams, [key]: level } } });
    syncAlerts();
  };
  const setPref = (key: Exclude<keyof AlertSettings, 'enabled' | 'teams'>, on: boolean) => {
    updateSettings({ alerts: { ...a, [key]: on } });
    syncAlerts();
  };

  if (!canPush)
    return (
      <Group title="Alertes" footer="iOS 16.4 ou plus récent.">
        <Row icon={<Icon d={I.bell} bg="#ff453a" />} label="Installer l'app pour les alertes" detail="Dans Safari : Partager → Sur l'écran d'accueil, puis ouvre Scores depuis son icône." />
      </Group>
    );

  const foot = msg || (denied ? 'Notifications bloquées : Réglages iPhone → Notifications → Scores.' : a.enabled && favs.length === 0 ? 'Ajoute des équipes favorites : les alertes ne concernent que leurs matchs.' : 'Uniquement pour les matchs de tes équipes favorites et de tes joueurs suivis.');
  return (
    <>
    <Group title="Alertes" footer={<span role="status">{foot}</span>}>
      <Row icon={<Icon d={I.bell} bg="#ff453a" />} label="Alertes" detail={a.enabled ? 'Activées' : 'Désactivées'} right={<Switch on={a.enabled} label="Alertes" disabled={busy} onChange={toggle} />} />
      {a.enabled && native && <Row icon={<Icon d={I.phone} bg="#1c1c1e" />} label="Activité en direct" detail="Score sur l'écran verrouillé" right={<Switch on={a.live} label="Activité en direct" onChange={(on) => setPref('live', on)} />} />}
      {a.enabled && ALERT_PREFS.map((p) => <Row key={p.key} icon={<Icon d={p.icon} bg={p.bg} />} label={p.label} detail={p.detail} right={<Switch on={a[p.key]} label={p.label} onChange={(on) => setPref(p.key, on)} />} />)}
      {a.enabled && (
        <Row
          icon={<Icon d={I.send} bg="#0a84ff" />}
          label="Envoyer une notification de test"
          tone="action"
          onClick={async () => {
            setMsg('Envoi…');
            setMsg((await sendTestAlert()) ? 'Notification de test envoyée.' : "Échec de l'envoi : désactive puis réactive les alertes.");
          }}
        />
      )}
    </Group>
      {a.enabled && favs.length > 0 && (
        <Group title="Alertes par équipe" footer="« Tout » suit les choix ci-dessus. Les autres niveaux ne concernent que l'équipe.">
          {favs.map((f) => (
            <Row
              key={f.key}
              icon={<Crest team={{ id: f.id, name: f.name, short: f.name.slice(0, 3).toUpperCase(), logo: fixLogo(f.sport, f.id, f.logo, isNationalTeam(f.sport, f.id)) }} size={30} />}
              label={f.name}
              right={
                <select class="ig-select" aria-label={`Alertes pour ${f.name}`} value={a.teams[f.key] ?? 'all'} onChange={(e) => setLevel(f.key, (e.target as HTMLSelectElement).value as AlertLevel)}>
                  {LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              }
            />
          ))}
        </Group>
      )}
    </>
  );
}

// ---------------------------------------------------------------- sauvegarde

function Backup() {
  const [code, setCode] = useState('');
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const data = open && code.trim() ? readCode(code) : null;
  const n = (k: number, w: string) => `${k} ${w}${k > 1 ? 's' : ''}`;
  return (
    <Group title="Sauvegarde" footer={<span role="status">{msg || 'Le code contient tes équipes, joueurs et réglages. Garde-le dans Notes : il permet de tout retrouver après une réinstallation.'}</span>}>
      <Row
        icon={<Icon d={I.copy} bg="#0a84ff" />}
        label="Copier mon code"
        tone="action"
        onClick={async () => {
          const c = makeCode();
          try {
            await navigator.clipboard.writeText(c);
            setMsg('Code copié. Colle-le dans Notes, par exemple.');
          } catch {
            setOpen(true);
            setCode(c);
            setMsg('Copie automatique impossible : sélectionne le code ci-dessus et copie-le.');
          }
        }}
      />
      <Row icon={<Icon d={I.download} bg="#30d158" />} label="Restaurer avec un code" tone="action" onClick={() => setOpen(!open)} />
      {open && (
        <div class="bk">
          <textarea rows={3} aria-label="Code de sauvegarde" placeholder="Colle ton code ici" autocapitalize="off" autocorrect="off" spellcheck={false} value={code} onInput={(e) => setCode((e.target as HTMLTextAreaElement).value)} />
          {code.trim() !== '' && (
            <button
              class="bk-go"
              disabled={!data}
              onClick={() => {
                if (!data) return;
                restore(data);
                setOpen(false);
                setCode('');
                setMsg('Équipes et réglages restaurés.');
              }}
            >
              {data ? `Remplacer par ${n(data.f.length, 'équipe')} et ${n(data.p.length, 'joueur')}` : 'Code illisible ou incomplet'}
            </button>
          )}
        </div>
      )}
    </Group>
  );
}

// ---------------------------------------------------------------- écran

const GROUPS: { title: string; icon: string; bg: string; match: (c: (typeof COMPETITIONS)[number]) => boolean }[] = [
  { title: 'Foot · clubs', icon: I.ball, bg: '#30d158', match: (c) => c.sport === 'football' && !isNational(c) && !c.cup },
  { title: 'Foot · coupes et trophées', icon: I.trophy, bg: '#ff9f0a', match: (c) => c.sport === 'football' && !!c.cup },
  { title: 'Foot · sélections', icon: I.flag, bg: '#0a84ff', match: (c) => c.sport === 'football' && isNational(c) },
  { title: 'Rugby · clubs', icon: I.star, bg: '#bf5af2', match: (c) => c.sport === 'rugby' && !isNational(c) },
  { title: 'Rugby · XV de France', icon: I.flag, bg: '#5e5ce6', match: (c) => c.sport === 'rugby' && isNational(c) },
];

const REFRESH: S['refreshSec'][] = [5, 10, 30, 60];

export function Settings() {
  const st = useSettings();
  const online = useOnline();
  const { favs } = useFavorites();
  const { players } = usePlayers();
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState('');
  const toggleComp = (id: string, on: boolean) => updateSettings({ hiddenComps: on ? st.hiddenComps.filter((x) => x !== id) : [...st.hiddenComps, id] });
  const followed = COMPETITIONS.filter((c) => !st.hiddenComps.includes(c.id)).length;
  const version = BUILD_DATE ? BUILD_DATE.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'développement';

  return (
    <main class="screen screen-plain settings">
      <div class="large-title">
        <h1>Réglages</h1>
      </div>

      <div class="set-hero">
        <div class="set-app">
          <img src="icon-192.png" alt="" width={56} height={56} />
          <div>
            <b>Scores</b>
            <span>
              <i class={online ? 'ok' : 'off'} />
              {online ? 'En ligne' : 'Hors ligne'} · version du {version}
            </span>
          </div>
        </div>
        <div class="set-stats">
          <div>
            <b class="tnum">{favs.length}</b>
            <span>équipe{favs.length > 1 ? 's' : ''}</span>
          </div>
          <div>
            <b class="tnum">{players.length}</b>
            <span>joueur{players.length > 1 ? 's' : ''}</span>
          </div>
          <div>
            <b class="tnum">{followed}</b>
            <span>compétitions</span>
          </div>
          <div>
            <b class={st.alerts.enabled ? 'on' : ''}>{st.alerts.enabled ? 'On' : 'Off'}</b>
            <span>alertes</span>
          </div>
        </div>
      </div>

      {alertsAvailable() && <Alerts />}

      <Group title="Direct" footer="Rafraîchissement des scores, uniquement quand un match est en cours. ESPN garde ses réponses quelques secondes : plus rapide que 5 s n'apporterait rien.">
        <Row
          icon={<Icon d={I.refresh} bg="#30d158" />}
          label="Actualisation"
          right={
            <div class="ig-seg" role="tablist" aria-label="Intervalle d'actualisation">
              {REFRESH.map((v) => (
                <button key={v} role="tab" aria-selected={st.refreshSec === v} onClick={() => updateSettings({ refreshSec: v })}>
                  {v === 60 ? '1 min' : `${v} s`}
                </button>
              ))}
            </div>
          }
        />
      </Group>

      <Group title={`Compétitions · ${followed}/${COMPETITIONS.length}`} footer="Coupe de France et EFL Trophy : jusqu'aux quarts, seuls les matchs avec un club de première division sont affichés. Tous restent visibles sur la fiche de la compétition.">
        {GROUPS.map((g) => {
          const list = COMPETITIONS.filter(g.match);
          const on = list.filter((c) => !st.hiddenComps.includes(c.id)).length;
          const opened = open === g.title;
          return (
            <Fragment key={g.title}>
              <button class={`ig-row tap ig-acc${opened ? ' open' : ''}`} aria-expanded={opened} onClick={() => setOpen(opened ? '' : g.title)}>
                <Icon d={g.icon} bg={g.bg} />
                <span class="ig-text">
                  <span class="ig-label">{g.title}</span>
                </span>
                <span class="ig-value tnum">
                  {on}/{list.length}
                </span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M5 9l7 7 7-7" />
                </svg>
              </button>
              {opened && list.map((c) => <Row key={c.id} icon={<CompLogo id={c.id} size={30} />} label={c.name} right={<Switch on={!st.hiddenComps.includes(c.id)} label={`Suivre ${c.name}`} onChange={(v) => toggleComp(c.id, v)} />} />)}
            </Fragment>
          );
        })}
      </Group>

      <Backup />

      <Group title="Application" footer={msg ? <span role="status">{msg}</span> : undefined}>
        <Row
          icon={<Icon d={I.download} bg="#0a84ff" />}
          label="Rechercher une mise à jour"
          tone="action"
          onClick={async () => {
            setMsg('Recherche…');
            const r = await checkForUpdate(true);
            setMsg(r === 'current' ? 'Tu as la dernière version.' : r === 'error' ? 'Impossible de vérifier (hors ligne ?).' : 'Mise à jour en cours…');
          }}
        />
        <Row
          icon={<Icon d={I.trash} bg="#8e8e93" />}
          label="Vider le cache hors ligne"
          tone="action"
          onClick={async () => {
            await clearOfflineCache();
            setMsg('Cache hors ligne vidé.');
          }}
        />
        <Row
          icon={<Icon d={I.reset} bg="#ff453a" />}
          label="Réinitialiser les réglages"
          tone="danger"
          onClick={() => {
            resetSettings();
            setMsg('Réglages réinitialisés.');
          }}
        />
      </Group>

      <Group title="À propos">
        <Row icon={<Icon d={I.info} bg="#636366" />} label="Données" detail="Scores, compositions et classements fournis par ESPN" />
        <Row icon={<Icon d={I.user} bg="#636366" />} label="Confidentialité" detail="Aucune donnée personnelle envoyée : favoris et réglages restent sur cet appareil" />
      </Group>
    </main>
  );
}
