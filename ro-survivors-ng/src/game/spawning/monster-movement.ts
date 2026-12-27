import { isShamanCaster, type RuntimeMonster } from './runtime-monster';
import type { MirrorImage } from '../skills/mirror-image';
import { separateDiscs, hasWalkableLine, nearestWalkablePoint, sweepGroundMotion } from '@engine';
import type { DifficultyConfig } from '../difficulty/difficulty.types';
import { bossTreeDefinition } from '../monsters/boss-trees.catalog';
import { bossAttackRate, MonsterTier } from '../monsters/monster.constants';
import { isTideElite } from '../bosses/deep_tide_rift/encounter';
import type { MonsterChaseNavigation } from './monster-chase-navigation';
import { MONSTER_MELEE_COOLDOWN_SEC, MOVE_SPEED_SCALE, PLAYER_COLLISION_RADIUS, T3_REVENGE } from '../combat/battle-constants';
import type { BattleMapBounds } from '../runtime/battle-input';

/** 提供怪物追蹤、攻擊判定與落點演出的當步狀態。 */
export interface MonsterUpdateHost {
  readonly dtSec: number;
  readonly dtMs: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerDead: boolean;
  readonly bounds: BattleMapBounds;
  readonly difficulty: DifficultyConfig;
  readonly poisonSlow: number;
  readonly navigation?: MonsterChaseNavigation;
  readonly nowMs?: number;
  readonly rng: () => number;
  updateBossAttack?(monster: RuntimeMonster): boolean;
  isBossObject?(monster: RuntimeMonster): boolean;
  getDecoy?(monster: RuntimeMonster): { readonly x: number; readonly y: number; readonly speed: number; readonly mirror?: MirrorImage } | undefined;
  onDecoyHit?(monster: RuntimeMonster, mirror?: MirrorImage): void;
  onMonsterMeleeHit(monster: RuntimeMonster, damage?: number): void;
  onMonsterRangedHit(monster: RuntimeMonster, x: number, y: number, radius: number, damage: number): void;
  emitRangedSound?(sound: string): void;
  onMonsterShootArrow(
    monster: RuntimeMonster,
    targetX: number,
    targetY: number,
    speed: number,
    range: number,
    fx: string,
  ): void;
  emitGroundImpact(x: number, y: number, radius: number, fx: string): void;
}

/** 原作 mJ.setState 的怪物動作長度。 */
export const MONSTER_ATTACK_ANIMATION_MS = 450;
export const MONSTER_HURT_ANIMATION_MS = 220;

// 使用原作精靈 attack 動作的第一個音效。原作找不到音檔時略過播放。
// 狗妖與哥布林弓箭手的 attack_bow2／attack_bow1 未收錄。
export const RANGED_ATTACK_SOUNDS: Readonly<Record<string, string>> = {
  mandragora: 'mandragora_attack',
  hydra: 'hydra_attack',
  tide_hydra: 'hydra_attack',
  tide_tentacle: 'kraken_leg_attack',
  penomena: 'hydra_attack',
  kraken_leg: 'kraken_leg_attack',
  greatest_general: 'greatest_general_attack',
  skel_archer: 'skel_archer_attack',
  stone_shooter: 'stone_shooter_attack',
  flora: 'flora_damage',
};

/** 推進怪物移動、分離碰撞、近戰攻擊與遠程預警（對齊 `Co.updateEnemies`） */
export function updateMonstersMovementAndAttacks(
  monsters: readonly RuntimeMonster[],
  host: MonsterUpdateHost,
): void {
  const { dtSec, dtMs, playerX, playerY, playerDead, bounds, difficulty, rng } = host;
  const knockDecay = 0.0005 ** dtSec;
  const player = { x: playerX, y: playerY };

  // 1. 輕量鄰近分離向量（避免怪物完全重疊成一點）
  const alive = monsters.filter((m) => !m.dead);
  const separationOrigins = bounds.isWalkable ? alive.map(({ x, y }) => ({ x, y })) : undefined;
  separateDiscs(alive, /* scale= */ 0.72, /* speed= */ 40, dtSec);

  // 每隻怪物只解算一次分離位移。累積互推不能讓怪物跨越牆面。
  if (separationOrigins) {
    for (let i = 0; i < alive.length; i++) {
      const monster = alive[i]!;
      const origin = separationOrigins[i]!;
      if (origin.x === monster.x && origin.y === monster.y) continue;
      const point = sweepGroundMotion(bounds, origin, monster, true);
      monster.x = point.x;
      monster.y = point.y;
    }
  }

  // 2. 個別怪物移動、冷卻、攻擊與遠程預警
  for (const m of alive) {
    if (m.dead) continue;
    m.hitFlashMs = Math.max(0, m.hitFlashMs - dtMs);
    if (m.tierFury && (m.phaseGuardUntilMs ?? 0) > (host.nowMs ?? 0)) continue;
    const attackMs = dtMs * bossAttackRate(m, host.nowMs ?? 0);
    m.attackCooldownMs = Math.max(0, m.attackCooldownMs - attackMs);
    if (m.rangedAnimLeftMs) m.rangedAnimLeftMs = Math.max(0, m.rangedAnimLeftMs - dtMs);
    if (m.meleeAnimLeftMs) m.meleeAnimLeftMs = Math.max(0, m.meleeAnimLeftMs - attackMs);
    if (m.hurtAnimLeftMs) m.hurtAnimLeftMs = Math.max(0, m.hurtAnimLeftMs - dtMs);

    const rangedImpact = m.rangedImpact;
    if (rangedImpact) {
      rangedImpact.remainingMs -= dtMs;
      if (rangedImpact.remainingMs <= 0.001) {
        m.rangedImpact = undefined;
        if (!playerDead) host.onMonsterRangedHit(m, rangedImpact.x, rangedImpact.y, rangedImpact.radius, m.damage);
      }
    }

    // 地面預警結束時先顯示特效，攻擊命中另等 windup（睡眠或沉默期間中止遠程／技能詠唱）。
    if (m.telegraph) {
      if (m.statuses.sleepMs > 0 || m.statuses.silenceMs > 0) {
        m.telegraph = null;
      } else {
        m.telegraph.remainingMs -= dtMs;
        if (m.telegraph.remainingMs <= 0.001) {
          const tg = m.telegraph;
          m.telegraph = null;
          if (!playerDead) {
            // 已鎖定的分身消失後，這一擊不得改打本人或後來召出的分身。
            if (tg.mirror) {
              host.onDecoyHit?.(m, tg.mirror);
            } else if (tg.isArrow) {
              const audio = m.def.ranged?.substituteAudio;
              if (audio?.phase === 'release') host.emitRangedSound?.(audio.sound);
              host.onMonsterShootArrow(m, tg.x, tg.y, tg.arrowSpeed, (m.def.ranged?.range ?? 0) * 1.3, tg.fx);
            } else {
              host.emitGroundImpact(tg.x, tg.y, tg.radius, tg.fx);
              const remainingMs = tg.windupMs + tg.remainingMs;
              if (remainingMs > 0.001) {
                m.rangedImpact = { x: tg.x, y: tg.y, radius: tg.radius, remainingMs };
              } else {
                host.onMonsterRangedHit(m, tg.x, tg.y, tg.radius, m.damage);
              }
            }
          }
        }
      }
    }

    const shamanCaster = isShamanCaster(m);
    const hasBossAttacks = (m.tier !== MonsterTier.Normal || shamanCaster || isTideElite(m)) &&
      Boolean(bossTreeDefinition(m.defId));
    if (hasBossAttacks && host.updateBossAttack?.(m)) {
      m.meleeImpactMs = undefined;
      m.vx = 0;
      m.vy = 0;
      m.kx *= knockDecay;
      m.ky *= knockDecay;
      continue;
    }
    if (m.dead || shamanCaster || m.defId === 't3_totem' || host.isBossObject?.(m)) continue;

    const stopped =
      m.statuses.stunMs > 0 ||
      m.statuses.freezeMs > 0 ||
      m.statuses.petrifyMs > 0 ||
      m.statuses.sleepMs > 0 ||
      m.telegraph?.isArrow === true;
    const silenced = m.statuses.silenceMs > 0;

    const decoy = host.getDecoy?.(m);
    const target = decoy ?? player;
    if (bounds.isWalkable && !bounds.isWalkable(m.x, m.y)) {
      const point = host.navigation?.recover(m) ??
        nearestWalkablePoint(bounds.isWalkable, bounds.width, bounds.height, m.x, m.y);
      m.x = point.x;
      m.y = point.y;
    }
    const dx = target.x - m.x;
    const dy = target.y - m.y;
    const dist = Math.hypot(dx, dy) || 1;
    const blinded = m.statuses.blindMs > 0;
    let dirX = blinded ? Math.cos(m.statuses.blindAngle) : dx / dist;
    let dirY = blinded ? Math.sin(m.statuses.blindAngle) : dy / dist;

    // 計算有效移速（受緩速、中毒緩速、復仇加速與難度移速影響）
    const icePrison = (m.statuses.icePrisonUntilMs ?? 0) > (host.nowMs ?? 0);
    let speed = stopped || icePrison
      ? 0
      : m.def.speed *
        m.speedMult *
        MOVE_SPEED_SCALE *
        difficulty.speed *
        (decoy?.speed ?? 1) *
        (m.statuses.slowMs > 0 ? 1 - m.statuses.slowFactor : 1) *
        (m.statuses.curseMs > 0 ? 0.6 : 1) *
        (m.statuses.poisonMs > 0 ? Math.max(0.25, 1 - host.poisonSlow) : 1) *
        (m.statuses.revengeMs > 0 ? 1 + T3_REVENGE.buff : 1);

    const ranged = m.def.ranged;
    const inRangedHold = !silenced && ranged && (!decoy || decoy.mirror) && !blinded && !playerDead && dist < ranged.range * 0.85
      && hasWalkableLine(bounds.isWalkable, m.x, m.y, target.x, target.y, bounds.walkCells);
    const melee = m.def.bossMelee;
    if (melee) {
      // 出手與第 3 幀命中時都檢查距離和牆面。改換目標、失控或施法會取消本次攻擊。
      const now = host.nowMs ?? 0;
      const reachable = !stopped && !blinded && !playerDead && !decoy && dist <= m.radius + melee.reach
        && hasWalkableLine(bounds.isWalkable, m.x, m.y, target.x, target.y, bounds.walkCells);
      if (reachable) speed = 0;
      if (!reachable) m.meleeImpactMs = undefined;
      else if (m.meleeImpactMs !== undefined) {
        if (now >= m.meleeImpactMs) {
          m.meleeImpactMs = undefined;
          host.onMonsterMeleeHit(m, m.damage * melee.multiplier);
        }
      } else if (m.attackCooldownMs <= 0) {
        m.attackCooldownMs = melee.intervalMs;
        m.meleeAnimLeftMs = melee.animationMs;
        m.meleeImpactMs = now + melee.animationMs * melee.impact / bossAttackRate(m, now);
        m.facingX = dirX;
        m.facingY = dirY;
      }
    }
    if (inRangedHold) speed = 0;

    if (speed > 0 && (!decoy || decoy.mirror) && !blinded && !playerDead) {
      const waypoint = host.navigation?.nextPoint(m, target, host.nowMs ?? 0);
      if (waypoint) {
        const followX = waypoint.x - m.x;
        const followY = waypoint.y - m.y;
        const distance = Math.hypot(followX, followY);
        if (distance > 0) {
          dirX = followX / distance;
          dirY = followY / distance;
          speed = Math.min(speed, distance / dtSec);
        }
      }
    }

    const vx = dirX * speed + m.kx;
    const vy = dirY * speed + m.ky;
    const nextX = Math.max(24, Math.min(bounds.width - 24, m.x + vx * dtSec));
    const nextY = Math.max(24, Math.min(bounds.height - 24, m.y + vy * dtSec));
    const motion = sweepGroundMotion(bounds, m, { x: nextX, y: nextY }, true);
    m.vx = bounds.isWalkable && dtSec > 0 ? (motion.x - m.x) / dtSec : vx;
    m.vy = bounds.isWalkable && dtSec > 0 ? (motion.y - m.y) / dtSec : vy;
    m.x = motion.x;
    m.y = motion.y;

    m.kx *= knockDecay;
    m.ky *= knockDecay;
    // 保留追蹤方向。擊退速度與停止時的零速不應翻轉精靈。
    if (!stopped && !m.meleeAnimLeftMs && !m.rangedAnimLeftMs && !m.hurtAnimLeftMs &&
        (dirX !== 0 || dirY !== 0)) {
      m.facingX = dirX;
      m.facingY = dirY;
    }

    if (playerDead || stopped || blinded) continue;

    // 近戰接觸攻擊（對齊 `M < p.def.radius + 16 && p.attackCd <= 0`）
    const canUseMelee = m.damage > 0 || m.defId === 'moss_lantern';
    if (!hasBossAttacks && canUseMelee && dist < m.radius + PLAYER_COLLISION_RADIUS && m.attackCooldownMs <= 0
      && hasWalkableLine(bounds.isWalkable, m.x, m.y, decoy?.x ?? playerX, decoy?.y ?? playerY, bounds.walkCells)) {
      m.attackCooldownMs = MONSTER_MELEE_COOLDOWN_SEC * 1000;
      m.meleeAnimLeftMs = MONSTER_ATTACK_ANIMATION_MS;
      // 斐揚森林的倍率可能將苔燈菇攻擊取整為零。前撞仍播放，且不派送命中。
      if (m.damage <= 0) continue;
      if (decoy) host.onDecoyHit?.(m, decoy.mirror);
      else host.onMonsterMeleeHit(m);
      continue;
    }
    if (decoy && !decoy.mirror) continue;

    // 遠程攻擊預警（對齊 `p.def.ranged`；沉默期間禁止發動遠程／投射物技能）
    if (!silenced && ranged && dist < ranged.range && dist >= m.radius + PLAYER_COLLISION_RADIUS && m.attackCooldownMs <= 0
      && hasWalkableLine(bounds.isWalkable, m.x, m.y, target.x, target.y, bounds.walkCells)) {
      m.attackCooldownMs = Math.round(ranged.cd * (0.85 + rng() * 0.3) * 1000);
      m.rangedAnimLeftMs = MONSTER_ATTACK_ANIMATION_MS;
      const audio = ranged.substituteAudio;
      const sound = audio ? (audio.phase === 'windup' ? audio.sound : undefined) : RANGED_ATTACK_SOUNDS[m.defId];
      if (sound) host.emitRangedSound?.(sound);
      const totalMs = Math.max(200, Math.round((ranged.arrow ? ranged.windup : ranged.warn) * 1000));
      m.telegraph = {
        kind: ranged.arrow ? 'arrow' : 'aoe',
        x: target.x,
        y: target.y,
        mirror: decoy?.mirror,
        radius: ranged.radius,
        remainingMs: totalMs,
        totalMs,
        fx: ranged.fx,
        isArrow: Boolean(ranged.arrow),
        arrowSpeed: ranged.arrow ?? 360,
        windupMs: ranged.windup * 1000,
      };
    }
  }
}
