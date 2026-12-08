/**
 * 全 199 技能（179 個 Ae/Ye/Ct/YT 技能＋20 個武器普攻）原作註冊對照與特化行為參數表。
 * 來源：build/soul_linker-JI7_ZzFw.js（Build 7e733d390）。
 */

/** 原作註冊時識別技能來源的代碼。 */
export const SkillRegKind = {
  Ae: 'Ae',
  Ye: 'Ye',
  Ct: 'Ct',
  Yt: 'YT',
  Basic: 'basic',
} as const;
/** 由 SkillRegKind 常數取得原作註冊代碼。 */
export type SkillRegKind = (typeof SkillRegKind)[keyof typeof SkillRegKind];

export interface SkillRegistryEntry {
  readonly id: string;
  readonly kind: 'weapon' | 'passive';
  readonly regKind: SkillRegKind;
  readonly bundlePos: number;
  readonly className: string;
  readonly isCustomOnFire: boolean;
  readonly conePct?: number;
  readonly coneDeg?: number;
  readonly slamRadius?: number;
  readonly stagger?: number;
  readonly zoneSlow?: boolean;
  readonly needEnemies?: boolean;
  readonly lowHpThreshold?: number;
}

export const SKILL_REGISTRY: Readonly<Record<string, SkillRegistryEntry>> = {
  "bash": {
    "id": "bash",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2682244,
    "className": "Kt",
    "isCustomOnFire": false,
    "slamRadius": 70
  },
  "magnum": {
    "id": "magnum",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2684674,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "sword_dance": {
    "id": "sword_dance",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2685137,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "provoke": {
    "id": "provoke",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2685871,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "demoralizing_shout": {
    "id": "demoralizing_shout",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2686367,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "shield_bash": {
    "id": "shield_bash",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2686935,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "sword_mastery": {
    "id": "sword_mastery",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2687892,
    "className": "passive",
    "isCustomOnFire": false
  },
  "two_hand": {
    "id": "two_hand",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2687987,
    "className": "passive",
    "isCustomOnFire": false
  },
  "endure": {
    "id": "endure",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2688090,
    "className": "ba",
    "isCustomOnFire": true
  },
  "hp_recovery": {
    "id": "hp_recovery",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2688664,
    "className": "ba",
    "isCustomOnFire": true
  },
  "auto_berserk": {
    "id": "auto_berserk",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2689198,
    "className": "passive",
    "isCustomOnFire": false
  },
  "firebolt": {
    "id": "firebolt",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2689629,
    "className": "kt",
    "isCustomOnFire": false
  },
  "coldbolt": {
    "id": "coldbolt",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2690110,
    "className": "kt",
    "isCustomOnFire": false
  },
  "lightning": {
    "id": "lightning",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2690654,
    "className": "kt",
    "isCustomOnFire": false
  },
  "soul_strike": {
    "id": "soul_strike",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2691106,
    "className": "kt",
    "isCustomOnFire": false
  },
  "napalm": {
    "id": "napalm",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2691806,
    "className": "kt",
    "isCustomOnFire": false
  },
  "fire_wall": {
    "id": "fire_wall",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2692268,
    "className": "jf",
    "isCustomOnFire": false,
    "zoneSlow": true
  },
  "frost_diver": {
    "id": "frost_diver",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2692848,
    "className": "kt",
    "isCustomOnFire": false
  },
  "sight": {
    "id": "sight",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2693494,
    "className": "M1",
    "isCustomOnFire": false
  },
  "thunderstorm": {
    "id": "thunderstorm",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2694488,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "sp_recovery": {
    "id": "sp_recovery",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2695318,
    "className": "passive",
    "isCustomOnFire": false
  },
  "energy_coat": {
    "id": "energy_coat",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2695421,
    "className": "passive",
    "isCustomOnFire": false
  },
  "stone_curse": {
    "id": "stone_curse",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2695531,
    "className": "passive",
    "isCustomOnFire": false
  },
  "double_strafe": {
    "id": "double_strafe",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2695890,
    "className": "c8",
    "isCustomOnFire": false
  },
  "arrow_shower": {
    "id": "arrow_shower",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2696460,
    "className": "d8",
    "isCustomOnFire": false
  },
  "arrow_rain": {
    "id": "arrow_rain",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2697218,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "retreat": {
    "id": "retreat",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2698001,
    "className": "u8",
    "isCustomOnFire": false
  },
  "arcane_shot": {
    "id": "arcane_shot",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2698745,
    "className": "kt",
    "isCustomOnFire": false
  },
  "fire_arrow": {
    "id": "fire_arrow",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2700448,
    "className": "kt",
    "isCustomOnFire": false
  },
  "arrow_repel": {
    "id": "arrow_repel",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2701421,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "owls_eye": {
    "id": "owls_eye",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2701964,
    "className": "passive",
    "isCustomOnFire": false
  },
  "vultures_eye": {
    "id": "vultures_eye",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2702067,
    "className": "passive",
    "isCustomOnFire": false
  },
  "concentration": {
    "id": "concentration",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2702217,
    "className": "ba",
    "isCustomOnFire": true
  },
  "making_arrow": {
    "id": "making_arrow",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2702864,
    "className": "passive",
    "isCustomOnFire": false
  },
  "heal": {
    "id": "heal",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2704238,
    "className": "x9",
    "isCustomOnFire": true
  },
  "holy_light": {
    "id": "holy_light",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2706204,
    "className": "kt",
    "isCustomOnFire": false
  },
  "ruwach": {
    "id": "ruwach",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2707813,
    "className": "S9",
    "isCustomOnFire": false
  },
  "decrease_agi": {
    "id": "decrease_agi",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2708566,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "signum_crucis": {
    "id": "signum_crucis",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2709961,
    "className": "jf",
    "isCustomOnFire": false
  },
  "aqua_benedicta": {
    "id": "aqua_benedicta",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2711279,
    "className": "jf",
    "isCustomOnFire": false
  },
  "blessing": {
    "id": "blessing",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2713734,
    "className": "ba",
    "isCustomOnFire": true
  },
  "holy_smite": {
    "id": "holy_smite",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2714091,
    "className": "kt",
    "isCustomOnFire": false
  },
  "increase_agi": {
    "id": "increase_agi",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2715244,
    "className": "passive",
    "isCustomOnFire": false
  },
  "angelus": {
    "id": "angelus",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2715374,
    "className": "passive",
    "isCustomOnFire": false
  },
  "divine_protection": {
    "id": "divine_protection",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2715455,
    "className": "passive",
    "isCustomOnFire": false
  },
  "demon_bane": {
    "id": "demon_bane",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2715604,
    "className": "passive",
    "isCustomOnFire": false
  },
  "envenom": {
    "id": "envenom",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2715723,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "sand_attack": {
    "id": "sand_attack",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2716307,
    "className": "Kt",
    "isCustomOnFire": false,
    "conePct": 1
  },
  "throw_stone": {
    "id": "throw_stone",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2716806,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "hiding": {
    "id": "hiding",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2718380,
    "className": "ba",
    "isCustomOnFire": true
  },
  "poison_bomb": {
    "id": "poison_bomb",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2719427,
    "className": "kt",
    "isCustomOnFire": false
  },
  "shadowstep": {
    "id": "shadowstep",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2720569,
    "className": "ba",
    "isCustomOnFire": true
  },
  "fan_of_knives": {
    "id": "fan_of_knives",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2722926,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "caltrops": {
    "id": "caltrops",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2724235,
    "className": "jf",
    "isCustomOnFire": false
  },
  "double_attack": {
    "id": "double_attack",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2724648,
    "className": "passive",
    "isCustomOnFire": false
  },
  "improve_dodge": {
    "id": "improve_dodge",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2724754,
    "className": "passive",
    "isCustomOnFire": false
  },
  "steal": {
    "id": "steal",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2724882,
    "className": "passive",
    "isCustomOnFire": false
  },
  "mammonite": {
    "id": "mammonite",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2725395,
    "className": "kt",
    "isCustomOnFire": false
  },
  "cart_revolution": {
    "id": "cart_revolution",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2725981,
    "className": "kt",
    "isCustomOnFire": false
  },
  "crazy_uproar": {
    "id": "crazy_uproar",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2727334,
    "className": "ba",
    "isCustomOnFire": true
  },
  "overcharge": {
    "id": "overcharge",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2727894,
    "className": "passive",
    "isCustomOnFire": false
  },
  "discount": {
    "id": "discount",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2727984,
    "className": "passive",
    "isCustomOnFire": false
  },
  "enlarge_weight": {
    "id": "enlarge_weight",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2728212,
    "className": "ba",
    "isCustomOnFire": true,
    "lowHpThreshold": 0.2
  },
  "zeny_rain": {
    "id": "zeny_rain",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2729164,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "cart_rush": {
    "id": "cart_rush",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2730329,
    "className": "ba",
    "isCustomOnFire": true
  },
  "vending": {
    "id": "vending",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2732472,
    "className": "ba",
    "isCustomOnFire": true
  },
  "pushcart": {
    "id": "pushcart",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2735000,
    "className": "passive",
    "isCustomOnFire": false
  },
  "tornado_kick": {
    "id": "tornado_kick",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2735123,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "heel_drop": {
    "id": "heel_drop",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2735393,
    "className": "kt",
    "isCustomOnFire": false
  },
  "roundhouse": {
    "id": "roundhouse",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2735677,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "counter_kick": {
    "id": "counter_kick",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2735922,
    "className": "nk",
    "isCustomOnFire": false
  },
  "sprint": {
    "id": "sprint",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2736280,
    "className": "ba",
    "isCustomOnFire": true
  },
  "peaceful_break": {
    "id": "peaceful_break",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2736571,
    "className": "passive",
    "isCustomOnFire": false
  },
  "kihop": {
    "id": "kihop",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2736695,
    "className": "passive",
    "isCustomOnFire": false
  },
  "mild_wind": {
    "id": "mild_wind",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2736774,
    "className": "passive",
    "isCustomOnFire": false
  },
  "shuriken": {
    "id": "shuriken",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2736902,
    "className": "Gt",
    "isCustomOnFire": false,
    "stagger": 0.06
  },
  "kunai": {
    "id": "kunai",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2737250,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "huuma": {
    "id": "huuma",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2737596,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "flaming_petals": {
    "id": "flaming_petals",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2737920,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "lightning_strike": {
    "id": "lightning_strike",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2738245,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "dagger_throwing": {
    "id": "dagger_throwing",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2738512,
    "className": "passive",
    "isCustomOnFire": false
  },
  "cicada": {
    "id": "cicada",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2738680,
    "className": "passive",
    "isCustomOnFire": false
  },
  "ninja_soul": {
    "id": "ninja_soul",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2738768,
    "className": "passive",
    "isCustomOnFire": false
  },
  "triple_action": {
    "id": "triple_action",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2738878,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "rapid_shower": {
    "id": "rapid_shower",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2739203,
    "className": "Gt",
    "isCustomOnFire": false,
    "stagger": 0.05
  },
  "spread_attack": {
    "id": "spread_attack",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2739528,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "desperado": {
    "id": "desperado",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2739806,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "ground_drift": {
    "id": "ground_drift",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2740098,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "tracking": {
    "id": "tracking",
    "kind": "weapon",
    "regKind": "Ye",
    "bundlePos": 2740455,
    "className": "kt",
    "isCustomOnFire": false
  },
  "single_action": {
    "id": "single_action",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2740776,
    "className": "passive",
    "isCustomOnFire": false
  },
  "snake_eye": {
    "id": "snake_eye",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2740917,
    "className": "passive",
    "isCustomOnFire": false
  },
  "chain_action": {
    "id": "chain_action",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2741061,
    "className": "passive",
    "isCustomOnFire": false
  },
  "madness_canceller": {
    "id": "madness_canceller",
    "kind": "passive",
    "regKind": "Ct",
    "bundlePos": 2741170,
    "className": "passive",
    "isCustomOnFire": false
  },
  "atk_bow": {
    "id": "atk_bow",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2497859,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "atk_gun": {
    "id": "atk_gun",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2497869,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "atk_shuriken": {
    "id": "atk_shuriken",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2497879,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "atk_rod": {
    "id": "atk_rod",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2497894,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "atk_infused": {
    "id": "atk_infused",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2497999,
    "className": "eK",
    "isCustomOnFire": false
  },
  "atk_infused_melee": {
    "id": "atk_infused_melee",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2744030,
    "className": "$T",
    "isCustomOnFire": false,
    "conePct": 1
  },
  "atk_sword": {
    "id": "atk_sword",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2745294,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_twohand": {
    "id": "atk_twohand",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2745436,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_axe": {
    "id": "atk_axe",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2745590,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_axe2": {
    "id": "atk_axe2",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2745752,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_spear": {
    "id": "atk_spear",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2745939,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_lance": {
    "id": "atk_lance",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2746092,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_dagger": {
    "id": "atk_dagger",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2722331,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_blunt": {
    "id": "atk_blunt",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2746407,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_fist": {
    "id": "atk_fist",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2746560,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_katar": {
    "id": "atk_katar",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2746695,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_knuckle": {
    "id": "atk_knuckle",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2746874,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_book": {
    "id": "atk_book",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2747018,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "atk_instrument": {
    "id": "atk_instrument",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2497904,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "atk_whip": {
    "id": "atk_whip",
    "kind": "weapon",
    "regKind": "basic",
    "bundlePos": 2747439,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "peco": {
    "id": "peco",
    "kind": "passive",
    "regKind": "YT",
    "bundlePos": 2818469,
    "className": "passive",
    "isCustomOnFire": false
  },
  "brandish_spear": {
    "id": "brandish_spear",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2825827,
    "className": "Kt",
    "isCustomOnFire": false,
    "conePct": 1
  },
  "charge_attack": {
    "id": "charge_attack",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2826284,
    "className": "ba",
    "isCustomOnFire": true
  },
  "pierce": {
    "id": "pierce",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2827521,
    "className": "kt",
    "isCustomOnFire": false
  },
  "spear_boomerang": {
    "id": "spear_boomerang",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2827876,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "auto_counter": {
    "id": "auto_counter",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2828340,
    "className": "nk",
    "isCustomOnFire": false
  },
  "bowling_bash": {
    "id": "bowling_bash",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2828709,
    "className": "ba",
    "isCustomOnFire": true
  },
  "spear_quicken": {
    "id": "spear_quicken",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2837349,
    "className": "ba",
    "isCustomOnFire": true
  },
  "shield_charge": {
    "id": "shield_charge",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2837878,
    "className": "ba",
    "isCustomOnFire": true
  },
  "holy_cross": {
    "id": "holy_cross",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2839030,
    "className": "kt",
    "isCustomOnFire": false
  },
  "grand_cross": {
    "id": "grand_cross",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2839473,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "shield_boomerang": {
    "id": "shield_boomerang",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2840103,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "auto_guard": {
    "id": "auto_guard",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2840699,
    "className": "ba",
    "isCustomOnFire": true
  },
  "meteor_storm": {
    "id": "meteor_storm",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2849231,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "fire_pillar": {
    "id": "fire_pillar",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2849875,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "frost_nova": {
    "id": "frost_nova",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2850392,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "storm_gust": {
    "id": "storm_gust",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2850969,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "jupitel_thunder": {
    "id": "jupitel_thunder",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2851613,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "lord_of_vermilion": {
    "id": "lord_of_vermilion",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2852145,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "volcano": {
    "id": "volcano",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2859642,
    "className": "ba",
    "isCustomOnFire": true
  },
  "deluge": {
    "id": "deluge",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2860310,
    "className": "ba",
    "isCustomOnFire": true
  },
  "earth_spike": {
    "id": "earth_spike",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2861042,
    "className": "kt",
    "isCustomOnFire": false
  },
  "heavens_drive": {
    "id": "heavens_drive",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2861544,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "hindsight": {
    "id": "hindsight",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2862023,
    "className": "ba",
    "isCustomOnFire": true
  },
  "abracadabra": {
    "id": "abracadabra",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2863306,
    "className": "ba",
    "isCustomOnFire": true
  },
  "blitz_beat": {
    "id": "blitz_beat",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2872092,
    "className": "ba",
    "isCustomOnFire": true
  },
  "detecting": {
    "id": "detecting",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2872820,
    "className": "ba",
    "isCustomOnFire": true
  },
  "claymore_trap": {
    "id": "claymore_trap",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2873598,
    "className": "ba",
    "isCustomOnFire": true
  },
  "sandman": {
    "id": "sandman",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2874704,
    "className": "ba",
    "isCustomOnFire": true
  },
  "beast_strafing": {
    "id": "beast_strafing",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2875676,
    "className": "Gt",
    "isCustomOnFire": false,
    "stagger": 0.1
  },
  "phantasmic_arrow": {
    "id": "phantasmic_arrow",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2876121,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "arrow_vulcan": {
    "id": "arrow_vulcan",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2888951,
    "className": "Gt",
    "isCustomOnFire": false,
    "stagger": 0.06
  },
  "dissonance": {
    "id": "dissonance",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2889357,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "lullaby": {
    "id": "lullaby",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2889792,
    "className": "ba",
    "isCustomOnFire": true
  },
  "lokis_veil": {
    "id": "lokis_veil",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2890321,
    "className": "ba",
    "isCustomOnFire": true
  },
  "drum_battlefield": {
    "id": "drum_battlefield",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2891003,
    "className": "ba",
    "isCustomOnFire": true
  },
  "siegfried": {
    "id": "siegfried",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2891477,
    "className": "ba",
    "isCustomOnFire": true
  },
  "sanctuary": {
    "id": "sanctuary",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2899513,
    "className": "ba",
    "isCustomOnFire": true
  },
  "safety_wall": {
    "id": "safety_wall",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2900332,
    "className": "ba",
    "isCustomOnFire": true
  },
  "benedictio": {
    "id": "benedictio",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2900749,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "magnus_exorcismus": {
    "id": "magnus_exorcismus",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2901219,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "impositio": {
    "id": "impositio",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2901712,
    "className": "ba",
    "isCustomOnFire": true
  },
  "magnificat": {
    "id": "magnificat",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2902079,
    "className": "ba",
    "isCustomOnFire": true
  },
  "call_spirits": {
    "id": "call_spirits",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2910169,
    "className": "M1",
    "isCustomOnFire": false
  },
  "finger_offensive": {
    "id": "finger_offensive",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2910594,
    "className": "Gt",
    "isCustomOnFire": false,
    "stagger": 0.08
  },
  "chain_combo": {
    "id": "chain_combo",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2911055,
    "className": "kt",
    "isCustomOnFire": false
  },
  "combo_finish": {
    "id": "combo_finish",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2911405,
    "className": "kt",
    "isCustomOnFire": false
  },
  "fury": {
    "id": "fury",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2911844,
    "className": "ba",
    "isCustomOnFire": true
  },
  "asura_strike": {
    "id": "asura_strike",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2912254,
    "className": "kt",
    "isCustomOnFire": false
  },
  "sonic_blow": {
    "id": "sonic_blow",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2919822,
    "className": "kt",
    "isCustomOnFire": false
  },
  "grimtooth": {
    "id": "grimtooth",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2920229,
    "className": "Kt",
    "isCustomOnFire": false,
    "conePct": 1
  },
  "enchant_poison": {
    "id": "enchant_poison",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2920666,
    "className": "ba",
    "isCustomOnFire": true
  },
  "venom_dust": {
    "id": "venom_dust",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2921077,
    "className": "ba",
    "isCustomOnFire": true
  },
  "cloaking": {
    "id": "cloaking",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2921800,
    "className": "ba",
    "isCustomOnFire": true
  },
  "venom_knife": {
    "id": "venom_knife",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2922307,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "back_stab": {
    "id": "back_stab",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2929790,
    "className": "ba",
    "isCustomOnFire": true
  },
  "raid": {
    "id": "raid",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2930414,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "divest_weapon": {
    "id": "divest_weapon",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2930862,
    "className": "ba",
    "isCustomOnFire": true
  },
  "intimidate": {
    "id": "intimidate",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2931454,
    "className": "kt",
    "isCustomOnFire": false
  },
  "steal_coin": {
    "id": "steal_coin",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2931848,
    "className": "Kt",
    "isCustomOnFire": false
  },
  "graffiti": {
    "id": "graffiti",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2932302,
    "className": "ba",
    "isCustomOnFire": true
  },
  "axe_tornado": {
    "id": "axe_tornado",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2939827,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "axe_boomerang": {
    "id": "axe_boomerang",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2940258,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "weapon_perfection": {
    "id": "weapon_perfection",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2940707,
    "className": "ba",
    "isCustomOnFire": true
  },
  "rush_quake": {
    "id": "rush_quake",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2941173,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "greed": {
    "id": "greed",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2941747,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "ore_discovery": {
    "id": "ore_discovery",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2942316,
    "className": "Cn",
    "isCustomOnFire": false
  },
  "acid_terror": {
    "id": "acid_terror",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2949522,
    "className": "Gt",
    "isCustomOnFire": false
  },
  "demonstration": {
    "id": "demonstration",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2950043,
    "className": "ba",
    "isCustomOnFire": true
  },
  "homunculus": {
    "id": "homunculus",
    "kind": "passive",
    "regKind": "YT",
    "bundlePos": 2950771,
    "className": "passive",
    "isCustomOnFire": false
  },
  "call_homunculus": {
    "id": "call_homunculus",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2950816,
    "className": "ba",
    "isCustomOnFire": true
  },
  "summon_flora": {
    "id": "summon_flora",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2951567,
    "className": "ba",
    "isCustomOnFire": true
  },
  "potion_pitcher": {
    "id": "potion_pitcher",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2952307,
    "className": "ba",
    "isCustomOnFire": true
  },
  "chemical_protection": {
    "id": "chemical_protection",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2953001,
    "className": "ba",
    "isCustomOnFire": true
  },
  "warmth_sun": {
    "id": "warmth_sun",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2961018,
    "className": "ba",
    "isCustomOnFire": true
  },
  "solar_burst": {
    "id": "solar_burst",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2961721,
    "className": "Kt",
    "isCustomOnFire": false,
    "conePct": 1
  },
  "full_moon_kick": {
    "id": "full_moon_kick",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2962138,
    "className": "Ao",
    "isCustomOnFire": false
  },
  "new_moon_kick": {
    "id": "new_moon_kick",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2962570,
    "className": "ba",
    "isCustomOnFire": true
  },
  "falling_star": {
    "id": "falling_star",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2963328,
    "className": "kt",
    "isCustomOnFire": false
  },
  "union": {
    "id": "union",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2963753,
    "className": "ba",
    "isCustomOnFire": true
  },
  "esma": {
    "id": "esma",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2971066,
    "className": "kt",
    "isCustomOnFire": false
  },
  "estin": {
    "id": "estin",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2971500,
    "className": "kt",
    "isCustomOnFire": false
  },
  "estun": {
    "id": "estun",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2971955,
    "className": "kt",
    "isCustomOnFire": false
  },
  "kaizel": {
    "id": "kaizel",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2972414,
    "className": "ba",
    "isCustomOnFire": true
  },
  "kaahi": {
    "id": "kaahi",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2972787,
    "className": "ba",
    "isCustomOnFire": true
  },
  "kaupe": {
    "id": "kaupe",
    "kind": "weapon",
    "regKind": "Ae",
    "bundlePos": 2973179,
    "className": "ba",
    "isCustomOnFire": true
  }
};
