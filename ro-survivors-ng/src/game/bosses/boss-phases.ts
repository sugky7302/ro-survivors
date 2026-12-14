import { bossTreeDefinition } from '../monsters/boss-trees.catalog';
import type { BossProgram, BossTreePhase } from '../monsters/boss-trees.schema';
import { BOSS_FURY_MULTIPLIER, MAX_BOSS_PHASE_GUARD_MS, MonsterTier } from '../monsters/monster.constants';
import type { RuntimeMonster } from '../spawning/wave-spawner';

/** 在施放時鎖定本次預警時長，避免狂怒結束時命中與預警錯開。 */
export function timedBossProgram(program: BossProgram, rate: number): BossProgram {
  const root = program.root;
  if (rate === 1 || !('windupMs' in root)) return program;
  return { ...program, root: { ...root, windupMs: root.windupMs / rate,
    ...(root.type === 'ShadowBlink' && { fadeMs: 320 / rate }) } };
}

/** 與傷害下限共用取整規則，最低保留一點血，讓低血量首領仍能進入階段。 */
export function phaseThreshold(monster: RuntimeMonster, phase: BossTreePhase, rules?: 1): number {
  const threshold = monster.maxHp * phase.atHpRatio;
  return rules && phase.required ? Math.max(1, Math.floor(threshold)) : threshold;
}

/** 取下一個必要階段的血量下限。未執行的前置階段仍依原樹順序執行。 */
function requiredFloor(monster: RuntimeMonster, stageId: string): number {
  const tree = bossTreeDefinition(monster.defId);
  if (!tree?.phases || (tree.fieldStageId && tree.fieldStageId !== stageId)) return 0;
  for (let i = monster.bossPhase ?? 0; i < tree.phases.length; i++) {
    const phase = tree.phases[i];
    if (phase.required) return phaseThreshold(monster, phase, 1);
  }
  return 0;
}

/** 只有高階狩獵區的首領才有一次半血狂暴，難度與玩家裝備不改變資格。 */
function furyFloor(monster: RuntimeMonster, stageTier: number): number {
  return stageTier >= 4 && monster.maxHp > 1 && !monster.tierFury && monster.tier !== MonsterTier.Normal
    ? Math.max(1, Math.floor(monster.maxHp / 2)) : 0;
}

/** 在統計及吸血之前限制單次傷害。同一步內的連擊共用尚未消耗的血量門檻。 */
export function limitBossDamage(
  monster: RuntimeMonster, damage: number, now: number, stageId: string, stageTier: number,
): number {
  if (monster.tier === MonsterTier.Normal) return damage;
  if ((monster.phaseGuardUntilMs ?? 0) > now) return 0;
  const floor = Math.max(requiredFloor(monster, stageId), furyFloor(monster, stageTier));
  return floor ? Math.max(0, Math.min(damage, monster.hp - floor)) : damage;
}

/** 首次到達半血時中斷舊招式。回傳是否需要宿主撤銷行為樹的待發攻擊。 */
export function activateBossFury(monster: RuntimeMonster, stageTier: number, now: number): boolean {
  const floor = furyFloor(monster, stageTier);
  if (!floor || monster.dead || monster.hp > floor) return false;
  doubleBossStats(monster);
  monster.phaseGuardUntilMs = now + MAX_BOSS_PHASE_GUARD_MS;
  monster.meleeImpactMs = undefined;
  monster.meleeAnimLeftMs = 0;
  monster.telegraph = null;
  monster.rangedImpact = undefined;
  monster.vx = monster.vy = 0;
  return true;
}

/** 從基礎能力進入狂暴。重複還原同一隻首領時不可疊加。 */
function doubleBossStats(monster: RuntimeMonster): void {
  if (monster.tierFury) return;
  monster.tierFury = true;
  monster.damage *= BOSS_FURY_MULTIPLIER;
  monster.baseDamage *= BOSS_FURY_MULTIPLIER;
  monster.speedMult *= BOSS_FURY_MULTIPLIER;
}

/** 僅保存階段與剩餘時間。讀檔時依基礎能力重建狂暴倍率。 */
export function captureBossPhase(monster: RuntimeMonster, now: number) {
  const guardLeftMs = Math.max(0, (monster.phaseGuardUntilMs ?? 0) - now);
  return {
    ...(monster.def.bossMelee && { meleeCooldownMs: monster.attackCooldownMs }),
    ...((monster.frenzyReadyMs ?? 0) > now && {
      frenzyCooldownMs: monster.frenzyReadyMs! - now,
      frenzyLeftMs: Math.max(0, (monster.frenzyUntilMs ?? 0) - now),
    }),
    ...(guardLeftMs && { guardLeftMs }),
    ...(monster.tierFury && { tierFury: true }),
  };
}

/** 與完整戰鬥快照一起還原階段標記，避免重新加倍能力或延長保護期。 */
export function restoreBossPhase(monster: RuntimeMonster, saved: Record<string, unknown>, now: number, stageTier: number): void {
  if (stageTier >= 4 && (saved['tierFury'] === true || monster.hp <= furyFloor(monster, stageTier))) {
    doubleBossStats(monster);
  }
  const melee = saved['meleeCooldownMs'];
  if (monster.def.bossMelee && typeof melee === 'number' && Number.isFinite(melee)) {
    monster.attackCooldownMs = Math.max(0, Math.min(melee, monster.def.bossMelee.intervalMs));
  }
  const cooldown = saved['frenzyCooldownMs'];
  const duration = saved['frenzyLeftMs'];
  if (typeof cooldown === 'number' && Number.isFinite(cooldown) && cooldown > 0) {
    const frenzy = bossTreeDefinition(monster.defId)?.attacks.find(attack => attack.root.type === 'Frenzy');
    if (frenzy?.root.type === 'Frenzy') {
      monster.frenzyReadyMs = now + Math.min(cooldown, frenzy.cooldownMs);
      if (typeof duration === 'number' && duration > 0 && Number.isFinite(duration)) {
        monster.frenzyUntilMs = now + Math.min(duration, cooldown, frenzy.root.durationMs);
      }
    }
  }
  const left = saved['guardLeftMs'];
  if (typeof left === 'number' && Number.isFinite(left) && left > 0) {
    monster.phaseGuardUntilMs = now + Math.min(left, MAX_BOSS_PHASE_GUARD_MS);
  }
}
