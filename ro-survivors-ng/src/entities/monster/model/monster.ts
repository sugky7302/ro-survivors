/** 怪物資料型別。 */

export const MonsterTier = {
  Normal: 'normal',
  Mini: 'mini',
  Mvp: 'mvp',
} as const;
/** 由 MonsterTier 常數取得可用值。 */
export type MonsterTier = (typeof MonsterTier)[keyof typeof MonsterTier];

export interface RangedAttack {
  readonly range: number;
  readonly cd: number;
  readonly warn: number;
  readonly windup: number;
  readonly radius: number;
  readonly fx: string;
  readonly arrow?: number;
}

export interface MonsterDef {
  readonly id: string;
  /** 西班牙文名稱。 */
  readonly name: string;
  readonly level: number;
  readonly hp: number;
  readonly speed: number;
  readonly damage: number;
  readonly exp: number;
  readonly radius: number;
  readonly tier: MonsterTier;
  /** 頭目裝備與寶石的獨立擲骰輪數。預設 1。 */
  readonly lootRolls?: number;
  /** 顯示縮放。 */
  readonly scale?: number;
  /** 使用的精靈圖（缺省為自身 id）。 */
  readonly sprite?: string;
  /** 群組（如 festival、kobold）。 */
  readonly group?: string;
  readonly aura?: number;
  readonly tint?: number;
  readonly ranged?: RangedAttack;
  readonly undead?: true;
  readonly attackSound?: string;
  readonly hurtSound?: string;
  readonly deathSound?: string;
  /** 低血逃跑（原作 goblin_king `flee:{at:.1,line:…}`）：血量 ≤ maxHp*at 時消失並公告台詞。 */
  readonly flee?: { readonly at: number; readonly line: string };
}
