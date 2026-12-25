import type { RunCheatState } from '../../saves/run-session';
import { applyTowerUpgradesToStats } from '../../modes/endless-tower/tower-stats';
import { mitigation } from '../../combat/damage-factors';
import { fieldDropDiscovery } from './expedition-stats';
import { computeBattleStats, type ComputeStatsInput, type ComputedBattleStats } from './compute-battle-stats';

/** 開局預覽只接收持久配裝和規則。局內卡片、臨時增益與等級由正式模擬另行提供。 */
export type LoadoutInput = Omit<ComputeStatsInput, 'runLevel' | 'passives' | 'runItems' | 'agiDexBuff'>;

/** 按新局規則預覽角色或訓練複本。舊規則可由輸入明確指定。 */
export function computeLoadoutStats(input: LoadoutInput): ComputedBattleStats {
  return computeBattleStats({
    overflowRules: true, standaloneBalanceRules: true, skillLevelAffixRules: true,
    ...input, character: { ...input.character, talents: {} }, runLevel: 1, passives: {}, runItems: {}, agiDexBuff: 0,
  });
}

/** 只在本次計算覆寫素質。先算配裝和局內增益，再套用塔強化，最後覆寫指定機率。 */
export function projectBattleStats(
  input: ComputeStatsInput,
  towerUpgrades?: Readonly<Record<string, number>>,
  overrides?: Pick<RunCheatState, 'attributes' | 'crit' | 'double'>,
): ComputedBattleStats {
  const computed = computeBattleStats(overrides?.attributes ? {
    ...input,
    character: { ...input.character, stats: { ...input.character.stats, ...overrides.attributes } },
  } : input);
  const base = towerUpgrades ? applyTowerUpgradesToStats(computed.stats, towerUpgrades) : computed.stats;
  const stats = overrides ? {
    ...base, critChance: overrides.crit ?? base.critChance, doubleChance: overrides.double ?? base.doubleChance,
  } : base;
  return { ...computed, stats };
}

/** 最大生命增加時補上差額。降低時只截斷超出新上限的部分。 */
export function adjustedHp(hp: number, previousMax: number, nextMax: number): number {
  return previousMax > 0 ? Math.min(nextMax, hp + Math.max(0, nextMax - previousMax)) : hp;
}

/** 從開局實值產生角色面板的顯示單位。防禦已含體質，護甲在受擊時獨立扣除。 */
export function characterStatSummary(input: LoadoutInput) {
  return summarizeLoadoutStats(computeLoadoutStats(input));
}

/** 將同一次開局試算轉成面板單位，供配點提示同時保留原始精度。 */
export function summarizeLoadoutStats({ stats, derived }: ComputedBattleStats) {
  const { str, agi, vit, int, dex, luk } = stats;
  const defense = stats.def;
  /** 以中性傷害預覽防禦與常駐減傷，護甲固定扣值另列。 */
  const reductionPct = (physicalShare: number) => {
    const factor = mitigation(physicalShare, 'neutral', undefined, defense, stats.mdef);
    return Math.round((1 - factor * (1 - stats.damageReduction)) * 1000) / 10;
  };
  return {
    primary: { str, agi, vit, int, dex, luk },
    derived: {
      maxHp: stats.maxHp,
      atk: Math.round(stats.atk),
      atkRanged: Math.round(stats.atkRanged),
      matk: Math.round(stats.matk),
      powerMelee: Math.round(derived.powerMelee * 100) / 100,
      powerRanged: Math.round(derived.powerRanged * 100) / 100,
      powerMagic: Math.round(derived.powerMagic * 100) / 100,
      def: Math.round(defense * 10) / 10,
      mdef: Math.round(stats.mdef * 10) / 10,
      damageReductionPct: reductionPct(1),
      magicReductionPct: reductionPct(0),
      generalReductionPct: Math.round(stats.damageReduction * 1000) / 10,
      critChancePct: Math.round(stats.critChance * 1000) / 10,
      critMultPct: Math.round(stats.critMult * 100),
      fleePct: Math.round(stats.flee * 1000) / 10,
      speedMultPct: Math.round(stats.speedMult * 100),
      areaMultPct: Math.round(stats.areaMult * 100),
      haste: stats.haste,
      castHaste: stats.castHaste,
      regen: Math.round(stats.regen * 10) / 10,
      discoveryPct: fieldDropDiscovery(stats, 1).total * 100,
      damageMultPct: Math.round(stats.damageMult * 100),
      armor: Math.round(stats.armor * 10) / 10,
      expMultPct: Math.round(stats.expMult * 100),
      zenyMultPct: Math.round(stats.zenyMult * 100),
      piercePct: Math.round(stats.pierceChance * 1000) / 10,
      doubleChancePct: Math.round(stats.doubleChance * 1000) / 10,
      bossEliteMultPct: Math.round(stats.bossEliteMult * 100),
      bossUndeadMultPct: Math.round(stats.bossUndeadMult * 100),
      reachMultPct: Math.round(stats.reachMult * 100),
      lowHpDamagePct: Math.round(stats.lowHpDamage * 100),
      stunChancePct: Math.round(stats.stunChance * 1000) / 10,
      lifestealPct: Math.round(stats.lifesteal * 1000) / 10,
    },
  };
}
