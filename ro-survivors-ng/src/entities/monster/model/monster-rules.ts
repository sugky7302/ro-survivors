import expandedMonsters from '../data/expanded-monsters.data.json';
import originalAttributes from '../data/monster-attributes.data.json';
import originalMonsters from '../data/monsters.data.json';
import pyramidMonsters from '../data/pyramid-monsters.data.json';
import { MonsterTier } from './monster';
import type { MonsterAttributes } from './monster-attributes.schema';
import type { MonsterDef } from './monsters.schema';

/** 原生怪物的防禦屬性。資料在建置時驗證。 */
export const MONSTER_ATTRIBUTES: Readonly<Record<string, MonsterAttributes>> =
  originalAttributes.attributes as Readonly<Record<string, MonsterAttributes>>;

/** 依怪物 ID 查找既有的死亡音效。 */
export const MONSTER_DIE_SOUNDS: Readonly<Record<string, string>> = originalMonsters.deathSounds;

const expandedAttributes = expandedMonsters.attributes as Readonly<Record<string, MonsterAttributes>>;
const nativeMonsters = [...originalMonsters.monsters, ...pyramidMonsters.monsters] as readonly MonsterDef[];
const expandedCatalog = expandedMonsters.monsters as readonly MonsterDef[];

/** 怪物替代音效的素材 ID，供戰鬥頁在首次出招前預載。 */
export const MONSTER_SUBSTITUTE_SOUND_IDS: readonly string[] = [...nativeMonsters, ...expandedCatalog]
  .flatMap(({ ranged }) => {
    const audio = ranged?.substituteAudio;
    if (!audio) return [];
    return audio.hitSound ? [audio.sound, audio.hitSound] : [audio.sound];
  });

/**
 * 精英怪的倍率。
 * 證據：build/soul_linker-JI7_ZzFw.js：
 * `this.maxHp=this.hp=Math.round(e.hp*s*(n?6:1))`（n 為精英旗標，hp ×6）
 * `this.damage=Math.round(e.damage*(n?1.5:1))`（damage ×1.5）
 */
export const ELITE_MULTIPLIERS = { hp: 6, damage: 1.5 } as const;

/** 依 id 查詢怪物。 */
export function getMonster(id: string): MonsterDef | undefined {
  return nativeMonsters.find((monster) => monster.id === id)
    ?? expandedCatalog.find((monster) => monster.id === id);
}

/** 依怪物 id 查詢其 RO 屬性、屬性等級（1–4）、種族與體型（含擴充內容收錄之全部怪物）。 */
export function getMonsterAttributes(monsterId: string): MonsterAttributes | undefined {
  return MONSTER_ATTRIBUTES[monsterId] ?? expandedAttributes[monsterId];
}

/**
 * 依怪物 id 查詢原作 `jr` 表的屬性、種族與體型（非擴充模式用）。
 * - 原作 `jr` 未收錄者（`ink_snake`、`ink_serpent`）回傳 `undefined`。
 * - 支援原作 `_t` 後綴繼承（`main-B5fPZH1M.js` `@468210`：`jr[`${a}_t`] ??= jr[a]`）。
 */
export function getOriginalMonsterAttributes(monsterId: string): MonsterAttributes | undefined {
  const direct = MONSTER_ATTRIBUTES[monsterId];
  if (direct) {
    return direct.inOriginalJr === false ? undefined : direct;
  }
  if (monsterId.endsWith('_t')) {
    const base = MONSTER_ATTRIBUTES[monsterId.slice(0, -2)];
    if (base && base.inOriginalJr !== false) {
      return base;
    }
  }
  return undefined;
}

/** 是否為 Boss（mini 或 MVP）。 */
export function isBoss(monster: MonsterDef): boolean {
  return monster.tier !== MonsterTier.Normal;
}

/** 判斷怪物是否為 MVP 階級。 */
export function isMvp(monster: MonsterDef): boolean {
  return monster.tier === MonsterTier.Mvp;
}

/** 判斷怪物是否為 mini 階級。 */
export function isMini(monster: MonsterDef): boolean {
  return monster.tier === MonsterTier.Mini;
}

/** 依階級篩選怪物。 */
export function monstersByTier(tier: MonsterTier): readonly MonsterDef[] {
  return nativeMonsters.filter((monster) => monster.tier === tier);
}

/**
 * 普通怪的血量隨時間成長。
 * 證據：build/soul_linker-JI7_ZzFw.js：
 * `hp:s.hp*(1+e/(t.hpGrowth??240))*n.hp*(t.mobHp??1)*i*l`（e 為已過秒數，hpGrowth 預設 240）。
 */
export function scaledMonsterHp(monster: MonsterDef, elapsedSec: number, hpGrowth = 240): number {
  return monster.hp * (1 + elapsedSec / hpGrowth);
}

/** 精英怪的血量：成長血量再乘精英倍率。 */
export function eliteMonsterHp(monster: MonsterDef, elapsedSec: number, hpGrowth = 240): number {
  return scaledMonsterHp(monster, elapsedSec, hpGrowth) * ELITE_MULTIPLIERS.hp;
}
