import { soundEngine } from './audio';
import {
  clampDt,
  computeDamageAndScore,
  evaluateAttackTokenPool,
  evaluateShotHit,
  evaluateSpreadShotHits,
  getEnemyMaxHp,
  getWeaponForZone,
  INTERNAL_H,
  INTERNAL_W,
  MAX_ATTACK_TOKENS,
  MAX_HP,
  projectWorldToScreen,
  screenToInternal,
  tryConsumeAmmo,
  WEAPONS,
} from './engineMath';
import { RAIL_SEGMENTS, TOTAL_ZONES } from './levels';
import { getSpriteAtlas, type SpriteEntry, type SpriteKey } from './sprites';
import type {
  EnemyEntity,
  EnemyKind,
  GameOutcome,
  GamePhase,
  HitZone,
  HudSnapshot,
  ProjectedTarget,
  ProjectileEntity,
  PropEntity,
  RailSegment,
  WeaponKind,
  ZoneTheme,
} from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingPopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  text: string;
  color: string;
}

interface PendingSpawn {
  kind: EnemyKind;
  x: number;
  z: number;
  timer: number;
}

const MAX_PARTICLES = 128;
const MAX_POPUPS = 16;
const BEST_SCORE_KEY = 'lcdlm_16bit_best_score';

const THEME_PALETTES: Record<
  ZoneTheme,
  {
    skyTop: string;
    skyBot: string;
    wallDark: string;
    wallLight: string;
    trim: string;
    floorA: string;
    floorB: string;
    accent: string;
    torch: string;
  }
> = {
  courtyard: {
    skyTop: '#080814',
    skyBot: '#1c1836',
    wallDark: '#1b1d2e',
    wallLight: '#2b2f47',
    trim: '#434b6b',
    floorA: '#131722',
    floorB: '#1c2230',
    accent: '#991b1b',
    torch: '#f59e0b',
  },
  hall: {
    skyTop: '#160b14',
    skyBot: '#291220',
    wallDark: '#261722',
    wallLight: '#3c2434',
    trim: '#734b3b',
    floorA: '#22151f',
    floorB: '#352230',
    accent: '#b91c1c',
    torch: '#fbbf24',
  },
  catacombs: {
    skyTop: '#071214',
    skyBot: '#102426',
    wallDark: '#152423',
    wallLight: '#223836',
    trim: '#3a5954',
    floorA: '#0f1a19',
    floorB: '#192b29',
    accent: '#10b981',
    torch: '#34d399',
  },
  sanctum: {
    skyTop: '#12060d',
    skyBot: '#2d0b19',
    wallDark: '#240c16',
    wallLight: '#3a1423',
    trim: '#7f1d1d',
    floorA: '#190910',
    floorB: '#2a0f1b',
    accent: '#ef4444',
    torch: '#f97316',
  },
  rooftop: {
    skyTop: '#060816',
    skyBot: '#181130',
    wallDark: '#1c1f30',
    wallLight: '#2c314a',
    trim: '#64748b',
    floorA: '#141724',
    floorB: '#1f2336',
    accent: '#dc2626',
    torch: '#f97316',
  },
};

export class RailGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: Record<SpriteKey, SpriteEntry>;
  private onHudChange: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTime = 0;
  private hudSyncTimer = 0;

  // Game state
  private phase: GamePhase = 'title';
  private outcome: GameOutcome = 'none';
  private hp = MAX_HP;
  private weapon: WeaponKind = 'pistol';
  private ammo = WEAPONS.pistol.magSize;
  private reloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private mouseHeld = false;
  private score = 0;
  private bestScore = 0;
  private combo = 0;
  private kills = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private elapsedSeconds = 0;
  private scanlines = true;

  // Rail & camera state
  private segmentIndex = 0;
  private camZ = 0;
  private camX = 0;
  private camY = -0.35;
  private camYaw = 0;
  private railSpeed = 3.2;
  private inEncounter = false;
  private encounteredSegments = new Set<string>();
  private spawnedPropsSegments = new Set<string>();
  private bannerText = '';
  private bannerTimer = 0;
  private titlePanTime = 0;

  // Juice & feedback
  private hitstopTimer = 0;
  private trauma = 0;
  private hurtFlash = 0;
  private hurtGraceTimer = 0;
  private muzzleFlash = 0;
  private gunRecoil = 0;
  private endBeatTimer = 0;
  private pendingOutcome: GameOutcome = 'none';

  // Pointer aim in internal 384x216 coordinates
  private aimX = INTERNAL_W * 0.5;
  private aimY = INTERNAL_H * 0.48;
  private hoverZone: 'none' | 'enemy' | 'crit' | 'friendly' = 'none';

  // Entities & pools
  private nextEntityId = 1;
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private props: PropEntity[] = [];
  private pendingSpawns: PendingSpawn[] = [];
  private particles: Particle[] = [];
  private particleCursor = 0;
  private popups: FloatingPopup[] = [];
  private popupCursor = 0;

  // Cached projection list for hit testing & drawing
  private projectedTargets: ProjectedTarget[] = [];

  constructor(canvas: HTMLCanvasElement, onHudChange: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    this.canvas.width = INTERNAL_W;
    this.canvas.height = INTERNAL_H;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D context unavailable');
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;
    this.atlas = getSpriteAtlas();
    this.onHudChange = onHudChange;

    try {
      const saved = localStorage.getItem(BEST_SCORE_KEY);
      if (saved) this.bestScore = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      // ignore storage failure
    }

    // Pre-allocate zero-GC particle and popup ring buffers
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 2,
        color: '#ffffff',
      });
    }
    for (let i = 0; i < MAX_POPUPS; i++) {
      this.popups.push({
        active: false,
        x: 0,
        y: 0,
        vy: -18,
        life: 0,
        text: '',
        color: '#facc15',
      });
    }

    this.syncBodyState();
    this.emitHud();
  }

  public startLoop() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = clampDt(rawDt);
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    soundEngine.stopMusic();
  }

  public startNewGame() {
    this.phase = 'playing';
    this.outcome = 'none';
    this.pendingOutcome = 'none';
    this.endBeatTimer = 0;
    this.hp = MAX_HP;
    this.weapon = getWeaponForZone(0);
    this.ammo = WEAPONS[this.weapon].magSize;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.mouseHeld = false;
    this.score = 0;
    this.combo = 0;
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.elapsedSeconds = 0;

    this.segmentIndex = 0;
    this.camZ = 0;
    this.camX = 0;
    this.camY = -0.35;
    this.camYaw = 0;
    this.inEncounter = false;
    this.encounteredSegments.clear();
    this.spawnedPropsSegments.clear();
    this.enemies = [];
    this.projectiles = [];
    this.props = [];
    this.pendingSpawns = [];
    this.projectedTargets = [];
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.hurtFlash = 0;
    this.muzzleFlash = 0;
    this.gunRecoil = 0;

    for (const p of this.particles) p.active = false;
    for (const pop of this.popups) pop.active = false;

    this.spawnPropsForSegment(RAIL_SEGMENTS[0]);
    this.showBanner('ZONA 1: PORTÓN DEL CEMENTERIO', 2.4);

    this.syncBodyState();
    soundEngine.startMusic();
    this.emitHud();
  }

  public startRooftopBossMode() {
    this.startNewGame();
    this.segmentIndex = RAIL_SEGMENTS.length - 1;
    const bossSeg = this.getCurrentSegment();
    this.camZ = bossSeg.encounter ? bossSeg.encounter.triggerZ - 1.5 : 139.5;
    this.weapon = getWeaponForZone(bossSeg.zoneIndex);
    this.ammo = WEAPONS[this.weapon].magSize;
    this.props = [];
    this.spawnPropsForSegment(bossSeg);
    this.showBanner(`ZONA 4: ${WEAPONS[this.weapon].name} DESBLOQUEADA`, 2.2);
    this.emitHud();
  }

  public togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.mouseHeld = false;
      soundEngine.stopMusic();
      this.syncBodyState();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.mouseHeld = false;
      soundEngine.startMusic();
      this.syncBodyState();
      this.emitHud();
    }
  }

  public returnToTitle() {
    this.phase = 'title';
    this.outcome = 'none';
    this.pendingOutcome = 'none';
    this.mouseHeld = false;
    this.enemies = [];
    this.projectiles = [];
    this.props = [];
    this.pendingSpawns = [];
    soundEngine.stopMusic();
    this.syncBodyState();
    this.emitHud();
  }

  public toggleMute(): boolean {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    if (!next && this.phase === 'playing') {
      soundEngine.startMusic();
    }
    this.emitHud();
    return next;
  }

  public toggleScanlines(): boolean {
    this.scanlines = !this.scanlines;
    this.emitHud();
    return this.scanlines;
  }

  public handlePointerMove(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    const pos = screenToInternal(clientX, clientY, rect);
    this.aimX = pos.x;
    this.aimY = pos.y;
  }

  public handlePointerDown(clientX: number, clientY: number, button: number) {
    this.handlePointerMove(clientX, clientY);
    if (this.phase !== 'playing' || this.pendingOutcome !== 'none') return;

    if (button === 2) {
      this.triggerReload();
      return;
    }
    if (button === 0) {
      this.mouseHeld = true;
      this.fireShot();
    }
  }

  public handlePointerUp(button: number) {
    if (button === 0) {
      this.mouseHeld = false;
    }
  }

  public triggerReload() {
    const spec = WEAPONS[this.weapon];
    if (this.phase !== 'playing' || this.reloading || this.ammo >= spec.magSize) return;
    this.reloading = true;
    this.reloadTimer = spec.reloadDuration;
    soundEngine.playReload();
    this.emitHud();
  }

  public clearTransientInputs() {
    this.mouseHeld = false;
  }

  private syncBodyState() {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.phase;
    }
  }

  private getCurrentSegment(): RailSegment {
    return RAIL_SEGMENTS[Math.min(this.segmentIndex, RAIL_SEGMENTS.length - 1)];
  }

  private showBanner(text: string, duration = 2.0) {
    this.bannerText = text;
    this.bannerTimer = duration;
    this.emitHud();
  }

  private spawnPropsForSegment(seg: RailSegment) {
    if (this.spawnedPropsSegments.has(seg.id)) return;
    this.spawnedPropsSegments.add(seg.id);
    for (const p of seg.props) {
      this.props.push({
        id: this.nextEntityId++,
        kind: p.kind,
        x: p.offsetX,
        y: p.kind === 'survivor' ? 0 : 0.25,
        z: p.z,
        hp: 1,
        broken: false,
        hitFlash: 0,
        rescued: false,
        dangerTimer: 0,
      });
    }
  }

  private fireShot() {
    if (this.fireCooldown > 0) return;
    const spec = WEAPONS[this.weapon];
    const ammoCheck = tryConsumeAmmo(this.ammo, this.reloading);
    if (ammoCheck.dryFire) {
      this.triggerReload();
      return;
    }
    if (!ammoCheck.fired) return;

    this.ammo = ammoCheck.nextAmmo;
    this.fireCooldown = spec.fireInterval;
    this.shotsFired++;
    this.muzzleFlash = 0.08;
    this.gunRecoil = this.weapon === 'shotgun' ? 1.25 : 0.85;
    this.trauma = Math.min(1, this.trauma + (this.weapon === 'shotgun' ? 0.22 : 0.12));
    soundEngine.playGunshot();

    // Auto-reload seamlessly after last round so action stays fluid
    if (this.ammo === 0) {
      this.reloading = true;
      this.reloadTimer = spec.reloadDuration;
      soundEngine.playReload();
    }

    // Update projected targets right before evaluating shot
    this.buildProjectedTargets();
    const hits: Array<{ target: ProjectedTarget; zone: HitZone }> =
      spec.spreadRadius > 0
        ? evaluateSpreadShotHits(this.aimX, this.aimY, this.projectedTargets, spec.spreadRadius)
        : (() => {
            const single = evaluateShotHit(this.aimX, this.aimY, this.projectedTargets);
            return single.target && single.zone !== 'miss'
              ? [{ target: single.target, zone: single.zone }]
              : [];
          })();

    if (hits.length === 0) {
      this.combo = 0;
      this.spawnParticles(this.aimX, this.aimY, this.weapon === 'shotgun' ? 9 : 4, '#94a3b8', 75);
      this.emitHud();
      return;
    }

    this.shotsHit++;
    for (const hit of hits) {
      this.applySingleTargetHit(hit.target, hit.zone);
    }

    this.emitHud();
  }

  private applySingleTargetHit(target: ProjectedTarget, zone: HitZone) {
    if (zone === 'projectile') {
      const projIdx = this.projectiles.findIndex((p) => p.id === target.id);
      if (projIdx !== -1) {
        this.projectiles.splice(projIdx, 1);
      }
      const res = computeDamageAndScore('projectile', 'cultist', this.combo, this.weapon);
      this.score += res.points;
      this.combo++;
      soundEngine.playHit(false, false);
      this.spawnParticles(this.aimX, this.aimY, 14, '#34d399', 110);
      this.spawnPopup(this.aimX, this.aimY - 10, `¡INTERCEPTADO! +${res.points}`, '#6ee7b7');
      return;
    }

    if (zone === 'crate' || zone === 'medkit' || zone === 'survivor') {
      const prop = this.props.find((p) => p.id === target.id);
      if (!prop || prop.broken) return;
      if (zone === 'survivor') {
        prop.broken = true;
        const res = computeDamageAndScore('survivor', 'zombie', this.combo, this.weapon);
        this.score += res.points;
        this.combo++;
        if (this.score > this.bestScore) {
          this.bestScore = this.score;
          try {
            localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
          } catch {
            // ignore
          }
        }
        soundEngine.playPickup(true);
        this.spawnParticles(this.aimX, this.aimY, 16, '#facc15', 115);
        this.spawnPopup(this.aimX, this.aimY - 12, 'TOMA ESO GILAZO +350', '#facc15', 1.45);
        this.showBanner('TOMA ESO GILAZO +350', 2.2);
        return;
      }

      prop.broken = true;
      if (zone === 'medkit') {
        this.hp = Math.min(MAX_HP, this.hp + 1);
        this.score += 100;
        soundEngine.playPickup(true);
        this.spawnParticles(this.aimX, this.aimY, 14, '#ef4444', 95);
        this.spawnPopup(this.aimX, this.aimY - 12, '+1 VIDA', '#4ade80');
      } else {
        this.score += 150;
        soundEngine.playPickup(true);
        this.spawnParticles(this.aimX, this.aimY, 16, '#c48a47', 110);
        this.spawnPopup(this.aimX, this.aimY - 12, 'BOTÍN +150', '#facc15');
      }
      return;
    }

    const enemy = this.enemies.find((e) => e.id === target.id);
    if (!enemy || enemy.state === 'dying') return;

    const res = computeDamageAndScore(zone, enemy.kind, this.combo, this.weapon);
    enemy.hp -= res.damage;
    enemy.hitFlash = 0.08;
    this.combo++;
    this.score += res.points;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // ignore
      }
    }

    if (zone === 'head' || zone === 'weakpoint') {
      this.headshots++;
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.035);
      this.trauma = Math.min(1, this.trauma + 0.22);
      soundEngine.playHit(true, false);
      this.spawnParticles(this.aimX, this.aimY, 16, zone === 'weakpoint' ? '#facc15' : '#ef4444', 135);
      this.spawnPopup(
        this.aimX,
        this.aimY - 12,
        zone === 'weakpoint' ? `¡NÚCLEO! +${res.points}` : `¡CABEZA! +${res.points}`,
        '#facc15'
      );
      if (res.interruptWindup && (enemy.state === 'windup' || enemy.state === 'attacking')) {
        enemy.state = 'staggered';
        enemy.stateTimer = 0.55;
        enemy.hasToken = false;
        enemy.weakpointOpen = false;
      }
    } else if (zone === 'armor' && !WEAPONS[this.weapon].piercesArmor) {
      soundEngine.playHit(false, true);
      this.spawnParticles(this.aimX, this.aimY, 10, '#cbd5e1', 120);
      this.spawnPopup(this.aimX, this.aimY - 10, `BLINDAJE +${res.points}`, '#94a3b8');
    } else {
      soundEngine.playHit(false, false);
      this.spawnParticles(this.aimX, this.aimY, 10, '#b91c1c', 95);
      this.spawnPopup(this.aimX, this.aimY - 10, `+${res.points}`, '#f3efe0');
      if (res.interruptWindup && enemy.state === 'windup') {
        enemy.state = 'staggered';
        enemy.stateTimer = 0.35;
      }
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.state = 'dying';
      enemy.stateTimer = 0.38;
      enemy.dyingVelY = -1.6;
      enemy.dyingSpin = (Math.random() > 0.5 ? 1 : -1) * 4;
      enemy.hasToken = false;
      if (zone === 'head' && enemy.kind === 'zombie') {
        enemy.headLost = true;
      }
      this.kills++;
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this.trauma = Math.min(1, this.trauma + 0.3);
      this.spawnParticles(this.aimX, this.aimY, 20, '#dc2626', 145);

      if (enemy.kind === 'boss') {
        this.score += 1500;
        if (this.score > this.bestScore) this.bestScore = this.score;
        this.pendingOutcome = 'victory';
        this.endBeatTimer = 0.75;
        this.showBanner('¡EMPERATRIZ ALADA DERROTADA!', 2.5);
      }
    }
  }

  private update(dt: number) {
    // Particles & flash decay always tick in real dt
    this.updateParticles(dt);
    this.updatePopups(dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.4);
    this.hurtGraceTimer = Math.max(0, this.hurtGraceTimer - dt);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);
    this.gunRecoil = Math.max(0, this.gunRecoil - dt * 6.5);

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) {
        this.bannerText = '';
        this.emitHud();
      }
    }

    if (this.phase === 'title') {
      this.titlePanTime += dt;
      this.camZ = (this.titlePanTime * 1.4) % 24;
      this.camX = -0.35 + Math.sin(this.titlePanTime * 0.45) * 0.2;
      this.camYaw = Math.sin(this.titlePanTime * 0.3) * 0.04;
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    // Delayed end-of-run beat on defeat or victory
    if (this.pendingOutcome !== 'none') {
      this.endBeatTimer -= dt;
      // Keep dying boss animation ticking
      this.updateEnemies(dt * 0.5);
      if (this.endBeatTimer <= 0) {
        this.outcome = this.pendingOutcome;
        this.pendingOutcome = 'none';
        this.phase = 'gameover';
        soundEngine.playFanfare(this.outcome === 'victory');
        this.syncBodyState();
        this.emitHud();
      }
      return;
    }

    // Simulation hitstop freeze
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.elapsedSeconds += dt;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    // Reload timer
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        this.reloadTimer = 0;
        this.ammo = WEAPONS[this.weapon].magSize;
        this.emitHud();
      }
    }

    // Full-auto firing while holding left mouse button (SMG & Assault Rifle)
    if (this.mouseHeld && WEAPONS[this.weapon].autoFire && !this.reloading && this.fireCooldown <= 0) {
      this.fireShot();
    }

    // Rail progression
    this.updateRail(dt);

    // Delayed wave spawns
    for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
      this.pendingSpawns[i].timer -= dt;
      if (this.pendingSpawns[i].timer <= 0) {
        const s = this.pendingSpawns[i];
        this.pendingSpawns.splice(i, 1);
        this.spawnEnemy(s.kind, s.x, s.z);
      }
    }

    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateProps(dt);
    this.buildProjectedTargets();
    this.updateHoverState();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }
  }

  private updateRail(dt: number) {
    const seg = this.getCurrentSegment();
    this.spawnPropsForSegment(seg);

    // Trigger encounter if reached
    if (
      seg.encounter &&
      !this.encounteredSegments.has(seg.id) &&
      this.camZ >= seg.encounter.triggerZ
    ) {
      this.encounteredSegments.add(seg.id);
      this.inEncounter = true;
      this.showBanner(seg.encounter.label, 2.0);
      for (const sp of seg.encounter.spawns) {
        this.pendingSpawns.push({
          kind: sp.kind,
          x: sp.offsetX,
          z: this.camZ + sp.offsetZ,
          timer: sp.delay ?? 0,
        });
      }
    }

    // Check if encounter cleared
    if (this.inEncounter) {
      const aliveCount = this.enemies.filter((e) => e.state !== 'dying').length;
      if (aliveCount === 0 && this.pendingSpawns.length === 0) {
        this.inEncounter = false;
        // Rescue any survivors in this segment!
        for (const p of this.props) {
          if (p.kind === 'survivor' && !p.rescued && !p.broken && p.z > this.camZ) {
            p.rescued = true;
            this.score += 500;
            soundEngine.playPickup(true);
            this.showBanner('¡SUPERVIVIENTE RESCATADO! +500', 1.8);
          }
        }
        this.emitHud();
      }
    }

    if (!this.inEncounter) {
      const prevZ = this.camZ;
      this.camZ += this.railSpeed * dt;
      // Walking head bob synced to distance
      this.camY = -0.35 + Math.sin(this.camZ * 2.4) * 0.035;

      const t = Math.max(0, Math.min(1, (this.camZ - seg.startZ) / Math.max(1, seg.endZ - seg.startZ)));
      const targetX = seg.curveX * Math.sin(t * Math.PI);
      const targetYaw = seg.yawOffset * Math.sin(t * Math.PI);
      this.camX += (targetX - this.camX) * Math.min(1, dt * 4);
      this.camYaw += (targetYaw - this.camYaw) * Math.min(1, dt * 4);

      if (this.camZ >= seg.endZ && this.segmentIndex < RAIL_SEGMENTS.length - 1) {
        const prevZone = seg.zoneIndex;
        this.segmentIndex++;
        const nextSeg = this.getCurrentSegment();
        this.spawnPropsForSegment(nextSeg);
        if (nextSeg.zoneIndex !== prevZone) {
          this.weapon = getWeaponForZone(nextSeg.zoneIndex);
          this.ammo = WEAPONS[this.weapon].magSize;
          this.reloading = false;
          this.reloadTimer = 0;
          soundEngine.playPickup(true);
          this.showBanner(
            `ZONA ${nextSeg.zoneIndex + 1}: ${WEAPONS[this.weapon].name} DESBLOQUEADA`,
            2.6
          );
          this.emitHud();
        }
      } else if (this.camZ === prevZ) {
        this.camZ = seg.endZ;
      }
    } else {
      // Smoothly center camera yaw during standoffs
      this.camY += (-0.35 - this.camY) * Math.min(1, dt * 5);
      this.camYaw += (0 - this.camYaw) * Math.min(1, dt * 4);
    }
  }

  private spawnEnemy(kind: EnemyKind, x: number, z: number) {
    const maxHp = getEnemyMaxHp(kind);
    const targetZ =
      kind === 'cultist'
        ? this.camZ + 6.2
        : kind === 'boss'
          ? this.camZ + 7.2
          : this.camZ + 2.75;

    this.enemies.push({
      id: this.nextEntityId++,
      kind,
      x,
      y: kind === 'gargoyle' ? -1.45 : kind === 'boss' ? -0.55 : 0,
      z,
      baseX: x,
      hp: maxHp,
      maxHp,
      state: 'approaching',
      stateTimer: 0,
      animTime: Math.random() * 2,
      hitFlash: 0,
      hasToken: false,
      weakpointOpen: kind === 'boss',
      headLost: false,
      lanePhase: Math.random() * Math.PI * 2,
      targetZ,
      attackCooldown: kind === 'boss' ? 1.6 : 2.1 + Math.random() * 1.1,
      dyingVelY: 0,
      dyingSpin: 0,
    });
  }

  private updateEnemies(dt: number) {
    const granted = evaluateAttackTokenPool(this.enemies, MAX_ATTACK_TOKENS);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.animTime += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.state === 'dying') {
        e.stateTimer -= dt;
        e.y += e.dyingVelY * dt;
        e.dyingVelY += 7.5 * dt;
        e.z += 1.2 * dt;
        if (e.stateTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.state === 'staggered') {
        e.stateTimer -= dt;
        e.z += 0.6 * dt;
        if (e.stateTimer <= 0) {
          e.state = 'positioning';
          e.attackCooldown = e.kind === 'boss' ? 0.8 : 1.25;
        }
        continue;
      }

      e.hasToken = granted.has(e.id);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      // Movement policy per archetype (gentler approachable speeds, intense rooftop boss flight!)
      if (e.state === 'approaching' || e.state === 'positioning') {
        if (e.kind === 'zombie') {
          const speed = 1.35;
          if (e.z > e.targetZ) e.z = Math.max(e.targetZ, e.z - speed * dt);
          e.x = e.baseX + Math.sin(e.animTime * 2.0 + e.lanePhase) * 0.16;
        } else if (e.kind === 'hound') {
          const speed = 2.35;
          if (e.z > e.targetZ) e.z = Math.max(e.targetZ, e.z - speed * dt);
          e.x = e.baseX + Math.sin(e.animTime * 3.6 + e.lanePhase) * 0.78;
        } else if (e.kind === 'cultist') {
          const speed = 1.25;
          if (e.z > e.targetZ) e.z = Math.max(e.targetZ, e.z - speed * dt);
          e.x = e.baseX + Math.sin(e.animTime * 1.8 + e.lanePhase) * 0.62;
        } else if (e.kind === 'armored') {
          const speed = 1.05;
          if (e.z > e.targetZ) e.z = Math.max(e.targetZ, e.z - speed * dt);
          e.x = e.baseX + Math.sin(e.animTime * 1.2 + e.lanePhase) * 0.2;
        } else if (e.kind === 'gargoyle') {
          const speed = 2.0;
          if (e.z > e.targetZ) e.z = Math.max(e.targetZ, e.z - speed * dt);
          e.x = e.baseX + Math.cos(e.animTime * 2.4 + e.lanePhase) * 0.85;
          e.y = -1.1 + Math.sin(e.animTime * 3.0) * 0.26;
        } else if (e.kind === 'boss') {
          const phase2 = e.hp <= e.maxHp * 0.5;
          const speed = phase2 ? 2.4 : 1.55;
          e.x = Math.sin(e.animTime * speed) * 1.65;
          e.y = -0.55 + Math.sin(e.animTime * (phase2 ? 3.2 : 2.3)) * 0.34;
          const desiredZ = phase2 ? e.targetZ - 0.8 * Math.max(0, Math.cos(e.animTime * 1.7)) : e.targetZ;
          if (e.z > desiredZ) e.z = Math.max(desiredZ, e.z - 1.5 * dt);
          else if (e.z < desiredZ) e.z = Math.min(desiredZ, e.z + 1.1 * dt);
          e.weakpointOpen = Math.sin(e.animTime * 2.4) > -0.25;
        }

        const inRange = e.z <= e.targetZ + 0.55;
        if (inRange && e.hasToken && e.attackCooldown <= 0) {
          e.state = 'windup';
          e.stateTimer = e.kind === 'boss' ? 0.92 : e.kind === 'hound' ? 1.0 : 1.15;
          if (e.kind === 'boss') e.weakpointOpen = true;
          soundEngine.playTelegraph();
        }
      } else if (e.state === 'windup') {
        if (e.kind === 'boss') {
          e.y = -0.45 + Math.sin(e.animTime * 5.0) * 0.12;
        }
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attacking';
          e.stateTimer = 0.18;
          this.executeEnemyAttack(e);
        }
      } else if (e.state === 'attacking') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'positioning';
          e.hasToken = false;
          const phase2 = e.kind === 'boss' && e.hp <= e.maxHp * 0.5;
          e.attackCooldown = e.kind === 'boss' ? (phase2 ? 1.15 : 1.55) : 2.8 + Math.random() * 0.7;
        }
      }
    }
  }

  private executeEnemyAttack(e: EnemyEntity) {
    if (e.kind === 'cultist' || e.kind === 'boss') {
      const phase2 = e.kind === 'boss' && e.hp <= e.maxHp * 0.5;
      const count = e.kind === 'boss' ? (phase2 ? 3 : 2) : 1;
      for (let k = 0; k < count; k++) {
        const offset =
          count === 3 ? (k - 1) * 0.55 : count === 2 ? (k === 0 ? -0.45 : 0.45) : 0;
        const startX = e.x + offset;
        const startY = e.kind === 'boss' ? e.y - 0.1 : -0.35;
        const dz = Math.max(1, e.z - this.camZ);
        const travelTime = e.kind === 'boss' ? (phase2 ? 1.22 : 1.45) : 1.85;
        this.projectiles.push({
          id: this.nextEntityId++,
          x: startX,
          y: startY,
          z: e.z - 0.3,
          vx: (this.camX - startX) / travelTime,
          vy: (this.camY + 0.15 - startY) / travelTime,
          vz: -dz / travelTime,
          hp: 1,
          animTime: 0,
        });
      }
      return;
    }

    // Melee strike hits player
    this.damagePlayer();
  }

  private damagePlayer() {
    if (this.pendingOutcome !== 'none' || this.phase !== 'playing' || this.hurtGraceTimer > 0) return;
    this.hp = Math.max(0, this.hp - 1);
    this.hurtGraceTimer = 1.1;
    this.combo = 0;
    this.hurtFlash = 0.75;
    this.trauma = 0.75;
    this.hitstopTimer = 0.05;
    soundEngine.playPlayerHurt();

    if (this.hp <= 0) {
      this.pendingOutcome = 'defeat';
      this.endBeatTimer = 0.55;
    }
    this.emitHud();
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.animTime += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.z <= this.camZ + 0.45) {
        this.projectiles.splice(i, 1);
        this.damagePlayer();
      }
    }
  }

  private updateProps(dt: number) {
    for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i];
      p.hitFlash = Math.max(0, p.hitFlash - dt);
      p.dangerTimer += dt;
      if (p.z < this.camZ - 1.5 || p.broken) {
        if (p.broken) {
          this.props.splice(i, 1);
        }
      }
    }
  }

  private buildProjectedTargets() {
    this.projectedTargets = [];

    for (const e of this.enemies) {
      if (e.state === 'dying') continue;
      const proj = projectWorldToScreen(e.x, e.y, e.z, this.camX, this.camY, this.camZ, this.camYaw);
      if (!proj.visible || proj.depth > 22) continue;

      const spriteKey = this.getEnemySpriteKey(e);
      const entry = this.atlas[spriteKey];
      const mult =
        e.kind === 'boss'
          ? entry.h > 40
            ? 0.58
            : 2.1
          : e.kind === 'armored'
            ? 1.25
            : 1.0;
      const sc = (proj.scale / 22) * mult;
      const drawW = entry.w * sc;
      const drawH = entry.h * sc;
      const x = proj.sx - drawW * 0.5;
      const y = proj.sy - drawH * (e.kind === 'gargoyle' ? 0.5 : e.kind === 'boss' ? 0.65 : 0.85);

      const headH = e.kind === 'boss' ? drawH * 0.22 : drawH * 0.34;
      const headW = e.kind === 'boss' ? drawW * 0.36 : drawW * 0.54;
      const headY = e.kind === 'boss' ? y + drawH * 0.36 : y;

      const target: ProjectedTarget = {
        id: e.id,
        targetType: 'enemy',
        enemyKind: e.kind,
        depth: proj.depth,
        bodyBox: {
          x: x + drawW * (e.kind === 'boss' ? 0.16 : 0.08),
          y: y + drawH * (e.kind === 'boss' ? 0.25 : 0.28),
          w: drawW * (e.kind === 'boss' ? 0.68 : 0.84),
          h: drawH * 0.72,
        },
        headBox: {
          x: proj.sx - headW * 0.5,
          y: headY,
          w: headW,
          h: headH,
        },
        weakpointOpen: e.weakpointOpen,
      };

      if (e.kind === 'boss') {
        target.weakpointBox = {
          x: proj.sx - drawW * 0.14,
          y: y + drawH * 0.5,
          w: drawW * 0.28,
          h: drawH * 0.2,
        };
      }

      this.projectedTargets.push(target);
    }

    for (const p of this.projectiles) {
      const proj = projectWorldToScreen(p.x, p.y, p.z, this.camX, this.camY, this.camZ, this.camYaw);
      if (!proj.visible) continue;
      const size = Math.max(12, (proj.scale / 22) * 14);
      this.projectedTargets.push({
        id: p.id,
        targetType: 'projectile',
        depth: proj.depth,
        bodyBox: {
          x: proj.sx - size * 0.65,
          y: proj.sy - size * 0.65,
          w: size * 1.3,
          h: size * 1.3,
        },
      });
    }

    for (const pr of this.props) {
      if (pr.broken || pr.rescued) continue;
      const proj = projectWorldToScreen(pr.x, pr.y, pr.z, this.camX, this.camY, this.camZ, this.camYaw);
      if (!proj.visible || proj.depth > 18) continue;
      const key: SpriteKey =
        pr.kind === 'crate'
          ? 'crate'
          : pr.kind === 'medkit'
            ? 'medkit'
            : Math.floor(pr.dangerTimer * 4) % 2 === 0
              ? 'survivor_0'
              : 'survivor_1';
      const entry = this.atlas[key];
      const spriteScale = proj.scale / 24;
      const w = entry.w * spriteScale;
      const h = entry.h * spriteScale;
      this.projectedTargets.push({
        id: pr.id,
        targetType: 'prop',
        propKind: pr.kind,
        depth: proj.depth,
        bodyBox: {
          x: proj.sx - w * 0.5,
          y: proj.sy - h * 0.85,
          w,
          h,
        },
      });
    }
  }

  private updateHoverState() {
    const hit = evaluateShotHit(this.aimX, this.aimY, this.projectedTargets);
    if (!hit.target) {
      this.hoverZone = 'none';
    } else if (hit.zone === 'head' || hit.zone === 'weakpoint' || hit.zone === 'projectile') {
      this.hoverZone = 'crit';
    } else {
      this.hoverZone = 'enemy';
    }
  }

  private spawnParticles(x: number, y: number, count: number, color: string, speed: number) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd - 35;
      p.maxLife = 0.25 + Math.random() * 0.25;
      p.life = p.maxLife;
      p.size = Math.random() > 0.5 ? 3 : 2;
      p.color = color;
    }
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string, life = 0.72) {
    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % MAX_POPUPS;
    const minPad = text.length > 10 ? 74 : 36;
    pop.active = true;
    pop.x = Math.max(minPad, Math.min(INTERNAL_W - minPad, x));
    pop.y = Math.max(22, Math.min(INTERNAL_H - 22, y));
    pop.vy = -22;
    pop.life = life;
    pop.text = text;
    pop.color = color;
  }

  private updatePopups(dt: number) {
    for (const pop of this.popups) {
      if (!pop.active) continue;
      pop.life -= dt;
      if (pop.life <= 0) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dt;
    }
  }

  private getEnemySpriteKey(e: EnemyEntity): SpriteKey {
    const frame = Math.floor(e.animTime * 5) % 2;
    if (e.headLost) return 'zombie_headless';
    switch (e.kind) {
      case 'zombie':
        return e.state === 'windup' || e.state === 'attacking'
          ? 'zombie_atk'
          : frame === 0
            ? 'zombie_0'
            : 'zombie_1';
      case 'hound':
        return e.state === 'windup' || e.state === 'attacking'
          ? 'hound_atk'
          : frame === 0
            ? 'hound_0'
            : 'hound_1';
      case 'cultist':
        return e.state === 'windup' || e.state === 'attacking' ? 'cultist_atk' : 'cultist_0';
      case 'armored':
        return e.state === 'windup' || e.state === 'attacking'
          ? 'armored_atk'
          : frame === 0
            ? 'armored_0'
            : 'armored_1';
      case 'gargoyle':
        return frame === 0 ? 'gargoyle_0' : 'gargoyle_1';
      case 'boss': {
        const flapSpeed = e.state === 'windup' ? 11 : 7;
        const flyIdx = Math.floor(e.animTime * flapSpeed) % 4;
        return (`boss_fly_${flyIdx}`) as SpriteKey;
      }
    }
  }

  private render() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    const seg = this.getCurrentSegment();
    const theme = this.phase === 'title' ? 'courtyard' : seg.theme;
    const pal = THEME_PALETTES[theme];

    // Camera shake offset (pixel snapped)
    const shakeMag = this.trauma * this.trauma * 7;
    const shakeX = Math.round((Math.random() * 2 - 1) * shakeMag);
    const shakeY = Math.round((Math.random() * 2 - 1) * shakeMag);

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 1. Sky / Ceiling backdrop
    ctx.fillStyle = pal.skyTop;
    ctx.fillRect(-10, -10, INTERNAL_W + 20, INTERNAL_H * 0.55);
    ctx.fillStyle = pal.skyBot;
    ctx.fillRect(-10, Math.floor(INTERNAL_H * 0.25), INTERNAL_W + 20, Math.floor(INTERNAL_H * 0.3));

    // Moon / Stained Glass window at vanishing point
    const vanishX = Math.round(INTERNAL_W * 0.5 - this.camYaw * 160);
    const horizonY = Math.round(INTERNAL_H * 0.51 + this.camY * 14);

    if (theme === 'courtyard') {
      // Twinkling pixel stars
      ctx.fillStyle = '#94a3b8';
      for (let s = 0; s < 14; s++) {
        const sx = ((s * 67 + Math.round(vanishX * 0.25)) % (INTERNAL_W - 20)) + 10;
        const sy = 12 + ((s * 29) % 44);
        ctx.fillRect(sx, sy, 1, 1);
      }

      // Pixel-stepped circular Blood Moon with dark crater dither
      const mx = vanishX + 64;
      const my = horizonY - 72;
      const r = 14;
      for (let dy = -r; dy <= r; dy++) {
        const span = Math.round(Math.sqrt(r * r - dy * dy));
        ctx.fillStyle = dy < -4 ? '#ef4444' : dy < 6 ? '#dc2626' : '#991b1b';
        ctx.fillRect(mx - span, my + dy, span * 2, 1);
      }
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(mx - 6, my - 4, 5, 4);
      ctx.fillRect(mx + 3, my + 2, 6, 5);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(mx - 7, my - 9, 4, 2);

      // Detailed 16-bit Gothic Mansion silhouette (pointed gable, bell towers, arched windows)
      ctx.fillStyle = '#111120';
      ctx.fillRect(vanishX - 58, horizonY - 52, 116, 52);
      // Center gable triangle
      for (let row = 0; row < 24; row++) {
        ctx.fillRect(vanishX - 28 + row, horizonY - 52 - row, 56 - row * 2, 1);
      }
      // Twin spires
      ctx.fillRect(vanishX - 46, horizonY - 78, 16, 26);
      ctx.fillRect(vanishX + 30, horizonY - 78, 16, 26);
      for (let row = 0; row < 12; row++) {
        ctx.fillRect(vanishX - 46 + Math.floor(row * 0.65), horizonY - 78 - row, 16 - Math.floor(row * 1.3), 1);
        ctx.fillRect(vanishX + 30 + Math.floor(row * 0.65), horizonY - 78 - row, 16 - Math.floor(row * 1.3), 1);
      }
      // Glowing amber mansion windows with mullions
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(vanishX - 41, horizonY - 68, 6, 9);
      ctx.fillRect(vanishX + 35, horizonY - 68, 6, 9);
      ctx.fillRect(vanishX - 24, horizonY - 38, 8, 12);
      ctx.fillRect(vanishX + 16, horizonY - 38, 8, 12);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(vanishX - 8, horizonY - 26, 16, 26);
      ctx.fillStyle = '#090811';
      ctx.fillRect(vanishX - 1, horizonY - 26, 2, 26);
      ctx.fillRect(vanishX - 8, horizonY - 14, 16, 2);
    } else if (theme === 'rooftop') {
      // Rooftop moonlit storm sky, lightning flash, blood moon, distant spires & stone parapet
      ctx.fillStyle = '#94a3b8';
      for (let s = 0; s < 16; s++) {
        const sx = ((s * 73 + Math.round(vanishX * 0.2)) % (INTERNAL_W - 20)) + 10;
        const sy = 10 + ((s * 31) % 38);
        ctx.fillRect(sx, sy, 1, 1);
      }

      // Storm clouds band
      ctx.fillStyle = '#12152b';
      ctx.fillRect(0, horizonY - 46, INTERNAL_W, 18);
      ctx.fillStyle = '#1c183b';
      ctx.fillRect(28, horizonY - 56, 84, 14);
      ctx.fillRect(230, horizonY - 52, 108, 12);

      // Giant crimson full moon over the rooftop
      const mx = vanishX;
      const my = horizonY - 64;
      const r = 20;
      for (let dy = -r; dy <= r; dy++) {
        const span = Math.round(Math.sqrt(r * r - dy * dy));
        ctx.fillStyle = dy < -6 ? '#f87171' : dy < 8 ? '#dc2626' : '#991b1b';
        ctx.fillRect(mx - span, my + dy, span * 2, 1);
      }
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(mx - 8, my - 5, 6, 5);
      ctx.fillRect(mx + 4, my + 3, 7, 6);

      // Gothic rooftop spires silhouette along the horizon
      ctx.fillStyle = '#0c0d1c';
      ctx.fillRect(0, horizonY - 14, INTERNAL_W, 14);
      for (const sx of [vanishX - 90, vanishX - 42, vanishX + 42, vanishX + 90]) {
        for (let row = 0; row < 20; row++) {
          ctx.fillRect(sx - 8 + Math.floor(row * 0.4), horizonY - 14 - row, 16 - Math.floor(row * 0.8), 1);
        }
      }
    } else if (theme === 'sanctum') {
      // Grand crimson stained glass rose window + vaulted arch
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(vanishX - 30, horizonY - 78, 60, 66);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(vanishX - 24, horizonY - 72, 48, 54);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(vanishX - 4, horizonY - 62, 8, 36);
      ctx.fillRect(vanishX - 18, horizonY - 48, 36, 6);
    } else {
      // Arched corridor doorway
      ctx.fillStyle = '#090811';
      ctx.fillRect(vanishX - 30, horizonY - 54, 60, 54);
      ctx.fillStyle = pal.trim;
      ctx.fillRect(vanishX - 32, horizonY - 56, 64, 4);
    }

    // 2. SNES Mode-7 style striped perspective floor
    const floorRows = INTERNAL_H - horizonY + 10;
    for (let y = 0; y < floorRows; y++) {
      const sy = horizonY + y;
      const dist = 34 / Math.max(1, y + 3);
      const stripe = Math.floor((dist + this.camZ * 0.85) * 1.8) % 2 === 0;
      ctx.fillStyle = stripe ? pal.floorA : pal.floorB;
      ctx.fillRect(-10, sy, INTERNAL_W + 20, 1);
    }

    // Center crimson carpet runner in hall & sanctum
    if (theme === 'hall' || theme === 'sanctum') {
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.moveTo(vanishX - 10, horizonY);
      ctx.lineTo(vanishX + 10, horizonY);
      ctx.lineTo(vanishX + 86, INTERNAL_H + 8);
      ctx.lineTo(vanishX - 86, INTERNAL_H + 8);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Perspective corridor walls, pillars & flickering torches along Z
    const firstRib = Math.floor(this.camZ / 3) * 3 + 3;
    for (let rz = firstRib + 18; rz >= firstRib; rz -= 3) {
      for (const side of [-1, 1]) {
        const wallX = side * 2.55;
        const pBot = projectWorldToScreen(wallX, 0.55, rz, this.camX, this.camY, this.camZ, this.camYaw);
        const topWorldY = theme === 'rooftop' ? -0.45 : -2.05;
        const pTop = projectWorldToScreen(wallX, topWorldY, rz, this.camX, this.camY, this.camZ, this.camYaw);
        if (!pBot.visible || !pTop.visible) continue;

        // Connect adjacent rib with perspective stone wall (indoor) or low parapet/fence (courtyard/rooftop)
        const pNextBot = projectWorldToScreen(wallX, 0.55, rz + 3, this.camX, this.camY, this.camZ, this.camYaw);
        const pNextTop = projectWorldToScreen(wallX, topWorldY, rz + 3, this.camX, this.camY, this.camZ, this.camYaw);
        if (pNextBot.visible && pNextTop.visible) {
          if (theme === 'courtyard' || theme === 'rooftop') {
            // Low stone parapet / graveyard wall leaving sky wide open
            const frac = theme === 'rooftop' ? 0.85 : 0.25;
            const yWall0 = Math.round(pBot.sy - (pBot.sy - pTop.sy) * frac);
            const yWall1 = Math.round(pNextBot.sy - (pNextBot.sy - pNextTop.sy) * frac);
            ctx.fillStyle = theme === 'rooftop' ? '#1c2033' : '#181a29';
            ctx.beginPath();
            ctx.moveTo(pBot.sx, pBot.sy);
            ctx.lineTo(pNextBot.sx, pNextBot.sy);
            ctx.lineTo(pNextBot.sx, yWall1);
            ctx.lineTo(pBot.sx, yWall0);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = Math.round(rz) % 6 === 0 ? pal.wallDark : '#14111c';
            ctx.beginPath();
            ctx.moveTo(pBot.sx, pBot.sy);
            ctx.lineTo(pNextBot.sx, pNextBot.sy);
            ctx.lineTo(pNextTop.sx, pNextTop.sy);
            ctx.lineTo(pTop.sx, pTop.sy);
            ctx.closePath();
            ctx.fill();
          }
        }

        const pw = Math.max(3, Math.round(pBot.scale * 0.24));
        const ph = Math.max(8, Math.round(pBot.sy - pTop.sy));
        const px = Math.round(pBot.sx - pw * 0.5);
        const py = Math.round(pTop.sy);

        ctx.fillStyle = pal.wallDark;
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = pal.wallLight;
        ctx.fillRect(px + (side < 0 ? pw - Math.max(1, Math.floor(pw * 0.35)) : 0), py, Math.max(1, Math.floor(pw * 0.35)), ph);
        ctx.fillStyle = pal.trim;
        ctx.fillRect(px - 1, py, pw + 2, Math.max(2, Math.round(pw * 0.35)));

        // Flickering torch / specimen vat every other rib
        if (Math.round(rz) % 6 === 0) {
          const flicker = Math.floor(performance.now() / 90 + rz) % 2 === 0;
          const tSize = Math.max(2, Math.round(pw * 0.45));
          const tx = Math.round(px + (side < 0 ? pw + 1 : -tSize - 1));
          const ty = Math.round(py + ph * 0.34);
          ctx.fillStyle = pal.torch;
          ctx.fillRect(tx, ty, tSize, tSize + (flicker ? 2 : 0));
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(tx + 1, ty + 1, Math.max(1, tSize - 2), Math.max(1, tSize - 2));
        }
      }
    }

    // 4. Depth-sorted world entities (props, enemies, projectiles)
    type RenderItem =
      | { kind: 'enemy'; z: number; e: EnemyEntity }
      | { kind: 'prop'; z: number; p: PropEntity }
      | { kind: 'proj'; z: number; pr: ProjectileEntity };

    const items: RenderItem[] = [];
    for (const e of this.enemies) items.push({ kind: 'enemy', z: e.z, e });
    for (const p of this.props) if (!p.broken && !p.rescued) items.push({ kind: 'prop', z: p.z, p });
    for (const pr of this.projectiles) items.push({ kind: 'proj', z: pr.z, pr });

    items.sort((a, b) => b.z - a.z); // Painter's algorithm: far to near

    for (const item of items) {
      if (item.kind === 'prop') {
        this.drawProp(ctx, item.p);
      } else if (item.kind === 'enemy') {
        this.drawEnemy(ctx, item.e);
      } else {
        this.drawProjectile(ctx, item.pr);
      }
    }

    // Title screen atmospheric silhouette walkers in background
    if (this.phase === 'title') {
      const z1 = 10 - ((this.titlePanTime * 1.1) % 6);
      const proj = projectWorldToScreen(-0.8, 0, this.camZ + z1, this.camX, this.camY, this.camZ, this.camYaw);
      if (proj.visible) {
        const entry = this.atlas[Math.floor(this.titlePanTime * 3) % 2 === 0 ? 'zombie_0' : 'zombie_1'];
        const sc = proj.scale / 22;
        const dw = Math.round(entry.w * sc);
        const dh = Math.round(entry.h * sc);
        ctx.globalAlpha = 0.7;
        ctx.drawImage(entry.normal, Math.round(proj.sx - dw * 0.5), Math.round(proj.sy - dh * 0.85), dw, dh);
        ctx.globalAlpha = 1;
      }
    }

    // 5. Pixel particles & popups
    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }

    ctx.font = 'bold 8px Silkscreen, monospace';
    ctx.textAlign = 'center';
    for (const pop of this.popups) {
      if (!pop.active) continue;
      const px = Math.round(pop.x);
      const py = Math.round(pop.y);
      ctx.fillStyle = '#090811';
      ctx.fillText(pop.text, px + 1, py + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, px, py);
    }

    // 6. First-person SNES gun barrel & muzzle flash (bottom right)
    if (this.phase === 'playing') {
      this.drawWeaponViewmodel(ctx);
    }

    // 7. Player hurt edge vignette
    if (this.hurtFlash > 0) {
      ctx.strokeStyle = `rgba(220, 38, 38, ${Math.min(0.85, this.hurtFlash)})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(2, 2, INTERNAL_W - 4, INTERNAL_H - 4);
    }

    // 8. Muzzle flash subtle screen warm pop
    if (this.muzzleFlash > 0.04) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.09)';
      ctx.fillRect(0, 0, INTERNAL_W, INTERNAL_H);
    }

    // 9. Pixel crosshair
    if (this.phase === 'playing') {
      this.drawCrosshair(ctx);
    }

    ctx.restore();
  }

  private drawProp(ctx: CanvasRenderingContext2D, p: PropEntity) {
    const proj = projectWorldToScreen(p.x, p.y, p.z, this.camX, this.camY, this.camZ, this.camYaw);
    if (!proj.visible || proj.depth > 22) return;
    const key: SpriteKey =
      p.kind === 'crate'
        ? 'crate'
        : p.kind === 'medkit'
          ? 'medkit'
          : Math.floor(p.dangerTimer * 4) % 2 === 0
            ? 'survivor_0'
            : 'survivor_1';
    const entry = this.atlas[key];
    const sc = proj.scale / 24;
    const dw = Math.max(4, Math.round(entry.w * sc));
    const dh = Math.max(4, Math.round(entry.h * sc));
    const dx = Math.round(proj.sx - dw * 0.5);
    const dy = Math.round(proj.sy - dh * 0.85);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(dx + 2, Math.round(proj.sy - 2), Math.max(4, dw - 4), 3);

    ctx.drawImage(p.hitFlash > 0 ? entry.flash : entry.normal, dx, dy, dw, dh);

    if (p.kind === 'survivor' && proj.depth < 14) {
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090811';
      ctx.fillText('CIVIL +350', Math.round(proj.sx) + 1, dy - 3);
      ctx.fillStyle = '#facc15';
      ctx.fillText('CIVIL +350', Math.round(proj.sx), dy - 4);
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity) {
    const proj = projectWorldToScreen(e.x, e.y, e.z, this.camX, this.camY, this.camZ, this.camYaw);
    if (!proj.visible || proj.depth > 24) return;

    const key = this.getEnemySpriteKey(e);
    const entry = this.atlas[key];
    const mult =
      e.kind === 'boss'
        ? entry.h > 40
          ? 0.58
          : 2.1
        : e.kind === 'armored'
          ? 1.25
          : 1.0;
    const sc = (proj.scale / 22) * mult;
    const dw = Math.max(6, Math.round(entry.w * sc));
    const dh = Math.max(6, Math.round(entry.h * sc));
    const dx = Math.round(proj.sx - dw * 0.5);
    const dy = Math.round(proj.sy - dh * (e.kind === 'gargoyle' ? 0.5 : e.kind === 'boss' ? 0.65 : 0.85));

    // Ground shadow (for airborne boss, project shadow onto roof floor y=0)
    if (e.state !== 'dying') {
      const shadowProj =
        e.kind === 'boss'
          ? projectWorldToScreen(e.x, 0.35, e.z, this.camX, this.camY, this.camZ, this.camYaw)
          : proj;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(
        Math.round(shadowProj.sx - dw * 0.25),
        Math.round(shadowProj.sy - 2),
        Math.max(6, Math.round(dw * 0.5)),
        3
      );
    }

    ctx.save();
    if (e.state === 'dying') {
      ctx.globalAlpha = Math.max(0.2, e.stateTimer / 0.38);
      ctx.translate(dx + dw * 0.5, dy + dh * 0.5);
      ctx.rotate(e.dyingSpin * (0.38 - e.stateTimer));
      ctx.drawImage(e.hitFlash > 0 ? entry.flash : entry.normal, -dw * 0.5, -dh * 0.5, dw, dh);
    } else {
      ctx.drawImage(e.hitFlash > 0 ? entry.flash : entry.normal, dx, dy, dw, dh);
    }
    ctx.restore();

    // Boss exposed weakpoint pulsing halo over chest core
    if (e.kind === 'boss' && e.weakpointOpen && e.state !== 'dying') {
      const pulse = Math.floor(performance.now() / 120) % 2 === 0;
      ctx.strokeStyle = pulse ? '#facc15' : '#ef4444';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        Math.round(proj.sx - dw * 0.14),
        Math.round(dy + dh * 0.5),
        Math.round(dw * 0.28),
        Math.round(dh * 0.2)
      );
    }

    // Windup telegraph marker ("¡!" crimson warning)
    if (e.state === 'windup') {
      const blink = Math.floor(performance.now() / 80) % 2 === 0;
      const wx = Math.round(proj.sx);
      const wy = Math.max(14, dy - 6);
      ctx.fillStyle = '#090811';
      ctx.fillRect(wx - 5, wy - 9, 10, 11);
      ctx.fillStyle = blink ? '#ef4444' : '#facc15';
      ctx.fillRect(wx - 4, wy - 8, 8, 9);
      ctx.fillStyle = '#090811';
      ctx.fillRect(wx - 1, wy - 7, 2, 4);
      ctx.fillRect(wx - 1, wy - 2, 2, 2);
    }
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, pr: ProjectileEntity) {
    const proj = projectWorldToScreen(pr.x, pr.y, pr.z, this.camX, this.camY, this.camZ, this.camYaw);
    if (!proj.visible) return;
    const key: SpriteKey = Math.floor(pr.animTime * 10) % 2 === 0 ? 'orb_0' : 'orb_1';
    const entry = this.atlas[key];
    const size = Math.max(8, Math.round((proj.scale / 22) * 11));
    ctx.drawImage(entry.normal, Math.round(proj.sx - size * 0.5), Math.round(proj.sy - size * 0.5), size, size);
  }

  private drawWeaponViewmodel(ctx: CanvasRenderingContext2D) {
    const spec = WEAPONS[this.weapon];
    const offsetX = Math.round((this.aimX - INTERNAL_W * 0.5) * 0.16);
    const recoilY = Math.round(this.gunRecoil * 10);
    const reloadTilt = this.reloading
      ? Math.round(Math.sin((this.reloadTimer / spec.reloadDuration) * Math.PI) * 24)
      : 0;

    const spriteKey: SpriteKey =
      this.weapon === 'pistol'
        ? 'gun_pistol'
        : this.weapon === 'shotgun'
          ? 'gun_shotgun'
          : this.weapon === 'smg'
            ? 'gun_smg'
            : 'gun_rifle';

    const entry = this.atlas[spriteKey];
    const dw = entry.w * 2;
    const dh = entry.h * 2;
    const gx = Math.round(INTERNAL_W * 0.53 + offsetX);
    const gy = INTERNAL_H - dh + 4 + recoilY + reloadTilt;

    // Muzzle flash at barrel tip
    if (this.muzzleFlash > 0) {
      ctx.fillStyle = '#f97316';
      ctx.fillRect(gx + 10, gy - 10, 20, 14);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(gx + 13, gy - 8, 14, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx + 16, gy - 5, 8, 6);
    }

    ctx.drawImage(entry.normal, gx, gy, dw, dh);
  }

  private drawCrosshair(ctx: CanvasRenderingContext2D) {
    const cx = Math.round(this.aimX);
    const cy = Math.round(this.aimY);
    const spread = WEAPONS[this.weapon].spreadRadius;

    let ringColor = '#facc15';
    if (this.hoverZone === 'crit') ringColor = '#ef4444';
    else if (this.hoverZone === 'enemy') ringColor = '#fb923c';
    else if (this.hoverZone === 'friendly') ringColor = '#38bdf8';

    // Dark pixel outline for high contrast over bright flames
    ctx.fillStyle = '#090811';
    ctx.fillRect(cx - 9, cy - 1, 6, 3);
    ctx.fillRect(cx + 4, cy - 1, 6, 3);
    ctx.fillRect(cx - 1, cy - 9, 3, 6);
    ctx.fillRect(cx - 1, cy + 4, 3, 6);

    ctx.fillStyle = ringColor;
    ctx.fillRect(cx - 8, cy, 5, 1);
    ctx.fillRect(cx + 4, cy, 5, 1);
    ctx.fillRect(cx, cy - 8, 1, 5);
    ctx.fillRect(cx, cy + 4, 1, 5);
    ctx.fillRect(cx, cy, 1, 1);

    // Corner arcade bracket ticks (expanded for shotgun spread!)
    const b = spread > 0 ? 10 : 6;
    ctx.fillRect(cx - b, cy - b, 2, 1);
    ctx.fillRect(cx - b, cy - b, 1, 2);
    ctx.fillRect(cx + b - 1, cy - b, 2, 1);
    ctx.fillRect(cx + b, cy - b, 1, 2);
    ctx.fillRect(cx - b, cy + b, 2, 1);
    ctx.fillRect(cx - b, cy + b - 1, 1, 2);
    ctx.fillRect(cx + b - 1, cy + b, 2, 1);
    ctx.fillRect(cx + b, cy + b - 1, 1, 2);

    if (this.ammo === 0 && !this.reloading) {
      ctx.font = 'bold 6px Silkscreen, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090811';
      ctx.fillText('RECARGA', cx + 1, cy + 16);
      ctx.fillStyle = '#ef4444';
      ctx.fillText('RECARGA', cx, cy + 15);
    }
  }

  private emitHud() {
    const seg = this.getCurrentSegment();
    const spec = WEAPONS[this.weapon];
    const boss = this.enemies.find((e) => e.kind === 'boss' && e.state !== 'dying');
    const windupCount = this.enemies.filter((e) => e.state === 'windup').length;

    this.onHudChange({
      phase: this.phase,
      outcome: this.outcome,
      hp: this.hp,
      maxHp: MAX_HP,
      ammo: this.ammo,
      maxAmmo: spec.magSize,
      weapon: this.weapon,
      weaponName: spec.name,
      weaponModeLabel: spec.modeLabel,
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / spec.reloadDuration : 1,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      combo: this.combo,
      kills: this.kills,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      zoneIndex: seg.zoneIndex,
      totalZones: TOTAL_ZONES,
      zoneName: seg.zoneName,
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 68,
      bossActive: Boolean(boss),
      bossName: 'EMPERATRIZ ALADA',
      dangerLevel: Math.min(1, windupCount * 0.5),
      bannerText: this.bannerText,
      muted: soundEngine.isMuted(),
      scanlines: this.scanlines,
      elapsedSeconds: Math.round(this.elapsedSeconds),
    });
  }
}
