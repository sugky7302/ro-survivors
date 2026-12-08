export {
  type CardBonusDefinition,
  CardCompoundSlot,
  type CardDefinition,
  type CardFilterOption,
  type CardFilterSlot,
  CardJobScaling,
  type CardSocketMutationResult,
  type CardStatEffect,
  type CardStockMap,
  type CardStripResult,
  type CardTransferResult,
} from './model/types';

export { CARD_CATALOG, CARD_FILTER_SLOTS } from './model/card-catalog';
export {
  EXPANDED_CARD_CATALOG,
  EXPANDED_CARD_DROPS,
  ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS,
} from './model/expanded-card-catalog';
export type { ExpandedCardDrop } from './model/expanded-cards.schema';

export {
  canCardFitGearSlot,
  getCardArtworkId,
  getCardArtworkPath,
  getCardById,
  getExpandedCardById,
  getExpandedMonsterCardDrop,
  getOriginalCardExpandedStatusInflicts,
  isExpandedCard,
  listCardsByFilter,
  listExpandedCards,
  listExpandedGenericDropCards,
  normalizeCardSlot,
  scoreCard,
  scoreCardSlots,
  socketCard,
  stripAllCards,
  transferCards,
  unsocketCard,
} from './model/card.rules';

export {
  type CardAttackModifier,
  type CardDefenseModifier,
  CardStatusInflictId,
  type CardStatusInflictModifier,
  type CardStatusOnHitTakenModifier,
  CardTargetElement,
  type CardTargetModifier,
  type CardTargetProfile,
  CardTargetRace,
  CardTargetSize,
  type ExpandedCardDefinition,
} from './model/card-modifiers';

export {
  collectExpandedCardModifiers,
  collectExpandedCardStatusInflictors,
  collectExpandedCardStatusOnHitTaken,
  computeCardAttackMultiplier,
  computeCardDefenseMultiplier,
  computeCardDefenseReduction,
} from './model/card-modifiers';

export { cardNameKey, collectCardBonusTexts } from './model/card-text';
