import type { BattleEvent } from './battle-state';

/** 連結既有傷害與命中音效。關聯隨事件回收，且不寫入事件內容或重播。 */
export const cumulativeHitSounds = new WeakMap<
  Extract<BattleEvent, { type: 'damage' }>, Extract<BattleEvent, { type: 'sfx' }>
>();

/**
 * 技能音效音量規則（使用者 2026-12-08：所有技能的出手與命中都要加大）。
 *
 * 先給每類音效一個基準音量（出手 0.6、技能命中 0.5、普攻命中 0.3），再依素材本身的 RMS
 * （`ffmpeg volumedetect` 的 mean_volume，單位 dBFS）正規化：比參考位準小聲的素材補增益，
 * 比它大聲的素材維持 1 倍（只補不減，確保每個技能都比原本大聲）。結果夾在 0.25…1（命中 0.3…1）。
 */
export const SKILL_CAST_VOLUME = 0.6;
export const SKILL_HIT_VOLUME = 0.5;
export const BASIC_HIT_VOLUME = 0.3;

/** 舊版呼叫端使用的出手聲基準音量；`skillCastVolume()` 用它換算各呼叫點的相對音量。 */
const LEGACY_CAST_BASE = 0.5;
/** 音量正規化的參考位準（dBFS）：比它小聲的素材補增益。 */
const LOUDNESS_REFERENCE_DB = -18;
const LOUDNESS_MAX_GAIN_DB = 9;

/** 技能音效檔的 RMS（dBFS），由 `ro-survivors-frontend-2026-12-02/assets/sounds/*.wav` 實測。 */
const SOUND_RMS_DB: Readonly<Record<string, number>> = {
  bs_refinesuccess: -21.9,
  ef_bash: -21.6,
  water_spray: -21.4,
  ef_incagility: -18.8,
  cloaking: -18.3,
  ef_trapon: -18.3,
  heal: -18.2,
  ef_firewall: -18.0,
  magician_thunderstorm: -18.0,
  sandman: -17.7,
  ef_angelus: -17.4,
  ef_coin: -17.2,
  nj_throw: -17.0,
  ac_concentration: -16.7,
  ef_steal: -16.5,
  ef_blessing: -16.4,
  ef_icearrow1: -16.0,
  hit_sword: -15.9,
  ef_shieldpress: -15.6,
  ef_firearrow: -14.6,
  ef_icearrow3: -14.5,
  ef_firearrow2: -14.3,
  ef_magnumbreak: -14.3,
  ef_venomsplasher: -14.0,
  ef_coin2: -13.9,
  ef_signum: -13.7,
  ef_firearrow3: -13.6,
  attack_dagger: -13.1,
  ef_icearrow2: -12.9,
  ef_endure: -12.5,
  ef_lightbolt: -12.5,
  ef_beginspell: -12.4,
  ef_hiding: -12.4,
  ef_poisonattack: -12.3,
  hit_fist3: -11.7,
  ef_rageburst: -11.6,
  ef_firehit: -11.2,
  hit_fist1: -10.9,
  hit_fist2: -10.6,
  hit_fist4: -10.5,
  mc_loud: -10.2,
  ef_frostdiver2: -10.0,
  ef_hit2: -9.1,
  hit_arrow: -8.9,
};

/**
 * 依素材 RMS 取得增益倍率；沒有量測資料的素材視為 1。
 * 只補不減：使用者要求所有技能的出手與命中都變大聲，所以比參考位準大聲的素材維持 1 倍。
 */
function loudnessGain(sound: string): number {
  const rms = SOUND_RMS_DB[sound];
  if (rms === undefined) return 1;
  const db = Math.min(LOUDNESS_MAX_GAIN_DB, Math.max(0, LOUDNESS_REFERENCE_DB - rms));
  return 10 ** (db / 20);
}

/** 套用 RMS 增益並夾在可聽範圍，四捨五入到兩位小數。 */
function normalizedVolume(sound: string, volume: number, floor: number): number {
  return Math.round(Math.min(1, Math.max(floor, volume * loudnessGain(sound))) * 100) / 100;
}

/**
 * 技能出手（施放）音量。
 * @param sound 音效檔名
 * @param relative 呼叫點想要的相對音量（以舊版基準 0.5 為 1 倍），例如副效果比主效果小聲
 */
export function skillCastVolume(sound: string, relative: number = LEGACY_CAST_BASE): number {
  return normalizedVolume(sound, (relative / LEGACY_CAST_BASE) * SKILL_CAST_VOLUME, 0.25);
}

/**
 * 技能命中音量；普攻不走這裡（普攻固定 `BASIC_HIT_VOLUME`，刻意比技能小）。
 * @param weight 相對於技能命中基準的倍率
 */
export function skillHitVolume(sound: string, weight = 1): number {
  return normalizedVolume(sound, weight * SKILL_HIT_VOLUME, 0.3);
}

const FISTS = ['hit_fist1', 'hit_fist2', 'hit_fist3', 'hit_fist4'] as const;
const ICE_HITS = ['hit_fist3', 'hit_fist4'] as const;
const SHORT_WIND_HITS = ['hit_fist1', 'hit_fist2'] as const;

/** 原作 kt 的火箭出手聲。各發彈道各選一個變體。 */
export const FIRE_BOLT_CAST_SOUNDS = ['ef_firearrow', 'ef_firearrow2', 'ef_firearrow3'] as const;

/** 原作 Ye("coldbolt") 的冰箭出手聲。各發彈道各選一個變體。 */
export const COLD_BOLT_CAST_SOUNDS = ['ef_icearrow1', 'ef_icearrow2', 'ef_icearrow3'] as const;

/** 冰箭術的冰聲比原作拳擊聲低 2.7～3.9 dBFS。 */
export const COLD_BOLT_ICE_HIT_SFX = { sound: 'ef_frostdiver2', volume: 0.3, limit: 6 } as const;

/** 冰箭術出手聲的相對音量；實際音量由 `skillCastVolume()` 依素材 RMS 換算。 */
export const COLD_BOLT_CAST_VOLUME = 0.6;

/** 原作 kt 的聖靈飛行時間。動畫與傷害使用相同的落點時刻。 */
export const SOUL_STRIKE_FLIGHT_MS = 250;

/** 原作 kt 的元素箭飛行時間。命中聲在箭矢落地時播放。 */
export const ELEMENT_BOLT_FLIGHT_MS = 450;

/** 雷擊 STR 在 60 fps 的第 53 格首次觸地。略過空白，讓落雷維持 450 ms。 */
export const LIGHTNING_STR_START_MS = 53 * 1000 / 60 - ELEMENT_BOLT_FLIGHT_MS;

/** 使用原作 kt 落下時間的三種元素箭。 */
export const ELEMENT_BOLT_SKILLS: ReadonlySet<string> = new Set(['firebolt', 'coldbolt', 'lightning']);

export const SIGHT_CONTACT_SFX = { sound: 'ef_firehit', volume: skillHitVolume('ef_firehit'), limit: 2 } as const;
export const SIGHT_PULSE_SFX = { sound: 'ef_firehit', volume: skillHitVolume('ef_firehit', 1.4), limit: 2 } as const;

/** 短劍命中使用獨立聲部，避免限制共用音檔的拳擊與技能。 */
const DAGGER_HIT_SFX = {
  sound: 'hit_fist1',
  volume: BASIC_HIT_VOLUME,
  limit: 3,
  minIntervalMs: 50,
  voiceKey: 'dagger-hit',
} as const;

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
  atk_rod: 'ef_hit2',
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
  const sound = WIND_HITS[strikeIndex % WIND_HITS.length]!;
  return { sound, volume: skillHitVolume(sound), limit: 4 };
}

/** 取得直接命中的音效。火狩環繞接觸與神祇脈衝使用各自的播放規則。 */
export function battleSkillHitSound(
  skillId: string, variant: number, explicit?: string, element?: string, part?: string,
) {
  if (skillId === 'atk_dagger' && explicit === undefined) return DAGGER_HIT_SFX;
  if (skillId === 'sight' && !explicit && !part) return SIGHT_CONTACT_SFX;
  // 原作 Q9 依注入屬性選擇命中音。未指定屬性時，eK 預設火屬性。
  const infused = skillId === 'atk_infused'
    ? element === 'wind' ? WIND_HITS : element === 'water' ? 'ef_frostdiver2' : 'ef_firehit'
    : undefined;
  const hindsight = skillId === 'hindsight' && element ? HINDSIGHT_BOLT_AUDIO[element]?.hit : undefined;
  const abraLightning = skillId === 'abracadabra' && element === 'wind' ? WIND_HITS : undefined;
  const sounds = explicit ?? HIT_SOUNDS[skillId] ?? infused ?? hindsight ?? abraLightning;
  if (!sounds) return undefined;
  // 普攻（`atk_*`）維持固定的小音量，讓技能聽得出來；技能命中則用統一的命中基準。
  const basic = skillId.startsWith('atk_');
  if (typeof sounds === 'string') {
    return { sound: sounds, volume: basic ? BASIC_HIT_VOLUME : skillHitVolume(sounds), limit: 3 };
  }
  const sound = sounds[variant % sounds.length]!;
  return { sound, volume: basic ? BASIC_HIT_VOLUME : skillHitVolume(sound), limit: 4 };
}
