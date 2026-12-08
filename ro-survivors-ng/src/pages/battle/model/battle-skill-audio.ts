const FISTS = ['hit_fist1', 'hit_fist2', 'hit_fist3', 'hit_fist4'] as const;
/** 原作 x8 的聖靈頭部飛行時間。只用於命中演出。 */
export const SOUL_STRIKE_FLIGHT_MS = 250;

/** 原作 kt 的元素箭飛行時間。命中聲在箭矢落地時播放。 */
export const ELEMENT_BOLT_FLIGHT_MS = 450;
export const SIGHT_CONTACT_SFX = { sound: 'ef_firehit', volume: 0.2, limit: 2 } as const;
export const SIGHT_PULSE_SFX = { sound: 'ef_firehit', volume: 0.3, limit: 2 } as const;

const ARROW_HIT = 'hit_arrow';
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
  atk_bow: ARROW_HIT,
  double_strafe: ARROW_HIT,
  arrow_repel: ARROW_HIT,
  beast_strafing: ARROW_HIT,
  phantasmic_arrow: ARROW_HIT,
  arrow_vulcan: ARROW_HIT,
  atk_instrument: 'hit_fist2',
  atk_rod: 'ef_firehit',
  coldbolt: ['hit_fist3', 'hit_fist4'],
  lightning: WIND_HITS,
  jupitel_thunder: ['hit_fist1', 'hit_fist2'],
  thunderstorm: WIND_HITS,
};

/** 取得直接命中的音效。火狩環繞接觸與神祇脈衝使用各自的播放規則。 */
export function battleSkillHitSound(
  skillId: string, variant: number, explicit?: string, element?: string, part?: string,
) {
  if (skillId === 'sight' && !explicit && !part) return SIGHT_CONTACT_SFX;
  // 原作 Q9 依注入屬性選擇命中音。未指定屬性時，eK 預設火屬性。
  const infused = skillId === 'atk_infused'
    ? element === 'wind' ? WIND_HITS : element === 'water' ? 'ef_frostdiver2' : 'ef_firehit'
    : undefined;
  const sounds = explicit ?? HIT_SOUNDS[skillId] ?? infused;
  if (!sounds) return undefined;
  if (typeof sounds === 'string') return { sound: sounds, volume: 0.3, limit: 3 };
  return { sound: sounds[variant % sounds.length]!, volume: 0.3, limit: 4 };
}
