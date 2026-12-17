import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { getSkillAspectRemaining } from './rules/skill-upgrade-roll';
import type { RuntimeSkillSlot } from './skill-execution-host';
import type { SkillModDelta } from './skill-upgrade-values';
import { EVOLUTION_PAIRS, type EvolutionPair } from './evolution-pairs.catalog';

/** 門檻卡的稀有度（藍）。離散倍率卡限稀有以上。 */
const THRESHOLD_RARITY = 2;

/** 局內機制卡定義。效果鍵同時是升級紀錄的 `effect` 與翻譯鍵。 */
export interface MechanicCardDef {
  readonly effect: string;
  /** 技能的局內等級達到此值後才可能出現，並保證在下一次升級出現。 */
  readonly minLevel: number;
  readonly rarity: number;
  readonly aspect: keyof SkillModDelta;
  /** 限定的技能。有值時略過技能面向與上限檢查，數量取 `amount`。 */
  readonly skills?: readonly string[];
  readonly amount?: number;
}

/** 技能等級門檻卡：數量 Lv.5、範圍 Lv.5、目標 Lv.10。 */
export const THRESHOLD_CARDS: readonly MechanicCardDef[] = [
  { effect: 'battle.card.volley5', minLevel: 5, rarity: THRESHOLD_RARITY, aspect: 'count' },
  { effect: 'battle.card.wide5', minLevel: 5, rarity: THRESHOLD_RARITY, aspect: 'area' },
  { effect: 'battle.card.apex10', minLevel: 10, rarity: THRESHOLD_RARITY, aspect: 'targets' },
  // 法系清怪：火箭術、冰箭術、雷擊術每級多一發，這張再加 2 個目標。
  { effect: 'battle.card.arrowRain', minLevel: 3, rarity: THRESHOLD_RARITY, aspect: 'targets', skills: ['firebolt', 'coldbolt', 'lightning'], amount: 2 },
];

/** 每張門檻卡的固定加成。數量以該招的單位計。 */
function cardMods(def: MechanicCardDef, skillId: string): Partial<SkillModDelta> {
  if (def.skills) return def.skills.includes(skillId) ? { [def.aspect]: def.amount ?? 1 } : {};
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
  if (effect === EVOLVE_EFFECT) {
    return ACTIVE_SKILL_SPECS[skillId]?.aspects.includes('area') ? { dmg: EVOLVE_DAMAGE, area: EVOLVE_AREA } : { dmg: EVOLVE_DAMAGE };
  }
  const def = THRESHOLD_CARDS.find(card => card.effect === effect);
  return def ? cardMods(def, skillId) : {};
}

/** 找出此技能已達門檻、尚未取得、且仍有空間的門檻卡。 */
export function eligibleThresholdCards(slot: RuntimeSkillSlot): readonly MechanicCardDef[] {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec || slot.isBasic) return [];
  return THRESHOLD_CARDS.filter(def => {
    if (slot.level < def.minLevel) return false;
    if (def.skills && !def.skills.includes(slot.id)) return false;
    if (!def.skills && !spec.aspects.includes(def.aspect)) return false;
    if (slot.history.some(entry => entry.effect === def.effect)) return false;
    if (def.skills) return true;
    const amount = Object.values(cardMods(def, slot.id))[0] ?? 0;
    return amount > 0 && getSkillAspectRemaining(slot, spec, def.aspect as never) >= amount - 1e-9;
  });
}

/** 施放時觸發的機制卡。三張都是橘卡，每招各一張。 */
export interface CastCardDef {
  readonly effect: string;
  readonly rarity: number;
}

/** 魔力回流、連鎖咒文、蓄勢待發。 */
export const CAST_CARDS: readonly CastCardDef[] = [
  { effect: 'battle.card.manaFlow', rarity: 4 },
  { effect: 'battle.card.chainSpell', rarity: 4 },
  { effect: 'battle.card.surge', rarity: 4 },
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
  for (const partner of evolvedPartners(caster)) {
    const linked = slots.find(slot => slot.id === partner && !slot.isBasic);
    if (linked) linked.cooldownMs *= EVOLVE_PARTNER_COOLDOWN;
  }
  if (hasMechanicCard(caster, 'battle.card.surge') && caster.casts > 0 && caster.casts % SURGE_EVERY === 0) {
    caster.cooldownMs = 0;
  }
}

/** 進化卡的升級紀錄效果鍵；`effectArgs.partner` 是融合的搭檔招。 */
export const EVOLVE_EFFECT = 'battle.evolve';
/** 進化的兩招各增加的傷害。 */
export const EVOLVE_DAMAGE = 0.4;
/** 範圍類招式進化時額外增加的範圍，補強清怪能力。 */
export const EVOLVE_AREA = 0.15;
/** 進化需要的技能等級。 */
export const EVOLVE_MIN_LEVEL = 8;
/** 每局進化次數上限。 */
export const EVOLVE_MAX_PER_RUN = 2;
/** 進化後施放一招時，搭檔剩餘冷卻保留的比例。 */
export const EVOLVE_PARTNER_COOLDOWN = 0.5;
/** 進化卡的稀有度（橘）。 */
export const EVOLVE_RARITY = 4;

/** 此技能已融合的搭檔招；沒有進化則回傳 undefined。 */
export function evolvedPartner(slot: Pick<RuntimeSkillSlot, 'history'>): string | undefined {
  const entry = slot.history.find(item => item.effect === EVOLVE_EFFECT);
  const partner = entry?.effectArgs?.['partner'];
  return typeof partner === 'string' ? partner : undefined;
}

/** 此技能已融合的全部搭檔招。詩人、跆拳的兩組配對共用一招，所以可能不只一個。 */
export function evolvedPartners(slot: Pick<RuntimeSkillSlot, 'history'>): readonly string[] {
  return slot.history.flatMap(item => {
    const partner = item.effect === EVOLVE_EFFECT ? item.effectArgs?.['partner'] : undefined;
    return typeof partner === 'string' ? [partner] : [];
  });
}

/** 目前可進化的配對：兩招都已學、等級足夠、這一組尚未進化，且本局次數未滿。共用招可再與另一個搭檔進化。 */
export function eligibleEvolution(slots: readonly RuntimeSkillSlot[]): { readonly pair: EvolutionPair; readonly slots: readonly [RuntimeSkillSlot, RuntimeSkillSlot] } | undefined {
  // 每次進化讓兩招各多一筆紀錄，所以紀錄總數的一半就是已進化的配對數。
  const evolved = slots.reduce((sum, slot) => sum + evolvedPartners(slot).length, 0);
  if (evolved >= EVOLVE_MAX_PER_RUN * 2) return undefined;
  for (const pair of EVOLUTION_PAIRS) {
    const [a, b] = pair.skills.map(id => slots.find(slot => slot.id === id && !slot.isBasic)) as [RuntimeSkillSlot?, RuntimeSkillSlot?];
    if (!a || !b) continue;
    if (a.level < EVOLVE_MIN_LEVEL || b.level < EVOLVE_MIN_LEVEL) continue;
    if (evolvedPartners(a).includes(b.id) || evolvedPartners(b).includes(a.id)) continue;
    return { pair, slots: [a, b] };
  }
  return undefined;
}

/** 進化配對的選卡權重倍率：已持有配對中一招時，配對招出現較多。 */
export const EVOLVE_PAIR_WEIGHT = 2.5;

/**
 * 仍可能進化的配對招：配對中至少一招已學、兩招都沒進化過、本局次數未滿、沒被放逐。
 * 回傳這些配對的所有招式（含尚未學的搭檔，供新技能卡加權）。
 */
export function evolutionTrackedSkills(slots: readonly RuntimeSkillSlot[], banished: ReadonlySet<string>): ReadonlySet<string> {
  const result = new Set<string>();
  const evolved = slots.filter(slot => evolvedPartner(slot) !== undefined).length;
  if (evolved >= EVOLVE_MAX_PER_RUN * 2) return result;
  for (const pair of EVOLUTION_PAIRS) {
    if (pair.skills.some(id => banished.has(id))) continue;
    const owned = pair.skills.map(id => slots.find(slot => slot.id === id && !slot.isBasic));
    if (!owned.some(Boolean) || owned.some(slot => slot && evolvedPartner(slot) !== undefined)) continue;
    for (const id of pair.skills) result.add(id);
  }
  return result;
}
