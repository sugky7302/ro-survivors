const FISTS = ['hit_fist1', 'hit_fist2', 'hit_fist3', 'hit_fist4'] as const;
const WIND_HITS = ['hit_fist1', 'hit_fist2', 'hit_fist3'] as const;

/** soul_linker Eo 的普攻出手聲。只有既有技能資料缺少聲音時才使用。 */
export const BASIC_ATTACK_CAST_SOUNDS: Readonly<Record<string, string>> = {
  atk_sword: 'hit_sword',
  atk_twohand: 'hit_sword',
  atk_axe: 'ef_hit2',
  atk_axe2: 'hit_sword',
  atk_spear: 'hit_sword',
  atk_lance: 'hit_sword',
  atk_dagger: 'attack_dagger',
  atk_blunt: 'ef_hit2',
  atk_katar: 'attack_dagger',
  atk_book: 'ef_hit2',
  atk_whip: 'hit_sword',
};

/** soul_linker Eo、pc、Ci 與 fm。單一音效和變體音效有不同同時播放上限。 */
const HIT_SOUNDS: Readonly<Record<string, string | readonly string[]>> = {
  atk_fist: FISTS,
  atk_knuckle: FISTS,
  atk_bow: 'hit_arrow',
  atk_instrument: 'hit_fist2',
  atk_rod: 'ef_firehit',
  coldbolt: ['hit_fist3', 'hit_fist4'],
  lightning: WIND_HITS,
  thunderstorm: WIND_HITS,
};

export function battleSkillHitSound(skillId: string, variant: number, explicit?: string) {
  const sounds = explicit ?? HIT_SOUNDS[skillId];
  if (!sounds) return undefined;
  if (typeof sounds === 'string') return { sound: sounds, limit: 3 };
  return { sound: sounds[variant % sounds.length]!, limit: 4 };
}
