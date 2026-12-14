import { SKILL_LEVEL_TABLE } from './skill-levels.catalog';
import type { SkillEffect } from './skills.schema';

/** 取所有成長欄的最高等級。沒有任何成長資料時回傳 undefined。 */
export function getSkillTableMaxRank(id: string): number | undefined {
  return Math.max(0, ...Object.values(SKILL_LEVEL_TABLE[id] ?? {}).map((column) => column.length)) || undefined;
}

/**
 * 效果在指定等級（rank，1 起）的數值。
 * 成長公式為 base + step × (rank - 1)，有 max 時夾到 max。
 */
export function effectValue(effect: SkillEffect, rank: number): number {
  const level = Math.max(1, Math.floor(rank));
  let value = effect.base;
  if (effect.step !== undefined) {
    value = effect.base + effect.step * (level - 1);
  }
  if (effect.max !== undefined) {
    value = Math.min(effect.max, value);
  }
  return value;
}

/**
 * 技能在指定等級的數值（原作 cfg 的等級函式）。
 * 這個欄位不隨等級改變時回傳 undefined，呼叫端改用技能的基本規格。
 */
export function skillLevelValue(id: string, key: string, level: number): number | undefined {
  const column = SKILL_LEVEL_TABLE[id]?.[key];
  if (!column?.length) return undefined;
  const index = Math.min(column.length, Math.max(1, Math.floor(level))) - 1;
  return column[index];
}

/** 只放大已學會技能的基礎倍率，普攻與投射物數量不受影響。 */
export function skillLevelMultiplier(run: number, gear = 0): number {
  return run < 1 ? 1 : 1 + 0.15 * (run + gear - 1);
}
