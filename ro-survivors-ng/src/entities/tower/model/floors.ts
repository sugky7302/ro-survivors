/** 無盡之塔樓層公式。來源：build/soul_linker-JI7_ZzFw.js 與 my-ro-survivors/docs/tower-rules.md。 */
import { TOWER_SOURCE_DATA } from './data/tower-catalog.data';
import type { TowerEligibility, TowerFloorSpec, TowerKillKind } from './types';
import { nonNegativeInteger } from './types';

export const TOWER_BLOCKS = (TOWER_SOURCE_DATA as unknown as { blocks: readonly { id: string; mapId: string; mvpId: string; waves: readonly (readonly string[])[]; minis: readonly string[]; summonId?: string }[] }).blocks;

export const TOWER_RULES = {
  floorsPerBlock: 10,
  introSeconds: 4,
  restSeconds: 5,
  comboSeconds: 3,
  resetKafra: 500,
  skillSlots: 4,
  healAfterFloor: 0.25,
  maximumAlive: 1500,
} as const;

const monsters = new Map<string, { hp: number; damage: number }>(
  (TOWER_SOURCE_DATA as unknown as { monsters: readonly { id: string; hp: number; damage: number }[] }).monsters.map((m) => [m.id, m]),
);

const MVP_ALIASES: Record<string, readonly string[]> = {
  mastering: ['golden_thief_bug'],
  kraken: ['eddga', 'moonlight'],
};

/** 可達到的最高樓層（依已擊敗的 MVP 開放，每主題 10 層）。 */
export function towerMaximumFloor(eligibility: TowerEligibility): number {
  if (!eligibility?.advanced || !Array.isArray(eligibility.defeatedMvpIds)) return 0;
  let blocks = 0;
  for (const block of TOWER_BLOCKS) {
    const defeated =
      eligibility.defeatedMvpIds.includes(block.mvpId) ||
      (MVP_ALIASES[block.mvpId] ?? []).some((id) => eligibility.defeatedMvpIds.includes(id));
    if (!defeated) break;
    blocks += 1;
  }
  return blocks * TOWER_RULES.floorsPerBlock;
}

/** 通層塔點獎勵：1 + floor((層-1)/10)，第 5 層 +1、第 10 層 +3。 */
export function towerPointReward(floor: number): number {
  if (!nonNegativeInteger(floor) || floor < 1) return 0;
  const position = ((floor - 1) % 10) + 1;
  return 1 + Math.floor((floor - 1) / 10) + (position === 5 ? 1 : position === 10 ? 3 : 0);
}

/** 連擊倍率：每 20 連 +0.1，最高 3。 */
export function towerComboMultiplier(combo: number): number {
  return Math.min(3, 1 + Math.floor(Math.max(0, combo) / 20) * 0.1);
}

/** 擊殺分數：mob 10 / mini 400 / mvp 2500，乘樓層與連擊。 */
export function towerKillScore(kind: TowerKillKind, floor: number, combo = 1): number {
  if (!['mob', 'mini', 'mvp'].includes(kind) || !nonNegativeInteger(floor) || floor < 1) return 0;
  const base = { mob: 10, mini: 400, mvp: 2500 }[kind] * (1 + 0.1 * (floor - 1));
  return Math.round(base * (floor >= 31 ? 1.05 ** (floor - 30) : 1) * towerComboMultiplier(combo));
}

/** 樓層規格：怪物池、首領、目標生命/傷害、出怪速度、最低分數。 */
export function towerFloorSpec(floor: number): TowerFloorSpec | null {
  if (!nonNegativeInteger(floor) || floor < 1) return null;
  const block = Math.min(TOWER_BLOCKS.length - 1, Math.floor((floor - 1) / 10));
  const local = floor - block * 10;
  const theme = TOWER_BLOCKS[block];
  const waves = theme.waves;
  const wave = Math.min(waves.length - 1, Math.floor(((local - 1) / 10) * waves.length));
  const pool = [...new Set([...(waves[wave - 1] ?? []), ...waves[wave]])];

  let minis: string[] = [...theme.minis];
  for (let earlier = block - 1; minis.length === 0 && earlier >= 0; earlier -= 1) {
    minis = [...TOWER_BLOCKS[earlier].minis];
  }
  const mini = (index: number): string | undefined => (minis.length ? minis[index % minis.length] : undefined);
  const ids = (local === 10
    ? [theme.mvpId]
    : local === 8
      ? minis.slice(0, 3)
      : local === 5
        ? [mini(0), mini(1)]
        : local === 7
          ? [mini(1), mini(2)]
          : local === 3
            ? [mini(0)]
            : []
  ).filter((id): id is string => !!id);
  const mvp = local === 10;
  const strong = floor >= 31;
  // 樓層目標生命/傷害（證據：main-B5fPZH1M.js 的 `Kz={mob:{hp:1500,hpGrowth:.055,damage:16,dmgGrowth:.022},...}` 與 `ju()`）：
  // 生命：31 層前 `3000 × (40000/3000)^((層-1)/30)`；31 層後 `1500 × 1.055^(層-1) × 6 × 1.04^(層-31)`。
  // 傷害：`16 × 1.022^(層-1)`，31 層後 ×1.15。
  const hp = strong
    ? 1500 * 1.055 ** (floor - 1) * 6 * 1.04 ** (floor - 31)
    : 3000 * (40000 / 3000) ** ((floor - 1) / 30);
  const damage = 16 * 1.022 ** (floor - 1) * (strong ? 1.15 : 1);
  const pace = (themeIndex: number, position: number): number => 9 + position * 0.9 + themeIndex * 0.6;
  const basePerSecond = mvp ? 0 : Math.max(pace(block, local), block ? pace(block - 1, 9) : 0);
  const seconds = mvp ? 120 : 60;
  const average = (key: 'hp' | 'damage'): number =>
    pool.reduce((sum, id) => sum + (monsters.get(id)?.[key] ?? 1), 0) / Math.max(1, pool.length);
  const minimumScore = mvp ? 0 : Math.round(0.8 * basePerSecond * seconds * 10 * (1 + 0.1 * (floor - 1)));
  if (![hp, damage, minimumScore].every(Number.isFinite) || !pool.length) return null;
  return {
    floor,
    block,
    local,
    themeId: theme.id,
    mapId: 'endless',
    themeMapId: theme.mapId,
    pool,
    minis,
    perSecond: basePerSecond * (strong ? 1.3 : 1),
    basePerSecond,
    maximumAlive: TOWER_RULES.maximumAlive,
    monsterHpMultiplier: hp / Math.max(1, average('hp')),
    monsterDamageMultiplier: damage / Math.max(1, average('damage')),
    targetMonsterHp: hp,
    targetMonsterDamage: damage,
    bosses: ids.map((id) => ({
      id,
      kind: id === theme.mvpId ? 'mvp' : 'mini',
      hp: Math.max(1, Math.round(hp * (id === theme.mvpId ? 240 : 50))),
      damage: Math.max(1, Math.round(damage * (id === theme.mvpId ? 2.2 : 2.16))),
      speedMultiplier: id === theme.mvpId ? 1.15 : 1,
      extraBehaviorIds: id === theme.mvpId ? [...minis] : [],
    })),
    bossSpawnAfterSeconds: 1.5,
    mvp,
    seconds,
    minimumScore,
    pointReward: towerPointReward(floor),
  };
}
