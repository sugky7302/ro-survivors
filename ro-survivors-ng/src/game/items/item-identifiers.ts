/** 裝備、外觀與技能共用的武器識別碼。顯示名稱由語系表提供。 */
export const WeaponType = {
  Sword: 'sword',
  TwoHandSword: 'two_hand_sword',
  Dagger: 'dagger',
  Katar: 'katar',
  Axe: 'axe',
  TwoHandAxe: 'two_hand_axe',
  Spear: 'spear',
  TwoHandSpear: 'two_hand_spear',
  Mace: 'mace',
  Book: 'book',
  Staff: 'staff',
  TwoHandStaff: 'two_hand_staff',
  Bow: 'bow',
  Knuckle: 'knuckle',
  Instrument: 'instrument',
  Whip: 'whip',
  Pistol: 'pistol',
  Rifle: 'rifle',
  Shotgun: 'shotgun',
  Shuriken: 'shuriken',
} as const;

/** 只接受已登記的武器類型。未持有武器時，呼叫端應省略此欄位。 */
export type WeaponType = (typeof WeaponType)[keyof typeof WeaponType];

/** 角色身上的 10 個裝備欄位 ID（含雙飾品欄 acc1 / acc2） */
export const EquipmentSlotId = {
  HeadTop: 'head_top',
  HeadMid: 'head_mid',
  HeadLow: 'head_low',
  Armor: 'armor',
  Weapon: 'weapon',
  Shield: 'shield',
  Garment: 'garment',
  Shoes: 'shoes',
  Acc1: 'acc1',
  Acc2: 'acc2',
} as const;
/** 由 EquipmentSlotId 常數取得可用值。 */
export type EquipmentSlotId = (typeof EquipmentSlotId)[keyof typeof EquipmentSlotId];

/** 裝備定義上的歸屬欄位種類（acc1 / acc2 共用 'acc'） */
export const GearSlotKind = {
  HeadTop: 'head_top',
  HeadMid: 'head_mid',
  HeadLow: 'head_low',
  Armor: 'armor',
  Weapon: 'weapon',
  Shield: 'shield',
  Garment: 'garment',
  Shoes: 'shoes',
  Acc: 'acc',
} as const;
/** 頭部上、中、下三種底材使用相同的版本限制。 */
export function isHeadGearSlot(slot: GearSlotKind): boolean {
  return slot === GearSlotKind.HeadTop || slot === GearSlotKind.HeadMid || slot === GearSlotKind.HeadLow;
}

/** 由 GearSlotKind 常數取得可用值。 */
export type GearSlotKind = (typeof GearSlotKind)[keyof typeof GearSlotKind];

/** 裝備稀有度／品質索引（0=普通 .. 4=傳說, 5=聖物） */
export const RarityIndex = {
  Common: 0,
  Uncommon: 1,
  Rare: 2,
  Epic: 3,
  Legendary: 4,
  Relic: 5,
} as const;
/** 由 RarityIndex 常數取得可用值。 */
export type RarityIndex = (typeof RarityIndex)[keyof typeof RarityIndex];

/** 主屬性詞綴鍵值 */
export const PrimaryAffixStat = {
  Str: 'str',
  Agi: 'agi',
  Vit: 'vit',
  Int: 'int',
  Dex: 'dex',
  Luk: 'luk',
} as const;
/** 由 PrimaryAffixStat 常數取得可用值。 */
export type PrimaryAffixStat = (typeof PrimaryAffixStat)[keyof typeof PrimaryAffixStat];

/** 副屬性詞綴鍵值 */
export const SecondaryAffixStat = {
  Crit: 'crit',
  Pierce: 'pierce',
  Cd: 'cd',
  Area: 'area',
  Hp: 'hp',
  Armor: 'armor',
  Spd: 'spd',
  Flee: 'flee',
  Discovery: 'discovery',
} as const;
/** 由 SecondaryAffixStat 常數取得可用值。 */
export type SecondaryAffixStat = (typeof SecondaryAffixStat)[keyof typeof SecondaryAffixStat];

/** 舊版相容詞綴鍵值 */
export const LegacyAffixStat = {
  Dmg: 'dmg',
  Cast: 'cast',
  Regen: 'regen',
  Pickup: 'pickup',
  Exp: 'exp',
  Zeny: 'zeny',
  Dodge: 'dodge',
} as const;
/** 由 LegacyAffixStat 常數取得可用值。 */
export type LegacyAffixStat = (typeof LegacyAffixStat)[keyof typeof LegacyAffixStat];

/** 部位規則新增的隨機詞綴鍵值。 */
export const SlotAffixStat = {
  CritDamage: 'critDmg',
  DamageReduction: 'damageReduction',
} as const;
/** 由 SlotAffixStat 常數取得可用值。 */
export type SlotAffixStat = (typeof SlotAffixStat)[keyof typeof SlotAffixStat];

/** 普通裝備的指定技能有效等級詞條。 */
export const SKILL_LEVEL_AFFIX = 'skillLevel';
