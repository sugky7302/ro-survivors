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
  canCardFitGearSlot,
  getCardArtworkId,
  getCardById,
  listCardsByFilter,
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
  CardTargetElement,
  CardTargetModifier,
  CardTargetProfile,
  CardTargetRace,
  CardTargetSize,
  ExpandedCardDefinition,
} from './model/card-modifiers';

export {
  collectExpandedCardModifiers,
  computeCardAttackMultiplier,
  computeCardDefenseMultiplier,
  computeCardDefenseReduction,
} from './model/card-modifiers';
