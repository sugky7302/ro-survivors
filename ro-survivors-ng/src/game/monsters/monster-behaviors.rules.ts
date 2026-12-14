/**
 * 怪物特殊行為純規則：Porings 分裂／頭目召喚（Vt + Co.summon）、孵化（hatch）、自爆引信（fuse）、
 * 破土（sprout）與擊殺計數過濾規則（排除 T3 臨時單位）。
 * 來源：
 * - build/main-B5fPZH1M.js：`Ec`（@385255，含 Mastering `¡Me parto en Porings!` → `Vt("poring", 8)` @386234）、
 *   `Vt`（@313666）、`Co.summon`（@581552）、`Co.hatch`（@598973）、`Co.blowUp`（@599241）、`Co.killEnemy`（@632945）
 * - build/soul_linker-JI7_ZzFw.js：`thief_bug_egg`（@2386721）、`mandragora`/`flora`（@2385793）、`marine_sphere`/`ink_snake`
 */

import type { MonsterDef } from './monsters.schema';

/** 頭目召喚／分裂技能定義（對應 main `K(name, cd, range, Vt(minionId, count))`） */
export interface MonsterSummonSpec {
  readonly bossId: string;
  readonly fieldStageId?: string;
  /** 舊招式名稱或語系鍵。 */
  readonly skillNameKey: string;
  readonly minionId: string;
  readonly count: number;
  /** 同一召喚者的存活上限，階段召喚也共用此額度。 */
  readonly maxAlive?: number;
  /** 僅提高召喚物的血量與傷害，不改變經驗與掉落。 */
  readonly power?: number;
  readonly cooldownSec: number;
  readonly range: number;
  /** 環形生成半徑（對齊 `Co.summon` 預設 `o=110`） */
  readonly ringRadius: number;
  /** 指定外徑時，在內外半徑之間分散生成位置。 */
  readonly outerRadius?: number;
  /** 施法硬直秒數（對齊 `Vt` 回傳 `0.8`） */
  readonly castLockSec: number;
}

/** 孵化規則定義（對應 soul_linker `hatch:{id, secs}`） */
export interface MonsterHatchSpec {
  readonly eggId: string;
  readonly spawnId: string;
  readonly delaySec: number;
}

/** 引信自爆規則定義（對應 soul_linker `fuse:{secs, m, mult, touch?, ink?}`） */
export interface MonsterFuseSpec {
  readonly monsterId: string;
  readonly delaySec: number;
  readonly radiusMeters: number;
  readonly damageMult: number;
  readonly detonateOnTouch: boolean;
  readonly isInk: boolean;
}

/** 破土怪物規則定義（對應 soul_linker `sprout:{min, max, cap}`） */
export interface MonsterSproutSpec {
  readonly monsterId: string;
  readonly minDist: number;
  readonly maxDist: number;
  readonly cap: number;
}

/** `Co.summon` 預設環形召喚半徑與角度抖動（main @581552：`o=110`, `i/n*2π + ge()*0.4`） */
export const MONSTER_SUMMON_RING_RADIUS = 110;
export const MONSTER_SUMMON_ANGLE_JITTER = 0.4;
export const MONSTER_SUMMON_CAST_LOCK_SEC = 0.8;
/** 自爆半徑每公尺對應像素（對應 bundle `Us = 60`） */
export const FUSE_PIXELS_PER_METER = 60;
/** 觸碰自爆額外判定距離（main `updateEnemies`: `p.def.radius + 26`） */
export const FUSE_TOUCH_MARGIN = 26;
/** 自爆對玩家命中額外容差（main `blowUp`: `s + 10`） */
export const FUSE_HIT_MARGIN = 10;

/** 頭目召喚／分裂定義，來自原作 `main` 的 `Ec`。 */
export const MONSTER_SUMMON_SPECS: readonly MonsterSummonSpec[] = [
  { bossId: 'maya', skillNameKey: 'battle.maya.guards', minionId: 'soldier_andre', count: 3,
    cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'maya', skillNameKey: 'battle.maya.eggs', minionId: 'ant_egg', count: 4,
    cooldownSec: 20, range: 700, ringRadius: 150, outerRadius: 270, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'mastering', skillNameKey: '¡Me parto en Porings!', minionId: 'poring', count: 8, cooldownSec: 20, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'toad', skillNameKey: '¡Ranas!', minionId: 'roda_frog', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'dragon_fly', skillNameKey: 'Enjambre', minionId: 'chonchon', count: 6, cooldownSec: 16, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'tarou_burrow', skillNameKey: '¡Ratas!', minionId: 'tarou', count: 3, cooldownSec: 16, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'golden_thief_bug', skillNameKey: 'Enjambre', minionId: 'thief_bug', count: 4, cooldownSec: 22, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'penomena', skillNameKey: 'Brotes de Hydra', minionId: 'hydra', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'drake', skillNameKey: '¡A mí la tripulación!', minionId: 'pirate_skel', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'strouf', skillNameKey: '¡Banco de peces!', minionId: 'phen', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'king_dramoh', skillNameKey: '¡Mis súbditos!', minionId: 'vadon', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'kraken', skillNameKey: '¡Tentáculos del Kraken!', minionId: 'kraken_leg', count: 3, maxAlive: 8, cooldownSec: 22, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'vagabond_wolf', skillNameKey: 'Aullido de la manada', minionId: 'wolf', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'skeleton_general', skillNameKey: '¡A formar!', minionId: 'skel_soldier', count: 3, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'skeleton_general', skillNameKey: '¡Arqueros, a mí!', minionId: 'skel_archer', count: 2, cooldownSec: 22, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'cat_o_nine_tail', skillNameKey: '¡Hermanas!', minionId: 'nine_tail', count: 3, cooldownSec: 20, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'hyegun', skillNameKey: '¡Despertad!', minionId: 'bon_gun', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'moonlight', skillNameKey: 'Las nueve colas', minionId: 'nine_tail', count: 3, cooldownSec: 20, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'live_peach_tree', skillNameKey: '¡Brotad!', minionId: 'leaf_cat', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'bacsojin', skillNameKey: '¡Guardias!', minionId: 'chung_e', count: 4, cooldownSec: 20, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'eddga', skillNameKey: '¡A mí, Bigfoot!', minionId: 'bigfoot', count: 3, cooldownSec: 20, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'kobold_mace', skillNameKey: '¡Arqueros!', minionId: 'kobold_archer', count: 3, cooldownSec: 16, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'kobold_leader', skillNameKey: '¡A mí, kobolds!', minionId: 'kobold', count: 4, cooldownSec: 20, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'goblin_leader', skillNameKey: '¡A mí, goblins!', minionId: 'goblin_1', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'goblin_king', skillNameKey: '¡A mí, arqueros!', minionId: 'goblin_archer', count: 4, cooldownSec: 20, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  // 原作 main @402105。金字塔的替換規則在召喚時依關卡套用。
  { bossId: 'osiris', fieldStageId: 'pyramid', skillNameKey: '¡Levantaos, momias!', minionId: 'zombie', count: 4, cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'orc_hero', skillNameKey: 'battle.bossAttack.summonOrcWarriors', minionId: 'orc_warrior', count: 4,
    cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'mighty_deviruchi', skillNameKey: 'battle.bossAttack.summonDeviruchi', minionId: 'deviruchi', count: 4,
    cooldownSec: 14, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'dark_lord', skillNameKey: 'battle.bossAttack.summonWraiths', minionId: 'wraith', count: 4, maxAlive: 8, power: 3,
    cooldownSec: 16, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'dark_lord', skillNameKey: 'battle.bossAttack.raiseKnights', minionId: 'khalitzburg', count: 3, maxAlive: 6, power: 3,
    cooldownSec: 20, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'abysmal_knight', skillNameKey: 'battle.bossAttack.callKnights', minionId: 'khalitzburg', count: 2, maxAlive: 4, power: 3,
    cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
  { bossId: 'baphomet', skillNameKey: 'battle.bossAttack.summonBaphometJuniors', minionId: 'baphomet_jr', count: 3, maxAlive: 6, power: 3,
    cooldownSec: 18, range: 700, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC },
];

/** 卵類怪物孵化表（soul_linker @2386721） */
export const MONSTER_HATCH_SPECS: Readonly<Record<string, MonsterHatchSpec>> = {
  ant_egg: { eggId: 'ant_egg', spawnId: 'soldier_andre', delaySec: 8 },
  thief_bug_egg: { eggId: 'thief_bug_egg', spawnId: 'thief_bug', delaySec: 15 },
};

/** 自爆怪物引信表（soul_linker） */
export const MONSTER_FUSE_SPECS: Readonly<Record<string, MonsterFuseSpec>> = {
  marine_sphere: { monsterId: 'marine_sphere', delaySec: 10, radiusMeters: 2, damageMult: 3, detonateOnTouch: false, isInk: false },
  ink_snake: { monsterId: 'ink_snake', delaySec: 7, radiusMeters: 2.2, damageMult: 0.95, detonateOnTouch: true, isInk: true },
};

/** 破土怪物表（soul_linker @2385793） */
export const MONSTER_SPROUT_SPECS: Readonly<Record<string, MonsterSproutSpec>> = {
  mandragora: { monsterId: 'mandragora', minDist: 220, maxDist: 340, cap: 6 },
  flora: { monsterId: 'flora', minDist: 220, maxDist: 340, cap: 6 },
};

/** 查詢指定頭目的全部召喚／分裂規則 */
export function getMonsterSummonSpecs(bossId: string): readonly MonsterSummonSpec[] {
  return MONSTER_SUMMON_SPECS.filter((s) => s.bossId === bossId);
}

/** 單隻生成座標與類型計畫 */
export interface PlannedMonsterSpawn {
  readonly defId: string;
  readonly x: number;
  readonly y: number;
  readonly hpMult: number;
}

/**
 * 計算環形分裂／召喚生成計畫（對齊 main `Co.summon` @581552）：
 * - 第 `i` 隻角度：`i / n * 2π + rng() * 0.4`
 * - 位置：`(originX + cos(r) * radius, originY + sin(r) * radius)`，可選透過 `clampWalkable` 修正到可行走點
 * - 血量倍率：`(1 + waveTimeSec / hpGrowthSec) * mobHpMult`
 */
export function planMonsterSplit(params: {
  readonly spec: MonsterSummonSpec;
  readonly originX: number;
  readonly originY: number;
  readonly waveTimeSec: number;
  readonly mobHpMult: number;
  readonly hpGrowthSec?: number;
  readonly clampWalkable?: (x: number, y: number) => readonly [number, number];
  readonly rng?: () => number;
}): readonly PlannedMonsterSpawn[] {
  const { spec, originX, originY, waveTimeSec, mobHpMult, clampWalkable } = params;
  const hpGrowth = params.hpGrowthSec ?? 240;
  const rng = params.rng ?? Math.random;
  const hpMult = (1 + Math.max(0, waveTimeSec) / hpGrowth) * mobHpMult;

  const spawns: PlannedMonsterSpawn[] = [];
  for (let i = 0; i < spec.count; i++) {
    const angle = (i / spec.count) * Math.PI * 2 + rng() * (spec.outerRadius ? 0.6 : MONSTER_SUMMON_ANGLE_JITTER);
    const distance = spec.outerRadius ? spec.ringRadius + rng() * (spec.outerRadius - spec.ringRadius) : spec.ringRadius;
    let x = originX + Math.cos(angle) * distance;
    let y = originY + Math.sin(angle) * distance;
    if (clampWalkable) {
      [x, y] = clampWalkable(x, y);
    }
    spawns.push({ defId: spec.minionId, x, y, hpMult });
  }
  return spawns;
}

/** 判斷卵類怪物是否達到孵化時間（對齊 main `Co.updateEnemies` + `Co.hatch` @598973） */
export function evaluateMonsterHatch(params: {
  readonly defId: string;
  readonly ageSec: number;
  readonly waveTimeSec: number;
  readonly mobHpMult: number;
  readonly hpGrowthSec?: number;
}): { readonly shouldHatch: boolean; readonly spawnId?: string; readonly hpMult?: number } {
  const spec = MONSTER_HATCH_SPECS[params.defId];
  if (!spec || params.ageSec < spec.delaySec) {
    return { shouldHatch: false };
  }
  const hpGrowth = params.hpGrowthSec ?? 240;
  return {
    shouldHatch: true,
    spawnId: spec.spawnId,
    hpMult: (1 + Math.max(0, params.waveTimeSec) / hpGrowth) * params.mobHpMult,
  };
}

/** 低血逃跑判定（原作 `Co.updateEnemies`：`p.def.flee && p.hp <= p.maxHp * p.def.flee.at` → `killEnemy`）。 */
export function evaluateMonsterFlee(params: {
  readonly def: Pick<MonsterDef, 'flee'>;
  readonly hp: number;
  readonly maxHp: number;
}): { readonly shouldFlee: boolean; readonly line?: string } {
  const flee = params.def.flee;
  if (!flee || params.hp > params.maxHp * flee.at) return { shouldFlee: false };
  return { shouldFlee: true, line: flee.line };
}

/** 判斷自爆怪物是否觸發引信並計算爆炸半徑與傷害（對齊 main `Co.blowUp` @599241） */
export function evaluateMonsterFuse(params: {
  readonly defId: string;
  readonly ageSec: number;
  readonly monsterRadius: number;
  readonly monsterDamage: number;
  readonly distToPlayer: number;
  readonly playerDead: boolean;
}): {
  readonly detonated: boolean;
  readonly blastRadius: number;
  readonly hitsPlayer: boolean;
  readonly damage: number;
  readonly isInk: boolean;
} {
  const spec = MONSTER_FUSE_SPECS[params.defId];
  if (!spec) {
    return { detonated: false, blastRadius: 0, hitsPlayer: false, damage: 0, isInk: false };
  }
  const timeUp = params.ageSec >= spec.delaySec;
  const touched =
    spec.detonateOnTouch && !params.playerDead && params.distToPlayer < params.monsterRadius + FUSE_TOUCH_MARGIN;
  if (!timeUp && !touched) {
    return { detonated: false, blastRadius: 0, hitsPlayer: false, damage: 0, isInk: spec.isInk };
  }
  const blastRadius = spec.radiusMeters * FUSE_PIXELS_PER_METER;
  const hitsPlayer = !params.playerDead && params.distToPlayer < blastRadius + FUSE_HIT_MARGIN;
  return {
    detonated: true,
    blastRadius,
    hitsPlayer,
    damage: hitsPlayer ? Math.round(params.monsterDamage * spec.damageMult) : 0,
    isInk: spec.isInk,
  };
}

/** 普通怪物不需計數。破土同種存活數達上限時立即停止掃描。 */
export function canSpawnMonster(defId: string, monsters: readonly { defId: string; dead: boolean }[]): boolean {
  const spec = MONSTER_SPROUT_SPECS[defId];
  if (!spec) return true;
  let alive = 0;
  for (const monster of monsters) {
    if (!monster.dead && monster.defId === defId && ++alive >= spec.cap) return false;
  }
  return true;
}

/** 判斷破土怪物是否仍未達同種數量上限（對齊 main `Co.spawnEnemy` `sprout.cap` @595648） */
export function canMonsterSprout(defId: string, aliveSameKindCount: number): boolean {
  const spec = MONSTER_SPROUT_SPECS[defId];
  if (!spec) return true;
  return aliveSameKindCount < spec.cap;
}

/** 判斷怪物擊殺是否應計入 `killsBy` 與成就進度（對齊 main `Co.killEnemy`: `e.def.t3 || killsBy.set(...)` @632945） */
export function shouldCountMonsterKill(defId: string, isT3Unit = false): boolean {
  if (isT3Unit) return false;
  return defId !== 't3_totem' && defId !== 't3_caster';
}
