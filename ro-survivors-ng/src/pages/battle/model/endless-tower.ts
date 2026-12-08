/**
 * 無盡之塔戰鬥模擬子系統（純 TypeScript，零 Angular / Three.js / DOM 依賴）。
 * 來源對齊：build/main-B5fPZH1M.js (`class Xz`, `Wz`, `ju`, `mA`, `Dz`, `aS`, `Dg` Blood Savage 50 層)。
 */

import {
  TOWER_RULES,
  TOWER_UPGRADES,
  towerComboMultiplier,
  towerFloorSpec,
  towerKillScore,
  towerPointReward,
  type TowerFloorSpec,
  type TowerKillKind,
  type TowerProgress,
} from '@entities/tower';
import type {
  BattleEndlessState,
  BattleEndlessSummary,
  BattlePlayerStats,
} from './battle-state';

export const BLOOD_SAVAGE_FLOOR = 50;

export interface MutableEndlessState {
  readonly startFloor: number;
  readonly maxFloor: number;
  readonly towerUps: Readonly<Record<string, number>>;
  /** 原作 Xz `get floors(){return this.preset!==null}`：null=無盡波次，{next}=樓層模式。 */
  readonly floors: { readonly next: number } | null;
  spec: TowerFloorSpec;
  state: 'intro' | 'fight' | 'rest' | 'pick' | 'done';
  leftMs: number;
  spawnAcc: number;
  bossesSpawned: number;
  bossIds: number[];
  counted: Map<number, TowerKillKind>;
  score: number;
  floorScore: number;
  quota: number;
  combo: number;
  bestCombo: number;
  comboLeftMs: number;
  readonly comboWindowMs: number;
  pointsEarned: number;
  clearedFloors: number;
  highestClearedFloor: number;
  pendingThemeBlock: number;
  failedReason?: 'boss' | 'quota';
  announcementKey?: string;
  announcementArgs?: Readonly<Record<string, string | number>>;
}

export function createEndlessRuntime(
  startFloor: number,
  maxFloor: number,
  progress?: TowerProgress,
  comboDecayReductionSec = 0,
  floorsMode = false,
): MutableEndlessState {
  const clampedMax = Math.max(1, Math.trunc(maxFloor));
  const clampedStart = Math.max(1, Math.min(clampedMax, Math.trunc(startFloor)));
  const spec = towerFloorSpec(clampedStart) ?? towerFloorSpec(1)!;
  const comboWindowMs = Math.max(
    500,
    Math.round((TOWER_RULES.comboSeconds - Math.max(0, comboDecayReductionSec)) * 1000),
  );
  return {
    startFloor: clampedStart,
    maxFloor: clampedMax,
    towerUps: progress ? { ...progress.ups } : {},
    floors: floorsMode ? { next: clampedStart } : null,
    spec,
    state: 'intro',
    leftMs: TOWER_RULES.introSeconds * 1000,
    spawnAcc: 0,
    bossesSpawned: 0,
    bossIds: [],
    counted: new Map(),
    score: 0,
    floorScore: 0,
    quota: spec.minimumScore,
    combo: 0,
    bestCombo: 0,
    comboLeftMs: 0,
    comboWindowMs,
    pointsEarned: 0,
    clearedFloors: 0,
    highestClearedFloor: 0,
    pendingThemeBlock: -1,
    announcementKey: 'battle.announcement.floorN',
    announcementArgs: { n: spec.floor },
  };
}

/** 將無盡之塔 20 項永久強化套用至角色戰鬥屬性（對齊 bundle `Wz(t, this.endlessUps)`）。 */
export function applyTowerUpgradesToStats(
  stats: BattlePlayerStats,
  ups: Readonly<Record<string, number>>,
): BattlePlayerStats {
  const entries = Object.entries(ups).filter(([, rank]) => rank > 0);
  if (entries.length === 0) return stats;
  const next = { ...stats };
  for (const [id, rawRank] of entries) {
    const def = TOWER_UPGRADES.find((u) => u.id === id);
    if (!def) continue;
    const rank = Math.min(def.maximum, Math.max(0, Math.trunc(rawRank)));
    if (rank <= 0) continue;
    const delta = def.effect.perRank * rank;
    switch (def.effect.field) {
      case 'damageMult':
        next.damageMult *= 1 + delta;
        break;
      case 'critChance':
        next.critChance += delta;
        break;
      case 'critMult':
        next.critMult += delta;
        break;
      case 'bossEliteMult':
        next.bossEliteMult += delta;
        break;
      case 'dotDmg':
        next.dotDmg += delta;
        break;
      case 'haste':
        next.haste += delta;
        break;
      case 'castHaste':
        next.castHaste += delta;
        break;
      case 'doubleChance':
        next.doubleChance += delta;
        break;
      case 'areaMult':
        next.areaMult *= 1 + delta;
        break;
      case 'reachMult':
        next.reachMult += delta;
        break;
      case 'towerProj':
        next.extraProjectiles += Math.trunc(delta);
        break;
      case 'towerPierce':
        next.pierceChance += delta;
        break;
      case 'maxHp':
        next.maxHp = Math.max(30, Math.round(next.maxHp * (1 + delta)));
        break;
      case 'damageReduction':
        next.damageReduction = Math.min(0.6, next.damageReduction + delta);
        break;
      case 'flee':
        next.flee = Math.min(0.5, next.flee + delta);
        break;
      case 'regen':
        next.regen += delta;
        break;
      case 'lifesteal':
        next.lifesteal += delta;
        break;
      case 'speedMult':
        next.speedMult *= 1 + delta;
        break;
      default:
        break;
    }
  }
  return next;
}

/** 記錄塔內擊殺並累計連擊與樓層分數（對齊 bundle Xz.onKill）。 */
export function registerEndlessKill(endless: MutableEndlessState, monsterId: number): number {
  const kind = endless.counted.get(monsterId);
  if (!kind || endless.state !== 'fight') return 0;
  endless.counted.delete(monsterId);
  endless.combo += 1;
  endless.comboLeftMs = endless.comboWindowMs;
  if (endless.combo > endless.bestCombo) endless.bestCombo = endless.combo;
  const gained = towerKillScore(kind, endless.spec.floor, endless.combo);
  endless.score += gained;
  endless.floorScore += gained;
  return gained;
}

/** 推進樓層並判定過層／進下一層／完成全部開放樓層（對齊 bundle Xz.clearWave）。 */
export function clearEndlessFloor(
  endless: MutableEndlessState,
): {
  readonly clearedFloor: number;
  readonly points: number;
  readonly completedAll: boolean;
  readonly nextFloor?: number;
  readonly themeChanged?: { readonly block: number; readonly themeId: string };
} {
  const current = endless.spec;
  const points = towerPointReward(current.floor);
  endless.pointsEarned += points;
  endless.clearedFloors += 1;
  endless.highestClearedFloor = Math.max(endless.highestClearedFloor, current.floor);
  endless.counted.clear();
  endless.bossIds = [];

  if (current.floor >= endless.maxFloor) {
    endless.state = 'done';
    endless.leftMs = 0;
    endless.announcementKey = 'battle.announcement.youClearedEveryOpenFloorPPoints';
    endless.announcementArgs = { p: points };
    return { clearedFloor: current.floor, points, completedAll: true };
  }

  const nextSpec = towerFloorSpec(current.floor + 1)!;
  const themeChanged =
    nextSpec.block !== current.block
      ? { block: nextSpec.block, themeId: nextSpec.themeId }
      : undefined;
  endless.spec = nextSpec;
  endless.pendingThemeBlock = themeChanged ? themeChanged.block : -1;
  endless.state = 'pick';
  endless.leftMs = TOWER_RULES.restSeconds * 1000;
  endless.floorScore = 0;
  endless.quota = nextSpec.minimumScore;
  endless.announcementKey = 'battle.announcement.floorNCleared';
  endless.announcementArgs = { n: current.floor };
  return {
    clearedFloor: current.floor,
    points,
    completedAll: false,
    nextFloor: nextSpec.floor,
    themeChanged,
  };
}

/** 選完過層卡片後進入 5 秒休息期準備開打下一層（對齊 bundle Xz.afterPick）。 */
export function resumeEndlessAfterPick(
  endless: MutableEndlessState,
): { readonly block: number; readonly themeId: string } | undefined {
  let themeEvent: { readonly block: number; readonly themeId: string } | undefined;
  if (endless.pendingThemeBlock >= 0) {
    themeEvent = { block: endless.spec.block, themeId: endless.spec.themeId };
    endless.pendingThemeBlock = -1;
  }
  endless.state = 'rest';
  endless.leftMs = TOWER_RULES.restSeconds * 1000;
  return themeEvent;
}

export function toPublicEndlessState(endless: MutableEndlessState): BattleEndlessState {
  return {
    floor: endless.spec.floor,
    maxFloor: endless.maxFloor,
    floorsNext: endless.floors?.next ?? null,
    block: endless.spec.block,
    themeId: endless.spec.themeId,
    state: endless.state,
    timeLeftMs: Math.max(0, Math.round(endless.leftMs)),
    floorDurationMs: endless.spec.seconds * 1000,
    score: endless.score,
    floorScore: endless.floorScore,
    quota: endless.quota,
    combo: endless.combo,
    bestCombo: endless.bestCombo,
    comboMult: towerComboMultiplier(endless.combo),
    comboLeftMs: Math.max(0, Math.round(endless.comboLeftMs)),
    pointsEarned: endless.pointsEarned,
    clearedFloors: endless.clearedFloors,
    highestClearedFloor: endless.highestClearedFloor,
    isMvpFloor: endless.spec.mvp,
    ...(endless.failedReason ? { failedReason: endless.failedReason } : {}),
    ...(endless.announcementKey ? { announcementKey: endless.announcementKey } : {}),
    ...(endless.announcementArgs ? { announcementArgs: endless.announcementArgs } : {}),
  };
}

export function toEndlessSummary(endless: MutableEndlessState): BattleEndlessSummary {
  const bestWave = endless.clearedFloors > 0 ? endless.startFloor + endless.clearedFloors - 1 : 0;
  return {
    startFloor: endless.startFloor,
    highestClearedFloor: endless.highestClearedFloor,
    floorsNext: endless.floors?.next ?? null,
    bestWave,
    clearedFloors: endless.clearedFloors,
    score: endless.score,
    pointsEarned: endless.pointsEarned,
    bestCombo: endless.bestCombo,
    bloodSavageUnlocked: endless.highestClearedFloor >= BLOOD_SAVAGE_FLOOR,
    ...(endless.failedReason ? { failedReason: endless.failedReason } : {}),
  };
}
