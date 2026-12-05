import type {
  EnemyEntity,
  EnemyKind,
  HitZone,
  ProjectedTarget,
  ScreenBox,
  WeaponKind,
  WeaponSpec,
} from './types';

export const INTERNAL_W = 384;
export const INTERNAL_H = 216;
export const FOCAL_LENGTH = 205;
export const MAX_AMMO = 8;
export const MAX_HP = 6;
export const RELOAD_DURATION = 0.45;
export const MAX_ATTACK_TOKENS = 2;

export const WEAPONS: Record<WeaponKind, WeaponSpec> = {
  pistol: {
    kind: 'pistol',
    name: 'PISTOLA 9MM',
    modeLabel: 'SEMI',
    magSize: 8,
    reloadDuration: 0.42,
    autoFire: false,
    fireInterval: 0.14,
    bodyDamage: 1,
    headDamage: 3,
    piercesArmor: false,
    spreadRadius: 0,
  },
  shotgun: {
    kind: 'shotgun',
    name: 'ESCOPETA',
    modeLabel: 'DISPERSIÓN',
    magSize: 6,
    reloadDuration: 0.55,
    autoFire: false,
    fireInterval: 0.28,
    bodyDamage: 2,
    headDamage: 4,
    piercesArmor: false,
    spreadRadius: 12,
  },
  smg: {
    kind: 'smg',
    name: 'SUBFUSIL MP',
    modeLabel: 'AUTO',
    magSize: 24,
    reloadDuration: 0.46,
    autoFire: true,
    fireInterval: 0.09,
    bodyDamage: 1,
    headDamage: 2,
    piercesArmor: false,
    spreadRadius: 0,
  },
  rifle: {
    kind: 'rifle',
    name: 'FUSIL ASALTO',
    modeLabel: 'AUTO · PERF.',
    magSize: 30,
    reloadDuration: 0.5,
    autoFire: true,
    fireInterval: 0.105,
    bodyDamage: 2,
    headDamage: 4,
    piercesArmor: true,
    spreadRadius: 0,
  },
};

export function getWeaponForZone(zoneIndex: number): WeaponKind {
  switch (zoneIndex) {
    case 0:
      return 'pistol';
    case 1:
      return 'shotgun';
    case 2:
      return 'smg';
    default:
      return 'rifle';
  }
}

export function clampDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0.016;
  return Math.min(rawDt, 0.05);
}

export function screenToInternal(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number }
): { x: number; y: number } {
  const safeW = Math.max(1, rect.width);
  const safeH = Math.max(1, rect.height);
  const nx = Math.max(0, Math.min(1, (clientX - rect.left) / safeW));
  const ny = Math.max(0, Math.min(1, (clientY - rect.top) / safeH));
  return {
    x: nx * INTERNAL_W,
    y: ny * INTERNAL_H,
  };
}

export function projectWorldToScreen(
  wx: number,
  wy: number,
  wz: number,
  camX: number,
  camY: number,
  camZ: number,
  camYaw: number = 0
): { sx: number; sy: number; scale: number; depth: number; visible: boolean } {
  const dx = wx - camX;
  const dy = wy - camY;
  const dz = wz - camZ;

  // Apply subtle camera yaw rotation around Y for rail turns
  const cosY = Math.cos(camYaw);
  const sinY = Math.sin(camYaw);
  const rx = dx * cosY - dz * sinY;
  const rz = dx * sinY + dz * cosY;

  if (rz <= 0.35) {
    return { sx: INTERNAL_W * 0.5, sy: INTERNAL_H * 0.5, scale: 0, depth: rz, visible: false };
  }

  const scale = FOCAL_LENGTH / rz;
  const sx = INTERNAL_W * 0.5 + rx * scale;
  const sy = INTERNAL_H * 0.52 + dy * scale;

  return { sx, sy, scale, depth: rz, visible: true };
}

export function pointInBox(px: number, py: number, box: ScreenBox): boolean {
  return (
    px >= box.x &&
    px <= box.x + box.w &&
    py >= box.y &&
    py <= box.y + box.h
  );
}

export function evaluateShotHit(
  aimX: number,
  aimY: number,
  targets: ProjectedTarget[]
): { target: ProjectedTarget | null; zone: HitZone } {
  const sorted = [...targets].sort((a, b) => a.depth - b.depth);

  // 1. Check airborne projectiles first with generous arcade forgiveness
  for (const t of sorted) {
    if (t.targetType === 'projectile' && pointInBox(aimX, aimY, t.bodyBox)) {
      return { target: t, zone: 'projectile' };
    }
  }

  // 2. Check enemies and props front-to-back
  for (const t of sorted) {
    if (t.targetType === 'enemy') {
      if (t.weakpointOpen && t.weakpointBox && pointInBox(aimX, aimY, t.weakpointBox)) {
        return { target: t, zone: 'weakpoint' };
      }
      if (t.headBox && pointInBox(aimX, aimY, t.headBox)) {
        return { target: t, zone: 'head' };
      }
      if (pointInBox(aimX, aimY, t.bodyBox)) {
        if (t.enemyKind === 'armored') {
          return { target: t, zone: 'armor' };
        }
        return { target: t, zone: 'body' };
      }
    } else if (t.targetType === 'prop') {
      if (pointInBox(aimX, aimY, t.bodyBox)) {
        if (t.propKind === 'medkit') return { target: t, zone: 'medkit' };
        if (t.propKind === 'survivor') return { target: t, zone: 'survivor' };
        return { target: t, zone: 'crate' };
      }
    }
  }

  return { target: null, zone: 'miss' };
}

// Evaluates shotgun buckshot spread (center + 4 radial pellets), never hurting survivors accidentally on outer pellets
export function evaluateSpreadShotHits(
  aimX: number,
  aimY: number,
  targets: ProjectedTarget[],
  spreadRadius: number
): Array<{ target: ProjectedTarget; zone: HitZone }> {
  const center = evaluateShotHit(aimX, aimY, targets);
  const results: Array<{ target: ProjectedTarget; zone: HitZone }> = [];
  const seenIds = new Set<number>();

  if (center.target && center.zone !== 'miss') {
    results.push({ target: center.target, zone: center.zone });
    seenIds.add(center.target.id);
  }

  if (spreadRadius <= 0) return results;

  const offsets = [
    { dx: -spreadRadius, dy: 0 },
    { dx: spreadRadius, dy: 0 },
    { dx: 0, dy: -spreadRadius * 0.7 },
    { dx: 0, dy: spreadRadius * 0.7 },
  ];

  for (const off of offsets) {
    const hit = evaluateShotHit(aimX + off.dx, aimY + off.dy, targets);
    if (hit.target && hit.zone !== 'miss' && !seenIds.has(hit.target.id)) {
      results.push({ target: hit.target, zone: hit.zone });
      seenIds.add(hit.target.id);
    }
  }

  return results;
}

export function computeDamageAndScore(
  zone: HitZone,
  enemyKind: EnemyKind,
  combo: number,
  weapon: WeaponKind = 'pistol'
): { damage: number; points: number; interruptWindup: boolean; isCrit: boolean } {
  const mult = Math.min(5, 1 + Math.floor(combo / 4));
  const spec = WEAPONS[weapon];

  switch (zone) {
    case 'weakpoint':
      return {
        damage: Math.max(3, spec.headDamage),
        points: 220 * mult,
        interruptWindup: true,
        isCrit: true,
      };
    case 'head':
      return {
        damage: enemyKind === 'boss' ? Math.max(2, spec.bodyDamage + 1) : spec.headDamage,
        points: 180 * mult,
        interruptWindup: true,
        isCrit: true,
      };
    case 'body':
      return {
        damage: spec.bodyDamage,
        points: 90 * mult,
        interruptWindup: true,
        isCrit: false,
      };
    case 'armor':
      return {
        damage: spec.piercesArmor ? spec.bodyDamage : 1,
        points: (spec.piercesArmor ? 80 : 40) * mult,
        interruptWindup: spec.piercesArmor,
        isCrit: false,
      };
    case 'projectile':
      return {
        damage: 1,
        points: 120 * mult,
        interruptWindup: true,
        isCrit: false,
      };
    case 'crate':
      return { damage: 1, points: 150, interruptWindup: false, isCrit: false };
    case 'medkit':
      return { damage: 1, points: 100, interruptWindup: false, isCrit: false };
    case 'survivor':
      return { damage: 1, points: 350, interruptWindup: false, isCrit: true };
    default:
      return { damage: 0, points: 0, interruptWindup: false, isCrit: false };
  }
}

export function tryConsumeAmmo(ammo: number, reloading: boolean): {
  fired: boolean;
  nextAmmo: number;
  dryFire: boolean;
} {
  if (reloading) {
    return { fired: false, nextAmmo: ammo, dryFire: false };
  }
  if (ammo <= 0) {
    return { fired: false, nextAmmo: 0, dryFire: true };
  }
  return { fired: true, nextAmmo: ammo - 1, dryFire: false };
}

export function evaluateAttackTokenPool(
  enemies: Pick<EnemyEntity, 'id' | 'state' | 'hasToken' | 'z'>[],
  maxTokens: number = MAX_ATTACK_TOKENS
): Set<number> {
  const granted = new Set<number>();
  let activeCount = 0;

  for (const e of enemies) {
    if (e.state === 'dying') continue;
    if (e.hasToken && (e.state === 'windup' || e.state === 'attacking')) {
      granted.add(e.id);
      activeCount++;
    }
  }

  if (activeCount < maxTokens) {
    const candidates = enemies
      .filter((e) => e.state !== 'dying' && e.state !== 'staggered' && !granted.has(e.id))
      .sort((a, b) => a.z - b.z);

    for (const c of candidates) {
      if (activeCount >= maxTokens) break;
      granted.add(c.id);
      activeCount++;
    }
  }

  return granted;
}

export function computeAccuracy(hits: number, shots: number): number {
  if (shots <= 0) return 0;
  return Math.round(Math.min(100, Math.max(0, (hits / shots) * 100)));
}

export function getEnemyMaxHp(kind: EnemyKind): number {
  switch (kind) {
    case 'zombie':
      return 2;
    case 'hound':
      return 2;
    case 'cultist':
      return 2;
    case 'armored':
      return 4;
    case 'gargoyle':
      return 2;
    case 'boss':
      return 68;
  }
}
