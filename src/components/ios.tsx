import type { ComponentChildren } from 'preact';

/** Briques façon Réglages iOS : listes groupées, icônes colorées, interrupteurs verts. */
export function Icon({ d, bg }: { d: string; bg: string }) {
  return (
    <span class="ig-ico" style={{ background: bg }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d={d} />
      </svg>
    </span>
  );
}

export function Switch({ on, label, onChange, disabled = false }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button class={`ios-switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

export function Group({ title, footer, children }: { title?: string; footer?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="ig">
      {title && <h2 class="ig-title">{title}</h2>}
      <div class="ig-box">{children}</div>
      {footer && <p class="ig-foot">{footer}</p>}
    </section>
  );
}

export function Row({ icon, label, detail, right, onClick, tone }: { icon?: ComponentChildren; label: ComponentChildren; detail?: ComponentChildren; right?: ComponentChildren; onClick?: () => void; tone?: 'action' | 'danger' }) {
  const body = (
    <>
      {icon}
      <span class="ig-text">
        <span class={`ig-label${tone ? ` ${tone}` : ''}`}>{label}</span>
        {detail && <span class="ig-detail">{detail}</span>}
      </span>
      {right}
    </>
  );
  return onClick ? (
    <div class="ig-row tap" role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick())}>
      {body}
    </div>
  ) : (
    <div class="ig-row">{body}</div>
  );
}

