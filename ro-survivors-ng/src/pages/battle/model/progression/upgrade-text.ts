import type { SkillCountUnit } from '@entities/skill';
import type { TranslationArgs, Translator } from '@shared/lib/i18n';
import type { BattleSkillModDelta, BattleSkillUpgradeEntry } from '@widgets/battle-arena';

const percentEffects = new Set([
  'dmg', 'area', 'reach', 'pierce', 'projSpeed', 'orbitSpeed', 'moveSpeed', 'duration', 'splash', 'cone',
]);

/** 顯示已取得的整數技能強化。數值與單複數由強化屬性和技能計數單位決定。 */
export function formatUpgradeHistory(
  upgrade: MergeableUpgrade, speedKind: 'orbitSpeed' | 'projSpeed', countUnit: SkillCountUnit, translate: Translator,
): string {
  const { effect, effectArgs, amount } = upgrade;
  const aspect = upgrade.aspect === 'speed' ? speedKind : upgrade.aspect;
  const prefix = 'skill.historyEffect.';
  if (aspect === 'effect') return translate(effect ?? 'skill.picker.strongerEffect', effectArgs);
  if (aspect === 'count' || aspect === 'targets') {
    const unit = aspect === 'targets' ? 'objetivo' : countUnit;
    const form = amount > 1 ? 'Plural' : 'Singular';
    return translate(prefix + unit + form, { 0: Math.round(amount) });
  }
  if (aspect === 'moveSpeed' && amount < 0) {
    return translate(prefix + 'moveSpeedNegative', { 0: Math.round(-amount * 100) });
  }
  if (percentEffects.has(aspect) || aspect === 'cd' || aspect === 'cast') {
    return translate(prefix + aspect, { 0: Math.round(amount * 100) });
  }
  return translate(prefix + 'generic', { 0: Math.round(amount * 100), aspect });
}

/** 強化歷程中可合併的一筆記錄。 */
export interface MergeableUpgrade {
  readonly aspect: string;
  readonly amount: number;
  readonly effect?: string;
  readonly effectArgs?: TranslationArgs;
}

/**
 * 將強化歷程中同一種加成的數值加總成一筆，依第一次出現的順序排列。
 * 例如 +1 目標與 +2 目標合併為 +3 目標；`effect` 類強化依文字去除重複。
 */
export function mergeUpgradeHistory<T extends MergeableUpgrade>(history: readonly T[]): T[] {
  const merged = new Map<string, T>();
  for (const entry of history) {
    const key = entry.aspect === 'effect' ? `effect:${entry.effect ?? ''}:${JSON.stringify(entry.effectArgs ?? {})}` : entry.aspect;
    const previous = merged.get(key);
    if (!previous) merged.set(key, entry);
    else if (entry.aspect !== 'effect') merged.set(key, { ...previous, amount: previous.amount + entry.amount });
  }
  return [...merged.values()];
}

/** 依固定維度順序顯示強化。傷害使用局內卡片加總，讓缺少歷程的舊續玩仍可顯示。 */
export function formatSkillTooltipUpgrades(
  history: readonly BattleSkillUpgradeEntry[], cardDamage: number,
  speedKind: 'orbitSpeed' | 'projSpeed', countUnit: SkillCountUnit, translate: Translator,
): string[] {
  const upgrades: MergeableUpgrade[] = mergeUpgradeHistory(history)
    .filter(({ aspect }) => aspect !== 'dmg')
    .sort((a, b) => (upgradeDisplayOrder[a.aspect] ?? Infinity) - (upgradeDisplayOrder[b.aspect] ?? Infinity));
  if (cardDamage > 0) upgrades.unshift({ aspect: 'dmg', amount: cardDamage });
  return upgrades.map((entry) => formatUpgradeHistory(entry, speedKind, countUnit, translate));
}

const upgradeDisplayOrder: Readonly<Record<keyof BattleSkillModDelta, number>> = {
  dmg: 0, cd: 1, targets: 2, count: 3, area: 4, reach: 5, pierce: 6, speed: 7, duration: 8, effect: 9,
};
