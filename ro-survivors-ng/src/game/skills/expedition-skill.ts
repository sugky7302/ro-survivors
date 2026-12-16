import { ACTIVE_SKILL_SPECS, type ActiveSkillSpec } from './skill-specs.catalog';

/** 六維標籤以字串存檔。位元順序只供本次執行使用，新增標籤須維持兩個字組以內。 */
export const SKILL_DIMENSIONS = {
  source: ['physical', 'magic', 'summon', 'dot'],
  element: ['neutral', 'fire', 'water', 'wind', 'earth', 'poison', 'holy', 'dark'],
  form: ['melee', 'projectile', 'area', 'chain', 'channel', 'trap'],
  mechanic: ['combo', 'trigger', 'movement', 'aura', 'support'],
  ailment: ['burn', 'poisoned', 'chill', 'shock', 'bleed', 'break'],
  scaling: ['str', 'agi', 'vit', 'int', 'dex', 'luk'],
} as const;

/** 共用裝備、天賦與技能的標籤識別碼，毒屬性與中毒狀態各自獨立。 */
export type ExpeditionTag = (typeof SKILL_DIMENSIONS)[keyof typeof SKILL_DIMENSIONS][number];
/** 已編譯的低位與高位遮罩。換裝或讀檔時重建，不回寫存檔。 */
export type SkillMask = readonly [number, number];

const tags = Object.values(SKILL_DIMENSIONS).flat();
const indices = new Map(tags.map((tag, index) => [tag, index]));
if (indices.size !== tags.length || tags.length > 64) throw new Error('技能標籤重複或超過 64 個。');

/** 編譯靜態資料或配置異動。拒絕重複與未知標籤，避免詞綴指向錯誤位元。 */
export function compileSkillTags(ids: readonly ExpeditionTag[]): SkillMask {
  const words: [number, number] = [0, 0];
  for (const id of ids) {
    const i = indices.get(id);
    if (i === undefined) throw new Error('未知技能標籤 ' + id);
    const bit = 1 << (i & 31);
    const word = i >>> 5;
    if (words[word] & bit) throw new Error('重複技能標籤 ' + id);
    words[word] |= bit;
  }
  return Object.freeze(words);
}

/** 比對已編譯的全部必要條件。命中時不建立集合。 */
export function matchesSkillTags(actual: SkillMask, required: SkillMask): boolean {
  return (actual[0] & required[0]) === required[0] && (actual[1] & required[1]) === required[1];
}

const authored: Readonly<Partial<Record<string, readonly ExpeditionTag[]>>> = {
  firebolt: ['magic', 'fire', 'projectile', 'combo', 'burn', 'int', 'dex'],
  advanced_soul_rend: ['physical', 'magic', 'neutral', 'projectile', 'str', 'int'],
  meteor_storm: ['magic', 'fire', 'area', 'burn', 'int'],
};

// 治癒術直接讀取 INT。其他攻擊沿用各招的魔攻、近戰或遠程威力，固定回復不套用魔攻。
const specialScaling: Readonly<Partial<Record<string, ExpeditionTag>>> = {
  heal: 'int', holy_light: 'int', ruwach: 'int', decrease_agi: 'int', signum_crucis: 'int',
  aqua_benedicta: 'int', benedictio: 'int', magnus_exorcismus: 'int', advanced_pressure: 'int',
  advanced_basilica: 'int', advanced_lex_aeterna: 'int',
  shield_bash: 'str', shield_charge: 'str', shield_boomerang: 'str', advanced_shield_chain: 'str',
  holy_smite: 'str', holy_cross: 'str', grand_cross: 'str', advanced_martyr: 'str',
  blitz_beat: 'dex', advanced_falcon_assault: 'dex', summon_flora: 'dex',
};

// 額外素質直接取本局總值。保留原物魔與武器加成，避免把攻速或尋寶率帶入傷害。
export const secondaryScaling: Readonly<Partial<Record<string, 'agi' | 'vit' | 'luk'>>> = {
  shuriken: 'agi', advanced_meteor_assault: 'agi', counter_kick: 'agi',
  shield_bash: 'vit', shield_charge: 'vit', advanced_shield_chain: 'vit', advanced_martyr: 'vit',
  advanced_falcon_assault: 'luk', zeny_rain: 'luk',
};

/** 將舊技能的明示行為轉成六維資料。舊念屬性在八元素中先歸無屬性。 */
function baseTags(spec: ActiveSkillSpec): SkillMask {
  const explicit = authored[spec.id];
  if (explicit) return compileSkillTags(explicit);
  const source = new Set<string>(spec.tags);
  const element = SKILL_DIMENSIONS.element.find(id => id === spec.element) ?? 'neutral';
  const ids = new Set<ExpeditionTag>([element]);
  for (const id of ['physical', 'magic', 'summon', 'melee', 'projectile', 'area', 'aura'] as const) {
    if (source.has(id)) ids.add(id);
  }
  if (source.has('hybrid')) {
    ids.add('physical');
    ids.add('magic');
  }
  if (spec.type === 'projectile' || spec.isBolt) ids.add('projectile');
  if (spec.type === 'aoe' || spec.type === 'zone') ids.add('area');
  if (spec.type === 'buff' || source.has('healing')) ids.add('support');
  if (source.has('persistent') && spec.dmgBase > 0) ids.add('dot');
  if (source.has('burst') || source.has('multi')) ids.add('combo');
  if (spec.id.endsWith('_trap')) ids.add('trap');
  if (['shadowstep', 'charge_attack', 'back_stab'].includes(spec.id)) ids.add('movement');
  if (spec.hit?.burn) ids.add('burn');
  if (spec.hit?.poison) ids.add('poisoned');
  if (spec.hit?.freeze || spec.hit?.slow) ids.add('chill');
  if (spec.hit?.bleed) ids.add('bleed');
  // 治癒、護盾、聖屬性與召喚需要逐招指定倍率，不從輸出類型推定。
  if (spec.id === 'advanced_falcon_assault' || spec.id === 'detecting') ids.add('summon');
  const scaling = specialScaling[spec.id];
  if (scaling) ids.add(scaling);
  else if (!source.has('healing') && !ids.has('summon') && element !== 'holy' && !spec.id.includes('shield')) {
    if (ids.has('magic')) ids.add('int');
    if (ids.has('physical')) ids.add(ids.has('melee') ? 'str' : 'dex');
  }
  const secondary = secondaryScaling[spec.id];
  if (secondary) ids.add(secondary);
  return compileSkillTags([...ids]);
}

export const BASE_SKILL_TAGS: Readonly<Record<string, SkillMask>> = Object.freeze(
  Object.fromEntries(Object.values(ACTIVE_SKILL_SPECS).map(spec => [spec.id, baseTags(spec)])),
);

const meteorDark = compileSkillTags(['magic', 'dark', 'area', 'break', 'int']);

/** 前置驗證完成後才套用暗影天啟。取消轉屬或換裝時一律從原始標籤重新取得。 */
export function runtimeSkillTags(id: string, options: { shadowApocalypse?: boolean } = {}): SkillMask {
  if (!Object.hasOwn(BASE_SKILL_TAGS, id)) throw new RangeError('未知技能 ' + id);
  return id === 'meteor_storm' && options.shadowApocalypse ? meteorDark : BASE_SKILL_TAGS[id];
}
