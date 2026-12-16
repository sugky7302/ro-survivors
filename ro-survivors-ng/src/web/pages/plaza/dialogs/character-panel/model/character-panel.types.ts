/**
 * 角色綜合面板（web/pages/plaza/dialogs/character-panel）型別定義。
 */

import type { AccountStash, GearInstance } from '@game/inventory';
import type { Character } from '@game/characters';
import type { WornCosmetics } from '@game/inventory';
import type { EquipmentSlotId } from '@game/items';

export const CharacterPanelTab = {
  Equip: 'equip',
  Inv: 'inv',
  Cards: 'cards',
  Pets: 'pets',
  Cos: 'cos',
  Stats: 'stats',
  Talents: 'talents',
  Runes: 'runes',
  Expedition: 'expedition',
} as const;

/** 角色面板與導覽按鈕共用的分頁識別碼。 */
export type CharacterPanelTab = (typeof CharacterPanelTab)[keyof typeof CharacterPanelTab];

/** 衍生實戰數值摘要（供「狀態」分頁「本局中」區塊顯示） */
export interface DerivedCombatStats {
  readonly maxHp: number;
  readonly atk: number;
  readonly atkRanged: number;
  readonly matk: number;
  readonly powerMelee: number;
  readonly powerRanged: number;
  readonly powerMagic: number;
  readonly def: number;
  readonly mdef: number;
  readonly generalReductionPct: number;
  readonly magicReductionPct: number;
  readonly damageReductionPct: number;
  readonly critChancePct: number;
  readonly critMultPct: number;
  readonly fleePct: number;
  readonly speedMultPct: number;
  readonly areaMultPct: number;
  readonly haste: number;
  readonly castHaste: number;
  readonly regen: number;
  readonly discoveryPct: number;
  readonly damageMultPct: number;
  readonly armor: number;
  readonly expMultPct: number;
  readonly zenyMultPct: number;
  readonly piercePct: number;
  readonly doubleChancePct: number;
  readonly bossEliteMultPct: number;
  readonly bossUndeadMultPct: number;
  readonly reachMultPct: number;
  readonly lowHpDamagePct: number;
  readonly stunChancePct: number;
  readonly lifestealPct: number;
}

/** 面板狀態變更事件（回傳更新後之不可變角色與帳號倉庫，由外層或儲存庫持久化） */
export interface CharacterPanelChangeEvent {
  readonly character: Character;
  readonly stash: AccountStash;
  readonly wornCosmetics?: WornCosmetics;
}

/** 單件裝備加上已算好的裝備分數與狀態摘要（供裝備／背包頁籤顯示） */
export interface GearViewMeta {
  readonly gear: GearInstance;
  readonly score: number;
  readonly equippedSlot: EquipmentSlotId | null;
  readonly equippedByOther: string | null;
  readonly usable: boolean;
}
