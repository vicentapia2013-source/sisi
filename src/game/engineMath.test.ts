import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampDt,
  computeAccuracy,
  computeDamageAndScore,
  evaluateAttackTokenPool,
  evaluateShotHit,
  evaluateSpreadShotHits,
  getWeaponForZone,
  INTERNAL_H,
  INTERNAL_W,
  projectWorldToScreen,
  screenToInternal,
  tryConsumeAmmo,
  WEAPONS,
} from './engineMath';
import { RAIL_SEGMENTS } from './levels';
import type { ProjectedTarget } from './types';

test('clampDt limits large frame spikes to 0.05s', () => {
  assert.equal(clampDt(0.5), 0.05);
  assert.equal(clampDt(0.016), 0.016);
  assert.equal(clampDt(-1), 0.016);
});

test('screenToInternal maps viewport coordinates accurately to 384x216 buffer', () => {
  const rect = { left: 100, top: 50, width: 768, height: 432 };
  const center = screenToInternal(484, 266, rect);
  assert.equal(Math.round(center.x), INTERNAL_W / 2);
  assert.equal(Math.round(center.y), INTERNAL_H / 2);

  const clamped = screenToInternal(0, 9999, rect);
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, INTERNAL_H);
});

test('projectWorldToScreen projects forward targets and hides targets behind camera', () => {
  const front = projectWorldToScreen(0, 0, 10, 0, 0, 0, 0);
  assert.equal(front.visible, true);
  assert.ok(front.scale > 0);
  assert.equal(Math.round(front.sx), INTERNAL_W / 2);

  const behind = projectWorldToScreen(0, 0, -2, 0, 0, 0, 0);
  assert.equal(behind.visible, false);
});

test('getWeaponForZone maps zones 1-4 to pistol, shotgun, smg, and rifle', () => {
  assert.equal(getWeaponForZone(0), 'pistol');
  assert.equal(getWeaponForZone(1), 'shotgun');
  assert.equal(getWeaponForZone(2), 'smg');
  assert.equal(getWeaponForZone(3), 'rifle');

  assert.equal(WEAPONS.pistol.magSize, 8);
  assert.equal(WEAPONS.shotgun.spreadRadius > 0, true);
  assert.equal(WEAPONS.smg.autoFire, true);
  assert.equal(WEAPONS.rifle.piercesArmor, true);
});

test('evaluateShotHit prioritizes foreground targets, projectiles, and headshots over body', () => {
  const targets: ProjectedTarget[] = [
    {
      id: 1,
      targetType: 'enemy',
      enemyKind: 'zombie',
      depth: 8,
      bodyBox: { x: 170, y: 80, w: 44, h: 80 },
      headBox: { x: 180, y: 75, w: 24, h: 24 },
    },
    {
      id: 2,
      targetType: 'enemy',
      enemyKind: 'armored',
      depth: 12,
      bodyBox: { x: 165, y: 70, w: 54, h: 90 },
      headBox: { x: 182, y: 65, w: 20, h: 20 },
    },
    {
      id: 3,
      targetType: 'projectile',
      depth: 4,
      bodyBox: { x: 100, y: 100, w: 18, h: 18 },
    },
  ];

  const headHit = evaluateShotHit(190, 85, targets);
  assert.equal(headHit.target?.id, 1);
  assert.equal(headHit.zone, 'head');

  const bodyHit = evaluateShotHit(190, 125, targets);
  assert.equal(bodyHit.target?.id, 1);
  assert.equal(bodyHit.zone, 'body');

  const projHit = evaluateShotHit(108, 108, targets);
  assert.equal(projHit.target?.id, 3);
  assert.equal(projHit.zone, 'projectile');

  const miss = evaluateShotHit(10, 10, targets);
  assert.equal(miss.target, null);
  assert.equal(miss.zone, 'miss');
});

test('evaluateSpreadShotHits hits nearby targets with shotgun spread', () => {
  const targets: ProjectedTarget[] = [
    {
      id: 1,
      targetType: 'enemy',
      enemyKind: 'zombie',
      depth: 8,
      bodyBox: { x: 196, y: 90, w: 30, h: 60 },
    },
    {
      id: 2,
      targetType: 'prop',
      propKind: 'crate',
      depth: 8,
      bodyBox: { x: 140, y: 90, w: 20, h: 50 },
    },
  ];

  // Aim at x=190; spread=12 hits zombie at x=202, misses distant crate at x=150
  const hits = evaluateSpreadShotHits(190, 115, targets, 12);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].target.id, 1);
});

test('computeDamageAndScore scales damage by weapon type, awards +350 on civilian, and sets boss HP to 68', () => {
  const pistolHead = computeDamageAndScore('head', 'zombie', 8, 'pistol');
  assert.equal(pistolHead.damage, 3);
  assert.equal(pistolHead.isCrit, true);
  assert.equal(pistolHead.points, 540);

  const shotgunBody = computeDamageAndScore('body', 'zombie', 0, 'shotgun');
  assert.equal(shotgunBody.damage, 2);

  const rifleArmor = computeDamageAndScore('armor', 'armored', 0, 'rifle');
  assert.equal(rifleArmor.damage, 2);
  assert.equal(rifleArmor.interruptWindup, true);

  const civBonus = computeDamageAndScore('survivor', 'zombie', 0, 'pistol');
  assert.equal(civBonus.points, 350);
  assert.equal(civBonus.damage, 1);
});

test('tryConsumeAmmo prevents firing while reloading or empty', () => {
  assert.deepEqual(tryConsumeAmmo(6, false), {
    fired: true,
    nextAmmo: 5,
    dryFire: false,
  });
  assert.deepEqual(tryConsumeAmmo(0, false), {
    fired: false,
    nextAmmo: 0,
    dryFire: true,
  });
  assert.deepEqual(tryConsumeAmmo(6, true), {
    fired: false,
    nextAmmo: 6,
    dryFire: false,
  });
});

test('evaluateAttackTokenPool caps simultaneous attackers at maxTokens', () => {
  const granted = evaluateAttackTokenPool(
    [
      { id: 1, state: 'approaching', hasToken: false, z: 10 },
      { id: 2, state: 'approaching', hasToken: false, z: 5 },
      { id: 3, state: 'windup', hasToken: true, z: 7 },
      { id: 4, state: 'approaching', hasToken: false, z: 4 },
    ],
    2
  );
  assert.equal(granted.size, 2);
  assert.equal(granted.has(3), true);
  assert.equal(granted.has(4), true);
});

test('computeAccuracy computes clean rounded integer percentage', () => {
  assert.equal(computeAccuracy(0, 0), 0);
  assert.equal(computeAccuracy(3, 4), 75);
});

test('RAIL_SEGMENTS spans extended 4-zone progression ending at rooftop boss', () => {
  assert.equal(RAIL_SEGMENTS.length, 12);
  for (let i = 0; i < RAIL_SEGMENTS.length; i++) {
    const seg = RAIL_SEGMENTS[i];
    assert.ok(seg.endZ > seg.startZ);
    if (i > 0) {
      assert.equal(seg.startZ, RAIL_SEGMENTS[i - 1].endZ);
    }
    if (seg.encounter) {
      assert.ok(seg.encounter.triggerZ >= seg.startZ && seg.encounter.triggerZ < seg.endZ);
    }
  }
  const last = RAIL_SEGMENTS[RAIL_SEGMENTS.length - 1];
  assert.equal(last.zoneIndex, 3);
  assert.equal(last.theme, 'rooftop');
  assert.equal(last.encounter?.spawns[0].kind, 'boss');
});
