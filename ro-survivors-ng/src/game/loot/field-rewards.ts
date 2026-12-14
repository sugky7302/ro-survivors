import { createMulberry32 } from '@engine';
import { fieldTable } from '../difficulty/hunt-rewards';
import { BASE_AFFIX_STATS } from '../equipment/base-progress';
import { SKILL_LEVEL_NAMES } from '../equipment/skill-level-affix.rules';
import type { AccountStash, GearInstance } from '../inventory/account-stash';
import type { Hunt } from '../modes/expedition/hunt';
import { getWorldEntryForStage } from '../stages/world-map.catalog';
import { RUNE_TALENTS } from '../talents/rune-talents';
import { rollFieldGear, salvageableShards } from './field-gear';
import { huntPool } from './hunt-drops';

const shardKeys = [...BASE_AFFIX_STATS, ...Object.keys(SKILL_LEVEL_NAMES).map(id => 'skillLevel.' + id)];

/** 遠征結算只攜帶本局新增量。金幣已計入本局總額。 */
export interface FieldRewards {
  readonly materials: Record<number, number>;
  readonly affixShards: Record<string, number>;
  readonly baseStones: Partial<Record<2 | 3, number>>;
  readonly runes: Record<string, number>;
  readonly salvaged: number;
}

/** 只對合格的獨立材料機率套用一次加成。 */
export function materialChance(base: number, bonus: number): number {
  return Math.min(1, base * (1 + Math.max(0, bonus)));
}

/** 各獎項使用固定順序，變更崇高機率不改變固定傳奇的判定。 */
export function rollMvpRewards(table: number, bonus: number, rng: () => number) {
  const rune = table >= 2 && rng() < 0.1;
  const fixed = table === 4 && rng() < 0.01;
  const ranks: (6 | 7)[] = [];
  if (table >= 3 && rng() < 0.05 * (1 + bonus)) {
    const count = table === 4 && rng() < 0.2 ? 2 : 1;
    while (ranks.length < count) ranks.push(table === 4 && rng() < 0.25 ? 7 : 6);
  }
  return { rune, fixed, ranks };
}

/** 限已驗證的狩獵或首張遠征。獨立亂數讓續玩與重試取得相同結果。 */
export function settleField(input: {
  stage: string; hunt?: Hunt; seed: number; kills: number; gear: readonly GearInstance[];
  victory: boolean; mvps: readonly string[]; auto: boolean; materials: number; exalted: number;
}) {
  const { stage, hunt, seed } = input;
  const entry = getWorldEntryForStage(stage, true);
  if (!entry?.gate || (hunt ? hunt.selection.stageId !== stage || hunt.selection.entryId !== entry.entryId
    : stage !== 'prontera')) return;
  const table = fieldTable(hunt?.selection.level);
  const rng = createMulberry32((seed ^ 0x7c58b4fa) >>> 0);
  const materials: Record<number, number> = {};
  const affixShards: Record<string, number> = {};
  const baseStones: FieldRewards['baseStones'] = {};
  const runes: Record<string, number> = {};
  const stone = table === 1 ? 2 : 3;
  const ores = table === 1 ? [984, 985] : [7620, 7619, 1011];
  for (let i = 0; i < Math.floor(input.kills / 100); i++) {
    const key = shardKeys[Math.floor(rng() * shardKeys.length)]!;
    affixShards[key] = (affixShards[key] ?? 0) + 1;
    if (rng() < materialChance(0.05, input.materials)) baseStones[stone] = (baseStones[stone] ?? 0) + 1;
    const ore = ores[Math.floor(rng() * ores.length)]!;
    if (rng() < materialChance(0.1, input.materials)) materials[ore] = (materials[ore] ?? 0) + 1;
  }
  const gear: GearInstance[] = [];
  let salvaged = 0;
  for (const item of input.gear) {
    const shards = table >= 2 && input.auto && salvageableShards(item);
    if (!shards) gear.push(item);
    else {
      salvaged++;
      for (const key of shards) affixShards[key] = (affixShards[key] ?? 0) + 1;
    }
  }
  const boss = entry.gate.mvp?.id;
  if (hunt && boss && input.victory && input.mvps.includes(boss)) {
    const random = createMulberry32((seed ^ 0x6dc59bb3) >>> 0);
    const { rune, fixed, ranks } = rollMvpRewards(table, input.exalted, random);
    if (rune) runes[RUNE_TALENTS[Math.floor(random() * RUNE_TALENTS.length)]!.rune] = 1;
    const pool = huntPool(entry.entryId, boss, !!entry.gate.expanded, hunt.selection.version).equipment;
    const id = pool[0]?.id;
    if (id && fixed) {
      gear.push({ ...rollFieldGear('fixed_' + boss, id, 4, 3, 1, 0, () => 0.5),
        mvpOrigin: 'fixed', gearEffects: ['stigmata'] });
    }
    if (id && ranks.length) {
      gear.push(rollFieldGear('exalted_' + boss, pool[Math.floor(random() * pool.length)]!.id, 3, 3, 1, 0, random, ranks));
    }
  }
  return { gear, zeny: salvaged * 10, rewards: { materials, baseStones, affixShards, runes, salvaged } };
}

/** 在同一份待寫入倉庫合併材料與結算識別碼。呼叫前必須排除已領取的局。 */
export function grantField(stash: AccountStash, rewards: FieldRewards, id?: string): AccountStash {
  const result = { ...stash };
  for (const key of ['materials', 'baseStones', 'affixShards', 'runes'] as const) {
    const counts: Record<string, number> = { ...stash[key] };
    for (const [name, added] of Object.entries(rewards[key])) {
      const value = (counts[name] ?? 0) + added;
      if (!Number.isSafeInteger(value) || added <= 0) throw new Error('遠征獎勵數量無效');
      counts[name] = value;
    }
    result[key] = counts;
  }
  result.runeCatalog = [...new Set([...(stash.runeCatalog ?? []), ...Object.keys(rewards.runes)])];
  if (id) result.runeRewardedRuns = [...(stash.runeRewardedRuns ?? []), id];
  return result;
}
