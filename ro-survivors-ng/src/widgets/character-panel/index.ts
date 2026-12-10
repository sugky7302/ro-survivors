export { CharacterPanelComponent } from './ui/character-panel.component';

export type {
  CharacterPanelChangeEvent,
  CharacterPanelTab,
  DerivedCombatStats,
  GearViewMeta,
} from './model/character-panel.types';

export {
  PANEL_PRIMARY_STATS,
  canJobEquipItem,
  clearNewEquipmentFlags,
  computeCharacterGearScore,
  computeDerivedCombatStats,
  computeGearInstanceScore,
  computeGearSellPrice,
  equipGearItem,
  findOtherHolderName,
  hasNewEquipmentForCharacter,
  sellGearItem,
  stripAllEquippedGear,
  unequipGearSlot,
} from './model/character-panel.rules';

export { buildGearDetailFooter } from './model/gear-detail-footer';
