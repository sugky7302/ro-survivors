const fixedProgressKeys = [
  'ro-survivors.characters.v1',
  'ro-survivors.account.v1',
  'ro-survivors.presets.v1',
  'ro-survivors.achievements.v1',
  'ro-survivors.pets.v1',
  'ro-survivors.cosmetics.v1',
] as const;

/** 表示個別角色專用的進度鍵。 */
type CharacterProgressKey = `ro-survivors.${'run' | 'stages-seen'}.v1.${string}`;
/** 限定可隨存檔匯出與還原的鍵。 */
export type ProgressKey = (typeof fixedProgressKeys)[number] | CharacterProgressKey;
/** 以原始字串保存進度，避免重複序列化。 */
export type ProgressEntries = ReadonlyMap<ProgressKey, string>;

const fixedKeys: ReadonlySet<string> = new Set(fixedProgressKeys);
const characterKey = /^ro-survivors\.(?:run|stages-seen)\.v1\.[\w-]{1,40}$/;

/** 排除不屬於遊戲進度的儲存鍵。 */
export function isProgressKey(key: string): key is ProgressKey {
  return fixedKeys.has(key) || characterKey.test(key);
}
