/**
 * 怪物等級基準曲線。怪物血量、傷害、經驗由「怪物等級」決定，再乘上地圖與難度。
 * 曲線係數由現有 183 隻普通怪反推（見 docs/monster-level.md），初版待模擬調校。
 * 全部是純函式，不讀取存檔或亂數。
 */

import { MonsterRace, MonsterSize } from './monster-attributes';
import { MonsterTier } from './monster.constants';
import { getMonsterAttributes } from './monsters.rules';

/** 基準曲線：值 = a × 等級^k。 */
export const MONSTER_LEVEL_CURVE = {
  hp: { a: 25, k: 1.34 },
  damage: { a: 3.4, k: 0.61 },
  exp: { a: 1.3, k: 0.7 },
} as const;

export type MonsterStatKey = keyof typeof MONSTER_LEVEL_CURVE;

/** 怪物等級下限，避免 0 或負數。 */
const MIN_MONSTER_LEVEL = 1;

/** 某等級的基準數值（普通、中型、無種族修正）。 */
export function monsterBaseStat(stat: MonsterStatKey, level: number): number {
  const { a, k } = MONSTER_LEVEL_CURVE[stat];
  return a * Math.pow(Math.max(MIN_MONSTER_LEVEL, level), k);
}

/** 從 `from` 等級換到 `to` 等級時，血量、傷害、經驗各自的倍率。同等級為 1。 */
export function monsterLevelRatio(to: number, from: number): Readonly<Record<MonsterStatKey, number>> {
  return {
    hp: monsterBaseStat('hp', to) / monsterBaseStat('hp', from),
    damage: monsterBaseStat('damage', to) / monsterBaseStat('damage', from),
    exp: monsterBaseStat('exp', to) / monsterBaseStat('exp', from),
  };
}

/** 體型的血量倍率（現有資料殘差，中型為 1）。 */
export const SIZE_HP_MULT: Readonly<Record<MonsterSize, number>> = {
  [MonsterSize.Small]: 0.67,
  [MonsterSize.Medium]: 1,
  [MonsterSize.Large]: 1.6,
};

/** 種族的血量微調，不超過 ±20%。其餘種族為 1。 */
export const RACE_HP_MULT: Readonly<Partial<Record<MonsterRace, number>>> = {
  [MonsterRace.Undead]: 1.2,
  [MonsterRace.Dragon]: 1.2,
  [MonsterRace.Plant]: 0.85,
  [MonsterRace.Formless]: 0.85,
};

/**
 * 階級血量倍率，以同等級普通怪為 1。小頭目與 MVP 取現有資料的中位數量級。
 * 12/16 稽核：現有首領與基準曲線 × 150 相比，低等級約 0.9 倍，高等級（Lv34 以上）常達 5～10 倍，
 * 改用同一條曲線後會把這些離群首領拉回同一尺度。
 */
export const TIER_HP_MULT: Readonly<Record<MonsterTier, number>> = {
  [MonsterTier.Normal]: 1,
  [MonsterTier.Mini]: 12,
  [MonsterTier.Mvp]: 150,
};

/** 以標籤算新怪物的血量，供新增怪物時當起點。現有怪物仍用自己的資料。 */
export function authoredMonsterHp(
  level: number, size: MonsterSize, race: MonsterRace, tier: MonsterTier = MonsterTier.Normal,
): number {
  return Math.round(monsterBaseStat('hp', level) * SIZE_HP_MULT[size] * (RACE_HP_MULT[race] ?? 1) * TIER_HP_MULT[tier]);
}

/**
 * 怪物依曲線算出的血量，除以它自己的手寫血量。血量倍率乘上它，就等於把這隻怪的血量換成曲線值。
 * 查不到體型與種族的怪物當作中型、無種族修正。
 */
export function curveHpRatio(def: { readonly id: string; readonly hp: number; readonly tier: MonsterTier }, level: number): number {
  const attributes = getMonsterAttributes(def.id);
  const target = authoredMonsterHp(level, attributes?.size ?? MonsterSize.Medium, attributes?.race ?? MonsterRace.Formless, def.tier);
  return target / def.hp;
}

/** 關卡建議等級字串（例如 "1–8"）的最低與最高等級。 */
export function parseLevelRange(levels: string): { readonly min: number; readonly max: number } {
  const matches = levels.match(/\d+/g)?.map(Number);
  if (!matches?.length) return { min: 1, max: 10 };
  return { min: matches[0], max: matches[matches.length - 1] };
}

/**
 * 難度的怪物等級加成比例（初版）。數值讓血量倍率等於舊版血量滑桿：
 * 加成 = 舊血量倍率^(1/1.34) − 1。傷害曲線較平，所以傷害會比舊滑桿略低，之後由詞綴補足。
 */
export const DIFFICULTY_LEVEL_BONUS: Readonly<Record<string, number>> = {
  normal: 0, hard: 0.07, nightmare: 0.18,
  hell1: 0.285, hell2: 0.42, hell3: 0.55, hell4: 0.68, hell5: 0.83, hell6: 0.98,
};

/** 進關時的怪物等級：角色等級不低於地圖最低等級，再乘難度加成並四捨五入。 */
export function resolveMonsterLevel(
  characterLevel: number, minLevel: number, difficulty = 'normal', mapBonusLevel = 0,
): number {
  const base = Math.max(characterLevel, minLevel) + mapBonusLevel;
  return Math.max(MIN_MONSTER_LEVEL, Math.round(base * (1 + (DIFFICULTY_LEVEL_BONUS[difficulty] ?? 0))));
}

/**
 * 關卡內全部怪物（含首領）的數值倍率。關卡現有資料就是在「最高建議等級」下設計的，
 * 所以怪物等級等於它時倍率為 1，現有關卡不會被默默改動。
 */
export function stageMonsterScale(
  levels: string, characterLevel: number, difficulty = 'normal', mapBonusLevel = 0,
): Readonly<Record<MonsterStatKey, number>> & { readonly monsterLevel: number } {
  const { min, max } = parseLevelRange(levels);
  const monsterLevel = resolveMonsterLevel(characterLevel, min, difficulty, mapBonusLevel);
  return { ...monsterLevelRatio(monsterLevel, max), monsterLevel };
}
