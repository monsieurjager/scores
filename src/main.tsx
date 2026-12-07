import { render } from 'preact';
import { useState } from 'preact/hooks';
import './styles.css';
import { Today } from './screens/Today';
import { Favorites } from './screens/Favorites';
import { Upcoming } from './screens/Upcoming';
import { IconCalendar, IconScores, IconSliders, IconStar } from './components/icons';
import { MatchDetail } from './components/MatchDetail';
import { closeSheets, popSheet, useSheets } from './lib/matchStore';
import { TeamSheet } from './components/TeamSheet';
import { CompetitionSheet } from './components/CompetitionSheet';
import { SearchSheet } from './components/SearchSheet';
import { PlayerSheet } from './components/PlayerSheet';
import { Settings } from './screens/Settings';
import { applyTheme } from './lib/settings';
import { registerServiceWorker, startUpdateChecks } from './lib/update';
import { isNative, syncAlerts } from './lib/alerts';
import { pushSheet } from './lib/matchStore';

type Tab = 'today' | 'avenir' | 'favoris' | 'reglages';
const TABS: { id: Tab; label: string; icon: (p: { filled?: boolean }) => preact.JSX.Element }[] = [
  { id: 'today', label: 'Scores', icon: IconScores },
  { id: 'avenir', label: 'À venir', icon: IconCalendar },
  { id: 'favoris', label: 'Favoris', icon: IconStar },
  { id: 'reglages', label: 'Réglages', icon: IconSliders },
];

function App() {
  const [tab, setTab] = useState<Tab>('today');
  // Incrémenté pour revenir à l'accueil de Scores (aujourd'hui, filtre « Tout »).
  const [home, setHome] = useState(0);
  const onTab = (id: Tab) => {
    closeSheets();
    if (id === 'today') {
      // Bouton Scores : toujours retour à l'accueil (aujourd'hui, tous les sports)
      try {
        localStorage.setItem('filter.sport', JSON.stringify('all'));
        localStorage.setItem('filter.comp', JSON.stringify('all'));
      } catch {
        /* stockage indisponible */
      }
      setHome((n) => n + 1);
    }
    setTab(id);
    window.scrollTo({ top: 0, behavior: tab === id ? 'smooth' : 'auto' });
  };
  const sheets = useSheets();
  const top = sheets[sheets.length - 1];
  const back = sheets.length > 1;
  return (
    <>
      {tab === 'today' && <Today key={home} onUpcoming={() => onTab('avenir')} />}
      {tab === 'avenir' && <Upcoming />}
      {tab === 'favoris' && <Favorites />}
      {tab === 'reglages' && <Settings />}
      {top?.type === 'match' && <MatchDetail key={`m${sheets.length}`} id={top.id} onClose={popSheet} canGoBack={back} />}
      {top?.type === 'team' && <TeamSheet key={`t${sheets.length}`} sport={top.sport} team={top.team} national={top.national} onBack={popSheet} canGoBack={back} />}
      {top?.type === 'player' && <PlayerSheet key={`p${sheets.length}`} {...top} canGoBack={back} onBack={popSheet} />}
      {top?.type === 'search' && <SearchSheet key={`s${sheets.length}`} onBack={popSheet} canGoBack={back} />}
      {top?.type === 'comp' && <CompetitionSheet key={`c${sheets.length}`} id={top.id} onBack={popSheet} canGoBack={back} />}
      <nav class="tabbar glass" aria-label="Navigation principale">
        {TABS.map((t) => (
          <button key={t.id} class="tab" aria-label={t.label} aria-current={tab === t.id ? 'page' : undefined} onClick={() => onTab(t.id)}>
            <t.icon />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}

applyTheme();
// Directions artistiques à comparer (?da=apple | fotmob | athletic | score | google) — temporaire
{
  // Style Apple Sports par défaut ; ?da=… permet encore de comparer
  const da = (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('da') : null) ?? 'apple';
  const FONTS: Record<string, string> = { athletic: 'Newsreader:opsz,wght@6..72,500;6..72,600', google: 'Roboto:wght@400;500;700', score: 'Inter+Tight:wght@500;700;800' };
  if (da) {
    document.documentElement.setAttribute('data-da', da);
    document.documentElement.setAttribute('data-theme', da === 'athletic' || da === 'google' ? 'light' : 'dark');
    if (FONTS[da]) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = `https://fonts.googleapis.com/css2?family=${FONTS[da]}&display=swap`;
      document.head.appendChild(l);
    }
  }
}
registerServiceWorker();
// Alertes : resynchroniser les équipes suivies quand les favoris changent
window.addEventListener('favorites-changed', () => syncAlerts());
// App iPhone : renvoie équipes et préférences à chaque ouverture (jetons Apple éventuellement renouvelés)
if (isNative()) syncAlerts();
// Ouverture depuis une notification : détail du match (?match=… au lancement, ou message du service worker)
const fromNotif = new URLSearchParams(location.search).get('match');
if (fromNotif) {
  pushSheet({ type: 'match', id: fromNotif });
  history.replaceState(null, '', location.pathname);
}
navigator.serviceWorker?.addEventListener('message', (e: MessageEvent) => {
  if (e.data?.type === 'open-match' && typeof e.data.id === 'string') pushSheet({ type: 'match', id: e.data.id });
});
startUpdateChecks();
render(<App />, document.getElementById('app')!);
