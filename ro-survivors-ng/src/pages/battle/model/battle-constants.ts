/**
 * 戰鬥模擬核心數值常數與純公式函式。
 * 所有常數皆直接對齊原作 bundle（build/soul_linker-JI7_ZzFw.js 與 build/main-B5fPZH1M.js，Build 7e733d390），
 * 每個常數旁皆標註來源識別名稱以利查驗。
 */

import {
  MONSTER_ELEMENTS,
  elementMultiplier,
  getMonsterAttributes,
  getOriginalMonsterAttributes,
  type MonsterElement,
} from '@entities/monster';
import type { BattleSkillModDelta } from './battle-state';

// ── 固定模擬步長與物理邊界 ──────────────────────────────────────────────────

/** 單步 dt 上限（秒），來源：main-B5fPZH1M.js Co.step `e=Math.min(e,.05)` */
export const MAX_STEP_SEC = 0.05;

/** 玩家碰撞半徑（像素），來源：main-B5fPZH1M.js Co.updateEnemies `p.def.radius+16` */
export const PLAYER_COLLISION_RADIUS = 16;

/** 玩家基礎移速倍率，來源：soul_linker-JI7_ZzFw.js `lO=1.3`（main `pm`） */
export const MOVE_SPEED_SCALE = 1.3;

/** 預設地圖邊界（未傳入 mapBounds 時之退回值） */
export const DEFAULT_MAP_BOUNDS = {
  width: 2400,
  height: 2400,
  spawnX: 1200,
  spawnY: 1200,
} as const;

// ── 角色基礎屬性與成長公式（soul_linker: bJ / P0 / xr / xJ / MJ / AJ / VP） ─

/** 素質軟上限起點與曲線係數，來源：soul_linker `bw=50, yw=10`, `P0(t)` */
export const STAT_SOFTCAP_START = 50;
export const STAT_SOFTCAP_CURVE = 10;

/** 攻擊力倍率基準分母與職階係數，來源：soul_linker `uU=15.46, mU={1:.045,2:.045,3:1}, hU={1:2,2:2,3:2}, pU=1.25` */
export const POWER_CURVE_DIVISOR = 15.46;
export const POWER_CURVE_RANK_COEFF: Readonly<Record<number, number>> = { 1: 0.045, 2: 0.045, 3: 1 };
export const POWER_CURVE_RANK_EXP: Readonly<Record<number, number>> = { 1: 2, 2: 2, 3: 2 };
export const POWER_CURVE_RANK_JUMP = 1.25;

/** 騎士／十字軍二轉主動技能倍率修正，來源：soul_linker `fU={knight:.8,crusader:.8}` */
export const JOB_SKILL_POWER_SCALE: Readonly<Record<string, number>> = {
  knight: 0.8,
  crusader: 0.8,
};

/** 不受 fU 縮減的技能清單，來源：soul_linker `gU=["sword_dance"]` */
export const SKILL_POWER_EXEMPT_IDS: readonly string[] = ['sword_dance'];

// 原作 0a645e6。只限四個跆拳踢技，拳聖踢技仍走原來的技能威力。
export const TAEKWON_KICK_IDS: ReadonlySet<string> = new Set(['tornado_kick', 'heel_drop', 'roundhouse', 'counter_kick']);
export const TAEKWON_KICK_DAMAGE_MULTIPLIER = 2.5;

/** DEF 轉減傷公式分母，來源：soul_linker `vU=80`, `xJ(t)=t/(t+80)` */
export const DEF_REDUCTION_DIVISOR = 80;

/** 六維屬性衍生係數，來源：soul_linker `aU, jP, tU, oU, IP, sU, _U, xU, SU, bU` */
export { AGI_HASTE_PER_POINT, BASE_LEVEL_UP_HEAL_PCT, RUN_LEVEL_DAMAGE_PER_LEVEL, RUN_LEVEL_HP_PER_LEVEL } from '@entities/character';
export const AGI_FLEE_PER_POINT = 0.002; // jP
export const LUK_CRIT_PER_POINT = 0.003; // tU
export const LUK_FLEE_PER_POINT = AGI_FLEE_PER_POINT / 2; // oU = 0.001
export const DEX_DOUBLE_PER_POINT = 0.001; // IP
export const LUK_DOUBLE_PER_POINT = DEX_DOUBLE_PER_POINT / 2; // sU = 0.0005
export const VIT_HP_PCT_PER_POINT = 0.02; // _U
export const VIT_REGEN_PER_POINT = 0.1; // xU
export const VIT_POTION_MULT_PER_POINT = 0.02; // SU
export const INT_POISON_MULT_PER_POINT = 0.02; // bU

/** 基礎戰鬥起始屬性預設值，來源：soul_linker `bJ(t)` */
export const BASE_PICKUP_RADIUS = 130;
export const BASE_CRIT_CHANCE = 0.03;
export const BASE_CRIT_MULT = 1.6;

/** 屬性上下限，來源：main `K5` / `recomputeStats` */
export const MAX_DAMAGE_REDUCTION = 0.6;
export const MAX_TOTAL_COMBAT_REDUCTION = 0.75; // hurtPlayer `Math.min(Math.max(.75, brace), ...)`
export const MAX_FLEE_CHANCE = 0.5;
export const MAX_CHEST_DISCOUNT = 0.6;
export const MIN_PLAYER_MAX_HP = 30;
export const BERSERK_HP_MULT = 0.4; // MJ `t.berserk>0&&(t.maxHp*=.4)`
export const LOW_HP_THRESHOLD = 0.4; // lowHp `hp < maxHp * .4`

/** 詠唱 DEX 減免分母，來源：soul_linker `OP={single:100,area:150}`, `VP(t,e,a)`（已移至 @entities/character）。 */
export { CAST_DEX_DIVISOR, castTimeSeconds, hasteFactor } from '@entities/character';

/** 局內屬性遞減曲線（[膝點, 漸近上限]），來源：soul_linker `Ap, pd, BP, wU` */
export const DIMINISH_SKILL_MODS: Readonly<Record<'dmg' | 'poison' | 'cd', readonly [number, number]>> = {
  dmg: [2, 4],
  poison: [2, 4],
  cd: [0.5, 1.2],
};
export const DIMINISH_PASSIVE_STATS: Readonly<
  Record<'damageMult' | 'critMult' | 'haste' | 'expMult' | 'maxHp', readonly [number, number]>
> = {
  damageMult: [2, 4],
  critMult: [2, 4],
  haste: [0.8, 1.7],
  expMult: [0.5, 2],
  maxHp: [1, 3],
};
export const DIMINISH_AREA_RUN: readonly [number, number] = [0.7, 2]; // BP
export const DIMINISH_REACH_SPEED_CAP = 2; // wU

/** 雙重施法回音延遲（秒），來源：soul_linker `XU` */
export const DOUBLE_CAST_ECHO_DELAY_SEC = 0.25;

// ── 再生、受擊與死亡計時常數（main-B5fPZH1M.js） ─────────────────────────────

/** 每 5 秒固定回復週期，來源：main `mM=5` */
export const REGEN5_INTERVAL_SEC = 5;
/** 靜止判定門檻（秒），來源：main `stillTime>.5` */
export const STILL_THRESHOLD_SEC = 0.5;
/** 角色死亡後進入結算畫面延遲（秒），來源：main `deathTimer=1.4` */
export const DEATH_TRANSITION_SEC = 1.4;
/** 怪物近戰攻擊冷卻（秒），來源：main `p.attackCd=1.4` */
export const MONSTER_MELEE_COOLDOWN_SEC = 1.4;
/** 選卡後短暫護盾無敵時間（秒），來源：main `pickShield(1.5)` */
export const PICKER_SHIELD_SEC = 1.5;
/** 復活擊退半徑與擊退強度，來源：main `hurtPlayer` `enemiesInRadius(200)` `knock:400` */
export const REVIVE_KNOCKBACK_RADIUS = 200;
export const REVIVE_KNOCKBACK_FORCE = 400;
/** DoT 結算週期（秒），來源：main `updateEnemies` `>=.5` */
export const DOT_TICK_INTERVAL_SEC = 0.5;
/** 流血持續時間（秒），來源：main `bleedUntil=this.time+3` */
export const BLEED_DURATION_SEC = 3;
/** 流血吸血每秒上限占最大 HP 比例，來源：main `v7=.1` */
export const BLEED_HEAL_CAP_PER_SEC_PCT = 0.1;
/** 傷害隨機浮動範圍 [0.9, 1.1]，來源：main `damageEnemy` `(.9+ge()*.2)` */
export const DAMAGE_VARIANCE_MIN = 0.9;
export const DAMAGE_VARIANCE_SPAN = 0.2;
/** 對 Boss 的毒傷係數，來源：main `JE`（約 0.4） */
export const BOSS_POISON_MULT = 0.4;

// ── 波次、精英、獸潮、MVP 與 Tier 3 修飾詞常數 ──────────────────────────────

/** 預設精英間隔（秒），來源：main `l0=45` */
export const DEFAULT_ELITE_INTERVAL_SEC = 45;
/** 預設獸潮間隔（秒），來源：main `r0=120` */
export const DEFAULT_HORDE_INTERVAL_SEC = 120;
/** 開場 30 秒刷怪漸進暖機（20% → 100%），來源：main `rM=30, lM=.2` */
export const SPAWN_WARMUP_SEC = 30;
export const SPAWN_WARMUP_MIN_RATIO = 0.2;
/** 獸潮怪物移速倍率，來源：main `cM=.5` */
export const HORDE_SPEED_MULT = 0.5;
/** 原作戰鬥 HUD 的 announce() 在 2,800 ms 後淡出。 */
export const HORDE_ANNOUNCE_MS = 2800;
/** 非無盡模式普通關卡怪物血量全域微調，來源：main `spawnEnemy` `u.maxHp*.95` */
export const NON_ENDLESS_HP_FACTOR = 0.95;
/** 預設關卡 HP 隨時間成長分母（秒），來源：main `script.hpGrowth??240` */
export const DEFAULT_HP_GROWTH_SEC = 240;
/** MVP 登場後的狂暴／限時秒數，來源：soul_linker `xX=120`（main `tb`） */
export const MVP_TIMED_WINDOW_SEC = 120;
/** 擊敗最終 MVP 後拾取戰利品寬限秒數，來源：soul_linker `_X=15`（main `ny`） */
export const VICTORY_LOOT_GRACE_SEC = 15;
/** 精英怪 EXP 倍率，來源：main `killEnemy` `e.elite?5:1` */
export const ELITE_EXP_MULT = 5;

/** Tier 3 修飾詞常數，來源：main `Ep, Mo, Au` */
export const T3_BOSS_UP = { hp: 1.75, dmg: 1.5, cadence: 1.2 } as const;
export const T3_REVENGE = { chance: 0.1, radius: 160, heal: 0.3, buff: 0.22, secs: 5 } as const;
export const T3_TOTEM = { every: 10, buff: 0.25, armor: 0.25, secs: 5 } as const;

// ── 掉落、寶箱、拾取與磁鐵常數 ──────────────────────────────────────────────

/** 拾取物吸附速度（一般 / 全圖吸鐵），來源：main `updatePickups` `i.vacuum?1100:420` */
export const PICKUP_MAGNET_SPEED = 420;
export const PICKUP_VACUUM_SPEED = 1100;
/** 拾取接觸判定距離，來源：main `u-m<18`、寶箱 `c<1156` (34px) */
export const PICKUP_COLLECT_RADIUS = 18;
export const CHEST_OPEN_RADIUS = 34;

/** 卡片基礎掉落率，來源：soul_linker `JX={boss:.01,mob:.001}` */
export const CARD_DROP_RATE_BOSS = 0.01;
export const CARD_DROP_RATE_MOB = 0.001;
/** 裝備掉落全域倍率與公式常數，來源：soul_linker `cw=ln(2), JO=ln(2000), QO=.05, uw=3` */
export const GEAR_DROP_RATE_MIN_LOG = Math.log(2);
export const GEAR_DROP_RATE_MAX_LOG = Math.log(2000);
export const GEAR_DROP_BOSS_WEAPON_BASE = 0.05;
export const GEAR_DROP_GLOBAL_MULT = 3;

/**
 * 首領裝備單次擲骰的機率上限（使用者 2026-12-09：「首領不是必掉裝備」）。
 * 原作難度倍率會直接把 `ry * dropMult` 推到 1 以上，讓高難度首領每隻必掉；
 * 新版保留難度加成，但把首領單次擲骰限制在 90%，確保首領仍可能不掉裝備。
 */
export const BOSS_GEAR_CHANCE_MAX = 0.9;

/**
 * 原作本體 0 傷害、只提供控制、增益、召喚或輔助效果的技能。
 * `skill-specs.data.json` 的 `dmgBase` 都是 0，執行器不可套用舊版 14 點退回傷害
 * （使用者 2026-12-09：「冰凍術是不是有傷害？」）。二轉技能等原作有傷害、
 * 只是資料省略 `dmgBase` 的技能不在這份清單，仍保留退回傷害。
 * 對照：`soul_linker` 的 `Ye("frost_diver"…, dmg:F(0))`、`Ye("provoke"…, dmg:F(0))`，
 * 其餘為 buff／control／zone 的專屬處理器（sanctuary、volcano、deluge 等）。
 * Vending 的爆炸、Heal 對不死系的傷害與 Hindsight 觸發的自動念咒仍屬原作傷害，不列入。
 */
export const ZERO_DAMAGE_SKILL_IDS: ReadonlySet<string> = new Set([
  'frost_diver', 'provoke', 'detecting', 'sandman', 'lullaby', 'lokis_veil', 'divest_weapon',
  'sanctuary', 'shadowstep', 'enchant_poison', 'warmth_sun',
  'volcano', 'deluge', 'graffiti', 'abracadabra', 'call_homunculus', 'summon_flora',
]);
/** 普通怪掉錢／掉寶箱／掉磁鐵／掉肉機率，來源：main `killEnemy` */
export const MOB_ZENY_DROP_CHANCE = 0.22;
export const MOB_CHEST_DROP_CHANCE = 0.0025; // f7
export const MOB_MAGNET_DROP_CHANCE = 0.0005; // p7
export const ELITE_MAGNET_DROP_CHANCE = 0.1; // m7
export const MOB_MEAT_DROP_CHANCE = 0.015; // S7
export const MEAT_PITY_INTERVAL_SEC = 45; // E7
export const MEAT_STORY_PITY_INTERVAL_SEC = 25; // A7
export const MEAT_BASE_HEAL = 30; // $7
/** Tier 3 寶石掉落機率（Boss 擊殺） */
export const BOSS_JEWEL_DROP_CHANCE = 0.35;

/** 品質最低門檻，來源：soul_linker `qJ=1, TU=2, zU=3, ml=4` */
export const QUALITY_UNCOMMON = 1;
export const QUALITY_RARE = 2;
export const QUALITY_EPIC = 3;
export const QUALITY_LEGENDARY = 4;

// ── 經驗值與結算常數（soul_linker `MX, GQ, OQ` / main `Iw, tR`） ──────────────

/** 角色等級高於怪物等級的經驗衰減，來源：soul_linker `GQ`, `$K=.5, YK=.01` */
export const EXP_OVERLEVEL_BASE = 0.5;
export const EXP_OVERLEVEL_MIN = 0.01;
/** Job EXP 相對 Base EXP 倍率，來源：soul_linker `OQ = .75 * 1.7 = 1.275`（main `NL`） */
export const JOB_EXP_RATIO = 0.75 * 1.7;
/** 超出關卡 Job 等級上限後的衰減底數，來源：main `tR=.1` */
export const JOB_CAP_DECAY_BASE = 0.1;

// ── 連擊系統常數（main `tS, cA, Iz, dA`） ────────────────────────────────────

/** 連擊維持時間（秒），來源：main `tS=3` */
export const COMBO_TIMEOUT_SEC = 3;
/** 每 20 連擊升一階（+10% 經驗／分數倍率），上限 3.0x，來源：main `cA=20, Iz=.1, dA=3` */
export const COMBO_KILLS_PER_TIER = 20;
export const COMBO_BONUS_PER_TIER = 0.1;
export const COMBO_MAX_MULT = 3;
/** 連擊對傷害加成（每階 +3%，上限 +30%） */
export const COMBO_DMG_BONUS_PER_TIER = 0.03;
export const COMBO_MAX_DMG_MULT = 1.3;

// ── 升級系統與稀有度常數（soul_linker `xu, w1, Aw, FJ`） ────────────────────

/** 技能槽位上限（一轉 4 格、二轉 5 格），來源：soul_linker `Aw=4, FJ(rank)` */
export const BASE_SKILL_SLOTS = 4;
export const SECOND_JOB_SKILL_SLOTS = 5;

/** 升級卡 5 階稀有度倍率與基礎權重，來源：soul_linker `cm / w1` */
export const RARITY_UPGRADE_MULTS: readonly number[] = [1, 1.25, 1.5, 2, 3];
export const RARITY_BASE_WEIGHTS: readonly number[] = [55, 26, 12, 5.5, 1.5];

/**
 * 技能傷害升級每階的增加量（普通到傳說依序為 +10%、+20%、+30%、+45%、+60%）。
 *
 * 這是使用者指定的數值（2026-12-08），取代原作以 `xu.dmg.base × cm` 算出的
 * +20%、+25%、+30%、+40%、+60%。其他升級維度仍使用 `RARITY_UPGRADE_MULTS`。
 */
export const DMG_UPGRADE_BY_RARITY: readonly number[] = [0.1, 0.2, 0.3, 0.45, 0.6];

export interface UpgradeAspectSpec {
  readonly base: number;
  readonly max: number;
  readonly int?: boolean;
}

/** 技能升級維度參數，來源：soul_linker `xu` */
export const UPGRADE_ASPECT_SPECS: Readonly<Record<keyof BattleSkillModDelta, UpgradeAspectSpec>> = {
  dmg: { base: 0.2, max: Number.POSITIVE_INFINITY },
  cd: { base: 0.06, max: Number.POSITIVE_INFINITY },
  area: { base: 0.12, max: 2 },
  reach: { base: 0.12, max: 2 },
  count: { base: 1, max: 10, int: true },
  targets: { base: 1, max: 4, int: true },
  pierce: { base: 0.02, max: 0.75 },
  speed: { base: 0.15, max: 2 },
  duration: { base: 0.25, max: 4 },
  effect: { base: 1, max: Number.POSITIVE_INFINITY },
};

// ── 武器類型對應基礎普攻技能表（soul_linker `oK`） ──────────────────────────

export const WEAPON_TYPE_TO_BASIC_SKILL: Readonly<Record<string, string>> = {
  활: 'atk_bow',
  권총: 'atk_gun',
  라이플: 'atk_gun',
  샷건: 'atk_gun',
  수리검: 'atk_shuriken',
  롯드: 'atk_rod',
  검: 'atk_sword',
  양손검: 'atk_twohand',
  창: 'atk_spear',
  양손창: 'atk_lance',
  양손도끼: 'atk_axe2',
  단검: 'atk_dagger',
  클럽: 'atk_blunt',
  도끼: 'atk_axe',
  카타르: 'atk_katar',
  너클: 'atk_knuckle',
  책: 'atk_book',
  악기: 'atk_instrument',
  채찍: 'atk_whip',
};

// ── 對 Boss 技能傷害修正係數表（soul_linker `MQ / CQ`） ─────────────────────

export const BOSS_SKILL_DAMAGE_SCALE: Readonly<Record<string, number>> = {
  bash: 0.65,
  envenom: 0.65,
  throw_stone: 0.65,
  mammonite: 0.65,
  double_strafe: 0.35,
  holy_smite: 0.35,
  ruwach: 0.35,
  heel_drop: 0.35,
  triple_action: 0.35,
  tracking: 0.35,
  firebolt: 0.4,
  coldbolt: 0.4,
  lightning: 0.4,
  soul_strike: 0.4,
  holy_light: 0.65,
  sight: 0.4,
  thunderstorm: 0.4,
  arrow_rain: 0.4,
  decrease_agi: 0.4,
  tornado_kick: 0.4,
  roundhouse: 0.4,
  flaming_petals: 0.4,
  lightning_strike: 0.4,
  spread_attack: 0.4,
  desperado: 0.4,
  ground_drift: 0.4,
  meteor_storm: 0.4,
  fire_pillar: 0.4,
  frost_nova: 0.4,
  storm_gust: 0.4,
  lord_of_vermilion: 0.4,
  heavens_drive: 0.4,
  dissonance: 0.4,
  benedictio: 0.4,
  magnus_exorcismus: 0.4,
  full_moon_kick: 0.4,
  magnum: 0.55,
  sword_dance: 0.55,
  provoke: 0.55,
  demoralizing_shout: 0.55,
  fan_of_knives: 0.55,
  zeny_rain: 0.55,
  grand_cross: 0.55,
  raid: 0.55,
  axe_tornado: 0.55,
  rush_quake: 0.55,
  greed: 0.55,
  ore_discovery: 0.55,
  cart_revolution: 0.8,
};

export const BOSS_BASIC_SWORD_LINE_SCALE = 0.65; // CQ.sword
export const BOSS_BASIC_SHADOW_SCALE = 0.2; // CQ.shadow
export const BOSS_BASIC_SCALED_JOBS: readonly string[] = ['swordsman', 'archer']; // CQ.jobs

// ── 屬性剋制表（main `a8=1.5, s8=.75, vv, yA, wS`） ──────────────────────────

export const ELEMENT_ADVANTAGE_MULT = 1.5;
export const ELEMENT_SAME_RESIST_MULT = 0.75;

const ELEMENT_STRENGTHS: Readonly<Record<string, readonly string[]>> = {
  water: ['fire'],
  fire: ['earth'],
  earth: ['wind'],
  wind: ['water'],
  holy: ['shadow', 'undead'],
  ghost: ['ghost'],
};

const ELEMENT_SELF_RESIST = new Set(['water', 'fire', 'earth', 'wind', 'holy']);

// ── 純數學公式函式 ──────────────────────────────────────────────────────────

/** 素質超過 50 點後的平方根軟上限（soul_linker `P0`） */
export function effectivePrimaryStat(stat: number): number {
  const excess = stat - STAT_SOFTCAP_START;
  if (excess <= 0) return stat;
  return STAT_SOFTCAP_START + 2 * STAT_SOFTCAP_CURVE * (Math.sqrt(1 + excess / STAT_SOFTCAP_CURVE) - 1);
}

/** 攻擊力／魔攻威力曲線（soul_linker `xr(atk, rank, k)`） */
export function powerCurve(atk: number, rank = 1, jobScale = 1): number {
  const ratio = Math.max(0, atk) / POWER_CURVE_DIVISOR;
  const coeff = POWER_CURVE_RANK_COEFF[rank] ?? 0.045;
  const exp = POWER_CURVE_RANK_EXP[rank] ?? 2;
  const value = 1 + ratio ** exp * coeff * jobScale;
  if (rank > 1) {
    return Math.max(value, POWER_CURVE_RANK_JUMP * powerCurve(atk, rank - 1, jobScale));
  }
  return value;
}

/** DEF 轉減傷比例（soul_linker `xJ(def)`） */
export function defToDr(def: number): number {
  return def > 0 ? def / (def + DEF_REDUCTION_DIVISOR) : 0;
}

/** 加速／詠唱速率轉冷卻係數（soul_linker `sf(h)`，已移至 @entities/character）。 */

/** 遞減曲線（soul_linker `li(v, [knee, cap])`） */
export function diminishCurve(value: number, curve: readonly [number, number]): number {
  const excess = value - curve[0];
  if (excess <= 0) return value;
  return curve[0] + excess / (1 + excess / (curve[1] - curve[0]));
}

/** 局內射程／移速遞減曲線（soul_linker `xw(v)`） */
export function diminishRunStat(value: number): number {
  return value > 0 ? value / (1 + value / DIMINISH_REACH_SPEED_CAP) : value;
}

/**
 * 計算局內升下一等所需經驗。新局調降前期門檻，並在 Lv.25 接回原作 MX。
 * 載入舊紀錄時傳入 false，保留整條原作曲線。
 */
export function expRequiredForLevel(level: number, earlyExpRules = true): number {
  const raw = 6 + level * 7 + level * level * 0.8;
  const originalRamp = Math.min(1, 0.35 + (0.65 * (level - 1)) / 24);
  if (!earlyExpRules || level >= 25) return Math.max(4, Math.ceil(raw * originalRamp));
  if (level <= 1) return 3;

  // Lv.21 至 Lv.24 逐步回到原作經驗曲線，避免在 Lv.25 突然拉開門檻。
  const earlyRamp = 0.2 + (0.8 * (level - 1)) / 30;
  const transition = Math.max(0, (level - 20) / 5);
  return Math.ceil(raw * (earlyRamp + (originalRamp - earlyRamp) * transition));
}

/** 角色等級壓制怪物等級的 Base EXP 懲罰倍率（soul_linker `GQ` / main `eb`） */
export function levelDiffExpPenalty(charLevel: number, monsterLevel: number): number {
  const diff = charLevel - monsterLevel;
  if (diff <= 0) return 1;
  return Math.max(EXP_OVERLEVEL_MIN, EXP_OVERLEVEL_BASE ** diff);
}

/** 寶箱開啟 Zeny 費用（main `Co.chestCost`） */
export function chestCostFormula(
  chestsOpened: number,
  chestDiscount: number,
  arenaFixedCost?: number,
): number {
  if (arenaFixedCost !== undefined) return arenaFixedCost;
  const discount = Math.min(MAX_CHEST_DISCOUNT, Math.max(0, chestDiscount));
  return Math.round((30 + 25 * chestsOpened + 1.5 * chestsOpened * chestsOpened) * (1 - discount));
}

/** 依關卡取得開箱價格。MVP 競技場固定收 1 Zeny，其他關卡套用開箱次數與折扣。 */
export function battleChestCost(stageId: string, chestsOpened: number, chestDiscount: number): number {
  return chestCostFormula(chestsOpened, chestDiscount, stageId === 'mvp_arena' ? 1 : undefined);
}

/** 裝備掉落機率公式（soul_linker `QX(itemId, rate, isBoss)`） */
export function gearDropRate(
  rate: number,
  isBoss: boolean,
  isWeaponOrMagicBase: boolean,
): number {
  if (isBoss && isWeaponOrMagicBase) {
    return GEAR_DROP_BOSS_WEAPON_BASE * GEAR_DROP_GLOBAL_MULT;
  }
  const safeRate = Math.max(1, rate);
  const s = Math.min(
    1,
    Math.max(0, (Math.log(safeRate) - GEAR_DROP_RATE_MIN_LOG) / (GEAR_DROP_RATE_MAX_LOG - GEAR_DROP_RATE_MIN_LOG)),
  );
  const base = isBoss ? 0.1 + 0.05 * s : 0.00015 + 0.00015 * s;
  return base * GEAR_DROP_GLOBAL_MULT;
}

/** 整數型升級卡（count / targets）依稀有度回傳增量（soul_linker `YP`） */
export function integerAspectGain(rarity: number): number {
  return rarity >= 4 ? 3 : rarity >= 3 ? 2 : 1;
}

/** 依稀有度與探索度（discovery）計算權重表（soul_linker `LJ + RU`） */
export function computeRarityWeights(
  minRarity: number,
  discovery: number,
  easyMode = false,
): number[] {
  const d = Math.max(0, discovery);
  const eff = d / (1 + d);
  const weights = RARITY_BASE_WEIGHTS.map((w, r) => (r >= minRarity ? w * (1 + eff) ** r : 0));
  if (easyMode && weights.length >= 5) {
    // 簡易模式大幅壓低傳說／史詩權重
    weights[3] = (weights[3] ?? 0) * 0.5;
    weights[4] = (weights[4] ?? 0) * 0.25;
  }
  return weights;
}

const VALID_MONSTER_ELEMENTS: ReadonlySet<string> = new Set(MONSTER_ELEMENTS);

/**
 * 依攻擊屬性與怪物 ID 查詢屬性相剋倍率：
 * - 非擴充模式（`expandedContent = false`）：維持原作 `wS`（`main-B5fPZH1M.js` `@468591`：`1.5× / 0.75× / 1×`，`ink_snake`／`ink_serpent` 為 `1`）。
 * - 擴充模式（`expandedContent = true`）：改用 `@entities/monster` 的 RO 10×10×4 相剋表與怪物屬性等級。
 */
export function elementalMultiplier(
  attackElement: string,
  monsterDefId: string,
  expandedContent = false,
): number {
  if (expandedContent) {
    const info = getMonsterAttributes(monsterDefId) ?? getOriginalMonsterAttributes(monsterDefId);
    if (!info) return 1;
    const attackEl: MonsterElement =
      attackElement && VALID_MONSTER_ELEMENTS.has(attackElement)
        ? (attackElement as MonsterElement)
        : 'neutral';
    return elementMultiplier(attackEl, info.element, info.elementLevel);
  }
  if (!attackElement || attackElement === 'neutral') return 1;
  const info = getOriginalMonsterAttributes(monsterDefId);
  if (!info) return 1;
  const targetElem = info.element;
  const strongAgainst = ELEMENT_STRENGTHS[attackElement];
  if (strongAgainst && strongAgainst.includes(targetElem)) {
    return ELEMENT_ADVANTAGE_MULT;
  }
  if (attackElement === targetElem && ELEMENT_SELF_RESIST.has(attackElement)) {
    return ELEMENT_SAME_RESIST_MULT;
  }
  return 1;
}

/** 連擊經驗／分數倍率（main `aS`） */
export function comboExpMultiplier(comboCount: number): number {
  return Math.min(COMBO_MAX_MULT, 1 + Math.floor(comboCount / COMBO_KILLS_PER_TIER) * COMBO_BONUS_PER_TIER);
}

/** 連擊傷害倍率 */
export function comboDamageMultiplier(comboCount: number): number {
  return Math.min(COMBO_MAX_DMG_MULT, 1 + Math.floor(comboCount / COMBO_KILLS_PER_TIER) * COMBO_DMG_BONUS_PER_TIER);
}

/** 依武器類型字串解析普攻技能 ID（soul_linker `SQ`） */
export function resolveBasicSkillId(weaponType?: string): string {
  if (!weaponType) return 'atk_fist';
  return WEAPON_TYPE_TO_BASIC_SKILL[weaponType] ?? 'atk_fist';
}

/** 技能槽位上限（soul_linker `FJ`） */
export function maxSkillSlotsForRank(rank: number): number {
  return rank >= 2 ? SECOND_JOB_SKILL_SLOTS : BASE_SKILL_SLOTS;
}

/** 單一技能空增量物件（soul_linker `LU`） */
export function createEmptySkillMod(): BattleSkillModDelta {
  return {
    dmg: 0,
    cd: 0,
    area: 0,
    reach: 0,
    count: 0,
    targets: 0,
    pierce: 0,
    speed: 0,
    duration: 0,
    effect: 0,
  };
}
