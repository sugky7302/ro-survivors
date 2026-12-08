/**
 * E3 擴充異常狀態純規則（零 DOM / Angular / 戰鬥循環相依）。
 * 提供：目錄查詢、免疫判定、依素質換算抗性與持續時間、施加判定、每 tick 效果結算、受擊驚醒與狀態修正彙總。
 */

import {
  EXPANDED_STATUS_CATALOG,
  STATUS_RESISTANCE_CAP_STAT,
} from './data/expanded-statuses.data';
import {
  MONSTER_STATUS_ATTACKS,
  MONSTER_STATUS_ATTACK_LIST,
} from './data/monster-status-attacks.data';
import {
  EXPANDED_STATUS_IDS,
  StatusEffectCategory,
  type ActiveStatusInstance,
  type AggregatedStatusModifiers,
  type ExpandedStatusDefinition,
  type ExpandedStatusId,
  type MonsterStatusAttack,
  type StatusApplicationParams,
  type StatusApplicationResult,
  type StatusDirection,
  type StatusImmunityProfile,
  type StatusImmunityResult,
  type StatusStatWeights,
  type StatusTargetStats,
  type StatusTickResult,
} from './status-effect';

const EPSILON = 1e-9;

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function nonNegative(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return 0;
  return value;
}

function scoreResistance(weights: StatusStatWeights, stats: StatusTargetStats): number {
  let score = 0;
  if (weights.vit) score += nonNegative(stats.vit) * weights.vit;
  if (weights.int) score += nonNegative(stats.int) * weights.int;
  if (weights.agi) score += nonNegative(stats.agi) * weights.agi;
  if (weights.luk) score += nonNegative(stats.luk) * weights.luk;
  if (weights.mdefOrInt) {
    // 本遊戲未獨立提供 MDEF 時以 INT 1:1 代理；若呼叫端提供 mdef 則優先採用。
    const effectiveMdef = stats.mdef !== undefined ? nonNegative(stats.mdef) : nonNegative(stats.int);
    score += effectiveMdef * weights.mdefOrInt;
  }
  return clamp01(score / STATUS_RESISTANCE_CAP_STAT);
}

/** 依 ID 取得擴充異常狀態定義。 */
export function getExpandedStatus(id: ExpandedStatusId): ExpandedStatusDefinition {
  return EXPANDED_STATUS_CATALOG[id];
}

/** 列出全部（或指定作用方向的）擴充異常狀態定義。 */
export function listExpandedStatuses(
  direction?: StatusDirection,
): readonly ExpandedStatusDefinition[] {
  const all = EXPANDED_STATUS_IDS.map((id) => EXPANDED_STATUS_CATALOG[id]);
  if (!direction) return all;
  return all.filter((def) => def.expandedDirections.includes(direction));
}

/** 檢查該狀態在指定方向是否屬於 E3 擴充範圍（避免覆蓋原作已有的對怪狀態）。 */
export function isExpandedStatusDirection(
  statusId: ExpandedStatusId,
  direction: StatusDirection,
): boolean {
  return EXPANDED_STATUS_CATALOG[statusId].expandedDirections.includes(direction);
}

/** 判斷該狀態是否屬於硬控（暈眩／冰凍／石化／睡眠），結束後須進入短暫免疫期。 */
export function isHardCcStatus(statusId: ExpandedStatusId): boolean {
  return EXPANDED_STATUS_CATALOG[statusId].category === StatusEffectCategory.HardCc;
}

/** 查詢一般怪物攻擊附帶的擴充異常狀態（頭目不列入；未列入的怪物回傳 undefined）。 */
export function getMonsterStatusAttack(monsterId: string): MonsterStatusAttack | undefined {
  return Object.hasOwn(MONSTER_STATUS_ATTACKS, monsterId)
    ? MONSTER_STATUS_ATTACKS[monsterId]
    : undefined;
}

/** 列出全部一般怪物附帶異常狀態對應表。 */
export function listMonsterStatusAttacks(): readonly MonsterStatusAttack[] {
  return MONSTER_STATUS_ATTACK_LIST;
}

/**
 * 怪物沒有六維素質時，依等級推導等效抗性素質。
 * 採 `floor(level * 0.4)` 使 Lv100 一般怪具約 40% 抗性，兼顧等級壓制與可用性。
 */
export function deriveMonsterStatusStats(level: number): StatusTargetStats {
  const base = Math.max(0, Math.floor(nonNegative(level) * 0.4));
  return {
    vit: base,
    int: base,
    agi: base,
    luk: base,
  };
}

/** 判斷目標是否對指定異常狀態免疫（含全免疫、指定狀態免疫、Boss/MVP 協議、屬性免疫、種族免疫）。 */
export function checkStatusImmunity(
  statusId: ExpandedStatusId,
  profile?: StatusImmunityProfile,
): StatusImmunityResult {
  if (!profile) return { immune: false };
  if (profile.statusImmune) return { immune: true, reason: 'status_immune' };
  if (profile.immuneStatuses?.includes(statusId)) {
    return { immune: true, reason: 'explicit' };
  }

  const def = EXPANDED_STATUS_CATALOG[statusId];
  if (profile.tier && def.immuneTiers.includes(profile.tier)) {
    return { immune: true, reason: 'boss_tier' };
  }
  if (profile.element && def.immuneElements.includes(profile.element)) {
    return { immune: true, reason: 'element' };
  }
  if (profile.race && def.immuneRaces.includes(profile.race)) {
    return { immune: true, reason: 'race' };
  }
  return { immune: false };
}

/** 布林捷徑：目標是否免疫此異常狀態。 */
export function isImmuneToStatus(
  statusId: ExpandedStatusId,
  profile?: StatusImmunityProfile,
): boolean {
  return checkStatusImmunity(statusId, profile).immune;
}

/** 依目標素質計算觸發抗性比例（0 = 無抗性，1 = 完全免疫）。 */
export function computeStatusChanceResistance(
  statusId: ExpandedStatusId,
  stats: StatusTargetStats,
): number {
  return scoreResistance(EXPANDED_STATUS_CATALOG[statusId].chanceResistanceWeights, stats);
}

/** 依目標素質計算持續時間縮減比例（0 = 原長，1 = 縮減為 0 秒）。 */
export function computeStatusDurationResistance(
  statusId: ExpandedStatusId,
  stats: StatusTargetStats,
): number {
  return scoreResistance(EXPANDED_STATUS_CATALOG[statusId].durationResistanceWeights, stats);
}

/**
 * 計算實際生效持續秒數（免疫或抗性達 100% 時回傳 0）。
 * 結果四捨五入至毫秒精度（小數點後 3 位），確保確定性。
 */
export function computeStatusDurationSec(
  statusId: ExpandedStatusId,
  stats: StatusTargetStats,
  baseDurationSec?: number,
  profile?: StatusImmunityProfile,
): number {
  if (isImmuneToStatus(statusId, profile)) return 0;
  const def = EXPANDED_STATUS_CATALOG[statusId];
  const base = baseDurationSec !== undefined ? nonNegative(baseDurationSec) : def.baseDurationSec;
  if (base <= 0) return 0;

  const durationResist = computeStatusDurationResistance(statusId, stats);
  const raw = base * (1 - durationResist);
  if (raw <= EPSILON) return 0;
  return Math.round(raw * 1000) / 1000;
}

/**
 * 評估一次異常狀態施加請求（純函式）。
 * - `expandedContent` 關閉時一律拒絕（不影響原作規則與黃金值）。
 * - 方向非 E3 擴充範圍時一律拒絕（避免覆蓋原作既有的對怪狀態）。
 * - 未疊加狀態重複施加時取較長剩餘時間，並保留既有 DoT 計時累計值。
 */
export function evaluateStatusApplication(
  params: StatusApplicationParams,
): StatusApplicationResult {
  const { statusId, direction, expandedContent, targetStats, targetProfile } = params;
  const existing = params.existing ?? null;

  if (!expandedContent) {
    return {
      applied: false,
      reason: 'disabled',
      chanceResistance: 0,
      durationResistance: 0,
      effectiveChance: 0,
      durationSec: 0,
      nextState: existing,
    };
  }

  if (!isExpandedStatusDirection(statusId, direction)) {
    return {
      applied: false,
      reason: 'direction_not_expanded',
      chanceResistance: 0,
      durationResistance: 0,
      effectiveChance: 0,
      durationSec: 0,
      nextState: existing,
    };
  }

  const immunity = checkStatusImmunity(statusId, targetProfile);
  if (immunity.immune) {
    return {
      applied: false,
      reason: 'immune',
      immunityReason: immunity.reason,
      chanceResistance: 1,
      durationResistance: 1,
      effectiveChance: 0,
      durationSec: 0,
      nextState: existing,
    };
  }

  const chanceResistance = computeStatusChanceResistance(statusId, targetStats);
  const durationResistance = computeStatusDurationResistance(statusId, targetStats);
  const effectiveChance = clamp01(params.baseChance) * (1 - chanceResistance);
  const durationSec = computeStatusDurationSec(
    statusId,
    targetStats,
    params.baseDurationSec,
    targetProfile,
  );

  if (durationSec <= 0) {
    return {
      applied: false,
      reason: 'zero_duration',
      chanceResistance,
      durationResistance,
      effectiveChance,
      durationSec: 0,
      nextState: existing,
    };
  }

  const roll = (params.rng ?? Math.random)();
  if (effectiveChance <= 0 || roll >= effectiveChance) {
    return {
      applied: false,
      reason: 'resisted',
      chanceResistance,
      durationResistance,
      effectiveChance,
      durationSec,
      nextState: existing,
    };
  }

  const def = EXPANDED_STATUS_CATALOG[statusId];
  const isRefresh = existing !== null && existing.id === statusId && existing.remainingSec > 0;
  const nextStacks = isRefresh
    ? def.stackable
      ? Math.min(def.maxStacks, existing.stacks + 1)
      : 1
    : 1;
  const nextRemainingSec = isRefresh
    ? Math.max(existing.remainingSec, durationSec)
    : durationSec;
  const nextTickAccSec = isRefresh ? existing.tickAccSec : 0;

  return {
    applied: true,
    chanceResistance,
    durationResistance,
    effectiveChance,
    durationSec,
    nextState: {
      id: statusId,
      remainingSec: nextRemainingSec,
      tickAccSec: nextTickAccSec,
      stacks: nextStacks,
    },
  };
}

/**
 * 推進單一進行中異常狀態一個時間步長 `dtSec`，並計算本步產生的 DoT 傷害。
 * - 中毒與石化遵守 RO 25% HP 下限（不致死）；出血不受下限保護（可致死）。
 * - 單步超過剩餘時間時，DoT 僅計算至狀態到期前為止。
 */
export function tickActiveStatus(
  active: ActiveStatusInstance,
  dtSec: number,
  targetHp: number,
  targetMaxHp: number,
): StatusTickResult {
  const safeHp = Math.max(0, targetHp);
  const safeMaxHp = Math.max(0, targetMaxHp);
  const dt = nonNegative(dtSec);

  if (active.remainingSec <= EPSILON) {
    return {
      nextState: null,
      expired: true,
      tickCount: 0,
      damage: 0,
      nextHp: safeHp,
      lethal: false,
    };
  }

  const effectiveDt = Math.min(dt, active.remainingSec);
  const nextRemaining = Math.max(0, Math.round((active.remainingSec - dt) * 1000) / 1000);
  const expired = nextRemaining <= EPSILON;
  const def = EXPANDED_STATUS_CATALOG[active.id];

  let nextTickAcc = active.tickAccSec;
  let tickCount = 0;
  let totalDamage = 0;
  let currentHp = safeHp;

  if (def.dot && effectiveDt > 0 && safeMaxHp > 0 && currentHp > 0) {
    nextTickAcc += effectiveDt;
    const interval = def.dot.intervalSec;
    const floorHp = def.dot.lethal ? 0 : Math.ceil(safeMaxHp * def.dot.minHpFloorRatio);
    const rawTickDmg = Math.max(
      def.dot.minDamage,
      Math.round(safeMaxHp * def.dot.maxHpRatioPerTick * active.stacks),
    );

    while (nextTickAcc + EPSILON >= interval) {
      nextTickAcc = Math.max(0, nextTickAcc - interval);
      tickCount += 1;

      if (currentHp <= floorHp) continue;
      const appliedDmg = Math.min(rawTickDmg, currentHp - floorHp);
      if (appliedDmg > 0) {
        totalDamage += appliedDmg;
        currentHp -= appliedDmg;
      }
    }
  }

  return {
    nextState: expired
      ? null
      : {
          id: active.id,
          remainingSec: nextRemaining,
          tickAccSec: Math.round(nextTickAcc * 1000) / 1000,
          stacks: active.stacks,
        },
    expired,
    tickCount,
    damage: totalDamage,
    nextHp: currentHp,
    lethal: safeHp > 0 && currentHp === 0,
  };
}

/**
 * 目標受到直接傷害時，移除所有具備 `wakeOnDamage` 的異常狀態（睡眠、冰凍、石化）。
 */
export function applyDamageToActiveStatuses(
  statuses: readonly ActiveStatusInstance[],
  damage: number,
): {
  readonly remaining: readonly ActiveStatusInstance[];
  readonly broken: readonly ExpandedStatusId[];
} {
  if (!Number.isFinite(damage) || damage <= 0) {
    return { remaining: statuses, broken: [] };
  }
  const remaining: ActiveStatusInstance[] = [];
  const broken: ExpandedStatusId[] = [];
  for (const status of statuses) {
    if (status.remainingSec > EPSILON && EXPANDED_STATUS_CATALOG[status.id].modifiers.wakeOnDamage) {
      broken.push(status.id);
    } else {
      remaining.push(status);
    }
  }
  return { remaining, broken };
}

/**
 * 彙總所有進行中異常狀態對目標的能力與行為修正。
 * 可傳入狀態 ID 陣列或 `ActiveStatusInstance` 陣列（剩餘時間 <= 0 者自動忽略）。
 */
export function computeStatusStatModifiers(
  activeStatuses: readonly (ExpandedStatusId | ActiveStatusInstance)[],
): AggregatedStatusModifiers {
  let incapacitated = false;
  let cannotCastSkills = false;
  let wakeOnDamage = false;
  let blockNaturalRegen = false;
  let fleeMult = 1;
  let hitMult = 1;
  let atkMult = 1;
  let defMult = 1;
  let moveSpeedMult = 1;
  let lukOverride: number | null = null;
  let incomingCritBonus = 0;
  let visionScale = 1;
  let elementOverride: 'water' | 'earth' | null = null;

  const seen = new Set<ExpandedStatusId>();

  for (const entry of activeStatuses) {
    const id = typeof entry === 'string' ? entry : entry.remainingSec > EPSILON ? entry.id : null;
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const mod = EXPANDED_STATUS_CATALOG[id].modifiers;
    if (mod.incapacitated) incapacitated = true;
    if (mod.cannotCastSkills) cannotCastSkills = true;
    if (mod.wakeOnDamage) wakeOnDamage = true;
    if (mod.blockNaturalRegen) blockNaturalRegen = true;
    if (mod.fleeMult !== undefined) fleeMult *= mod.fleeMult;
    if (mod.hitMult !== undefined) hitMult *= mod.hitMult;
    if (mod.atkMult !== undefined) atkMult *= mod.atkMult;
    if (mod.defMult !== undefined) defMult *= mod.defMult;
    if (mod.moveSpeedMult !== undefined) moveSpeedMult *= mod.moveSpeedMult;
    if (mod.lukOverride !== undefined) {
      lukOverride = lukOverride === null ? mod.lukOverride : Math.min(lukOverride, mod.lukOverride);
    }
    if (mod.incomingCritBonus !== undefined) incomingCritBonus += mod.incomingCritBonus;
    if (mod.visionScale !== undefined) visionScale = Math.min(visionScale, mod.visionScale);
    if (mod.elementOverride !== undefined) elementOverride = mod.elementOverride;
  }

  return {
    incapacitated,
    cannotCastSkills,
    wakeOnDamage,
    blockNaturalRegen,
    fleeMult,
    hitMult,
    atkMult,
    defMult,
    moveSpeedMult,
    lukOverride,
    incomingCritBonus,
    visionScale,
    elementOverride,
  };
}
