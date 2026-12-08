const FISTS = ['hit_fist1', 'hit_fist2', 'hit_fist3', 'hit_fist4'] as const;
const ICE_HITS = ['hit_fist3', 'hit_fist4'] as const;
const SHORT_WIND_HITS = ['hit_fist1', 'hit_fist2'] as const;

/** 原作 kt 的火箭出手聲。各發彈道各選一個變體。 */
export const FIRE_BOLT_CAST_SOUNDS = ['ef_firearrow', 'ef_firearrow2', 'ef_firearrow3'] as const;

/** 原作 Ye("coldbolt") 的冰箭出手聲。各發彈道各選一個變體。 */
export const COLD_BOLT_CAST_SOUNDS = ['ef_icearrow1', 'ef_icearrow2', 'ef_icearrow3'] as const;

/**
 * 冰箭術出手與命中的增益。原作素材音量偏小，依使用者要求調高到
 * 和火箭術、雷暴術一樣容易聽見。
 */
export const COLD_BOLT_CAST_VOLUME = 0.6;
const COLD_BOLT_HIT_VOLUME = 0.5;

/** 原作 x8 的聖靈頭部飛行時間。只用於命中演出。 */
export const SOUL_STRIKE_FLIGHT_MS = 250;

/** 原作 kt 的元素箭飛行時間。命中聲在箭矢落地時播放。 */
export const ELEMENT_BOLT_FLIGHT_MS = 450;

/** 這三種元素箭的命中聲對齊畫面落點。 */
export const ELEMENT_BOLT_SKILLS: ReadonlySet<string> = new Set(['firebolt', 'coldbolt', 'lightning']);

export const SIGHT_CONTACT_SFX = { sound: 'ef_firehit', volume: 0.2, limit: 2 } as const;
export const SIGHT_PULSE_SFX = { sound: 'ef_firehit', volume: 0.3, limit: 2 } as const;

const ARROW_HIT = 'hit_arrow';
const WIND_HITS = ['hit_fist1', 'hit_fist2', 'hit_fist3'] as const;

/** 原作 y$ 的自動念咒音效。屬性決定出手聲與後續命中聲。 */
export const HINDSIGHT_BOLT_AUDIO: Readonly<Partial<Record<string, {
  readonly cast: string;
  readonly hit: string | readonly string[];
}>>> = {
  fire: { cast: 'ef_firearrow', hit: 'ef_firehit' },
  water: { cast: 'ef_icearrow1', hit: ['hit_fist3'] },
  wind: { cast: 'ef_lightbolt', hit: WIND_HITS },
};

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
  tornado_kick: FISTS,
  heel_drop: FISTS,
  roundhouse: FISTS,
  call_spirits: FISTS,
  chain_combo: FISTS,
  full_moon_kick: FISTS,
  new_moon_kick: FISTS,
  back_stab: 'ef_hit2',
  kaupe: 'ef_hit2',
  volcano: 'ef_firehit',
  demonstration: 'ef_firehit',
  warmth_sun: 'ef_firehit',
  call_homunculus: SHORT_WIND_HITS,
  summon_flora: ['hit_fist3'],
  coldbolt: ICE_HITS,
  frost_nova: ICE_HITS,
  storm_gust: ICE_HITS,
  lightning: WIND_HITS,
  lord_of_vermilion: WIND_HITS,
  estin: WIND_HITS,
  jupitel_thunder: SHORT_WIND_HITS,
  dissonance: SHORT_WIND_HITS,
};

/** 單道雷暴術落雷共用一次起音。變體依落雷序號輪替，讓密集命中保有清楚的節奏。 */
export function thunderstormImpactSound(strikeIndex: number) {
  return { sound: WIND_HITS[strikeIndex % WIND_HITS.length]!, volume: 0.55, limit: 4 };
}

/** 取得直接命中的音效。火狩環繞接觸與神祇脈衝使用各自的播放規則。 */
export function battleSkillHitSound(
  skillId: string, variant: number, explicit?: string, element?: string, part?: string,
) {
  if (skillId === 'sight' && !explicit && !part) return SIGHT_CONTACT_SFX;
  // 原作 Q9 依注入屬性選擇命中音。未指定屬性時，eK 預設火屬性。
  const infused = skillId === 'atk_infused'
    ? element === 'wind' ? WIND_HITS : element === 'water' ? 'ef_frostdiver2' : 'ef_firehit'
    : undefined;
  const hindsight = skillId === 'hindsight' && element ? HINDSIGHT_BOLT_AUDIO[element]?.hit : undefined;
  const abraLightning = skillId === 'abracadabra' && element === 'wind' ? WIND_HITS : undefined;
  const sounds = explicit ?? HIT_SOUNDS[skillId] ?? infused ?? hindsight ?? abraLightning;
  if (!sounds) return undefined;
  if (typeof sounds === 'string') return { sound: sounds, volume: 0.3, limit: 3 };
  const volume = skillId === 'coldbolt' ? COLD_BOLT_HIT_VOLUME : 0.3;
  return { sound: sounds[variant % sounds.length]!, volume, limit: 4 };
}
