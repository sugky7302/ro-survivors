export { GearSocketPanelComponent } from './ui/gear-socket-panel.component';
export { CharacterPanelComponent } from './ui/character-panel.component';

export { CharacterPanelTab } from './model/character-panel.types';
export type {
  CharacterPanelChangeEvent,
  DerivedCombatStats,
  GearViewMeta,
} from './model/character-panel.types';

export { PRIMARY_STATS as PANEL_PRIMARY_STATS } from '@game/characters';
export {
  canJobEquipItem, clearNewEquipmentFlags, computeCharacterGearScore, computeDerivedCombatStats,
  computeGearSellPrice, equipGearItem, findOtherHolderName, hasNewEquipmentForCharacter, sellGearItem,
  stripAllEquippedGear, unequipGearSlot,
} from '@game/equipment';
