import expandedMonsters from './data/expanded-monsters.data.json';
import originalAttributes from './data/monster-attributes.data.json';
import originalMonsters from './data/monsters.data.json';
import pyramidMonsters from './data/pyramid-monsters.data.json';
import type { MonsterAttributes } from './monster-attributes.schema';
import type { MonsterDef } from './monsters.schema';

/** 原生怪物的防禦屬性。資料在建置時驗證。 */
export const MONSTER_ATTRIBUTES: Readonly<Record<string, MonsterAttributes>> =
  originalAttributes.attributes as Readonly<Record<string, MonsterAttributes>>;

/** 依怪物 ID 查找既有的死亡音效。 */
export const MONSTER_DIE_SOUNDS: Readonly<Record<string, string>> = originalMonsters.deathSounds;

export const expandedAttributes = expandedMonsters.attributes as Readonly<Record<string, MonsterAttributes>>;
export const nativeMonsters = [...originalMonsters.monsters, ...pyramidMonsters.monsters] as readonly MonsterDef[];
export const expandedCatalog = expandedMonsters.monsters as readonly MonsterDef[];

/** 怪物替代音效的素材 ID，供戰鬥頁在首次出招前預載。 */
export const MONSTER_SUBSTITUTE_SOUND_IDS: readonly string[] = [...nativeMonsters, ...expandedCatalog]
  .flatMap(({ ranged }) => {
    const audio = ranged?.substituteAudio;
    if (!audio) return [];
    return audio.hitSound ? [audio.sound, audio.hitSound] : [audio.sound];
  });


/** 依原版、金字塔及擴充順序列出名稱鍵，保留重複值供語系檢查。 */
export function listMonsterNameKeys(): readonly string[] {
  return [...nativeMonsters, ...expandedCatalog].map(({ name }) => name);
}
