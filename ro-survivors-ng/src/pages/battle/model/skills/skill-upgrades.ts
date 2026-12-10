import {
  CARD_MELEE_BASIC_TARGET_CAP,
  CARD_PROJECTILE_CAP,
  CARD_PULSE_CAP,
  CARD_TARGET_CAP,
  ACTIVE_SKILL_SPECS,
  getSkillCountUnit,
  isMeleeBasicSkill,
  PROJECTILE_CAP_SKILLS,
  skillLevelValue,
  ZERO_COUNT_SKILLS,
  SkillCountUnit,
  type ActiveSkillSpec,
} from '@entities/skill';
import { DMG_UPGRADE_BY_RARITY, RARITY_UPGRADE_MULTS, UPGRADE_ASPECT_SPECS, integerAspectGain } from '../battle-constants';
import type { BattleSkillModDelta, BattleSkillUpgradeEntry } from '../battle-state';
import { addSkillMod } from '../player/player-init';
import { type RuntimeSkillSlot } from './skill-execution-host';

/** `zw`：無特例 `countCards` 時封頂為 0 的單位（`soul_linker` `@2497936`）。 */
const ZERO_COUNT_UNITS: ReadonlySet<SkillCountUnit> = new Set(['celda', 'orbe']);

/** `VU`：套用 `Math.min(CARD_PULSE_CAP, pulseRoom())` 的脈衝／齊射單位（`soul_linker` `@2497980`）。 */
const PULSE_CAP_UNITS: ReadonlySet<SkillCountUnit> = new Set(['pulso', 'andanada']);

/** 明確覆寫 `countCardCap()` 的技能（`soul_linker` `countCards`）。 */
const EXPLICIT_COUNT_CARD_CAPS: Readonly<Record<string, number>> = {
  shield_bash: 2,
  fire_wall: 4,
  frost_diver: 2,
  sight: 4,
  arcane_shot: 3,
  ruwach: 4,
  throw_stone: 3,
};

/** 明確覆寫 `targetCardCap()` 的技能（`soul_linker` `targetCards`）。 */
const EXPLICIT_TARGET_CARD_CAPS: Readonly<Record<string, number>> = {
  shield_bash: 3,
  throw_stone: 1,
};

/** 明確覆寫 `pulseRoom()` 的最大脈衝上限（`soul_linker` `maxTicks`：`sword_dance` `ticks: 3, maxTicks: 4`）。 */
const EXPLICIT_MAX_PULSES: Readonly<Record<string, { readonly baseTicks: number; readonly maxTicks: number }>> = {
  sword_dance: { baseTicks: 3, maxTicks: 4 },
};

/**
 * 計算技能剩餘可取得之 `count` 升級卡數（對齊 `soul_linker-JI7_ZzFw.js` `countLeft()` `@2502110`）。
 * 回傳值單位為「張數」（乘上 `spec.countStep` 即為可增加之 count 量）；無上限時回傳 `Infinity`。
 */
export function getSkillCountCardsRemaining(slot: Pick<RuntimeSkillSlot, 'id' | 'mods'>): number {
  if (ZERO_COUNT_SKILLS.has(slot.id)) return 0;
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  const step = Math.max(1, spec?.countStep ?? 1);
  const usedCards = slot.mods.count / step;

  // 明確 countCardCap 覆寫（含近戰普攻 On(this) -> CARD_MELEE_BASIC_TARGET_CAP = 3）
  const explicitCap =
    EXPLICIT_COUNT_CARD_CAPS[slot.id] ??
    (isMeleeBasicSkill(slot.id) ? CARD_MELEE_BASIC_TARGET_CAP : null);
  if (explicitCap !== null) {
    return Math.max(0, explicitCap - usedCards);
  }

  const unit = getSkillCountUnit(slot.id);
  if (ZERO_COUNT_UNITS.has(unit)) return 0;
  if (unit === SkillCountUnit.Target) {
    return Math.max(0, CARD_TARGET_CAP - usedCards);
  }
  if (PULSE_CAP_UNITS.has(unit)) {
    return Math.max(0, Math.min(CARD_PULSE_CAP, skillPulseRoom(slot.id)) - usedCards);
  }
  if (PROJECTILE_CAP_SKILLS.has(slot.id)) {
    return Math.max(0, CARD_PROJECTILE_CAP - usedCards);
  }
  return Number.POSITIVE_INFINITY;
}

function skillPulseRoom(skillId: string): number {
  const room = skillLevelValue(skillId, 'pulseRoom', 1);
  if (room !== undefined) return room;
  const pulseSpec = EXPLICIT_MAX_PULSES[skillId];
  if (!pulseSpec) return Number.POSITIVE_INFINITY;
  const ticks = skillLevelValue(skillId, 'ticks', 1) ?? pulseSpec.baseTicks;
  return Math.max(0, pulseSpec.maxTicks - ticks);
}

/** 計算技能單一升級維度之剩餘可升量（對齊 `countLeft()` 與 `targetCardCap()`）。 */
export function getSkillAspectRemaining(
  slot: Pick<RuntimeSkillSlot, 'id' | 'mods'>,
  spec: ActiveSkillSpec,
  aspect: keyof BattleSkillModDelta,
): number {
  if (aspect === 'count') {
    const cardsLeft = getSkillCountCardsRemaining(slot);
    if (!Number.isFinite(cardsLeft)) return Number.POSITIVE_INFINITY;
    return Math.max(0, cardsLeft * Math.max(1, spec.countStep || 1));
  }
  if (aspect === 'targets' && EXPLICIT_TARGET_CARD_CAPS[slot.id] !== undefined) {
    return Math.max(0, EXPLICIT_TARGET_CARD_CAPS[slot.id]! - slot.mods.targets);
  }
  const rule = UPGRADE_ASPECT_SPECS[aspect];
  return Math.max(0, rule.max - slot.mods[aspect]);
}

/** 為已習得主動技能隨機骰出一筆合法升級（對齊 soul_linker `DU` 與 `countLeft()`） */
export function rollSkillUpgrade(
  slot: RuntimeSkillSlot,
  rarity: number,
  rng: () => number,
): BattleSkillUpgradeEntry | null {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec) return null;

  const candidateAspects: Array<keyof BattleSkillModDelta> = (
    spec.aspects.length > 0 ? spec.aspects : ['dmg', 'cd']
  ).filter((a): a is keyof BattleSkillModDelta => a in UPGRADE_ASPECT_SPECS);

  const scaleFor = (aspect: keyof BattleSkillModDelta) => (
    UPGRADE_ASPECT_SPECS[aspect].int || aspect === 'effect' ? 1 : 100
  );
  const available = candidateAspects.filter(
    (aspect) => getSkillAspectRemaining(slot, spec, aspect) * scaleFor(aspect) >= 1 - 1e-9,
  );

  if (available.length === 0) return null;
  const chosen = available[Math.floor(rng() * available.length)] ?? 'dmg';
  const rule = UPGRADE_ASPECT_SPECS[chosen];
  const clampedRarity = Math.max(0, Math.min(RARITY_UPGRADE_MULTS.length - 1, rarity));
  const rarityMult = RARITY_UPGRADE_MULTS[clampedRarity] ?? 1;

  const rawAmount = rule.int
    ? integerAspectGain(clampedRarity) * (chosen === 'count' ? Math.max(1, spec.countStep || 1) : 1)
    : chosen === 'pierce'
      ? rule.base * (clampedRarity + 1)
      : chosen === 'dmg'
        ? (DMG_UPGRADE_BY_RARITY[clampedRarity] ?? rule.base * rarityMult)
        : rule.base * rarityMult;

  const remaining = getSkillAspectRemaining(slot, spec, chosen);
  const scale = scaleFor(chosen);
  const points = Math.round(rawAmount * scale + 1e-9);
  const room = Math.floor(remaining * scale + 1e-9);
  const amount = Math.min(points, room) / scale;
  if (amount <= 0) return null;

  return {
    aspect: chosen,
    rarity: clampedRarity,
    amount,
  };
}

/** 套用一筆升級到技能槽位 */
export function applySkillUpgrade(slot: RuntimeSkillSlot, entry: BattleSkillUpgradeEntry): void {
  slot.mods = addSkillMod(slot.mods, { [entry.aspect]: entry.amount });
  slot.history.push(entry);
  slot.level += 1;
}
