/** 無盡之塔型別。來源：build/soul_linker-JI7_ZzFw.js（樓層/強化/詛咒/神威字串），
 *  參考 my-ro-survivors/docs/tower-rules.md 的純數值（來源 work/tower-functional-catalog.json）。 */

export interface TowerProgress {
  reached: number;
  best: number;
  earned: number;
  spent: number;
  ups: Record<string, number>;
  skills: string[];
}

export interface TowerEligibility {
  advanced: boolean;
  defeatedMvpIds: readonly string[];
}

export interface TowerFloorSpec {
  floor: number;
  block: number;
  local: number;
  themeId: string;
  mapId: 'endless';
  themeMapId: string;
  pool: string[];
  minis: string[];
  perSecond: number;
  basePerSecond: number;
  maximumAlive: number;
  monsterHpMultiplier: number;
  monsterDamageMultiplier: number;
  targetMonsterHp: number;
  targetMonsterDamage: number;
  bosses: Array<{ id: string; kind: 'mini' | 'mvp'; hp: number; damage: number; speedMultiplier: number; extraBehaviorIds: string[] }>;
  bossSpawnAfterSeconds: number;
  mvp: boolean;
  seconds: number;
  minimumScore: number;
  pointReward: number;
}

export type TowerKillKind = 'mob' | 'mini' | 'mvp';

export interface TowerUpgrade {
  id: string;
  group: string;
  nameKey: string;
  detailKey: string;
  icon: string;
  maximum: number;
  costBase: number;
  effect: { field: string; type: 'add' | 'multiply'; perRank: number };
}

export interface TowerCurse {
  id: string;
  name: string;
  description: string;
}

export interface TowerDeity {
  skillId: string;
  rank: number;
}

/** 本機最佳紀錄（不含線上排行榜）。 */
export interface TowerBestRecord {
  characterId: string;
  floor: number;
  score: number;
  clearedAt: number;
}

export function nonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export function plainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function uniqueIds(ids: readonly unknown[]): boolean {
  return new Set(ids).size === ids.length;
}
