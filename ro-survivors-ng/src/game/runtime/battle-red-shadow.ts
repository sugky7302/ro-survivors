import { skillHitVolume } from '../skills/battle-skill-audio';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { AssassinTrialState } from './assassin-trial-state';
import type { AssassinBattleHost } from './assassin-battle-host';

const REACH = 176;
const INTERVAL_MS = 4375;
const FALLBACK_MS = 6000;
const MAX_GAP_MS = 2450;
const DASH_MS = 185;
const BACK_DISTANCE = 102;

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
  const strike = {
    source: monster.id, x: monster.x, y: monster.y, nextMs: host.elapsedMs + DASH_MS,
    damage: Math.max(1, Math.min(18_000, Math.round(amount * 2.85))), reason,
  };
  host.assassinTrial!.red = strike;
  const target = chooseShadowTarget(host, strike);
  if (target) showRedShadow(host, target, DASH_MS);
}

/** 實際追擊使用最少剩餘生命的附近敵人。僅剩原敵時由背後接觸。 */
export function tickRedShadow(host: AssassinBattleHost): void {
  const state = host.assassinTrial;
  const strike = state?.red;
  if (!state || !strike || host.elapsedMs < strike.nextMs) return;
  delete state.red;
  const target = chooseShadowTarget(host, strike);
  if (!target) return;
  if (strike.reason === 'demo') state.demo = false;
  showRedShadow(host, target, 0);
  host.events.push({ type: 'sfx', sound: 'attack_dagger', volume: skillHitVolume('attack_dagger') * 0.86, limit: 1 });
  // 暴擊是紅影的觸發條件。追擊使用自己的刀光，保留直接命中的浮字與閃白。
  host.applyRawDamageToMonster(host.monstersById.get(target.id)!, strike.damage, false,
    'atk_katar', 'neutral', undefined, 'redShadow.' + strike.reason, undefined, undefined, true);
}

/** 保持先追附近弱敵的規則，並在實際斬擊時重新排除死亡目標。 */
function chooseShadowTarget(host: AssassinBattleHost, strike: { readonly x: number; readonly y: number; readonly source: number }) {
  const targets = host.findEnemiesInRadius(strike.x, strike.y, REACH);
  const others = targets.filter(enemy => enemy.id !== strike.source);
  const weakest = (others.length ? others : targets).reduce<typeof targets[number] | undefined>((best, enemy) =>
    !best || enemy.hp < best.hp ? enemy : best, undefined);
  return weakest ? host.monstersById.get(weakest.id) : undefined;
}

/** 依受擊者朝向取得背側。極近距離時使用受擊者原朝向，避免分身壓在角色身上。 */
function showRedShadow(host: AssassinBattleHost, target: RuntimeMonster, windup: number): void {
  const dx = target.x - host.playerX;
  const dy = target.y - host.playerY;
  const angle = Math.hypot(dx, dy) > 24 ? Math.atan2(dy, dx) + Math.PI :
    Math.atan2(target.facingY ?? 1, target.facingX);
  host.events.push({
    type: 'fx', fx: windup ? 'fx_red_shadow_dash' : 'fx_red_shadow',
    x: target.x, y: target.y, radius: 108, angle, durationMs: windup || 630,
    assassinEcho: { lane: 'red', x: target.x - Math.cos(angle) * BACK_DISTANCE, y: target.y - Math.sin(angle) * BACK_DISTANCE,
      fromX: host.playerX, fromY: host.playerY, ...(windup > 0 && { windingMs: windup }) },
  });
}
