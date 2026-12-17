import { z } from 'zod';
import { expeditionId } from '../equipment/loadouts/expedition';
import { normalizeTalentPool } from '../talents/talent.rules';
import type { Character, TalentLoadout } from './character.types';

const loadout = z.object({
  name: z.string().trim().min(1).max(32),
  talents: z.record(expeditionId, z.int().positive()),
});

/** 忽略損壞與重名的項目。暫時無法使用的配置仍可供管理。 */
export function readTalentLoadouts(data: unknown): TalentLoadout[] | undefined {
  if (!Array.isArray(data)) return undefined;
  const entries = new Map<string, TalentLoadout>();
  for (const raw of data) {
    const item = loadout.safeParse(raw).data;
    if (item && !entries.has(item.name)) entries.set(item.name, item);
  }
  return [...entries.values()];
}

/** 只有全部節點仍符合職業、費用與點數預算時才能整套使用。 */
export function validTalentLoadout(hero: Character, item: TalentLoadout): boolean {
  const pool = normalizeTalentPool(item.talents, hero.promotion ?? hero.job, hero.jobLevel, hero.spec, hero);
  return Object.entries(item.talents).every(([id, paid]) => pool[id] === paid);
}

/** 無指定配置或配置失效時回到角色目前配點，不合併兩個天賦池。 */
export function expeditionTalents(hero: Character, name: string | undefined) {
  const item = hero.talentLoadouts?.find(entry => entry.name === name);
  return item && validTalentLoadout(hero, item) ? item.talents : hero.talents;
}

/** 新增或以同名更新目前配點的副本。無效名稱不修改角色。 */
export function saveTalentLoadout(hero: Character, name: string): Character {
  const item = loadout.safeParse({ name, talents: hero.talents }).data;
  if (!item || !validTalentLoadout(hero, item)) return hero;
  const entries = new Map(hero.talentLoadouts?.map(entry => [entry.name, entry]));
  entries.set(item.name, item);
  return { ...hero, talentLoadouts: [...entries.values()] };
}

/** 刪除出征使用中的配置時，同時清除引用，避免同名新配置自動生效。 */
export function deleteTalentLoadout(hero: Character, name: string): Character {
  const expedition = hero.expedition;
  return {
    ...hero,
    talentLoadouts: hero.talentLoadouts?.filter(entry => entry.name !== name),
    expedition: expedition?.talentLoadout === name
      ? { core: expedition.core, banished: expedition.banished } : expedition,
  };
}
