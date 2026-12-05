const fixedProgressKeys = [
  'ro-survivors.characters.v1',
  'ro-survivors.account.v1',
  'ro-survivors.achievements.v1',
  'ro-survivors.pets.v1',
  'ro-survivors.cosmetics.v1',
] as const;

type CharacterProgressKey = `ro-survivors.${'run' | 'stages-seen'}.v1.${string}`;
export type ProgressKey = (typeof fixedProgressKeys)[number] | CharacterProgressKey;
export type ProgressEntries = ReadonlyMap<ProgressKey, string>;

const fixedKeys: ReadonlySet<string> = new Set(fixedProgressKeys);
const characterKey = /^ro-survivors\.(?:run|stages-seen)\.v1\.[\w-]{1,40}$/;

export function isProgressKey(key: string): key is ProgressKey {
  return fixedKeys.has(key) || characterKey.test(key);
}
