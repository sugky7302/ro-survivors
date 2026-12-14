import { getMonsterAttributes, getOriginalMonsterAttributes } from '../monsters/monsters.rules';
import { HARD_CC_IMMUNITY_SEC } from '../combat/status-effects/monster-status-attacks.catalog';
import {
  computeStatusStatModifiers, deriveMonsterStatusStats, evaluateStatusApplication, getExpandedStatus,
  getMonsterStatusAttack, isHardCcStatus, tickActiveStatus,
} from '../combat/status-effects/status-effect.rules';
import type { ActiveStatusInstance, AggregatedStatusModifiers } from '../combat/status-effects/status-effect.types';
import type { ExpandedStatusId } from '../combat/status-effects/status-effect.constants';
import type { ActiveBuffSnapshot } from '../combat/damage-pipeline';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattlePlayerStatuses = Pick<BattleSimulationContext,
  | 'applyExpandedStatusesToMonster' | 'applyPlayerExpandedStatus' | 'cheat' | 'config' | 'dead'
  | 'derived' | 'events' | 'expandedContent' | 'getPlayerStatusModifiers' | 'handlePlayerDeath'
  | 'healPlayer' | 'hitFlashMs' | 'hp' | 'incomingDamage' | 'invulnMs' | 'loadout' | 'playerStatusImmunityMs'
  | 'playerStatuses' | 'playerX' | 'playerY' | 'pyramidLootProtected' | 'rng' | 'stats' | 'tryTriggerYggdrasilBrew'
  | 'yggdrasilBrewUsed'
>;

/** 合併目前有效異常狀態的玩家修飾。 */
export function getPlayerStatusModifiers(this: BattlePlayerStatuses): AggregatedStatusModifiers | undefined {
  if (this.playerStatuses.length === 0) return undefined;
  return computeStatusStatModifiers(this.playerStatuses);
}

/** 推進玩家異常狀態的時間與傷害跳動。 */
export function tickPlayerStatuses(this: BattlePlayerStatuses, dtMs: number, dtSec: number, buffs: ActiveBuffSnapshot): void {
  for (const key of Object.keys(this.playerStatusImmunityMs) as ExpandedStatusId[]) {
    const nextMs = (this.playerStatusImmunityMs[key] ?? 0) - dtMs;
    if (nextMs <= 0) {
      delete this.playerStatusImmunityMs[key];
    } else {
      this.playerStatusImmunityMs[key] = nextMs;
    }
  }

  if (this.playerStatuses.length === 0) return;
  const dotReduction = Math.min(0.75, Math.max(0, this.derived.ext['statusDotReduction'] ?? 0));
  const nextList: typeof this.playerStatuses = [];
  for (const active of this.playerStatuses) {
    const tick = tickActiveStatus(active, dtSec, this.hp, this.stats.maxHp);
    if (tick.damage > 0 && !this.cheat?.god && !this.pyramidLootProtected()) {
      const isReducedDot =
        dotReduction > 0 &&
        (active.id === 'poison' || active.id === 'bleed' || active.id === 'petrify');
      const appliedDmg = isReducedDot
        ? Math.min(tick.damage, Math.max(1, Math.round(tick.damage * (1 - dotReduction))))
        : tick.damage;
      const before = this.hp;
      this.hp = isReducedDot ? Math.max(tick.nextHp, this.hp - appliedDmg) : tick.nextHp;
      const source = { kind: 'status', statusId: active.id } as const;
      const lostHp = before - Math.max(0, this.hp);
      this.incomingDamage.record(source, lostHp);
      this.hitFlashMs = 150;
      this.events.push({
        type: 'damage',
        x: this.playerX,
        y: this.playerY,
        amount: appliedDmg,
        crit: false,
        isPlayerTarget: true,
        skillId: `status_${active.id}`,
      });
      if (this.hp <= 0) {
        this.handlePlayerDeath(buffs, source, lostHp);
        return;
      }
      if (this.tryTriggerYggdrasilBrew()) {
        return;
      }
    }
    if (tick.expired || !tick.nextState) {
      if (isHardCcStatus(active.id)) {
        this.playerStatusImmunityMs[active.id] = HARD_CC_IMMUNITY_SEC * 1000;
      }
    } else {
      nextList.push({
        id: tick.nextState.id,
        remainingSec: tick.nextState.remainingSec,
        durationSec: active.durationSec,
        tickAccSec: tick.nextState.tickAccSec,
        stacks: tick.nextState.stacks,
      });
    }
  }
  this.playerStatuses = nextList;
}

/** 依擴充規則套用造成的怪物異常狀態。 */
export function applyExpandedStatusesToMonster(
  this: BattlePlayerStatuses,
  monster: RuntimeMonster,
    inflictors: readonly { readonly statusId: 'sleep' | 'curse' | 'silence' | 'freeze'; readonly chance: number }[],
  ): void {
  if (!this.expandedContent || monster.dead || inflictors.length === 0) return;
  const attrs =
    getMonsterAttributes(monster.defId) ?? getOriginalMonsterAttributes(monster.defId);
  const targetStats = deriveMonsterStatusStats(monster.def.level);
  const targetProfile = {
    tier: monster.tier,
    element: attrs?.element,
    race: attrs?.race,
  };

  for (const inflictor of inflictors) {
    const existingMs =
      inflictor.statusId === 'sleep'
        ? monster.statuses.sleepMs
        : inflictor.statusId === 'curse'
          ? monster.statuses.curseMs
          : inflictor.statusId === 'silence'
            ? monster.statuses.silenceMs
            : monster.statuses.freezeMs;
    const existing: ActiveStatusInstance | null =
      existingMs > 0
        ? { id: inflictor.statusId, remainingSec: existingMs / 1000, tickAccSec: 0, stacks: 1 }
        : null;
    const res = evaluateStatusApplication({
      statusId: inflictor.statusId,
      direction: 'player_to_monster',
      expandedContent: true,
      baseChance: inflictor.chance,
      targetStats,
      targetProfile,
      existing,
      rng: this.rng,
    });
    if (!res.applied || !res.nextState) continue;
    const nextMs = Math.round(res.nextState.remainingSec * 1000);
    if (inflictor.statusId === 'sleep') {
      monster.statuses.sleepMs = Math.max(monster.statuses.sleepMs, nextMs);
    } else if (inflictor.statusId === 'curse') {
      monster.statuses.curseMs = Math.max(monster.statuses.curseMs, nextMs);
    } else if (inflictor.statusId === 'silence') {
      monster.statuses.silenceMs = Math.max(monster.statuses.silenceMs, nextMs);
    } else if (inflictor.statusId === 'freeze') {
      monster.statuses.freezeMs = Math.max(monster.statuses.freezeMs, nextMs);
    }
  }
}

/** 檢查怪物對玩家可觸發的擴充狀態。 */
export function tryInflictMonsterExpandedStatuses(this: BattlePlayerStatuses, monster: RuntimeMonster): void {
  if (!this.expandedContent || monster.dead) return;
  const cardInflictors = this.loadout.expandedStatusInflictors;
  const testInflictors = this.config.testStatusInflictors;
  if (cardInflictors.length === 0 && (!testInflictors || testInflictors.length === 0)) return;
  const allInflictors = testInflictors?.length
    ? [...cardInflictors, ...testInflictors]
    : cardInflictors;
  this.applyExpandedStatusesToMonster(monster, allInflictors);
}

/** 檢查怪物受擊後可觸發的擴充狀態。 */
export function tryInflictMonsterOnHitTakenStatuses(this: BattlePlayerStatuses, attacker: RuntimeMonster, melee: boolean): void {
  if (!this.expandedContent || attacker.dead) return;
  const mods = this.loadout.expandedStatusOnHitTaken;
  if (mods.length === 0) return;
  const matched = mods.filter((mod) => !mod.melee || melee);
  if (matched.length === 0) return;
  this.applyExpandedStatusesToMonster(attacker, matched);
}

/** 依來源怪物的規則判定玩家異常狀態。 */
export function tryInflictPlayerStatus(this: BattlePlayerStatuses, monsterDefId: string): void {
  if (!this.expandedContent || this.dead) return;
  const attack = getMonsterStatusAttack(monsterDefId);
  if (!attack) return;
  this.applyPlayerExpandedStatus(attack.statusId, attack.chance);
}

/** 通過機率與免疫判定後更新玩家異常狀態。 */
export function applyPlayerExpandedStatus(this: BattlePlayerStatuses, statusId: ExpandedStatusId, chance: number): void {
  if (!this.expandedContent || this.dead || this.invulnMs > 0) return;

  const immuneByCooldown = (this.playerStatusImmunityMs[statusId] ?? 0) > 0;
  const existingEntry = this.playerStatuses.find((s) => s.id === statusId) ?? null;
  const currentMods = this.getPlayerStatusModifiers();
  const effectiveLuk = currentMods?.lukOverride ?? this.stats.luk;
  const bonusResist = Math.min(0.8, Math.max(0, this.derived.ext['statusResist'] ?? 0));
  const baseChance = chance * (1 - bonusResist);
  const silence = statusId === 'silence' ? this.derived.ext['silenceResist'] ?? 0 : 0;
  if (silence >= 1) return;
  const baseDurationSec = bonusResist || silence
    ? getExpandedStatus(statusId).baseDurationSec * (1 - bonusResist) * (1 - silence)
    : undefined;

  const result = evaluateStatusApplication({
    statusId,
    direction: 'monster_to_player',
    expandedContent: true,
    baseChance,
    baseDurationSec,
    targetStats: {
      vit: this.stats.vit,
      int: this.stats.int,
      agi: this.stats.agi,
      luk: effectiveLuk,
    },
    targetProfile: immuneByCooldown ? { immuneStatuses: [statusId] } : undefined,
    existing: existingEntry,
    rng: this.rng,
  });

  if (!result.applied || !result.nextState) return;
  const nextEntry = {
    id: result.nextState.id,
    remainingSec: result.nextState.remainingSec,
    durationSec: Math.max(existingEntry?.durationSec ?? 0, result.durationSec),
    tickAccSec: result.nextState.tickAccSec,
    stacks: result.nextState.stacks,
  };
  if (existingEntry) {
    this.playerStatuses = this.playerStatuses.map((s) => (s.id === nextEntry.id ? nextEntry : s));
  } else {
    this.playerStatuses.push(nextEntry);
  }
}

/** E4 天地樹果釀：每局一次，HP 降至 <= 20% MaxHP 時回復指定比例 MaxHP 並清除所有擴充異常狀態。 */
export function tryTriggerYggdrasilBrew(this: BattlePlayerStatuses): boolean {
  if (!this.expandedContent || this.dead || this.yggdrasilBrewUsed) return false;
  if (this.hp <= 0 || this.hp > this.stats.maxHp * 0.2) return false;
  const healRatio = Math.min(0.8, Math.max(0, this.derived.ext['yggdrasilBrewHeal'] ?? 0));
  if (healRatio <= 0) return false;

  this.yggdrasilBrewUsed = true;
  this.playerStatuses = [];
  this.healPlayer(Math.max(1, Math.round(this.stats.maxHp * healRatio)), true);
  return true;
}
