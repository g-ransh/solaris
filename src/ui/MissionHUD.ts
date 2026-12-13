import * as THREE from 'three';
import { CELESTIAL_CONFIGS, OrbitalEngine } from '../physics/OrbitalEngine';
import { ShuttleFleetManager } from '../scene/ShuttleFleet';
import {
  CameraMode,
  CelestialBodyConfig,
  CelestialId,
  SASMode,
  ShuttleId,
  TimeWarpFactor
} from '../types/simulation';

export interface HUDCallbacks {
  onTimeWarpChange: (warp: TimeWarpFactor) => void;
  onCameraModeChange: (mode: CameraMode) => void;
  onJumpToBody: (id: CelestialId) => void;
  onSelectShuttle: (id: ShuttleId) => void;
  onLaunchShuttle: (id: ShuttleId) => void;
  onInspectMaintenanceShuttle: () => void;
  onSetSASMode: (mode: SASMode) => void;
  onSetTargetBody: (id: CelestialId) => void;
  onToggleAutoTransfer: () => void;
  onToggleOrbitLines: (visible: boolean) => void;
  onBloomStrengthChange: (strength: number) => void;
  onTogglePause: () => void;
  onClosePlanetInspect: () => void;
}

export interface LockTargetInfo {
  name: string;
  worldPosition: THREE.Vector3;
  distanceKm: number;
  relativeSpeedMs: number;
}

type PopoverTab = 'help' | 'fleet' | 'stats' | 'settings' | null;

const IDLE_HIDE_MS = 2500;
const EDGE_REVEAL_PX = 52;
const FLIGHT_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ShiftLeft',
  'ShiftRight',
  'Space'
]);

const ICONS = {
  back: `<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>`,
  search: `<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  help: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  shuttle: `<svg viewBox="0 0 24 24"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>`,
  stats: `<svg viewBox="0 0 24 24"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg>`,
  settings: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
};

export class MissionHUD {
  private readonly root: HTMLElement;
  private readonly callbacks: HUDCallbacks;

  private activePopover: PopoverTab = null;
  private currentWarp: TimeWarpFactor = 1;
  private currentCamMode: CameraMode = 'station_hangar';
  private isPaused = false;
  private orbitLinesVisible = true;
  private bloomStrength = 0.36;
  private showKeyHintCard = true;

  private idleTimer: number | null = null;
  private hudHidden = false;
  private manualHudHidden = false;
  private isPointerLocked = false;
  private isCursorNearEdge = false;
  private isHoveringChrome = false;
  private wasDocked = true;

  private lockTarget: LockTargetInfo | null = null;
  private readonly reticleProjVec = new THREE.Vector3();

  private topLabelEl!: HTMLElement;
  private topValueEl!: HTMLElement;
  private destSelectEl!: HTMLSelectElement;
  private iconButtons = new Map<Exclude<PopoverTab, null>, HTMLButtonElement>();
  private popoverHostEl!: HTMLElement;
  private planetHostEl!: HTMLElement;
  private bottomBarCraftEl!: HTMLElement;
  private bottomBarSpeedEl!: HTMLElement;
  private primaryActionBtn!: HTMLButtonElement;
  private autoFlyBtn!: HTMLButtonElement;
  private keyHintCardEl!: HTMLElement;
  private hoverTooltipEl!: HTMLElement;

  private lockReticleEl!: HTMLElement;
  private lockReticleNameEl!: HTMLElement;
  private lockReticleMetaEl!: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly engine: OrbitalEngine,
    private readonly fleet: ShuttleFleetManager,
    callbacks: HUDCallbacks
  ) {
    this.root = root;
    this.callbacks = callbacks;
    this.renderShell();
    this.setupAutoHide();
  }

  private renderShell(): void {
    const destinations = CELESTIAL_CONFIGS.filter((b) =>
      [
        'sun',
        'mercury',
        'venus',
        'earth',
        'moon',
        'mars',
        'jupiter',
        'saturn',
        'uranus',
        'neptune',
        'pluto'
      ].includes(b.id)
    );

    this.root.innerHTML = `
      <!-- Top-left compact status card -->
      <div class="top-left-card liquid-glass auto-fade auto-fade-top" data-hud-chrome>
        <span class="top-left-label" id="hud-top-label">Endeavour</span>
        <span class="top-left-value" id="hud-top-value">Docked · Earth orbit</span>
      </div>

      <!-- Top-center destination pill -->
      <div class="top-center-pill liquid-glass auto-fade auto-fade-top" data-hud-chrome>
        ${ICONS.search}
        <select class="destination-select" id="hud-dest-select" aria-label="Select destination">
          <option value="" disabled selected>Select planet or moon to explore...</option>
          ${destinations.map((b) => `<option value="${b.id}">${b.name}</option>`).join('')}
        </select>
      </div>

      <!-- Top-right circular Liquid Glass icons -->
      <div class="top-right-icons auto-fade auto-fade-top" data-hud-chrome>
        <button class="icon-circle" data-tab="help" data-tip="Controls" aria-label="Controls">
          ${ICONS.help}
        </button>
        <button class="icon-circle" data-tab="fleet" data-tip="Shuttles & views" aria-label="Shuttles and views">
          ${ICONS.shuttle}
        </button>
        <button class="icon-circle" data-tab="stats" data-tip="Orbit stats" aria-label="Orbit stats">
          ${ICONS.stats}
        </button>
        <button class="icon-circle" data-tab="settings" data-tip="Settings" aria-label="Settings">
          ${ICONS.settings}
        </button>
      </div>

      <!-- Pinned popover containers (unaffected by auto-hide) -->
      <div id="hud-popover-host"></div>
      <div id="hud-planet-host"></div>

      <!-- Bottom-left compact flight control pills -->
      <div class="bottom-left-keys liquid-glass auto-fade auto-fade-bottom" id="hud-key-card" data-hud-chrome>
        <div class="keys-header">
          <span>Flight controls</span>
          <span class="keys-sub">Press H for HUD</span>
        </div>
        <div class="keycap-grid">
          <div class="keycap"><strong>W</strong>Thrust</div>
          <div class="keycap"><strong>S</strong>Brake</div>
          <div class="keycap"><strong>A D</strong>Turn</div>
          <div class="keycap"><strong>Q E</strong>Pitch</div>
          <div class="keycap"><strong>Shift</strong>Boost</div>
          <div class="keycap"><strong>Space</strong>Stop</div>
        </div>
      </div>

      <!-- Bottom-center flight action bar -->
      <div class="bottom-center-bar liquid-glass auto-fade auto-fade-bottom" data-hud-chrome>
        <div class="bar-status-group">
          <span id="hud-bar-craft">Endeavour</span>
          <span class="bar-muted" id="hud-bar-speed">Ready at Bay A</span>
        </div>
        <div class="bar-actions">
          <button class="pill-btn primary" id="btn-bar-launch">Board &amp; launch</button>
          <button class="pill-btn" id="btn-bar-autofly">Fly to Moon</button>
        </div>
      </div>

      <!-- Minimal Apple Liquid Glass lock-on reticle (hidden until target locked) -->
      <div class="lock-reticle" id="hud-lock-reticle" aria-hidden="true">
        <div class="lock-reticle-ring"></div>
        <div class="lock-reticle-pill">
          <span class="lock-reticle-name" id="hud-lock-name"></span>
          <span class="lock-reticle-meta" id="hud-lock-meta"></span>
        </div>
      </div>

      <div class="hover-tooltip" id="hud-hover-tooltip" style="display:none;"></div>
    `;

    this.topLabelEl = this.root.querySelector('#hud-top-label')!;
    this.topValueEl = this.root.querySelector('#hud-top-value')!;
    this.destSelectEl = this.root.querySelector('#hud-dest-select')!;
    this.popoverHostEl = this.root.querySelector('#hud-popover-host')!;
    this.planetHostEl = this.root.querySelector('#hud-planet-host')!;
    this.bottomBarCraftEl = this.root.querySelector('#hud-bar-craft')!;
    this.bottomBarSpeedEl = this.root.querySelector('#hud-bar-speed')!;
    this.primaryActionBtn = this.root.querySelector('#btn-bar-launch')!;
    this.autoFlyBtn = this.root.querySelector('#btn-bar-autofly')!;
    this.keyHintCardEl = this.root.querySelector('#hud-key-card')!;
    this.hoverTooltipEl = this.root.querySelector('#hud-hover-tooltip')!;

    this.lockReticleEl = this.root.querySelector('#hud-lock-reticle')!;
    this.lockReticleNameEl = this.root.querySelector('#hud-lock-name')!;
    this.lockReticleMetaEl = this.root.querySelector('#hud-lock-meta')!;

    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      const tab = btn.dataset.tab as Exclude<PopoverTab, null>;
      this.iconButtons.set(tab, btn);
      btn.addEventListener('click', () => this.togglePopover(tab));
    });

    this.root.querySelectorAll<HTMLElement>('[data-hud-chrome]').forEach((el) => {
      el.addEventListener('pointerenter', () => {
        this.isHoveringChrome = true;
        this.clearIdleTimer();
      });
      el.addEventListener('pointerleave', () => {
        this.isHoveringChrome = false;
        this.scheduleAutoHide();
      });
    });

    this.destSelectEl.addEventListener('change', () => {
      const id = this.destSelectEl.value as CelestialId;
      if (!id) return;
      if (id !== 'sun' && id !== 'earth') {
        this.callbacks.onSetTargetBody(id);
        const targetName = this.engine.bodies.get(id)?.config.name ?? id;
        this.autoFlyBtn.textContent = `Fly to ${targetName}`;
      }
      this.callbacks.onJumpToBody(id);
    });

    this.primaryActionBtn.addEventListener('click', () => {
      const active = this.fleet.getActiveShuttle();
      if (!active) return;
      if (active.docked) {
        this.callbacks.onLaunchShuttle(active.id);
        this.hideChromeImmediately();
      } else {
        this.returnShuttleToStation();
      }
    });

    this.autoFlyBtn.addEventListener('click', () => {
      const plan = this.fleet.transferPlan;
      if (plan && plan.status !== 'IDLE' && plan.status !== 'COMPLETE') {
        this.callbacks.onToggleAutoTransfer();
      } else {
        if (!this.fleet.targetBodyId) {
          this.callbacks.onSetTargetBody('moon');
        }
        this.callbacks.onToggleAutoTransfer();
      }
    });

    // Clicking empty canvas space dismisses any open popover or planet card
    const canvas = document.getElementById('sim-canvas');
    if (canvas) {
      let downX = 0;
      let downY = 0;
      canvas.addEventListener('pointerdown', (e) => {
        downX = e.clientX;
        downY = e.clientY;
      });
      canvas.addEventListener('click', (e) => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) < 5) {
          if (this.activePopover !== null) {
            this.closePopover();
          }
          if (this.planetHostEl.innerHTML !== '') {
            this.hidePlanetInspectionCard();
            this.callbacks.onClosePlanetInspect();
          }
        }
      });
    }
  }

  private setupAutoHide(): void {
    const isTypingInControl = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    window.addEventListener(
      'pointermove',
      (e) => {
        if (this.isPointerLocked) return;

        const w = window.innerWidth;
        const h = window.innerHeight;
        this.isCursorNearEdge =
          e.clientX <= EDGE_REVEAL_PX ||
          e.clientX >= w - EDGE_REVEAL_PX ||
          e.clientY <= EDGE_REVEAL_PX ||
          e.clientY >= h - EDGE_REVEAL_PX;

        if (!this.manualHudHidden || this.isCursorNearEdge) {
          this.manualHudHidden = false;
          this.revealChrome();
        }
      },
      { passive: true }
    );

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement !== null;
      if (this.isPointerLocked) {
        this.isHoveringChrome = false;
        this.isCursorNearEdge = false;
        this.hideChromeImmediately();
        this.setHoverLabel(null);
      } else if (!this.manualHudHidden) {
        this.revealChrome();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.activePopover !== null) {
          this.closePopover();
          return;
        }
        if (this.planetHostEl.innerHTML !== '') {
          this.hidePlanetInspectionCard();
          this.callbacks.onClosePlanetInspect();
          return;
        }
      }

      if (isTypingInControl(e.target)) return;

      // Press H to toggle HUD chrome visibility
      if (e.code === 'KeyH' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (this.hudHidden) {
          this.manualHudHidden = false;
          this.revealChrome();
        } else {
          this.manualHudHidden = true;
          this.hideChromeImmediately();
        }
        return;
      }

      // Immediately auto-hide chrome when active flight inputs are used
      if (FLIGHT_KEYS.has(e.code)) {
        const active = this.fleet.getActiveShuttle();
        if (active && !active.docked && !this.hasPinnedPopover()) {
          this.hideChromeImmediately();
        }
      }
    });

    this.wasDocked = this.fleet.getActiveShuttle()?.docked ?? true;
    this.revealChrome();
  }

  private hasPinnedPopover(): boolean {
    return this.activePopover !== null || this.planetHostEl.innerHTML !== '';
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private revealChrome(): void {
    this.hudHidden = false;
    this.root.classList.remove('hud-hidden');
    this.scheduleAutoHide();
  }

  private hideChromeImmediately(): void {
    this.clearIdleTimer();
    this.hudHidden = true;
    this.root.classList.add('hud-hidden');
  }

  private scheduleAutoHide(): void {
    this.clearIdleTimer();
    if (this.isPointerLocked) {
      this.hideChromeImmediately();
      return;
    }
    if (this.hasPinnedPopover() || this.isHoveringChrome || this.isCursorNearEdge) {
      return;
    }

    this.idleTimer = window.setTimeout(() => {
      if (!this.hasPinnedPopover() && !this.isHoveringChrome && !this.isCursorNearEdge) {
        this.hudHidden = true;
        this.root.classList.add('hud-hidden');
      }
    }, IDLE_HIDE_MS);
  }

  public setLockTarget(target: LockTargetInfo | null): void {
    this.lockTarget = target;
    if (!target) {
      this.lockReticleEl.classList.remove('visible');
    }
  }

  public clearLockTarget(): void {
    this.setLockTarget(null);
  }

  public togglePopover(tab: Exclude<PopoverTab, null>): void {
    if (this.activePopover === tab) {
      this.closePopover();
      return;
    }
    this.activePopover = tab;
    this.manualHudHidden = false;
    this.revealChrome();
    this.clearIdleTimer();
    for (const [id, btn] of this.iconButtons.entries()) {
      btn.classList.toggle('active', id === tab);
    }
    this.renderPopover();
  }

  public closePopover(): void {
    this.activePopover = null;
    for (const btn of this.iconButtons.values()) {
      btn.classList.remove('active');
    }
    this.popoverHostEl.innerHTML = '';
    this.scheduleAutoHide();
  }

  private renderPopoverHeader(title: string, subtitle: string): string {
    return `
      <div class="popover-header">
        <button class="icon-circle sm" id="btn-popover-back" aria-label="Back">
          ${ICONS.back}
        </button>
        <div>
          <div class="popover-title">${title}</div>
          <div class="popover-sub">${subtitle}</div>
        </div>
      </div>
    `;
  }

  private bindBackBtn(): void {
    this.popoverHostEl.querySelector('#btn-popover-back')?.addEventListener('click', () => {
      this.closePopover();
    });
  }

  private renderPopover(): void {
    if (!this.activePopover) {
      this.popoverHostEl.innerHTML = '';
      return;
    }

    if (this.activePopover === 'help') {
      this.popoverHostEl.innerHTML = `
        <div class="glass-popover liquid-glass-elevated">
          ${this.renderPopoverHeader('How to fly', 'Simple spacecraft controls')}
          <div class="stat-grid">
            <div class="stat-cell">
              <div class="stat-cell-label">W / Up arrow</div>
              <div class="stat-cell-val">Launch &amp; thrust</div>
            </div>
            <div class="stat-cell">
              <div class="stat-cell-label">S / Down arrow</div>
              <div class="stat-cell-val">Brake &amp; reverse</div>
            </div>
            <div class="stat-cell">
              <div class="stat-cell-label">A / D</div>
              <div class="stat-cell-val">Turn left &amp; right</div>
            </div>
            <div class="stat-cell">
              <div class="stat-cell-label">Q / E</div>
              <div class="stat-cell-val">Pitch nose up &amp; down</div>
            </div>
            <div class="stat-cell">
              <div class="stat-cell-label">Shift / Space</div>
              <div class="stat-cell-val">Boost / stabilize</div>
            </div>
            <div class="stat-cell">
              <div class="stat-cell-label">H</div>
              <div class="stat-cell-val">Toggle HUD</div>
            </div>
          </div>
          <div class="section-label">Display</div>
          <div class="chip-row">
            <button class="chip-btn ${this.showKeyHintCard ? 'active' : ''}" id="btn-toggle-keycard">
              ${this.showKeyHintCard ? 'Hide flight control pills' : 'Show flight control pills'}
            </button>
          </div>
        </div>
      `;
      this.bindBackBtn();
      this.popoverHostEl.querySelector('#btn-toggle-keycard')?.addEventListener('click', () => {
        this.showKeyHintCard = !this.showKeyHintCard;
        this.keyHintCardEl.style.display = this.showKeyHintCard ? 'flex' : 'none';
        this.renderPopover();
      });
      return;
    }

    if (this.activePopover === 'fleet') {
      const views: Array<{ id: CameraMode; label: string }> = [
        { id: 'station_hangar', label: 'Space station' },
        { id: 'shuttle_chase', label: 'Shuttle chase' },
        { id: 'shuttle_cockpit', label: 'Cockpit view' },
        { id: 'eva_astronaut', label: 'EVA astronaut' },
        { id: 'solar_overview', label: 'Solar system' }
      ];

      const shuttlesHtml: string[] = [];
      for (const s of this.fleet.shuttles.values()) {
        const selected = s.id === this.fleet.activeShuttleId;
        shuttlesHtml.push(`
          <div class="fleet-row ${selected ? 'selected' : ''}">
            <div>
              <div style="font-weight:600; font-size:14px;">${s.name}</div>
              <div class="popover-sub">
                ${s.operational ? (s.docked ? `Docked at ${s.bayId}` : 'Flying in orbit') : 'Under maintenance (Bay C)'}
              </div>
            </div>
            <div>
              ${
                s.operational
                  ? `<button class="pill-btn ${selected ? 'primary' : ''}" data-fly-shuttle="${s.id}">
                      ${s.docked ? 'Launch' : 'Board'}
                    </button>`
                  : `<button class="pill-btn" id="btn-view-maint">Inspect</button>`
              }
            </div>
          </div>
        `);
      }

      this.popoverHostEl.innerHTML = `
        <div class="glass-popover liquid-glass-elevated">
          ${this.renderPopoverHeader('Shuttles & views', 'Board a spacecraft or switch camera')}
          ${shuttlesHtml.join('')}
          <div class="section-label">Camera angle</div>
          <div class="chip-row">
            ${views
              .map(
                (v) =>
                  `<button class="chip-btn ${this.currentCamMode === v.id ? 'active' : ''}" data-cam-view="${v.id}">${v.label}</button>`
              )
              .join('')}
          </div>
        </div>
      `;
      this.bindBackBtn();

      this.popoverHostEl.querySelectorAll<HTMLButtonElement>('[data-fly-shuttle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.flyShuttle as ShuttleId;
          this.callbacks.onSelectShuttle(id);
          this.callbacks.onLaunchShuttle(id);
          this.closePopover();
          this.hideChromeImmediately();
        });
      });

      this.popoverHostEl.querySelector('#btn-view-maint')?.addEventListener('click', () => {
        this.callbacks.onInspectMaintenanceShuttle();
        this.closePopover();
      });

      this.popoverHostEl.querySelectorAll<HTMLButtonElement>('[data-cam-view]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.camView as CameraMode;
          this.setActiveCameraMode(mode);
          this.callbacks.onCameraModeChange(mode);
          this.closePopover();
        });
      });
      return;
    }

    if (this.activePopover === 'stats') {
      this.popoverHostEl.innerHTML = `
        <div class="glass-popover liquid-glass-elevated">
          ${this.renderPopoverHeader('Orbital telemetry', 'Live flight & gravity data')}
          <div class="stat-grid" id="popover-stats-grid"></div>
        </div>
      `;
      this.bindBackBtn();
      this.fillStatsGrid();
      return;
    }

    if (this.activePopover === 'settings') {
      const warps: TimeWarpFactor[] = [1, 10, 100, 1000, 10000];
      this.popoverHostEl.innerHTML = `
        <div class="glass-popover liquid-glass-elevated">
          ${this.renderPopoverHeader('Simulation settings', 'Time speed & visuals')}

          <div class="section-label" style="margin-top:0;">Time speed</div>
          <div class="chip-row">
            <button class="chip-btn ${this.isPaused ? 'active' : ''}" id="btn-set-pause">
              ${this.isPaused ? 'Resume' : 'Pause'}
            </button>
            ${warps
              .map(
                (w) =>
                  `<button class="chip-btn ${!this.isPaused && this.currentWarp === w ? 'active' : ''}" data-set-warp="${w}">${
                    w >= 1000 ? `${w / 1000}k×` : `${w}×`
                  }</button>`
              )
              .join('')}
          </div>

          <div class="section-label">Display</div>
          <div style="display:flex; flex-direction:column; gap:10px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>Orbit lines</span>
              <button class="chip-btn ${this.orbitLinesVisible ? 'active' : ''}" id="btn-set-orbits">
                ${this.orbitLinesVisible ? 'On' : 'Off'}
              </button>
            </div>
            <div>
              <div style="display:flex; justify-content:space-between; font-size:12px; color:var(--text-secondary); margin-bottom:4px;">
                <span>Sun glow</span>
                <span id="lbl-bloom-val">${this.bloomStrength.toFixed(2)}</span>
              </div>
              <input type="range" class="apple-range" id="rng-bloom" min="0" max="1.4" step="0.04" value="${this.bloomStrength}" />
            </div>
          </div>
        </div>
      `;
      this.bindBackBtn();

      this.popoverHostEl.querySelector('#btn-set-pause')?.addEventListener('click', () => {
        this.isPaused = !this.isPaused;
        this.callbacks.onTogglePause();
        this.renderPopover();
      });

      this.popoverHostEl.querySelectorAll<HTMLButtonElement>('[data-set-warp]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.isPaused) {
            this.isPaused = false;
            this.callbacks.onTogglePause();
          }
          const w = Number(btn.dataset.setWarp) as TimeWarpFactor;
          this.setActiveWarp(w);
          this.callbacks.onTimeWarpChange(w);
          this.renderPopover();
        });
      });

      this.popoverHostEl.querySelector('#btn-set-orbits')?.addEventListener('click', () => {
        this.orbitLinesVisible = !this.orbitLinesVisible;
        this.callbacks.onToggleOrbitLines(this.orbitLinesVisible);
        this.renderPopover();
      });

      const rng = this.popoverHostEl.querySelector<HTMLInputElement>('#rng-bloom');
      const lbl = this.popoverHostEl.querySelector<HTMLElement>('#lbl-bloom-val');
      rng?.addEventListener('input', () => {
        this.bloomStrength = parseFloat(rng.value);
        if (lbl) lbl.textContent = this.bloomStrength.toFixed(2);
        this.callbacks.onBloomStrengthChange(this.bloomStrength);
      });
    }
  }

  private fillStatsGrid(): void {
    const grid = this.popoverHostEl.querySelector('#popover-stats-grid');
    if (!grid) return;

    const active = this.fleet.getActiveShuttle();
    if (!active) return;
    const el = active.elements;
    const fmtDist = (km: number): string => {
      if (!Number.isFinite(km)) return 'Escape';
      if (Math.abs(km) >= 1_000_000) return `${(km / 1_000_000).toFixed(2)}M km`;
      return `${km.toFixed(1)} km`;
    };

    grid.innerHTML = `
      <div class="stat-cell">
        <div class="stat-cell-label">Gravity sphere</div>
        <div class="stat-cell-val">${el.soiBodyName}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-cell-label">Altitude</div>
        <div class="stat-cell-val">${fmtDist(el.altitudeKm)}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-cell-label">Velocity</div>
        <div class="stat-cell-val">${el.orbitalSpeedKmS.toFixed(2)} km/s</div>
      </div>
      <div class="stat-cell">
        <div class="stat-cell-label">Fuel (Δv)</div>
        <div class="stat-cell-val">${Math.round(active.remainingDeltaVMs).toLocaleString()} m/s</div>
      </div>
      <div class="stat-cell">
        <div class="stat-cell-label">Apoapsis</div>
        <div class="stat-cell-val">${fmtDist(el.apoapsisAltKm)}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-cell-label">Periapsis</div>
        <div class="stat-cell-val">${fmtDist(el.periapsisAltKm)}</div>
      </div>
    `;
  }

  private returnShuttleToStation(): void {
    const active = this.fleet.getActiveShuttle();
    if (!active || !active.operational) return;

    this.fleet.cancelAutoTransfer();
    active.docked = true;
    active.throttle = 0;
    active.undockingTimerSec = 0;
    active.angularVelocity.set(0, 0, 0);
    active.propellantKg = active.maxPropellantKg;
    this.fleet.syncDockedShuttlesToStation();

    this.setActiveCameraMode('station_hangar');
    this.callbacks.onCameraModeChange('station_hangar');
  }

  public setActiveWarp(warp: TimeWarpFactor): void {
    this.currentWarp = warp;
  }

  public setActiveCameraMode(mode: CameraMode): void {
    this.currentCamMode = mode;
  }

  public renderFleetCards(): void {
    if (this.activePopover === 'fleet') {
      this.renderPopover();
    }
  }

  public showPlanetInspectionCard(cfg: CelestialBodyConfig): void {
    this.closePopover();
    this.manualHudHidden = false;
    this.revealChrome();
    this.clearIdleTimer();

    const canFlyTo = cfg.id !== 'sun' && cfg.id !== 'earth';

    this.planetHostEl.innerHTML = `
      <aside class="glass-popover liquid-glass-elevated">
        <div class="popover-header">
          <button class="icon-circle sm" id="btn-planet-back" aria-label="Back">
            ${ICONS.back}
          </button>
          <div>
            <div class="popover-title">${cfg.name}</div>
            <div class="popover-sub">${cfg.facts.orbitalPeriod} orbit</div>
          </div>
        </div>

        <p style="font-size:13px; color:var(--text-secondary); margin-bottom:12px;">
          ${cfg.facts.description}
        </p>

        <div class="stat-grid" style="margin-bottom:${canFlyTo ? '12px' : '0'};">
          <div class="stat-cell">
            <div class="stat-cell-label">Radius</div>
            <div class="stat-cell-val">${cfg.radiusKm.toLocaleString()} km</div>
          </div>
          <div class="stat-cell">
            <div class="stat-cell-label">Gravity</div>
            <div class="stat-cell-val">${cfg.facts.gravity}</div>
          </div>
          <div class="stat-cell">
            <div class="stat-cell-label">Day length</div>
            <div class="stat-cell-val">${cfg.facts.dayLength}</div>
          </div>
          <div class="stat-cell">
            <div class="stat-cell-label">Temperature</div>
            <div class="stat-cell-val">${cfg.facts.surfaceTemp}</div>
          </div>
        </div>

        ${
          canFlyTo
            ? `<button class="pill-btn primary" id="btn-planet-fly" style="width:100%; height:36px;">
                Fly shuttle here
              </button>`
            : ''
        }
      </aside>
    `;

    this.planetHostEl.querySelector('#btn-planet-back')?.addEventListener('click', () => {
      this.hidePlanetInspectionCard();
      this.callbacks.onClosePlanetInspect();
    });

    this.planetHostEl.querySelector('#btn-planet-fly')?.addEventListener('click', () => {
      this.callbacks.onSetTargetBody(cfg.id);
      this.hidePlanetInspectionCard();
      this.callbacks.onToggleAutoTransfer();
      this.hideChromeImmediately();
    });
  }

  public hidePlanetInspectionCard(): void {
    this.planetHostEl.innerHTML = '';
    this.scheduleAutoHide();
  }

  public setHoverLabel(text: string | null, x = 0, y = 0): void {
    if (!text || this.isPointerLocked) {
      this.hoverTooltipEl.style.display = 'none';
      return;
    }
    this.hoverTooltipEl.style.display = 'block';
    this.hoverTooltipEl.textContent = text;
    this.hoverTooltipEl.style.left = `${x}px`;
    this.hoverTooltipEl.style.top = `${y}px`;
  }

  private formatReticleDistance(km: number): string {
    if (!Number.isFinite(km)) return '—';
    const absKm = Math.abs(km);
    if (absKm < 1) return `${Math.round(absKm * 1000).toLocaleString()} m`;
    if (absKm >= 1_000_000) return `${(absKm / 1_000_000).toFixed(2)}M km`;
    if (absKm >= 1_000) return `${Math.round(absKm).toLocaleString()} km`;
    return `${absKm.toFixed(1)} km`;
  }

  private updateLockReticle(camera: THREE.Camera): void {
    if (!this.lockTarget) {
      this.lockReticleEl.classList.remove('visible');
      return;
    }

    this.reticleProjVec.copy(this.lockTarget.worldPosition).project(camera);

    // Hide reticle if target is behind the camera
    if (this.reticleProjVec.z > 1) {
      this.lockReticleEl.classList.remove('visible');
      return;
    }

    const x = (this.reticleProjVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this.reticleProjVec.y * 0.5 + 0.5) * window.innerHeight;

    const pad = 28;
    const clampedX = THREE.MathUtils.clamp(x, pad, window.innerWidth - pad);
    const clampedY = THREE.MathUtils.clamp(y, pad, window.innerHeight - pad);

    this.lockReticleEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translateY(-50%)`;
    this.lockReticleNameEl.textContent = this.lockTarget.name;

    const distStr = this.formatReticleDistance(this.lockTarget.distanceKm);
    const speedStr = `${Math.round(this.lockTarget.relativeSpeedMs).toLocaleString()} m/s`;
    this.lockReticleMetaEl.textContent = `${distStr} · ${speedStr}`;
    this.lockReticleEl.classList.add('visible');
  }

  public update(
    camera: THREE.Camera,
    _shuttleCWorldPos: THREE.Vector3,
    _astronautWorldPos: THREE.Vector3
  ): void {
    const active = this.fleet.getActiveShuttle();
    if (!active) {
      this.updateLockReticle(camera);
      return;
    }

    // Immediately auto-hide HUD chrome when transitioning from docked to active flight
    if (this.wasDocked && !active.docked && !this.hasPinnedPopover()) {
      this.hideChromeImmediately();
    }
    this.wasDocked = active.docked;

    const shortName = active.name.replace(/^OV-\d+\s+/, '');

    this.topLabelEl.textContent = shortName;
    this.topValueEl.textContent = active.docked
      ? 'Docked · Earth orbit'
      : `${active.elements.soiBodyName} · ${Math.round(active.elements.altitudeKm).toLocaleString()} km`;

    this.bottomBarCraftEl.textContent = shortName;

    if (active.docked) {
      this.bottomBarSpeedEl.textContent = 'Press W or launch to fly';
      this.primaryActionBtn.textContent = 'Board & launch';
      this.primaryActionBtn.classList.add('primary');
    } else {
      const thrPct = Math.round(active.throttle * 100);
      this.bottomBarSpeedEl.textContent = `${active.elements.orbitalSpeedKmS.toFixed(1)} km/s · Thrust ${thrPct}%`;
      this.primaryActionBtn.textContent = 'Dock at station';
      this.primaryActionBtn.classList.remove('primary');
    }

    const plan = this.fleet.transferPlan;
    const targetName = this.fleet.targetBodyId
      ? this.engine.bodies.get(this.fleet.targetBodyId)?.config.name ?? 'Moon'
      : 'Moon';

    if (plan && plan.status !== 'IDLE' && plan.status !== 'COMPLETE') {
      this.autoFlyBtn.textContent = `Autopilot: ${targetName} (Stop)`;
    } else {
      this.autoFlyBtn.textContent = `Fly to ${targetName}`;
    }

    if (this.activePopover === 'stats') {
      this.fillStatsGrid();
    }

    this.updateLockReticle(camera);
  }
}