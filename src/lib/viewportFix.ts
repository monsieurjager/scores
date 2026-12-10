/**
 * Contournement d'un bug d'iOS (WebKit) : après la fermeture du clavier ou au retour de l'app
 * au premier plan, les éléments fixés en bas (barre d'onglets) peuvent rester décalés au milieu
 * de l'écran. On force le navigateur à recalculer leur position.
 */
let pending = 0;

function relayout() {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    // Le défilement « sur place » remet la fenêtre et les éléments fixes d'aplomb
    window.scrollTo(window.scrollX, window.scrollY);
    const bar = document.querySelector<HTMLElement>('.tabbar');
    if (bar) {
      bar.style.transform = 'translateZ(0)';
      void bar.offsetHeight; // relecture : oblige un nouveau calcul de mise en page
      bar.style.transform = '';
    }
  });
}

export function installViewportFix() {
  if (typeof window === 'undefined') return;
  // Clavier refermé : champ qui perd le focus, puis fenêtre visible qui retrouve sa hauteur
  document.addEventListener('focusout', () => setTimeout(relayout, 60));
  window.visualViewport?.addEventListener('resize', relayout);
  // Retour au premier plan, rotation
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && relayout());
  window.addEventListener('pageshow', relayout);
  window.addEventListener('orientationchange', () => setTimeout(relayout, 300));
}
