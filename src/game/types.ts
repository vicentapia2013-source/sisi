export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameOutcome = 'none' | 'victory' | 'defeat';

export type WeaponKind = 'pistol' | 'shotgun' | 'smg' | 'rifle';

export interface WeaponSpec {
  kind: WeaponKind;
  name: string;
  modeLabel: string;
  magSize: number;
  reloadDuration: number;
  autoFire: boolean;
  fireInterval: number;
  bodyDamage: number;
  headDamage: number;
  piercesArmor: boolean;
  spreadRadius: number;
}

export type EnemyKind =
  | 'zombie'     // Steady shambling ghoul, weak to headshots
  | 'hound'      // Fast zigzagging hellhound
  | 'cultist'    // Ranged crimson acolyte throwing shootable acid orbs
  | 'armored'    // Heavy undead brute with iron torso armor (shoot head!)
  | 'gargoyle'   // Swooping aerial terror from upper rafters
  | 'boss';      // Zone 4 Necro-Guardian with glowing core weakpoint

export type EnemyState =
  | 'approaching'
  | 'positioning'
  | 'windup'
  | 'attacking'
  | 'staggered'
  | 'dying';

export type HitZone =
  | 'head'
  | 'weakpoint'
  | 'body'
  | 'armor'
  | 'projectile'
  | 'crate'
  | 'medkit'
  | 'survivor'
  | 'miss';

export type ZoneTheme = 'courtyard' | 'hall' | 'catacombs' | 'sanctum' | 'rooftop';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;         // World X relative to corridor center (-3.5 .. 3.5)
  y: number;         // World Y (0 = floor, negative = up)
  z: number;         // Depth along corridor
  baseX: number;
  hp: number;
  maxHp: number;
  state: EnemyState;
  stateTimer: number;
  animTime: number;
  hitFlash: number;
  hasToken: boolean;
  weakpointOpen: boolean;
  headLost: boolean;
  lanePhase: number;
  targetZ: number;
  attackCooldown: number;
  dyingVelY: number;
  dyingSpin: number;
}

export interface ProjectileEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  animTime: number;
}

export interface PropEntity {
  id: number;
  kind: 'crate' | 'medkit' | 'survivor';
  x: number;
  y: number;
  z: number;
  hp: number;
  broken: boolean;
  hitFlash: number;
  rescued: boolean;
  dangerTimer: number;
}

export interface ScreenBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ProjectedTarget {
  id: number;
  targetType: 'enemy' | 'projectile' | 'prop';
  enemyKind?: EnemyKind;
  propKind?: 'crate' | 'medkit' | 'survivor';
  depth: number;
  bodyBox: ScreenBox;
  headBox?: ScreenBox;
  weakpointBox?: ScreenBox;
  weakpointOpen?: boolean;
}

export interface RailEncounterSpawn {
  kind: EnemyKind;
  offsetX: number;
  offsetZ: number;
  delay?: number;
}

export interface RailPropSpawn {
  kind: 'crate' | 'medkit' | 'survivor';
  offsetX: number;
  z: number;
}

export interface RailSegment {
  id: string;
  zoneIndex: number; // 0..3
  zoneName: string;
  theme: ZoneTheme;
  startZ: number;
  endZ: number;
  curveX: number;    // Lateral bend during this segment
  yawOffset: number; // Camera yaw drift for cinematic turns
  encounter?: {
    triggerZ: number;
    label: string;
    spawns: RailEncounterSpawn[];
  };
  props: RailPropSpawn[];
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: GameOutcome;
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  weapon: WeaponKind;
  weaponName: string;
  weaponModeLabel: string;
  reloading: boolean;
  reloadProgress: number;
  score: number;
  bestScore: number;
  combo: number;
  kills: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  zoneIndex: number;
  totalZones: number;
  zoneName: string;
  bossHp: number;
  bossMaxHp: number;
  bossActive: boolean;
  bossName: string;
  dangerLevel: number; // 0..1 when enemy winding up
  bannerText: string;
  muted: boolean;
  scanlines: boolean;
  elapsedSeconds: number;
}
