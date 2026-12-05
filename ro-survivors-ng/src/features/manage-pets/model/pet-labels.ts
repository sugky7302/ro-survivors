import { getMonster } from '@entities/monster';
import type { PetBonus } from '@entities/pet';

export function petName(id: string): string {
  return getMonster(id)?.name ?? id;
}

const labels: Readonly<Record<PetBonus['stat'], string>> = {
  str: 'STR',
  agi: 'AGI',
  vit: 'VIT',
  int: 'INT',
  dex: 'DEX',
  luk: 'LUK',
  critChance: 'Crítico',
  damageMult: 'Daño',
  maxHp: 'HP máx.',
  haste: 'Vel. de ataque',
  regen: 'Regeneración',
  flee: 'Esquiva',
  damageReduction: 'Reducción de daño',
  castHaste: 'Vel. de casteo',
  maxHpPct: 'HP máx.',
  potionMult: 'Curación de pociones',
  armor: 'Defensa',
  regenMoving: 'Regeneración en movimiento',
  speedMult: 'Velocidad',
};

export function petBonusLabel(stat: PetBonus['stat']): string {
  return labels[stat];
}

const percentage = new Set<PetBonus['stat']>([
  'critChance',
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
