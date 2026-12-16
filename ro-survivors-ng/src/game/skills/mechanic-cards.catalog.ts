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
