import type { ExpandedCardDefinition } from './card-modifiers.rules';
import type { CardDefinition } from './card.types';

/** 依卡片面板順序列出靜態效果及擴充效果。 */
export function collectCardBonusTexts(card: CardDefinition | ExpandedCardDefinition): readonly string[] {
  const texts = card.bonuses.map((b) => b.text);
  if ('attackModifiers' in card && card.attackModifiers) {
    for (const mod of card.attackModifiers) {
      if (mod.text) texts.push(mod.text);
    }
  }
  if ('defenseModifiers' in card && card.defenseModifiers) {
    for (const mod of card.defenseModifiers) {
      if (mod.text) texts.push(mod.text);
    }
  }
  if ('statusInflicts' in card && card.statusInflicts) {
    for (const mod of card.statusInflicts) {
      if (mod.text) texts.push(mod.text);
    }
  }
  if ('statusOnHitTaken' in card && card.statusOnHitTaken) {
    for (const mod of card.statusOnHitTaken) {
      if (mod.text) texts.push(mod.text);
    }
  }
  return texts;
}

/** 取得一般卡片或擴充卡片的名稱 key。 */
export function cardNameKey(cardId: number): string {
  return `card.${cardId}.name`;
}
