export { CharacterPanelComponent } from './ui/character-panel.component';

export { CharacterPanelTab } from './model/character-panel.types';
export type {
  CharacterPanelChangeEvent,
  DerivedCombatStats,
  GearViewMeta,
} from './model/character-panel.types';

export {
  PANEL_PRIMARY_STATS,
  canJobEquipItem,
  clearNewEquipmentFlags,
  computeCharacterGearScore,
  computeDerivedCombatStats,
  computeGearSellPrice,
  equipGearItem,
  findOtherHolderName,
  hasNewEquipmentForCharacter,
  sellGearItem,
  stripAllEquippedGear,
  unequipGearSlot,
} from './model/character-panel.rules';
