import type { DamageNumberSeries } from '../events/combat';
import type { AssassinTrialState } from './assassin-trial-state';
import { sharedSkillUpgrades } from '../skills/skill-modifiers';
import { executeActiveSkill } from '../skills/active-skill-casts';
import type { RuntimeSkillSlot, SkillExecutionHost } from '../skills/skill-execution-host';
import type { AssassinBattleHost } from './assassin-battle-host';

const SONIC = 'sonic_blow';
export const CROSS_SONIC_PART = 'crossSonic';
const GAP_MS = 82;
const FLANK_DISTANCE = 78;
const ECHO_APPROACH = 114;
const MAX_DAMAGE = 24_000;
const hitNumbers = new WeakMap<NonNullable<AssassinTrialState['sonic']>, DamageNumberSeries>();

/** 縮短變招的獨立冷卻。其餘技能與固定動作時間沿用原規則。 */
export function crossSonicUpgrades(slot: RuntimeSkillSlot, sim: AssassinBattleHost) {
  const shared = sharedSkillUpgrades(slot, sim.skills, sim.derived);
  return slot.id === SONIC && !slot.isBasic && (sim.config.assassinTrial === 'cross_sonic' || sim.config.expeditionPlan?.pickedTalents?.['cross_sonic'])
    ? { ...shared, up: { ...shared.up, cd: shared.up.cd + 0.30 } }
    : shared;
}

/** 借用音速投擲本身的選敵、威力與等級資料，將當次傷害改為八個實際接觸。 */
export function castCrossSonic(slot: RuntimeSkillSlot, host: SkillExecutionHost): boolean {
  let reach = 100;
  return executeActiveSkill(slot, {
    ...host,
    findNearestEnemies: (count, range) => {
      reach = Math.min(1000, range);
      return host.findNearestEnemies(count, range);
    },
    dealDirectDamage: hit => host.dealDirectDamage({ ...hit, feedbackDelayMs: undefined,
      hitFlags: { ...hit.hitFlags, crossSonicReach: reach },
    }),
    emitFx: (x, y, radius, fx, duration, target, melee) => {
      if (fx !== 'fx_sonic_blow') host.emitFx(x, y, radius, fx, duration, target, melee);
    },
    skillAtoms: host.skillAtoms && {
      ...host.skillAtoms,
      schedule: (delay, task) => {
        if (task.kind !== 'showFx' || task.fx !== 'fx_sonic_blow') host.skillAtoms?.schedule(delay, task);
      },
    },
  });
}

/** 由一次原招傷害擲骰建立兩組分身。連斬共用一份有限的傷害額度。 */
export function beginCrossSonic(host: AssassinBattleHost, target: number, amount: number, crit: boolean, reach: number): void {
  const state = host.assassinTrial;
  if (!state || state.sonic) return;
  const second = host.findNearestEnemies(2, reach).find(enemy => enemy.id !== target);
  state.sonic = {
    primary: target, secondary: second?.id ?? target, step: 0, nextMs: host.elapsedMs,
    reach, damage: Math.min(MAX_DAMAGE, Math.max(8, Math.round(amount * (crit ? 2.50 : 2.66)))), crit,
  };
  const victim = host.monstersById.get(target);
  if (victim) host.events.push({ type: 'fx', fx: 'fx_assassin_ready', x: host.playerX, y: host.playerY,
    radius: 1, durationMs: 90, angle: Math.atan2(victim.y - host.playerY, victim.x - host.playerX) });
  state.demo = false;
}

/** 各刀依當前位置追蹤活敵。原目標消失時先合擊搭檔，再搜尋玩家附近。 */
export function tickCrossSonic(host: AssassinBattleHost): void {
  const state = host.assassinTrial;
  const combo = state?.sonic;
  if (!state || !combo || host.elapsedMs + 0.001 < combo.nextMs) return;
  const side = combo.step % 2;
  const track = side ? combo.secondary : combo.primary;
  const partner = side ? combo.primary : combo.secondary;
  const nearby = host.findEnemiesInRadius(host.playerX, host.playerY, combo.reach + 48);
  const target = nearby.find(enemy => enemy.id === track) ?? nearby.find(enemy => enemy.id === partner) ??
    host.findNearestEnemies(1, combo.reach + 48)[0];
  if (!target) {
    delete state.sonic;
    return;
  }
  if (side) combo.secondary = target.id;
  else combo.primary = target.id;
  const unit = host.monstersById.get(target.id)!;
  // 只調整分身站位。三格一跳可輪過八個方位，換目標時不會重置輪序。
  const flankAngle = Math.PI * (0.125 + combo.step * 0.75);
  const facingX = Math.cos(flankAngle);
  const facingY = Math.sin(flankAngle);
  const strikeAngle = flankAngle + Math.PI;
  const damage = Math.floor(combo.damage * (combo.step + 1) / 8) - Math.floor(combo.damage * combo.step / 8);
  host.events.push(
    { type: 'fx', fx: 'fx_cross_sonic', x: unit.x, y: unit.y, radius: 96, angle: strikeAngle, durationMs: 550,
      assassinEcho: { lane: side ? 'right' : 'left', strikeIndex: combo.step,
        x: unit.x + facingX * FLANK_DISTANCE, y: unit.y + facingY * FLANK_DISTANCE,
        fromX: unit.x + facingX * ECHO_APPROACH, fromY: unit.y + facingY * ECHO_APPROACH,
        ...(combo.step === 7 && { finale: true as const }) } },
    { type: 'sfx', sound: combo.step === 7 ? 'talentCrossSonicFinale' : 'talentCrossSonicImpact',
      volume: combo.step === 7 ? 0.92 : 0.53 + combo.step * 0.038, limit: 3 },
  );
  // 同一敵人累計八刀的浮字。續玩時只為剩下未呈現的段數建立一組新浮字。
  let series = hitNumbers.get(combo);
  if (!series) {
    series = { endsAtMs: combo.nextMs + (7 - combo.step) * GAP_MS };
    hitNumbers.set(combo, series);
  }
  // 整組共用一次暴擊判定。只在末刀標示暴擊，避免八組大字擋住接觸點。
  host.applyRawDamageToMonster(unit, damage, combo.crit && combo.step === 7, SONIC, 'neutral', undefined, CROSS_SONIC_PART,
    undefined, undefined, true, series);
  combo.nextMs += GAP_MS;
  combo.step++;
  if (combo.step === 8) delete state.sonic;
}
