import type { ExpeditionPlan } from '../equipment/loadouts/expedition';
import type { WeaponType } from '../items/item-identifiers';
import {
  eligibleCastCards, eligibleEvolution, eligibleThresholdCards, EVOLVE_EFFECT, EVOLVE_RARITY,
} from '../skills/mechanic-cards.catalog';
import { DMG_UPGRADE_BY_RARITY } from '../combat/battle-constants';
import { rollSkillUpgrade } from '../skills/rules/skill-upgrade-roll';
import type { RuntimeSkillSlot } from '../skills/skill-execution-host';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import type { SkillUpgradeEntry } from '../skills/skill-upgrade-values';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { talentBranchFits, talentCards } from './talent-cards';
import type { BattlePickerChoice } from './picker-state';

/** 每幾級抽一次天賦卡。 */
export const TALENT_CARD_EVERY = 3;
/** 每幾級抽一次門檻卡（無門檻卡時改抽進化卡）。 */
export const THRESHOLD_CARD_EVERY = 10;

/** 步驟 2 的結果：這一級要抽哪一類卡。 */
export const SKILL_CARD_KINDS = ['upgrade', 'talent', 'threshold'] as const;
export type SkillCardKind = (typeof SKILL_CARD_KINDS)[number];

/** 步驟 2：依技能下一級決定卡種。10 的倍數優先於 3 的倍數。 */
export function skillCardKind(nextLevel: number): SkillCardKind {
  if (nextLevel > 0 && nextLevel % THRESHOLD_CARD_EVERY === 0) return 'threshold';
  if (nextLevel > 0 && nextLevel % TALENT_CARD_EVERY === 0) return 'talent';
  return 'upgrade';
}

/** 天賦節點作用的技能；沒有指定技能的通用節點回傳 undefined（任何技能的天賦輪都能抽到）。 */
function talentTarget(talentId: string): string | undefined {
  const node = TALENT_CATALOG[talentId];
  return node?.mod?.skill ?? node?.learn ?? node?.start?.skill;
}

/**
 * 步驟 4.1（天賦）：從角色符文池（本局已解鎖的天賦）抽出作用於這一招的天賦卡。
 * 沒有可用天賦時回傳 undefined，呼叫端改抽強化卡。
 */
export function rollTalentCard(
  slot: RuntimeSkillSlot, plan: ExpeditionPlan, skills: readonly RuntimeSkillSlot[],
  weapon: WeaponType | undefined, shield: boolean, rng: () => number,
): BattlePickerChoice | undefined {
  const element = ACTIVE_SKILL_SPECS[slot.id]?.element;
  const pool = talentCards(plan, skills, weapon, shield).filter(card => {
    const target = talentTarget(card.targetId);
    // 沒有指定技能的通用節點（如縱火狂、殘留冰霜）只出現在同分支技能的天賦輪。
    if (target === undefined) return talentBranchFits(card.targetId, slot.id);
    return target === slot.id || (element !== undefined && target === 'elem:' + element);
  });
  return pool.length ? pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))] : undefined;
}

/** 步驟 4.1（門檻）：這一招已達門檻的門檻卡，其次施放類機制卡，再其次進化卡。 */
export function rollThresholdEntry(
  slot: RuntimeSkillSlot, skills: readonly RuntimeSkillSlot[], banned: ReadonlySet<string>, rng: () => number,
): SkillUpgradeEntry | undefined {
  const threshold = eligibleThresholdCards(slot)[0];
  if (threshold) return { rarity: threshold.rarity, aspect: 'effect', amount: 0, effect: threshold.effect };
  const found = eligibleEvolution(skills);
  if (found && found.slots.includes(slot) && !banned.has(found.slots[1].id)) {
    const partner = found.slots[0] === slot ? found.slots[1] : found.slots[0];
    return { rarity: EVOLVE_RARITY, aspect: 'effect', amount: 0, effect: EVOLVE_EFFECT, effectArgs: { partner: partner.id } };
  }
  const cast = slot.isBasic || banned.has(slot.id + ':effect') ? [] : eligibleCastCards(slot);
  if (cast.length) {
    const card = cast[Math.min(cast.length - 1, Math.floor(rng() * cast.length))]!;
    return { rarity: card.rarity, aspect: 'effect', amount: 0, effect: card.effect };
  }
  return undefined;
}

/**
 * 步驟 4.1（強化）：依稀有度，從該技能的標籤（`spec.aspects`）抽通用詞綴：
 * 傷害、冷卻、範圍、目標、數量、穿透等。目標與數量依稀有度給 +1／+2／+3。
 */
export function rollGenericUpgrade(
  slot: RuntimeSkillSlot, rarity: number, rng: () => number, banned: ReadonlySet<string>,
): SkillUpgradeEntry {
  const upgrade = rollSkillUpgrade(slot, rarity, rng, aspect => aspect !== 'effect' && !banned.has(slot.id + ':' + aspect));
  // 所有面向都已到上限時，給傷害詞綴（傷害無上限）。
  return upgrade ?? { rarity, aspect: 'dmg', amount: DMG_UPGRADE_BY_RARITY[rarity] ?? 0 };
}
