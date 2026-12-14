import type { CharacterV1 } from '../characters/character.types';
import type { GearInstance } from '../inventory/account-stash';
import { JobId } from '../jobs/job.constants';
import type { TalentAllocationMap } from './talent.types';

/** 符文僅提供資格。稀有節點一次支付全部點數，技能等級只在局內判定。 */
export const RUNE_TALENTS = [
  { id: 'wizard.shadow', job: JobId.Wizard, cost: 5, rune: 'obsidian_disaster', requires: 'wizard.0.s1',
    name: 'talent.rune.shadow', skill: 'meteor_storm' },
  { id: 'assassin.chain', job: JobId.Assassin, cost: 4, rune: 'phantom_blades', requires: undefined,
    name: 'talent.rune.chain', skill: 'sonic_blow' },
  { id: 'assassin.venom', job: JobId.Assassin, cost: 5, rune: 'plague_lord', requires: undefined,
    name: 'talent.rune.venom', skill: undefined },
] as const;

/** 依實際穿戴的 UID 取得鑰匙，同一符文可由多件裝備提供。 */
export function equippedRuneKeys(character: Pick<CharacterV1, 'equipped'>, inventory: readonly GearInstance[]) {
  const worn = new Set(Object.values(character.equipped ?? {}));
  const keys = new Set<string>();
  for (const item of inventory) {
    if (!worn.has(item.uid)) continue;
    for (const rune of item.runes ?? []) if (rune) keys.add(rune);
  }
  return keys;
}

/** 只有完整支付且未失去前置的節點可用。 */
export function runePrerequisite(node: typeof RUNE_TALENTS[number], allocations: TalentAllocationMap): boolean {
  return !node.requires || (allocations[node.requires] ?? 0) > 0;
}

/** 只接受盜賊系普攻等級。職業與節點兩者皆合法才提供門檻預覽和命中機率。 */
export function basicChain(hero: Pick<CharacterV1, 'job' | 'promotion' | 'talents'>, level: number, bonus: number) {
  const job = hero.promotion ?? hero.job;
  const eligible = job === JobId.Thief || job === JobId.Assassin || job === JobId.Rogue;
  return chainTrigger(hero.talents ?? {}, eligible ? level : 0, bonus);
}

/** 二刀連擊命中時以普攻總等級判定追加音速投擲。未習得時不計裝備等級。 */
export function chainTrigger(allocations: TalentAllocationMap, learned: number, bonus: number) {
  const level = learned > 0 && allocations['assassin.chain'] === 4 ? learned + bonus : 0;
  return { chance: level >= 10 ? 0.3 : level >= 5 ? 0.15 : 0, critical: level >= 10 };
}

/** 劇毒沸騰只調整暴傷加成。藥水加速只適用於中毒。 */
export function venomModifiers(allocations: TalentAllocationMap, poison: boolean, potion: boolean) {
  const enabled = allocations['assassin.venom'] === 5;
  return { criticalEfficiency: enabled ? 0.75 : 0, tickRate: enabled && poison && potion ? 1.5 : 1 };
}
