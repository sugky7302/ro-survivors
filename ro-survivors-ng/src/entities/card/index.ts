export type {
  CardBonusDefinition,
  CardCompoundSlot,
  CardDefinition,
  CardFilterOption,
  CardFilterSlot,
  CardJobScaling,
  CardSocketMutationResult,
  CardStatEffect,
  CardStockMap,
  CardStripResult,
  CardTransferResult,
} from './model/types';

export { CARD_CATALOG, CARD_FILTER_SLOTS } from './model/data/cards.data';
export {
  EXPANDED_CARD_CATALOG,
  EXPANDED_CARD_DROPS,
  ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS,
} from './model/data/expanded-cards.data';
export type { ExpandedCardDrop } from './model/data/expanded-cards.data';

export {
  canCardFitGearSlot,
  getCardArtworkId,
  getCardArtworkPath,
  getCardById,
  getExpandedCardById,
  getOriginalCardExpandedStatusInflicts,
  isExpandedCard,
  listCardsByFilter,
  listExpandedCards,
  normalizeCardSlot,
  scoreCard,
  scoreCardSlots,
  socketCard,
  stripAllCards,
  transferCards,
  unsocketCard,
} from './model/card.rules';

export type {
  CardAttackModifier,
  CardDefenseModifier,
  CardStatusInflictId,
  CardStatusInflictModifier,
  CardTargetElement,
  CardTargetModifier,
  CardTargetProfile,
  CardTargetRace,
  CardTargetSize,
  ExpandedCardDefinition,
} from './model/card-modifiers';

export {
  collectExpandedCardModifiers,
  collectExpandedCardStatusInflictors,
  computeCardAttackMultiplier,
  computeCardDefenseMultiplier,
  computeCardDefenseReduction,
} from './model/card-modifiers';
