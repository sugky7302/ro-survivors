import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { getSkillAspectRemaining } from './rules/skill-upgrade-roll';
import type { RuntimeSkillSlot } from './skill-execution-host';
import type { SkillModDelta } from './skill-upgrade-values';

/** 門檻卡的稀有度（藍）。離散倍率卡限稀有以上。 */
const THRESHOLD_RARITY = 2;

/** 局內機制卡定義。效果鍵同時是升級紀錄的 `effect` 與翻譯鍵。 */
export interface MechanicCardDef {
  readonly effect: string;
  /** 技能的局內等級達到此值後才可能出現，並保證在下一次升級出現。 */
  readonly minLevel: number;
  readonly rarity: number;
  readonly aspect: keyof SkillModDelta;
}

/** 技能等級門檻卡：數量 Lv.5、範圍 Lv.5、目標 Lv.10。 */
export const THRESHOLD_CARDS: readonly MechanicCardDef[] = [
  { effect: 'battle.card.volley5', minLevel: 5, rarity: THRESHOLD_RARITY, aspect: 'count' },
  { effect: 'battle.card.wide5', minLevel: 5, rarity: THRESHOLD_RARITY, aspect: 'area' },
  { effect: 'battle.card.apex10', minLevel: 10, rarity: THRESHOLD_RARITY, aspect: 'targets' },
];

/** 每張門檻卡的固定加成。數量以該招的單位計。 */
function cardMods(def: MechanicCardDef, skillId: string): Partial<SkillModDelta> {
  const spec = ACTIVE_SKILL_SPECS[skillId];
  switch (def.aspect) {
    case 'count': return { count: Math.max(1, spec?.countStep ?? 1) };
    case 'area': return { area: 0.15 };
    case 'targets': return { targets: 1 };
    default: return {};
  }
}

/** 讀取一筆升級紀錄代表的機制卡加成；非機制卡回傳空物件。 */
export function mechanicCardMods(effect: string | undefined, skillId: string): Partial<SkillModDelta> {
  const def = THRESHOLD_CARDS.find(card => card.effect === effect);
  return def ? cardMods(def, skillId) : {};
}

/** 找出此技能已達門檻、尚未取得、且仍有空間的門檻卡。 */
export function eligibleThresholdCards(slot: RuntimeSkillSlot): readonly MechanicCardDef[] {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec || slot.isBasic) return [];
  return THRESHOLD_CARDS.filter(def => {
    if (slot.level < def.minLevel) return false;
    if (!spec.aspects.includes(def.aspect)) return false;
    if (slot.history.some(entry => entry.effect === def.effect)) return false;
    const amount = Object.values(cardMods(def, slot.id))[0] ?? 0;
    return amount > 0 && getSkillAspectRemaining(slot, spec, def.aspect as never) >= amount - 1e-9;
  });
}

/** 施放時觸發的機制卡。稀有度為紫以上，每招各一張。 */
export interface CastCardDef {
  readonly effect: string;
  readonly rarity: number;
}

/** 魔力回流、連鎖咒文、蓄勢待發。 */
export const CAST_CARDS: readonly CastCardDef[] = [
  { effect: 'battle.card.manaFlow', rarity: 3 },
  { effect: 'battle.card.chainSpell', rarity: 4 },
  { effect: 'battle.card.surge', rarity: 3 },
];

/** 魔力回流每次縮短其他招的冷卻。 */
export const MANA_FLOW_CUT_MS = 1000;
/** 連鎖咒文的觸發率。 */
export const CHAIN_SPELL_CHANCE = 0.2;
/** 蓄勢待發每幾次施放就重置冷卻。 */
export const SURGE_EVERY = 4;

/** 技能是否已取得某張機制卡。 */
export function hasMechanicCard(slot: Pick<RuntimeSkillSlot, 'history'>, effect: string): boolean {
  return slot.history.some(entry => entry.effect === effect);
}

/** 此技能還能取得的施放類機制卡。基本攻擊不出現。 */
export function eligibleCastCards(slot: RuntimeSkillSlot): readonly CastCardDef[] {
  if (slot.isBasic || !ACTIVE_SKILL_SPECS[slot.id]) return [];
  return CAST_CARDS.filter(card => !hasMechanicCard(slot, card.effect));
}

/** 技能施放完成時結算持有的機制卡。只作用於非基本攻擊。 */
export function applyCastCards(slots: readonly RuntimeSkillSlot[], castSkillId: string, rng: () => number): void {
  const caster = slots.find(slot => slot.id === castSkillId && !slot.isBasic);
  if (!caster) return;
  const others = slots.filter(slot => slot !== caster && !slot.isBasic);
  if (hasMechanicCard(caster, 'battle.card.manaFlow')) {
    for (const slot of others) slot.cooldownMs = Math.max(0, slot.cooldownMs - MANA_FLOW_CUT_MS);
  }
  if (hasMechanicCard(caster, 'battle.card.chainSpell') && others.length > 0 && rng() < CHAIN_SPELL_CHANCE) {
    others[Math.min(others.length - 1, Math.floor(rng() * others.length))]!.cooldownMs = 0;
  }
  if (hasMechanicCard(caster, 'battle.card.surge') && caster.casts > 0 && caster.casts % SURGE_EVERY === 0) {
    caster.cooldownMs = 0;
  }
}
