import { skillHitVolume } from '../skills/battle-skill-audio';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { AssassinTrialState } from './assassin-trial-state';
import type { AssassinBattleHost } from './assassin-battle-host';

const REACH = 176;
const INTERVAL_MS = 4900;
const FALLBACK_MS = 6000;
const MAX_GAP_MS = 2450;

/** 每次有效拳刃普攻記錄一次。空窗中斷保底累計，暴擊即使在限頻內也會重計。 */
export function registerRedShadowHit(host: AssassinBattleHost, monster: RuntimeMonster, amount: number, crit: boolean): void {
  const state = host.assassinTrial!;
  const now = host.elapsedMs;
  // 普攻同時打中多個目標時，其後的暴擊仍可重設保底或觸發追擊。
  if (state.redLastHit === now && !crit) return;
  if (state.redLastHit === undefined || now - state.redLastHit > MAX_GAP_MS) state.redSince = now;
  state.redLastHit = now;
  if (crit) state.redSince = now;
  if (state.red || now < (state.redReady ?? 0)) return;
  if (!crit && now - (state.redSince ?? now) < FALLBACK_MS) return;
  queueRedShadow(host, monster, amount, crit ? 'crit' : 'fallback');
  state.redSince = now;
  state.redReady = now + INTERVAL_MS;
}

/** 建立限額追擊，保留原命中點。接觸時再選仍存活且目前最弱的敵人。 */
export function queueRedShadow(
  host: AssassinBattleHost, monster: RuntimeMonster, amount: number,
  reason: NonNullable<AssassinTrialState['red']>['reason'],
): void {
  host.assassinTrial!.red = {
    source: monster.id, x: monster.x, y: monster.y, nextMs: host.elapsedMs + 135,
    damage: Math.max(1, Math.min(18_000, Math.round(amount * 1.18))), reason,
  };
}

/** 實際追擊使用最少剩餘生命的附近敵人。僅剩原敵時由背後接觸。 */
export function tickRedShadow(host: AssassinBattleHost): void {
  const state = host.assassinTrial;
  const strike = state?.red;
  if (!state || !strike || host.elapsedMs < strike.nextMs) return;
  delete state.red;
  const targets = host.findEnemiesInRadius(strike.x, strike.y, REACH);
  const others = targets.filter(enemy => enemy.id !== strike.source);
  const target = (others.length ? others : targets).reduce<typeof targets[number] | undefined>((weakest, enemy) =>
    !weakest || enemy.hp < weakest.hp ? enemy : weakest, undefined);
  if (!target) return;
  if (strike.reason === 'demo') state.demo = false;
  const angle = target.id === strike.source
    ? Math.atan2(target.y - host.playerY, target.x - host.playerX) + Math.PI
    : Math.atan2(target.y - strike.y, target.x - strike.x);
  host.events.push(
    { type: 'fx', fx: 'fx_red_shadow', x: target.x, y: target.y, radius: 76, angle, durationMs: 460 },
    { type: 'sfx', sound: 'attack_dagger', volume: skillHitVolume('attack_dagger') * 0.78, limit: 1 },
  );
  host.applyRawDamageToMonster(host.monstersById.get(target.id)!, strike.damage, strike.reason === 'crit',
    'atk_katar', 'neutral', undefined, 'redShadow.' + strike.reason, undefined, undefined, true);
}
