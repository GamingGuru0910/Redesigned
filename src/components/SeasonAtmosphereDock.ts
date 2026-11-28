import {
  SEASON_ATMOSPHERES,
  SEASON_ORDER,
  type Disposable,
  type SeasonAtmosphere,
  type SeasonId,
} from '../types/motion';

export interface SeasonAtmosphereDockOptions {
  mountBefore: HTMLElement;
  initialSeason: SeasonId;
  onSelectSeason: (seasonId: SeasonId) => void;
}

/**
 * Compact, collapsible Six-Season Atmosphere Dock synced directly to the
 * 3D Eco-Pavilion lighting, fog, rim accents, and particles.
 * Uses clean translucent rgba surfaces (no backdrop-filter over WebGL)
 * and static color swatches (zero pulsating dots).
 */
export class SeasonAtmosphereDock implements Disposable {
  private readonly root: HTMLElement;
  private readonly buttons = new Map<SeasonId, HTMLButtonElement>();
  private readonly metaLabel: HTMLElement;
  private readonly barBody: HTMLElement;
  private readonly toggleBtn: HTMLButtonElement;
  private collapsed = false;
  private activeSeason: SeasonId;
  private disposed = false;

  constructor(options: SeasonAtmosphereDockOptions) {
    this.activeSeason = options.initialSeason;

    const root = document.createElement('div');
    root.id = 'seasonAtmosphereDock';
    root.className = 'sr-season-dock relative z-10 w-full max-w-6xl mx-auto mt-5 mb-2';
    this.root = root;

    const headerRow = document.createElement('div');
    headerRow.className = 'flex items-center justify-between gap-3 mb-2 px-1';

    const metaWrap = document.createElement('div');
    metaWrap.className = 'flex items-center gap-2 text-xs text-white/90 min-w-0';

    const metaLabel = document.createElement('span');
    metaLabel.className = 'font-medium tracking-tight truncate';
    this.metaLabel = metaLabel;
    metaWrap.appendChild(metaLabel);

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'sr-dock-toggle text-xs font-medium text-white/85 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer';
    toggleBtn.setAttribute('aria-expanded', 'true');
    toggleBtn.textContent = 'Hide 3D Seasons';
    toggleBtn.addEventListener('click', this.handleToggleCollapse);
    this.toggleBtn = toggleBtn;

    headerRow.append(metaWrap, toggleBtn);

    const barBody = document.createElement('div');
    barBody.className = 'sr-season-bar flex items-center gap-1.5 overflow-x-auto p-1.5 rounded-2xl';
    barBody.setAttribute('role', 'tablist');
    barBody.setAttribute('aria-label', 'Switch Shororitu 3D Season Atmosphere');
    this.barBody = barBody;

    SEASON_ORDER.forEach((seasonId) => {
      const season = SEASON_ATMOSPHERES[seasonId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.dataset.season = seasonId;
      btn.className = 'sr-season-btn inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors';
      btn.innerHTML = `
        <span class="sr-season-swatch" style="background:${season.swatchHex}" aria-hidden="true"></span>
        <span>${season.name}</span>
        <span class="sr-season-en text-[11px] opacity-75 hidden sm:inline">${season.english}</span>
      `;
      btn.addEventListener('click', () => {
        options.onSelectSeason(seasonId);
      });
      barBody.appendChild(btn);
      this.buttons.set(seasonId, btn);
    });

    root.append(headerRow, barBody);

    const parent = options.mountBefore.parentElement;
    if (parent) {
      parent.insertBefore(root, options.mountBefore);
    }

    this.syncUI(SEASON_ATMOSPHERES[this.activeSeason]);
  }

  public setActiveSeason(seasonId: SeasonId): void {
    this.activeSeason = seasonId;
    this.syncUI(SEASON_ATMOSPHERES[seasonId]);
  }

  private syncUI(season: SeasonAtmosphere): void {
    this.metaLabel.textContent = `3D Atmosphere · ${season.name} (${season.english}, ${season.months}) · Click sculpture to pulse`;
    this.buttons.forEach((btn, id) => {
      const isSelected = id === season.id;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });
  }

  private handleToggleCollapse = (): void => {
    this.collapsed = !this.collapsed;
    this.barBody.classList.toggle('hidden', this.collapsed);
    this.toggleBtn.setAttribute('aria-expanded', String(!this.collapsed));
    this.toggleBtn.textContent = this.collapsed ? 'Show 3D Seasons' : 'Hide 3D Seasons';
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.toggleBtn.removeEventListener('click', this.handleToggleCollapse);
    this.buttons.clear();
    this.root.remove();
  }
}
