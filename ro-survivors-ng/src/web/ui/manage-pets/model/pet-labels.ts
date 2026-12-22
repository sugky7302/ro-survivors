import { getMonster } from '@game/monsters';
import type { PetBonus } from '@game/inventory';

/** 取得有對應怪物的寵物名稱 key。未知的寵物以原 ID 顯示。 */
export function petName(id: string): string {
  return getMonster(id)?.name ?? id;
}

/** 寵物加成類型的翻譯 key。 */
const labels: Readonly<Record<PetBonus['stat'], string>> = {
  str: 'pet.bonus.str',
  agi: 'pet.bonus.agi',
  vit: 'pet.bonus.vit',
  int: 'pet.bonus.int',
  dex: 'pet.bonus.dex',
  luk: 'pet.bonus.luk',
  critMult: 'pet.bonus.critMult',
  critChance: 'pet.bonus.critChance',
  damageMult: 'pet.bonus.damageMult',
  maxHp: 'pet.bonus.maxHp',
  haste: 'pet.bonus.haste',
  regen: 'pet.bonus.regen',
  flee: 'pet.bonus.flee',
  damageReduction: 'pet.bonus.damageReduction',
  castHaste: 'pet.bonus.castHaste',
  maxHpPct: 'pet.bonus.maxHpPct',
  potionMult: 'pet.bonus.potionMult',
  armor: 'pet.bonus.armor',
  regenMoving: 'pet.bonus.regenMoving',
  speedMult: 'pet.bonus.speedMult',
};

/** 取得寵物加成類型的翻譯 key。 */
export function petBonusLabel(stat: PetBonus['stat']): string {
  return labels[stat];
}

const percentage = new Set<PetBonus['stat']>([
  'critMult', 'critChance',
  'damageMult',
  'haste',
  'flee',
  'damageReduction',
  'castHaste',
  'maxHpPct',
  'potionMult',
  'speedMult',
]);
export function petBonusValue(bonus: PetBonus, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: percentage.has(bonus.stat) ? 'percent' : 'decimal',
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  }).format(bonus.value);
}
