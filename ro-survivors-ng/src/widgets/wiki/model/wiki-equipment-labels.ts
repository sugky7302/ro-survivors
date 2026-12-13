import { WeaponType } from '@entities/item';

/** 欄位順序決定圖鑑分組。雙手杖只用於體型修正，裝備表沒有該分組。 */
export const WEAPON_TYPE_LABELS = {
  [WeaponType.Dagger]: 'wiki.weaponType.daggers',
  [WeaponType.Sword]: 'wiki.weaponType.swords',
  [WeaponType.TwoHandSword]: 'wiki.weaponType.twoHandedSwords',
  [WeaponType.Katar]: 'wiki.weaponType.katars',
  [WeaponType.Spear]: 'wiki.weaponType.spears',
  [WeaponType.TwoHandSpear]: 'wiki.weaponType.twoHandedSpears',
  [WeaponType.Axe]: 'wiki.weaponType.axes',
  [WeaponType.TwoHandAxe]: 'wiki.weaponType.twoHandedAxes',
  [WeaponType.Mace]: 'wiki.weaponType.maces',
  [WeaponType.Knuckle]: 'wiki.weaponType.knuckles',
  [WeaponType.Staff]: 'wiki.weaponType.rods',
  [WeaponType.Book]: 'wiki.weaponType.books',
  [WeaponType.Bow]: 'wiki.weaponType.bows',
  [WeaponType.Instrument]: 'wiki.weaponType.instruments',
  [WeaponType.Whip]: 'wiki.weaponType.whips',
  [WeaponType.Pistol]: 'wiki.weaponType.pistols',
  [WeaponType.Rifle]: 'wiki.weaponType.rifles',
  [WeaponType.Shotgun]: 'wiki.weaponType.shotguns',
  [WeaponType.Shuriken]: 'wiki.weaponType.huuma',
} as const satisfies Record<Exclude<WeaponType, typeof WeaponType.TwoHandStaff>, string>;
