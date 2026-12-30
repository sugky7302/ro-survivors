import type { AggregatedStatusModifiers } from '../combat/status-effects/status-effect.types';
import { sweepGroundMotion } from '@engine';
import {
  MOVE_SPEED_SCALE, PLAYER_COLLISION_RADIUS, REGEN5_INTERVAL_SEC, STILL_THRESHOLD_SEC,
} from '../combat/battle-constants';
import type { BattleInput } from './battle-input';
import type { ActiveBuffSnapshot } from '../combat/damage-pipeline';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattlePlayerMotion = Pick<BattleSimulationContext,
  | 'advanceSkillDash' | 'aimX' | 'aimY' | 'buffs' | 'skillDash' | 'derived' | 'expandedContent'
  | 'facingX' | 'facingY' | 'healPlayer' | 'hp' | 'mapBounds' | 'moving' | 'playerBaseSpeed'
  | 'playerVx' | 'playerVy' | 'playerX' | 'playerY' | 'regen5TimerSec' | 'resolvePlayerPosition'
  | 'stats' | 'stillTimeSec' | 'roomCombat'
>;

/** 依角色狀態與輸入投影位移，點地移動至多前進到目前路徑點。 */
export function updatePlayerMovement(
  this: BattlePlayerMotion,
  dtSec: number,
    input: BattleInput,
    buffs: ActiveBuffSnapshot,
    statusMods?: AggregatedStatusModifiers,
  ): void {
  if (this.skillDash) {
    this.advanceSkillDash(dtSec);
    return;
  }
  if (statusMods?.incapacitated) {
    this.playerVx = 0;
    this.playerVy = 0;
    this.moving = false;
    this.stillTimeSec += dtSec;
    return;
  }
  let mx = Number.isFinite(input.moveX) ? input.moveX : 0;
  let my = Number.isFinite(input.moveY) ? input.moveY : 0;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }

  const slowResistHalf =
    this.expandedContent && (this.derived.ext['slowResistHalf'] ?? 0) > 0;
  const effectiveBuffSlow = slowResistHalf ? buffs.slow * 0.5 : buffs.slow;
  const effectiveStatusMoveMult = statusMods
    ? slowResistHalf
      ? 1 - (1 - statusMods.moveSpeedMult) * 0.5
      : statusMods.moveSpeedMult
    : 1;

  const speed =
    this.playerBaseSpeed *
    MOVE_SPEED_SCALE *
    this.stats.speedMult *
    (1 + buffs.speed) *
    Math.max(0.25, 1 - effectiveBuffSlow) *
    effectiveStatusMoveMult *
    (this.buffs.some(({ id }) => id === 'hidden') ? 1.3 : 1);

  this.playerVx = mx * speed;
  this.playerVy = my * speed;
  this.moving = len > 0.01;
  this.stillTimeSec = this.moving ? 0 : this.stillTimeSec + dtSec;

  if (this.moving) {
    this.facingX = mx / (len || 1);
    this.facingY = my / (len || 1);
  }

  if (input.aimX !== undefined && input.aimY !== undefined) {
    const aimLen = Math.hypot(input.aimX, input.aimY);
    if (aimLen > 0.01) {
      this.aimX = input.aimX / aimLen;
      this.aimY = input.aimY / aimLen;
    }
  } else if (this.moving) {
    this.aimX = this.facingX;
    this.aimY = this.facingY;
  }

  const requested = Math.hypot(this.playerVx, this.playerVy) * dtSec;
  const stepSec = input.waypointDistance !== undefined && requested > input.waypointDistance
    ? dtSec * input.waypointDistance / requested : dtSec;
  this.resolvePlayerPosition(this.playerX + this.playerVx * stepSec, this.playerY + this.playerVy * stepSec);
}

/** 套用場地邊界及行走格碰撞。拉扯與衝鋒在牆前停下。 */
export function resolvePlayerPosition(this: BattlePlayerMotion, x: number, y: number, slide = true): void {
  const pad = PLAYER_COLLISION_RADIUS;
  const to = {
    x: Math.max(pad, Math.min(this.mapBounds.width - pad, x)),
    y: Math.max(pad, Math.min(this.mapBounds.height - pad, y)),
  };
  const room = this.roomCombat?.view;
  if (room) {
    const distance = Math.hypot(to.x - room.centerX, to.y - room.centerY);
    if (distance > room.radius) {
      to.x = room.centerX + (to.x - room.centerX) * room.radius / distance;
      to.y = room.centerY + (to.y - room.centerY) * room.radius / distance;
    }
  }
  const position = sweepGroundMotion(this.mapBounds, { x: this.playerX, y: this.playerY }, to, slide);
  this.playerX = position.x;
  this.playerY = position.y;
}

/** 依當步的移動與狀態計算自然回復。 */
export function updatePlayerRegen(
  this: BattlePlayerMotion,
  dtSec: number,
    buffs: ActiveBuffSnapshot,
    statusMods?: AggregatedStatusModifiers,
  ): void {
  if (statusMods?.blockNaturalRegen) return;
  const perSec =
    this.stats.regen +
    buffs.regen +
    (this.stillTimeSec > STILL_THRESHOLD_SEC ? this.stats.regenStill : this.stats.regenMoving);
  if (perSec > 0 && this.hp < this.stats.maxHp) {
    this.healPlayer(perSec * dtSec, false, 'natural');
  }

  this.regen5TimerSec -= dtSec;
  if (this.regen5TimerSec <= 0) {
    this.regen5TimerSec = REGEN5_INTERVAL_SEC;
    if (this.stats.regen5 > 0) {
      this.healPlayer(this.stats.regen5, true, 'natural');
    }
  }
}

/** 沿地面逐步移動衝鋒中的角色，結束時在實際可達落點結算。 */
export function advanceSkillDash(this: BattlePlayerMotion, dtSec: number): void {
  const dash = this.skillDash!;
  const { effect } = dash;
  const oldProgress = dash.ageMs / effect.durationMs;
  dash.ageMs = Math.min(effect.durationMs, dash.ageMs + dtSec * 1000);
  const progress = dash.ageMs / effect.durationMs;
  const distance = effect.distance * ((1 - oldProgress) ** 2 - (1 - progress) ** 2);
  this.resolvePlayerPosition(this.playerX + effect.dirX * distance, this.playerY + effect.dirY * distance, false);
  this.playerVx = this.playerVy = 0;
  this.moving = progress < 1;
  this.stillTimeSec = 0;
  const position = { x: this.playerX, y: this.playerY };
  effect.onAdvance?.(position);
  if (progress >= 1) {
    this.skillDash = null;
    effect.onLand(position);
  }
}
