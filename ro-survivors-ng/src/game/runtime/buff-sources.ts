/**
 * 刺客與商人的短時增益各自獨立保存，避免同名素質互相延長或覆蓋。
 * 識別碼格式為「來源技能.素質」，例如 `cloaking.damage`。
 */
const SOURCED_STATS: Readonly<Record<string, readonly string[]>> = {
  cloaking: ['damage', 'speed', 'crit'],
  advanced_katar_mastery: ['damage', 'crit'],
  advanced_deadly_poison: ['damage'],
  weapon_perfection: ['damage'],
  advanced_overthrust_max: ['damage'],
};

/** 回傳該技能提供素質時使用的增益識別碼。沒有獨立來源的技能沿用素質名稱。 */
export function sourcedBuffId(stat: string, skillId: string): string {
  return SOURCED_STATS[skillId]?.includes(stat) ? `${skillId}.${stat}` : stat;
}

/** 取出增益識別碼對應的素質名稱。一般識別碼原樣回傳。 */
export function buffStat(id: string): string {
  const dot = id.indexOf('.');
  return dot < 0 ? id : id.slice(dot + 1);
}

/** 判斷識別碼是否為獨立來源增益。 */
export function isSourcedBuff(id: string): boolean {
  return id.includes('.');
}
