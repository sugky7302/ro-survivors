/**
 * 戰鬥主動／被動技能完整靜態規格（168 主動＋31 被動＝199 技能）。
 * 來源：build/soul_linker-JI7_ZzFw.js（Build 7e733d390），識別名稱：`mod.g`（`we`）。
 */

export type ActiveSkillArchetype =
  | 'single'
  | 'aoe'
  | 'control'
  | 'projectile'
  | 'buff'
  | 'multi'
  | 'zone'
  | 'orbit';

export interface SkillEffectParam {
  readonly key: string;
  readonly base: number;
  readonly step: number;
  readonly max?: number;
}

export interface SkillHitFlags {
  readonly stun?: number;
  readonly freeze?: number;
  readonly slow?: number;
  readonly slowTime?: number;
  readonly burn?: number;
  readonly bleed?: number;
  readonly bleedDps?: number;
  readonly poison?: number;
  readonly poisonDps?: number;
  readonly mark?: number;
  readonly markTime?: number;
  readonly knock?: number;
  readonly pull?: number;
  readonly weak?: number;
  readonly weakTime?: number;
  readonly blind?: number;
  readonly critBonus?: number;
  readonly critDmg?: number;
  readonly frozenBonus?: number;
  readonly undeadMult?: number;
  readonly normalMult?: number;
  readonly [key: string]: number | boolean | string | undefined;
}

export interface ActiveSkillSpec {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly type: ActiveSkillArchetype;
  readonly tags: readonly string[];
  readonly cdBase: number;
  readonly dmgBase: number;
  readonly dmgScale: number;
  readonly castTime: number;
  readonly castKind: 'single' | 'area';
  readonly element: string;
  readonly isBolt: boolean;
  readonly countStep: number;
  readonly basicExp: number;
  readonly noRepeat: boolean;
  readonly needsShield?: boolean;
  readonly weapons?: readonly string[];
  readonly aspects: readonly string[];
  readonly range?: number;
  readonly radius?: number;
  readonly count?: number;
  readonly speed?: number;
  readonly life?: number;
  readonly duration?: number;
  readonly tick?: number;
  readonly ticks?: number;
  readonly pierce?: number;
  readonly burst?: number;
  readonly burstGap?: number;
  readonly spread?: number;
  readonly splash?: number;
  readonly splashPct?: number;
  readonly grow?: number;
  readonly repeatHit?: number;
  readonly aim?: string;
  readonly target?: string;
  readonly sound?: string;
  readonly effects?: readonly SkillEffectParam[];
  readonly hit?: SkillHitFlags;
}

export interface PassiveSkillSpec {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly stats: Readonly<Record<string, number>>;
}

export const ACTIVE_SKILL_SPECS: Readonly<Record<string, ActiveSkillSpec>> = {
  "bash": {
    "id": "bash",
    "name": "狂擊",
    "icon": "sm_bash",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 5,
    "dmgBase": 122.5,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 100,
    "sound": "ef_bash",
    "hit": {
      "sound": "ef_hit2"
    }
  },
  "magnum": {
    "id": "magnum",
    "name": "怒爆",
    "icon": "sm_magnum",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "melee",
      "physical",
      "fire"
    ],
    "cdBase": 10,
    "dmgBase": 36.4,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 143.75,
    "sound": "ef_magnumbreak",
    "hit": {
      "knock": 260
    }
  },
  "sword_dance": {
    "id": "sword_dance",
    "name": "劍舞",
    "icon": "kn_brandishspear",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "melee",
      "physical",
      "neutral"
    ],
    "cdBase": 13,
    "dmgBase": 15.7617,
    "dmgScale": 1.2019,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg",
      "count"
    ],
    "radius": 185,
    "ticks": 3,
    "grow": 0.44,
    "repeatHit": 0.8,
    "sound": "hit_sword"
  },
  "provoke": {
    "id": "provoke",
    "name": "挑釁",
    "icon": "sm_provoke",
    "type": "control",
    "tags": [
      "aura",
      "area",
      "neutral"
    ],
    "cdBase": 15,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area"
    ],
    "radius": 170,
    "sound": "swordman_provoke",
    "effects": [
      {
        "key": "mark",
        "base": 0.2,
        "step": 0.05
      },
      {
        "key": "markTime",
        "base": 5,
        "step": 1,
        "max": 15
      }
    ],
    "hit": {
      "mark": 0.2,
      "markTime": 5
    }
  },
  "demoralizing_shout": {
    "id": "demoralizing_shout",
    "name": "降低士氣的吶喊",
    "icon": "dc_scream",
    "type": "control",
    "tags": [
      "aura",
      "area",
      "melee",
      "physical",
      "neutral"
    ],
    "cdBase": 20,
    "dmgBase": 10,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 170,
    "sound": "ef_rageburst",
    "effects": [
      {
        "key": "weaken",
        "base": 0.2,
        "step": 0.02,
        "max": 0.4
      }
    ],
    "hit": {
      "weaken": 0.2,
      "weakenTime": 6,
      "knock": 18
    }
  },
  "shield_bash": {
    "id": "shield_bash",
    "name": "盾牌衝擊",
    "icon": "sm_shieldbash",
    "type": "projectile",
    "tags": [
      "melee",
      "projectile",
      "pierce",
      "physical",
      "neutral"
    ],
    "cdBase": 10,
    "dmgBase": 52,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "needsShield": true,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "area",
      "reach"
    ],
    "radius": 68,
    "count": 1,
    "speed": 434,
    "life": 0.57,
    "pierce": 99,
    "spread": 0.3,
    "repeatHit": 0.25,
    "aim": "spread",
    "sound": "ef_shieldpress",
    "hit": {
      "knock": 150
    }
  },
  "endure": {
    "id": "endure",
    "name": "霸體",
    "icon": "sm_endure",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 25,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "reduction",
        "base": 0.24,
        "step": 0.04,
        "max": 0.5
      }
    ]
  },
  "hp_recovery": {
    "id": "hp_recovery",
    "name": "快速恢復",
    "icon": "sm_recovery",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 20,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "heal",
        "base": 0.01,
        "step": 0.001
      }
    ]
  },
  "firebolt": {
    "id": "firebolt",
    "name": "火箭術",
    "icon": "mg_firebolt",
    "type": "multi",
    "tags": [
      "ranged_strike",
      "multi",
      "burst",
      "magic",
      "fire",
      "cast"
    ],
    "cdBase": 6,
    "dmgBase": 18.0929,
    "dmgScale": 1.5,
    "castTime": 2,
    "castKind": "single",
    "element": "fire",
    "isBolt": true,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count"
    ],
    "range": 380,
    "count": 1,
    "burst": 1,
    "burstGap": 0.45,
    "target": "random",
    "sound": "ef_firearrow",
    "hit": {
      "sound": "ef_firehit"
    }
  },
  "coldbolt": {
    "id": "coldbolt",
    "name": "冰箭術",
    "icon": "mg_coldbolt",
    "type": "multi",
    "tags": [
      "ranged_strike",
      "multi",
      "burst",
      "magic",
      "water",
      "cast"
    ],
    "cdBase": 6,
    "dmgBase": 19.0451,
    "dmgScale": 1.5,
    "castTime": 2,
    "castKind": "single",
    "element": "water",
    "isBolt": true,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count"
    ],
    "range": 380,
    "count": 2,
    "burst": 1,
    "burstGap": 0.45,
    "target": "random",
    "sound": "ef_icearrow1",
    "hit": {
      "slow": 1.7
    }
  },
  "lightning": {
    "id": "lightning",
    "name": "雷擊術",
    "icon": "mg_lightningbolt",
    "type": "multi",
    "tags": [
      "ranged_strike",
      "multi",
      "burst",
      "magic",
      "wind",
      "cast"
    ],
    "cdBase": 7,
    "dmgBase": 23.0446,
    "dmgScale": 1.5,
    "castTime": 2,
    "castKind": "single",
    "element": "wind",
    "isBolt": true,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count"
    ],
    "range": 380,
    "count": 1,
    "burst": 1,
    "burstGap": 0.45,
    "target": "random",
    "sound": "ef_lightbolt"
  },
  "soul_strike": {
    "id": "soul_strike",
    "name": "聖靈召喚",
    "icon": "mg_soulstrike",
    "type": "multi",
    "tags": [
      "ranged_strike",
      "multi",
      "burst",
      "magic",
      "ghost",
      "cast"
    ],
    "cdBase": 3.5,
    "dmgBase": 23.2875,
    "dmgScale": 1.4349,
    "castTime": 2,
    "castKind": "single",
    "element": "ghost",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count"
    ],
    "range": 420,
    "count": 1,
    "burst": 3,
    "burstGap": 0.15,
    "target": "nearest",
    "sound": "ef_soulstrike",
    "hit": {
      "sound": "ef_hit2"
    }
  },
  "napalm": {
    "id": "napalm",
    "name": "心靈爆破",
    "icon": "mg_napalmbeat",
    "type": "aoe",
    "tags": [
      "ranged_strike",
      "area",
      "magic",
      "ghost",
      "cast"
    ],
    "cdBase": 6,
    "dmgBase": 51.75,
    "dmgScale": 1.5,
    "castTime": 2,
    "castKind": "single",
    "element": "ghost",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "range": 380,
    "count": 1,
    "burst": 1,
    "burstGap": 0.15,
    "splash": 85.39,
    "target": "nearest",
    "sound": "ef_napalmbeat",
    "hit": {
      "sound": "ef_hit2"
    }
  },
  "fire_wall": {
    "id": "fire_wall",
    "name": "火焰之壁",
    "icon": "mg_firewall",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "magic",
      "fire",
      "cast"
    ],
    "cdBase": 14,
    "dmgBase": 18.1125,
    "dmgScale": 1.5,
    "castTime": 5,
    "castKind": "area",
    "element": "fire",
    "isBolt": false,
    "countStep": 2,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "duration"
    ],
    "radius": 46.8,
    "count": 3,
    "duration": 3.4,
    "tick": 0.35,
    "sound": "ef_firewall",
    "hit": {
      "knock": 120,
      "sound": "ef_firehit"
    }
  },
  "frost_diver": {
    "id": "frost_diver",
    "name": "冰凍術",
    "icon": "mg_frostdiver",
    "type": "single",
    "tags": [
      "ranged_strike",
      "single",
      "magic",
      "water",
      "cast"
    ],
    "cdBase": 7,
    "dmgBase": 0,
    "dmgScale": 1.5,
    "castTime": 2,
    "castKind": "single",
    "element": "water",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "count"
    ],
    "range": 420,
    "count": 1,
    "burstGap": 0.55,
    "target": "nearest",
    "sound": "ef_frostdiver",
    "effects": [
      {
        "key": "freeze",
        "base": 2.25,
        "step": 0.3
      }
    ],
    "hit": {
      "freeze": 2.25,
      "freezeChance": 1,
      "sound": "ef_frostdiver2"
    }
  },
  "sight": {
    "id": "sight",
    "name": "火狩",
    "icon": "mg_sight",
    "type": "orbit",
    "tags": [
      "orbit",
      "magic",
      "fire"
    ],
    "cdBase": 20,
    "dmgBase": 26.565,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "speed"
    ],
    "radius": 70,
    "count": 2,
    "speed": 4.8,
    "duration": 10,
    "tick": 0.6,
    "sound": "ef_firehit"
  },
  "thunderstorm": {
    "id": "thunderstorm",
    "name": "雷爆術",
    "icon": "mg_thunderstorm",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "magic",
      "wind",
      "cast"
    ],
    "cdBase": 12,
    "dmgBase": 61.1297,
    "dmgScale": 1.5,
    "castTime": 5,
    "castKind": "area",
    "element": "wind",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 54,
    "tick": 0.16,
    "ticks": 7
  },
  "double_strafe": {
    "id": "double_strafe",
    "name": "二連矢",
    "icon": "ac_double",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 3,
    "dmgBase": 31.7333,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "targets"
    ],
    "range": 600,
    "count": 2,
    "effects": [
      {
        "key": "stormChance",
        "base": 0,
        "step": 0.001,
        "max": 0.4
      },
      {
        "key": "stormDmg",
        "base": 0,
        "step": 0.0033333333333333335
      }
    ],
    "hit": {
      "normalMult": 1.25
    }
  },
  "arrow_shower": {
    "id": "arrow_shower",
    "name": "箭雨",
    "icon": "ac_shower",
    "type": "aoe",
    "tags": [
      "ranged_strike",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 10,
    "dmgBase": 22,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area",
      "count"
    ],
    "range": 300,
    "sound": "arrowstorm",
    "hit": {
      "knock": 90,
      "sound": "hit_arrow"
    }
  },
  "arrow_rain": {
    "id": "arrow_rain",
    "name": "箭矢暴雨",
    "icon": "ac_arrowrain",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 10,
    "dmgBase": 18,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 34,
    "tick": 0.06,
    "ticks": 12,
    "burstGap": 0.55,
    "sound": "arrowstorm",
    "hit": {
      "knock": 40
    }
  },
  "retreat": {
    "id": "retreat",
    "name": "撤退",
    "icon": "ac_retreat",
    "type": "single",
    "tags": [
      "projectile",
      "single",
      "pierce",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 20,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": true,
    "aspects": [
      "dmg",
      "cd"
    ],
    "range": 260,
    "speed": 2600,
    "sound": "ef_hiding",
    "hit": {
      "sound": "hit_arrow"
    }
  },
  "arcane_shot": {
    "id": "arcane_shot",
    "name": "奧術射擊",
    "icon": "ac_arcaneshot",
    "type": "single",
    "tags": [
      "ranged_strike",
      "single",
      "physical",
      "hybrid",
      "ghost"
    ],
    "cdBase": 6,
    "dmgBase": 19.8,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "ghost",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "range": 520,
    "count": 1,
    "burstGap": 0.18,
    "splash": 45,
    "splashPct": 0.6,
    "target": "cluster",
    "sound": "ef_soulstrike"
  },
  "fire_arrow": {
    "id": "fire_arrow",
    "name": "火焰箭",
    "icon": "ac_firearrow",
    "type": "aoe",
    "tags": [
      "ranged_strike",
      "area",
      "physical",
      "hybrid",
      "fire"
    ],
    "cdBase": 8,
    "dmgBase": 12.1,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "range": 480,
    "count": 1,
    "burstGap": 0.38,
    "splash": 70,
    "splashPct": 1,
    "target": "nearest",
    "sound": "ef_firearrow",
    "hit": {
      "burn": 2
    }
  },
  "arrow_repel": {
    "id": "arrow_repel",
    "name": "衝鋒箭",
    "icon": "ac_chargearrow",
    "type": "projectile",
    "tags": [
      "projectile",
      "pierce",
      "physical",
      "neutral",
      "cast"
    ],
    "cdBase": 8,
    "dmgBase": 48,
    "dmgScale": 1.5,
    "castTime": 2,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "speed",
      "area"
    ],
    "radius": 18,
    "count": 1,
    "speed": 720,
    "life": 1.2,
    "pierce": 99,
    "repeatHit": 0.5,
    "aim": "spread",
    "hit": {
      "knock": 380
    }
  },
  "concentration": {
    "id": "concentration",
    "name": "心神凝聚",
    "icon": "ac_concentration",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 25,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "agiDex",
        "base": 0.12,
        "step": 0.02
      }
    ]
  },
  "heal": {
    "id": "heal",
    "name": "治癒術",
    "icon": "al_heal",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "magic",
      "holy"
    ],
    "cdBase": 10,
    "dmgBase": 0,
    "dmgScale": 1.3484,
    "castTime": 0,
    "castKind": "single",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area"
    ],
    "effects": [
      {
        "key": "heal",
        "base": 13,
        "step": 4
      }
    ]
  },
  "holy_light": {
    "id": "holy_light",
    "name": "神聖之光",
    "icon": "al_holylight",
    "type": "multi",
    "tags": [
      "ranged_strike",
      "multi",
      "magic",
      "holy",
      "cast"
    ],
    "cdBase": 6,
    "dmgBase": 119.025,
    "dmgScale": 1.5,
    "castTime": 2,
    "castKind": "single",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "range": 480,
    "count": 1,
    "burstGap": 0.1,
    "splash": 80,
    "splashPct": 0.35,
    "target": "cluster"
  },
  "ruwach": {
    "id": "ruwach",
    "name": "光獵",
    "icon": "al_ruwach",
    "type": "orbit",
    "tags": [
      "orbit",
      "magic",
      "holy"
    ],
    "cdBase": 20,
    "dmgBase": 22,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "speed"
    ],
    "radius": 100,
    "count": 2,
    "speed": 4,
    "duration": 10,
    "tick": 0.5,
    "sound": "ef_ruwach"
  },
  "decrease_agi": {
    "id": "decrease_agi",
    "name": "緩速術",
    "icon": "al_decagi",
    "type": "control",
    "tags": [
      "aura",
      "area",
      "magic",
      "holy",
      "cast"
    ],
    "cdBase": 14,
    "dmgBase": 12.6,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 170,
    "sound": "ef_decagility",
    "effects": [
      {
        "key": "slow",
        "base": 2.4,
        "step": 0.4
      }
    ],
    "hit": {
      "slow": 2.4
    }
  },
  "signum_crucis": {
    "id": "signum_crucis",
    "name": "天使之光",
    "icon": "al_crucis",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "magic",
      "holy",
      "cast"
    ],
    "cdBase": 15,
    "dmgBase": 10,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area",
      "duration"
    ],
    "radius": 170,
    "count": 1,
    "duration": 6,
    "tick": 1,
    "sound": "ef_signum",
    "effects": [
      {
        "key": "holy",
        "base": 0.2,
        "step": 0.04
      }
    ]
  },
  "aqua_benedicta": {
    "id": "aqua_benedicta",
    "name": "天使之淚",
    "icon": "al_holywater",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "magic",
      "holy",
      "cast"
    ],
    "cdBase": 14,
    "dmgBase": 8.1,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area",
      "duration"
    ],
    "radius": 110,
    "count": 1,
    "duration": 6,
    "tick": 1,
    "sound": "water_spray",
    "effects": [
      {
        "key": "heal",
        "base": 6,
        "step": 1.5
      }
    ]
  },
  "blessing": {
    "id": "blessing",
    "name": "天使之賜福",
    "icon": "al_blessing",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 25,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "dmg",
        "base": 0.12,
        "step": 0.02
      },
      {
        "key": "cast",
        "base": 0.2,
        "step": 0.04
      }
    ]
  },
  "holy_smite": {
    "id": "holy_smite",
    "name": "神聖重擊",
    "icon": "pr_macemastery",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "holy"
    ],
    "cdBase": 5,
    "dmgBase": 391,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "weapons": [
      "클럽",
      "너클",
      "책"
    ],
    "aspects": [
      "dmg",
      "cd",
      "count",
      "reach"
    ],
    "range": 110,
    "count": 1,
    "target": "nearest",
    "effects": [
      {
        "key": "fervor",
        "base": 8,
        "step": 1,
        "max": 15
      }
    ],
    "hit": {
      "knock": 150,
      "stun": 0.4
    }
  },
  "envenom": {
    "id": "envenom",
    "name": "施毒",
    "icon": "tf_poison",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 2.5,
    "dmgBase": 61.3333,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 85,
    "sound": "ef_poisonattack",
    "effects": [
      {
        "key": "poison",
        "base": 1,
        "step": 0.2
      }
    ],
    "hit": {
      "poison": 37.95
    }
  },
  "sand_attack": {
    "id": "sand_attack",
    "name": "噴砂",
    "icon": "tf_sprinklesand",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "earth"
    ],
    "cdBase": 7,
    "dmgBase": 22,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "earth",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area"
    ],
    "range": 180,
    "sound": "nj_throw",
    "effects": [
      {
        "key": "blind",
        "base": 2.3,
        "step": 0.3
      }
    ],
    "hit": {
      "blind": 2.3,
      "knock": 30,
      "sound": "ef_hit2"
    }
  },
  "throw_stone": {
    "id": "throw_stone",
    "name": "投擲石頭",
    "icon": "tf_throwstone",
    "type": "projectile",
    "tags": [
      "melee",
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 34.02,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets"
    ],
    "radius": 11,
    "count": 1,
    "speed": 560,
    "life": 1.1,
    "aim": "spread",
    "sound": "nj_throw",
    "effects": [
      {
        "key": "stun",
        "base": 1.15,
        "step": 0.2
      }
    ],
    "hit": {
      "stun": 1.15,
      "stunChance": 1,
      "sound": "ef_hit2"
    }
  },
  "hiding": {
    "id": "hiding",
    "name": "隱匿",
    "icon": "tf_hiding",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 20,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "dmg",
        "base": 0.1,
        "step": 0.02
      }
    ]
  },
  "poison_bomb": {
    "id": "poison_bomb",
    "name": "毒藥瓶",
    "icon": "tf_poisonbomb",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 11.5,
    "dmgBase": 12,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "range": 300,
    "count": 1,
    "burstGap": 0.45,
    "splash": 110,
    "splashPct": 1,
    "target": "nearest",
    "sound": "nj_throw",
    "effects": [
      {
        "key": "poison",
        "base": 1,
        "step": 0.2
      }
    ],
    "hit": {
      "poison": 14.666666666666666,
      "poisonTime": 1.5,
      "knock": 60
    }
  },
  "shadowstep": {
    "id": "shadowstep",
    "name": "影步",
    "icon": "tf_shadowstep",
    "type": "buff",
    "tags": [
      "buff",
      "melee",
      "physical"
    ],
    "cdBase": 16,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd"
    ],
    "effects": [
      {
        "key": "stun",
        "base": 1.5,
        "step": 0.2
      },
      {
        "key": "flee",
        "base": 0.15,
        "step": 0.01,
        "max": 0.6
      }
    ]
  },
  "fan_of_knives": {
    "id": "fan_of_knives",
    "name": "飛刀扇",
    "icon": "tf_fanofknives",
    "type": "aoe",
    "tags": [
      "melee",
      "aura",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 17,
    "dmgScale": 1.3416,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg",
      "count"
    ],
    "radius": 140,
    "tick": 0.3,
    "ticks": 2,
    "sound": "ef_dancingknife",
    "hit": {
      "knock": 70,
      "sound": "hit_sword"
    }
  },
  "caltrops": {
    "id": "caltrops",
    "name": "撒菱",
    "icon": "tf_caltrops",
    "type": "zone",
    "tags": [
      "melee",
      "ground",
      "area",
      "persistent",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 7,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "duration"
    ],
    "radius": 33.6,
    "count": 4,
    "duration": 4.3,
    "tick": 0.5,
    "sound": "ef_trapon",
    "hit": {
      "slow": 0.6,
      "knock": 0
    }
  },
  "mammonite": {
    "id": "mammonite",
    "name": "金錢攻擊",
    "icon": "mc_mammonite",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 4.5,
    "dmgBase": 142.5,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach"
    ],
    "range": 120,
    "count": 1,
    "target": "nearest",
    "effects": [
      {
        "key": "maxSplash",
        "base": 0.15,
        "step": 0.0016666666666666668
      }
    ],
    "hit": {
      "knock": 140
    }
  },
  "cart_revolution": {
    "id": "cart_revolution",
    "name": "手推車攻擊",
    "icon": "mc_cartrevolution",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 46,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "range": 260,
    "count": 1,
    "burstGap": 0.4,
    "splash": 112.5,
    "splashPct": 1,
    "target": "nearest",
    "hit": {
      "knock": 340
    }
  },
  "crazy_uproar": {
    "id": "crazy_uproar",
    "name": "大聲吶喊",
    "icon": "mc_loud",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 25,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd"
    ]
  },
  "enlarge_weight": {
    "id": "enlarge_weight",
    "name": "負重量上升",
    "icon": "mc_inccarry",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 50,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "zeny_rain": {
    "id": "zeny_rain",
    "name": "金幣雨",
    "icon": "mc_zenyrain",
    "type": "aoe",
    "tags": [
      "melee",
      "ground",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 11,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 126.5,
    "tick": 0.55,
    "ticks": 3,
    "burstGap": 0.3,
    "sound": "ef_coin2",
    "hit": {
      "zenyMark": 10
    }
  },
  "cart_rush": {
    "id": "cart_rush",
    "name": "手推車衝撞",
    "icon": "mc_cartrush",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 8,
    "dmgBase": 0,
    "dmgScale": 1.069,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach"
    ]
  },
  "vending": {
    "id": "vending",
    "name": "露天商店",
    "icon": "mc_vending",
    "type": "zone",
    "tags": [
      "melee",
      "ground",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 13,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area"
    ],
    "effects": [
      {
        "key": "secs",
        "base": 3.5,
        "step": 0.05
      },
      {
        "key": "lure",
        "base": 40,
        "step": 1
      }
    ]
  },
  "tornado_kick": {
    "id": "tornado_kick",
    "name": "迴旋踢",
    "icon": "tk_stormkick",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 8,
    "dmgBase": 24,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 105,
    "hit": {
      "knock": 220
    }
  },
  "heel_drop": {
    "id": "heel_drop",
    "name": "砸踢",
    "icon": "tk_downkick",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 30,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach"
    ],
    "range": 140,
    "count": 1,
    "target": "nearest",
    "effects": [
      {
        "key": "stun",
        "base": 1.15,
        "step": 0.2
      }
    ],
    "hit": {
      "stun": 1.15,
      "stunChance": 1
    }
  },
  "roundhouse": {
    "id": "roundhouse",
    "name": "轉身踢",
    "icon": "tk_turnkick",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 8,
    "dmgBase": 22,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 95,
    "hit": {
      "knock": 280
    }
  },
  "counter_kick": {
    "id": "counter_kick",
    "name": "還擊踢",
    "icon": "tk_counter",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 35,
    "dmgScale": 1.291,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area"
    ],
    "radius": 90,
    "sound": "hit_fist2"
  },
  "sprint": {
    "id": "sprint",
    "name": "跑步",
    "icon": "tk_run",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 18,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "speed",
        "base": 0.35,
        "step": 0.05
      }
    ]
  },
  "shuriken": {
    "id": "shuriken",
    "name": "投擲飛鏢",
    "icon": "nj_syuriken",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 4,
    "dmgBase": 13,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 12,
    "count": 1,
    "speed": 540,
    "pierce": 1,
    "aim": "each",
    "sound": "nj_throw"
  },
  "kunai": {
    "id": "kunai",
    "name": "投擲飛刀",
    "icon": "nj_kunai",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 5,
    "dmgBase": 11,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 10,
    "count": 3,
    "speed": 760,
    "life": 0.9,
    "spread": 0.13,
    "aim": "spread",
    "sound": "nj_throw"
  },
  "huuma": {
    "id": "huuma",
    "name": "投擲風魔飛鏢",
    "icon": "nj_huuma",
    "type": "projectile",
    "tags": [
      "projectile",
      "pierce",
      "return",
      "physical",
      "neutral",
      "cast"
    ],
    "cdBase": 8,
    "dmgBase": 26,
    "dmgScale": 1.5,
    "castTime": 2,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "speed",
      "area"
    ],
    "radius": 28,
    "count": 1,
    "speed": 380,
    "life": 1.8,
    "pierce": 99,
    "aim": "spread",
    "sound": "nj_throw"
  },
  "flaming_petals": {
    "id": "flaming_petals",
    "name": "火炎花",
    "icon": "nj_kouenka",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "magic",
      "fire",
      "cast"
    ],
    "cdBase": 10,
    "dmgBase": 16,
    "dmgScale": 1.5,
    "castTime": 5,
    "castKind": "area",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 34,
    "tick": 0.1,
    "ticks": 4
  },
  "lightning_strike": {
    "id": "lightning_strike",
    "name": "雷擊碎",
    "icon": "nj_raigekisai",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "magic",
      "wind",
      "cast"
    ],
    "cdBase": 12,
    "dmgBase": 26,
    "dmgScale": 1.5,
    "castTime": 5,
    "castKind": "area",
    "element": "wind",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 130,
    "sound": "ef_thunderstorm"
  },
  "triple_action": {
    "id": "triple_action",
    "name": "三連攻擊",
    "icon": "gs_tripleaction",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 4,
    "dmgBase": 12,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 9,
    "count": 3,
    "speed": 800,
    "life": 0.9,
    "spread": 0.14,
    "aim": "spread",
    "sound": "gs_tripleaction"
  },
  "rapid_shower": {
    "id": "rapid_shower",
    "name": "五連擊",
    "icon": "gs_rapidshower",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 10,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 9,
    "count": 5,
    "speed": 850,
    "life": 0.9,
    "spread": 0.03,
    "aim": "spread",
    "sound": "gs_rapidshower"
  },
  "spread_attack": {
    "id": "spread_attack",
    "name": "火力全開",
    "icon": "gs_spreadattack",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 8,
    "dmgBase": 26,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 120,
    "sound": "gunfire",
    "hit": {
      "knock": 200
    }
  },
  "desperado": {
    "id": "desperado",
    "name": "亡命之徒",
    "icon": "gs_desperado",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 12,
    "dmgBase": 9,
    "dmgScale": 1.5,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg",
      "count"
    ],
    "radius": 140,
    "tick": 0.14,
    "ticks": 4,
    "sound": "gs_desperado"
  },
  "ground_drift": {
    "id": "ground_drift",
    "name": "四面埋伏",
    "icon": "gs_grounddrift",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "physical",
      "neutral",
      "cast"
    ],
    "cdBase": 10,
    "dmgBase": 34,
    "dmgScale": 1.5,
    "castTime": 5,
    "castKind": "area",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 75,
    "tick": 0,
    "ticks": 1,
    "burstGap": 0.5,
    "sound": "gunfire",
    "hit": {
      "knock": 220,
      "sound": "ef_hit2"
    }
  },
  "tracking": {
    "id": "tracking",
    "name": "百步穿楊",
    "icon": "gs_tracking",
    "type": "single",
    "tags": [
      "ranged_strike",
      "single",
      "physical",
      "neutral",
      "cast"
    ],
    "cdBase": 10,
    "dmgBase": 70,
    "dmgScale": 1.5,
    "castTime": 2,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd"
    ],
    "count": 1,
    "target": "strongest",
    "sound": "gunfire"
  },
  "atk_bow": {
    "id": "atk_bow",
    "name": "攻擊：弓",
    "icon": "",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.75,
    "dmgBase": 36,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce"
    ],
    "radius": 10,
    "count": 1,
    "speed": 700,
    "life": 1.1,
    "aim": "spread"
  },
  "atk_gun": {
    "id": "atk_gun",
    "name": "攻擊：槍",
    "icon": "",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.6,
    "dmgBase": 10,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 9,
    "count": 1,
    "speed": 850,
    "life": 0.9,
    "aim": "spread",
    "sound": "gunfire"
  },
  "atk_shuriken": {
    "id": "atk_shuriken",
    "name": "攻擊：風魔手裡劍",
    "icon": "",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.85,
    "dmgBase": 12,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 12,
    "count": 1,
    "speed": 560,
    "pierce": 1,
    "aim": "spread",
    "sound": "nj_throw"
  },
  "atk_rod": {
    "id": "atk_rod",
    "name": "攻擊：法杖",
    "icon": "",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "magic",
      "neutral",
      "basic"
    ],
    "cdBase": 0.85,
    "dmgBase": 12,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 10,
    "count": 1,
    "speed": 520,
    "life": 1.4,
    "aim": "each"
  },
  "atk_infused": {
    "id": "atk_infused",
    "name": "攻擊：屬性附加",
    "icon": "",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "magic",
      "neutral",
      "basic"
    ],
    "cdBase": 0.85,
    "dmgBase": 12,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 10,
    "count": 1,
    "speed": 560,
    "life": 1.4,
    "aim": "each"
  },
  "atk_infused_melee": {
    "id": "atk_infused_melee",
    "name": "攻擊：屬性附加（近戰）",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "magic",
      "neutral",
      "basic"
    ],
    "cdBase": 0.45,
    "dmgBase": 9,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 75
  },
  "atk_sword": {
    "id": "atk_sword",
    "name": "攻擊：劍",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.98,
    "dmgBase": 18.4,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 90,
    "sound": "hit_sword"
  },
  "atk_twohand": {
    "id": "atk_twohand",
    "name": "攻擊：雙手劍",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 1.6,
    "dmgBase": 37.6,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 110,
    "sound": "hit_sword"
  },
  "atk_axe": {
    "id": "atk_axe",
    "name": "攻擊：斧",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 1.27,
    "dmgBase": 25,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 90,
    "sound": "ef_hit2",
    "hit": {
      "knock": 100
    }
  },
  "atk_axe2": {
    "id": "atk_axe2",
    "name": "攻擊：雙手斧",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 1.9,
    "dmgBase": 46.8,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 115,
    "sound": "hit_sword",
    "hit": {
      "knock": 140
    }
  },
  "atk_spear": {
    "id": "atk_spear",
    "name": "攻擊：長矛",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 1.12,
    "dmgBase": 19.6,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 130,
    "sound": "hit_sword"
  },
  "atk_lance": {
    "id": "atk_lance",
    "name": "攻擊：雙手長矛",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 1.75,
    "dmgBase": 38.3,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 145,
    "sound": "hit_sword"
  },
  "atk_dagger": {
    "id": "atk_dagger",
    "name": "攻擊：短劍",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.45,
    "dmgBase": 9,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 75,
    "sound": "attack_dagger"
  },
  "atk_blunt": {
    "id": "atk_blunt",
    "name": "攻擊：鈍器",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 1,
    "dmgBase": 18.8,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 85,
    "sound": "ef_hit2",
    "hit": {
      "knock": 90
    }
  },
  "atk_fist": {
    "id": "atk_fist",
    "name": "攻擊：拳頭",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.55,
    "dmgBase": 11,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 70
  },
  "atk_katar": {
    "id": "atk_katar",
    "name": "攻擊：拳刃",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.62,
    "dmgBase": 13.2,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 80,
    "sound": "attack_dagger"
  },
  "atk_knuckle": {
    "id": "atk_knuckle",
    "name": "攻擊：拳套",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.5,
    "dmgBase": 10.8,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 72
  },
  "atk_book": {
    "id": "atk_book",
    "name": "攻擊：書",
    "icon": "",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.95,
    "dmgBase": 17.6,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 85,
    "sound": "ef_hit2",
    "hit": {
      "knock": 70
    }
  },
  "atk_instrument": {
    "id": "atk_instrument",
    "name": "攻擊：樂器",
    "icon": "",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.8,
    "dmgBase": 13.6,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 11,
    "count": 1,
    "speed": 520,
    "life": 1,
    "aim": "spread"
  },
  "atk_whip": {
    "id": "atk_whip",
    "name": "攻擊：鞭子",
    "icon": "",
    "type": "single",
    "tags": [
      "ranged_strike",
      "single",
      "physical",
      "neutral",
      "basic"
    ],
    "cdBase": 0.9,
    "dmgBase": 15.5,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 150,
    "sound": "hit_sword"
  },
  "brandish_spear": {
    "id": "brandish_spear",
    "name": "騎乘攻擊",
    "icon": "pr_brandishspear",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 8,
    "dmgBase": 46,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area"
    ],
    "range": 165,
    "sound": "hit_sword",
    "hit": {
      "knock": 150
    }
  },
  "charge_attack": {
    "id": "charge_attack",
    "name": "衝鋒攻擊",
    "icon": "kn_chargeatk",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd"
    ],
    "effects": [
      {
        "key": "stun",
        "base": 0.8,
        "step": 0.15
      }
    ]
  },
  "pierce": {
    "id": "pierce",
    "name": "連刺攻擊",
    "icon": "kn_pierce",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "burst",
      "physical",
      "neutral"
    ],
    "cdBase": 4.5,
    "dmgBase": 17,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach"
    ],
    "range": 140,
    "count": 1,
    "burst": 3,
    "burstGap": 0.09,
    "target": "nearest",
    "sound": "hit_sword",
    "hit": {
      "knock": 20,
      "sound": "ef_hit2"
    }
  },
  "spear_boomerang": {
    "id": "spear_boomerang",
    "name": "投擲長矛攻擊",
    "icon": "kn_spearboomerang",
    "type": "projectile",
    "tags": [
      "melee",
      "projectile",
      "pierce",
      "return",
      "physical",
      "neutral"
    ],
    "cdBase": 7,
    "dmgBase": 30,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "speed",
      "area"
    ],
    "radius": 22,
    "count": 1,
    "speed": 520,
    "life": 1.2,
    "pierce": 99,
    "aim": "spread",
    "sound": "spear_boomerang"
  },
  "auto_counter": {
    "id": "auto_counter",
    "name": "反擊",
    "icon": "kn_autocounter",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 5,
    "dmgBase": 48,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area"
    ],
    "radius": 90,
    "sound": "autocounter",
    "hit": {
      "sound": "ef_hit2"
    }
  },
  "bowling_bash": {
    "id": "bowling_bash",
    "name": "怪物互擊",
    "icon": "kn_bowlingbash",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "burst",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd"
    ]
  },
  "spear_quicken": {
    "id": "spear_quicken",
    "name": "長矛加速術",
    "icon": "cr_spearquicken",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 24,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "haste",
        "base": 25,
        "step": 4,
        "max": 60
      }
    ]
  },
  "shield_charge": {
    "id": "shield_charge",
    "name": "盾擊",
    "icon": "cr_shieldcharge",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "needsShield": true,
    "aspects": [
      "dmg",
      "cd",
      "area"
    ],
    "effects": [
      {
        "key": "stun",
        "base": 0.3,
        "step": 0.1,
        "max": 0.9
      }
    ]
  },
  "holy_cross": {
    "id": "holy_cross",
    "name": "聖十字攻擊",
    "icon": "cr_holycross",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "burst",
      "physical",
      "holy"
    ],
    "cdBase": 5,
    "dmgBase": 26,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach"
    ],
    "range": 130,
    "count": 1,
    "burst": 2,
    "burstGap": 0.12,
    "target": "nearest",
    "sound": "hit_sword",
    "hit": {
      "knock": 40,
      "sound": "ef_hit2"
    }
  },
  "grand_cross": {
    "id": "grand_cross",
    "name": "聖錘 十字星",
    "icon": "cr_grandcross",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "melee",
      "physical",
      "holy",
      "cast"
    ],
    "cdBase": 12,
    "dmgBase": 70,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 160,
    "sound": "ef_signum",
    "hit": {
      "knock": 90
    }
  },
  "shield_boomerang": {
    "id": "shield_boomerang",
    "name": "迴旋盾擊",
    "icon": "cr_shieldboomerang",
    "type": "projectile",
    "tags": [
      "melee",
      "projectile",
      "pierce",
      "return",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 28,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "needsShield": true,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "speed",
      "area"
    ],
    "radius": 24,
    "count": 1,
    "speed": 480,
    "life": 1.1,
    "pierce": 99,
    "aim": "spread",
    "sound": "ef_shieldpress",
    "hit": {
      "knock": 80
    }
  },
  "auto_guard": {
    "id": "auto_guard",
    "name": "自動防禦",
    "icon": "cr_autoguard",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 26,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "needsShield": true,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "block",
        "base": 0.25,
        "step": 0.03,
        "max": 0.55
      }
    ]
  },
  "meteor_storm": {
    "id": "meteor_storm",
    "name": "隕石術",
    "icon": "wz_meteor",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "magic",
      "fire",
      "cast"
    ],
    "cdBase": 14,
    "dmgBase": 34,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 62,
    "tick": 0.32,
    "ticks": 4,
    "burstGap": 0.3,
    "sound": "meteor",
    "effects": [
      {
        "key": "stun",
        "base": 0.1,
        "step": 0.05,
        "max": 0.6
      }
    ],
    "hit": {
      "stun": 1.2,
      "stunChance": 0.1,
      "knock": 90,
      "sound": "ef_firehit"
    }
  },
  "fire_pillar": {
    "id": "fire_pillar",
    "name": "火柱攻擊",
    "icon": "wz_firepillar",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "magic",
      "fire",
      "cast"
    ],
    "cdBase": 9,
    "dmgBase": 17,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 58,
    "tick": 0.18,
    "ticks": 4,
    "burstGap": 0.35,
    "sound": "fire_pillar",
    "hit": {
      "knock": 30,
      "sound": "ef_firehit"
    }
  },
  "frost_nova": {
    "id": "frost_nova",
    "name": "霜凍之術",
    "icon": "wz_frostnova",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "magic",
      "water",
      "cast"
    ],
    "cdBase": 12,
    "dmgBase": 20,
    "dmgScale": 1,
    "castTime": 2,
    "castKind": "single",
    "element": "water",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 150,
    "sound": "ef_frostdiver",
    "effects": [
      {
        "key": "freeze",
        "base": 0.6,
        "step": 0.06,
        "max": 1
      }
    ],
    "hit": {
      "freeze": 2,
      "freezeChance": 0.6
    }
  },
  "storm_gust": {
    "id": "storm_gust",
    "name": "暴風雪",
    "icon": "wz_stormgust",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "magic",
      "water",
      "cast"
    ],
    "cdBase": 16,
    "dmgBase": 12,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "water",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 70,
    "tick": 0.22,
    "ticks": 10,
    "sound": "ef_frostdiver",
    "effects": [
      {
        "key": "freeze",
        "base": 0.12,
        "step": 0.03,
        "max": 0.45
      }
    ],
    "hit": {
      "freeze": 1.5,
      "freezeChance": 0.12,
      "slow": 1,
      "knock": 60
    }
  },
  "jupitel_thunder": {
    "id": "jupitel_thunder",
    "name": "雷鳴術",
    "icon": "wz_jupitel",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "magic",
      "wind",
      "cast"
    ],
    "cdBase": 6,
    "dmgBase": 52,
    "dmgScale": 1,
    "castTime": 2,
    "castKind": "single",
    "element": "wind",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 16,
    "count": 1,
    "speed": 460,
    "life": 1.4,
    "pierce": 1,
    "aim": "spread",
    "sound": "ef_lightbolt",
    "hit": {
      "knock": 320
    }
  },
  "lord_of_vermilion": {
    "id": "lord_of_vermilion",
    "name": "怒雷強擊",
    "icon": "wz_vermilion",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "magic",
      "wind",
      "cast"
    ],
    "cdBase": 18,
    "dmgBase": 18,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "wind",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 55,
    "tick": 0.16,
    "ticks": 12,
    "sound": "magician_thunderstorm",
    "effects": [
      {
        "key": "blind",
        "base": 0.15,
        "step": 0.05,
        "max": 0.6
      }
    ],
    "hit": {
      "blind": 2,
      "blindChance": 0.15
    }
  },
  "volcano": {
    "id": "volcano",
    "name": "火元素領域",
    "icon": "sa_volcano",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "magic",
      "fire",
      "cast"
    ],
    "cdBase": 18,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "duration"
    ]
  },
  "deluge": {
    "id": "deluge",
    "name": "水元素領域",
    "icon": "sa_deluge",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "magic",
      "water",
      "cast"
    ],
    "cdBase": 20,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "water",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "duration"
    ]
  },
  "earth_spike": {
    "id": "earth_spike",
    "name": "地震術",
    "icon": "wz_earthspike",
    "type": "multi",
    "tags": [
      "ranged_strike",
      "multi",
      "burst",
      "magic",
      "earth",
      "cast"
    ],
    "cdBase": 6,
    "dmgBase": 22,
    "dmgScale": 1,
    "castTime": 2,
    "castKind": "single",
    "element": "earth",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count"
    ],
    "range": 420,
    "count": 1,
    "burst": 1,
    "burstGap": 0.12,
    "target": "nearest",
    "sound": "ef_hit4",
    "hit": {
      "knock": 40,
      "sound": "ef_hit2"
    }
  },
  "heavens_drive": {
    "id": "heavens_drive",
    "name": "崩裂術",
    "icon": "wz_heavendrive",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "magic",
      "earth",
      "cast"
    ],
    "cdBase": 11,
    "dmgBase": 24,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "earth",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 55,
    "tick": 0.12,
    "ticks": 5,
    "sound": "ef_hit4",
    "hit": {
      "knock": 110
    }
  },
  "hindsight": {
    "id": "hindsight",
    "name": "自動念咒",
    "icon": "sa_autospell",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 22,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "time",
        "base": 10,
        "step": 1.5
      }
    ]
  },
  "abracadabra": {
    "id": "abracadabra",
    "name": "隨機技能",
    "icon": "sa_abracadabra",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "magic",
      "neutral"
    ],
    "cdBase": 14,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd"
    ]
  },
  "blitz_beat": {
    "id": "blitz_beat",
    "name": "閃電衝擊",
    "icon": "ht_blitzbeat",
    "type": "multi",
    "tags": [
      "ranged_strike",
      "multi",
      "burst",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ]
  },
  "detecting": {
    "id": "detecting",
    "name": "獵鷹尋敵",
    "icon": "ht_detecting",
    "type": "control",
    "tags": [
      "aura",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 15,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "count"
    ],
    "effects": [
      {
        "key": "mark",
        "base": 0.2,
        "step": 0.04,
        "max": 0.5
      }
    ]
  },
  "claymore_trap": {
    "id": "claymore_trap",
    "name": "爆散陷阱",
    "icon": "ht_claymoretrap",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "physical",
      "neutral"
    ],
    "cdBase": 10,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "duration"
    ]
  },
  "sandman": {
    "id": "sandman",
    "name": "睡魔陷阱",
    "icon": "ht_sandman",
    "type": "control",
    "tags": [
      "ground",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 14,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area"
    ],
    "effects": [
      {
        "key": "sleep",
        "base": 2.5,
        "step": 0.3
      }
    ]
  },
  "beast_strafing": {
    "id": "beast_strafing",
    "name": "動物猛擊",
    "icon": "ht_beastbane",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 5,
    "dmgBase": 30,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 12,
    "count": 2,
    "speed": 700,
    "life": 1.2,
    "spread": 0.05,
    "aim": "spread"
  },
  "phantasmic_arrow": {
    "id": "phantasmic_arrow",
    "name": "幻影箭",
    "icon": "ht_phantasmic",
    "type": "projectile",
    "tags": [
      "projectile",
      "pierce",
      "physical",
      "ghost"
    ],
    "cdBase": 9,
    "dmgBase": 46,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "ghost",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "speed",
      "area"
    ],
    "radius": 22,
    "count": 1,
    "speed": 620,
    "life": 1.3,
    "pierce": 99,
    "aim": "spread",
    "hit": {
      "knock": 450
    }
  },
  "arrow_vulcan": {
    "id": "arrow_vulcan",
    "name": "奧義箭亂舞",
    "icon": "cg_arrowvulcan",
    "type": "projectile",
    "tags": [
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 11,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 10,
    "count": 5,
    "speed": 760,
    "life": 1.1,
    "spread": 0.05,
    "aim": "spread"
  },
  "dissonance": {
    "id": "dissonance",
    "name": "不諧和音",
    "icon": "ba_dissonance",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 13,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg",
      "count"
    ],
    "radius": 150,
    "tick": 0.45,
    "ticks": 4,
    "sound": "ef_hit4",
    "hit": {
      "knock": 25
    }
  },
  "lullaby": {
    "id": "lullaby",
    "name": "搖籃曲",
    "icon": "bd_lullaby",
    "type": "control",
    "tags": [
      "aura",
      "area",
      "neutral"
    ],
    "cdBase": 16,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area"
    ]
  },
  "lokis_veil": {
    "id": "lokis_veil",
    "name": "洛奇的悲鳴",
    "icon": "bd_rokisweil",
    "type": "control",
    "tags": [
      "ground",
      "area",
      "persistent",
      "neutral"
    ],
    "cdBase": 22,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area"
    ]
  },
  "drum_battlefield": {
    "id": "drum_battlefield",
    "name": "戰鼓震天",
    "icon": "bd_drumbattlefield",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 24,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "siegfried": {
    "id": "siegfried",
    "name": "不死神齊格弗里德",
    "icon": "bd_siegfried",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 26,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "sanctuary": {
    "id": "sanctuary",
    "name": "光耀之堂",
    "icon": "pr_sanctuary",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "magic",
      "holy"
    ],
    "cdBase": 20,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area",
      "duration"
    ]
  },
  "safety_wall": {
    "id": "safety_wall",
    "name": "暗之障壁",
    "icon": "pr_safetywall",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 18,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "benedictio": {
    "id": "benedictio",
    "name": "聖母之祈福",
    "icon": "pr_benedictio",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "magic",
      "holy",
      "cast"
    ],
    "cdBase": 8,
    "dmgBase": 28,
    "dmgScale": 1,
    "castTime": 2,
    "castKind": "single",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 140,
    "sound": "ef_signum",
    "hit": {
      "mark": 0.15,
      "markTime": 5
    }
  },
  "magnus_exorcismus": {
    "id": "magnus_exorcismus",
    "name": "十字驅魔攻擊",
    "icon": "pr_magnus",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "magic",
      "holy",
      "cast"
    ],
    "cdBase": 16,
    "dmgBase": 20,
    "dmgScale": 1,
    "castTime": 5,
    "castKind": "area",
    "element": "holy",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 120,
    "tick": 0.42,
    "ticks": 6,
    "sound": "magnus"
  },
  "impositio": {
    "id": "impositio",
    "name": "神威祈福",
    "icon": "pr_impositio",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 24,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "magnificat": {
    "id": "magnificat",
    "name": "聖母之頌歌",
    "icon": "pr_magnificat",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 28,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ],
    "effects": [
      {
        "key": "haste",
        "base": 30,
        "step": 4,
        "max": 70
      }
    ]
  },
  "call_spirits": {
    "id": "call_spirits",
    "name": "蓄氣",
    "icon": "mo_callspirits",
    "type": "orbit",
    "tags": [
      "orbit",
      "melee",
      "physical",
      "neutral"
    ],
    "cdBase": 14,
    "dmgBase": 12,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "speed",
      "duration"
    ],
    "radius": 72,
    "count": 3,
    "speed": 3.4,
    "duration": 8,
    "tick": 0.5,
    "sound": "ef_ruwach",
    "hit": {
      "knock": 40
    }
  },
  "finger_offensive": {
    "id": "finger_offensive",
    "name": "彈指神通",
    "icon": "mo_fingeroffensive",
    "type": "projectile",
    "tags": [
      "melee",
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 22,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 12,
    "count": 3,
    "speed": 640,
    "life": 1,
    "spread": 0.04,
    "aim": "spread",
    "sound": "ef_ruwach",
    "hit": {
      "knock": 60
    }
  },
  "chain_combo": {
    "id": "chain_combo",
    "name": "連環全身掌",
    "icon": "mo_chaincombo",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "burst",
      "physical",
      "neutral"
    ],
    "cdBase": 5,
    "dmgBase": 12,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach"
    ],
    "range": 110,
    "count": 1,
    "burst": 4,
    "burstGap": 0.07,
    "target": "nearest",
    "hit": {
      "knock": 15
    }
  },
  "combo_finish": {
    "id": "combo_finish",
    "name": "猛龍誇強",
    "icon": "mo_combofinish",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 46,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "reach"
    ],
    "range": 120,
    "count": 1,
    "splash": 85,
    "splashPct": 1,
    "target": "nearest",
    "sound": "ef_bash",
    "hit": {
      "knock": 180,
      "sound": "ef_hit2"
    }
  },
  "fury": {
    "id": "fury",
    "name": "爆氣",
    "icon": "mo_explosionspirits",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 24,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "asura_strike": {
    "id": "asura_strike",
    "name": "阿修羅霸凰拳",
    "icon": "mo_extremityfist",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral",
      "cast"
    ],
    "cdBase": 22,
    "dmgBase": 170,
    "dmgScale": 1,
    "castTime": 2,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach"
    ],
    "range": 170,
    "count": 1,
    "target": "strongest",
    "sound": "ef_bash",
    "hit": {
      "knock": 320,
      "sound": "ef_hit2"
    }
  },
  "sonic_blow": {
    "id": "sonic_blow",
    "name": "音速投擲",
    "icon": "as_sonicblow",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "burst",
      "physical",
      "neutral"
    ],
    "cdBase": 7,
    "dmgBase": 9,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach"
    ],
    "range": 100,
    "count": 1,
    "burst": 8,
    "burstGap": 0.045,
    "target": "nearest",
    "sound": "sonicblow",
    "hit": {
      "knock": 8,
      "sound": "attack_dagger"
    }
  },
  "grimtooth": {
    "id": "grimtooth",
    "name": "無影之牙",
    "icon": "as_grimtooth",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 32,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area"
    ],
    "range": 250,
    "sound": "attack_dagger",
    "hit": {
      "knock": 60
    }
  },
  "enchant_poison": {
    "id": "enchant_poison",
    "name": "塗毒",
    "icon": "as_enchantpoison",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 20,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "venom_dust": {
    "id": "venom_dust",
    "name": "病毒散撥",
    "icon": "as_venomdust",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "physical",
      "neutral"
    ],
    "cdBase": 12,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area",
      "duration"
    ]
  },
  "cloaking": {
    "id": "cloaking",
    "name": "偽裝",
    "icon": "as_cloaking",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 18,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "venom_knife": {
    "id": "venom_knife",
    "name": "毒刃",
    "icon": "as_venomknife",
    "type": "projectile",
    "tags": [
      "melee",
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 5,
    "dmgBase": 24,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 11,
    "count": 1,
    "speed": 640,
    "life": 1,
    "pierce": 1,
    "aim": "spread",
    "sound": "nj_throw",
    "hit": {
      "poison": 8.8
    }
  },
  "back_stab": {
    "id": "back_stab",
    "name": "背刺",
    "icon": "rg_backstap",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd"
    ]
  },
  "raid": {
    "id": "raid",
    "name": "潛擊",
    "icon": "rg_raid",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 34,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 130,
    "sound": "hit_sword",
    "hit": {
      "blind": 1.5,
      "mark": 0.1,
      "markTime": 4,
      "knock": 60
    }
  },
  "divest_weapon": {
    "id": "divest_weapon",
    "name": "卸除武器",
    "icon": "rg_stripweapon",
    "type": "control",
    "tags": [
      "aura",
      "single",
      "neutral"
    ],
    "cdBase": 13,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "count"
    ]
  },
  "intimidate": {
    "id": "intimidate",
    "name": "脅持",
    "icon": "rg_intimidate",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 8,
    "dmgBase": 38,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach"
    ],
    "range": 120,
    "count": 1,
    "target": "nearest",
    "sound": "ef_bash",
    "hit": {
      "knock": 600,
      "stun": 1,
      "stunChance": 1,
      "sound": "ef_hit2"
    }
  },
  "steal_coin": {
    "id": "steal_coin",
    "name": "偷錢",
    "icon": "rg_stealcoin",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 5,
    "dmgBase": 30,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "reach",
      "count"
    ],
    "range": 95,
    "sound": "ef_steal"
  },
  "graffiti": {
    "id": "graffiti",
    "name": "塗鴉",
    "icon": "rg_graffiti",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "physical",
      "neutral"
    ],
    "cdBase": 14,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area",
      "duration"
    ]
  },
  "axe_tornado": {
    "id": "axe_tornado",
    "name": "旋風斧",
    "icon": "nc_axetornado",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "melee",
      "physical",
      "neutral"
    ],
    "cdBase": 8,
    "dmgBase": 17,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg",
      "count"
    ],
    "radius": 125,
    "tick": 0.25,
    "ticks": 3,
    "sound": "hit_sword",
    "hit": {
      "knock": 80
    }
  },
  "axe_boomerang": {
    "id": "axe_boomerang",
    "name": "回力斧",
    "icon": "nc_axeboomerang",
    "type": "projectile",
    "tags": [
      "melee",
      "projectile",
      "pierce",
      "return",
      "physical",
      "neutral"
    ],
    "cdBase": 7,
    "dmgBase": 32,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "speed",
      "area"
    ],
    "radius": 24,
    "count": 1,
    "speed": 470,
    "life": 1.2,
    "pierce": 99,
    "aim": "spread",
    "sound": "nj_throw",
    "hit": {
      "knock": 90,
      "sound": "ef_hit2"
    }
  },
  "weapon_perfection": {
    "id": "weapon_perfection",
    "name": "無視體型攻擊",
    "icon": "bs_weaponperfect",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 24,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "rush_quake": {
    "id": "rush_quake",
    "name": "衝擊震地",
    "icon": "mt_rush_quake",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "melee",
      "physical",
      "earth"
    ],
    "cdBase": 12,
    "dmgBase": 40,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "earth",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 150,
    "sound": "hammerfall",
    "effects": [
      {
        "key": "stun",
        "base": 0.4,
        "step": 0.08,
        "max": 1
      }
    ],
    "hit": {
      "stun": 1.2,
      "stunChance": 0.4,
      "knock": 120
    }
  },
  "greed": {
    "id": "greed",
    "name": "貪婪",
    "icon": "bs_greed",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "melee",
      "physical",
      "neutral"
    ],
    "cdBase": 16,
    "dmgBase": 24,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 150,
    "sound": "ef_coin",
    "hit": {
      "knock": 60
    }
  },
  "ore_discovery": {
    "id": "ore_discovery",
    "name": "尋找礦石",
    "icon": "bs_findingore",
    "type": "aoe",
    "tags": [
      "ground",
      "area",
      "melee",
      "physical",
      "earth"
    ],
    "cdBase": 11,
    "dmgBase": 22,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "earth",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "radius": 50,
    "tick": 0.12,
    "ticks": 6,
    "sound": "ef_hit4",
    "hit": {
      "knock": 100
    }
  },
  "acid_terror": {
    "id": "acid_terror",
    "name": "強酸攻擊",
    "icon": "am_acidterror",
    "type": "projectile",
    "tags": [
      "melee",
      "projectile",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 36,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "targets",
      "pierce",
      "speed"
    ],
    "radius": 13,
    "count": 1,
    "speed": 480,
    "life": 1.1,
    "aim": "spread",
    "sound": "nj_throw",
    "hit": {
      "mark": 0.15,
      "markTime": 5
    }
  },
  "demonstration": {
    "id": "demonstration",
    "name": "火煙瓶投擲",
    "icon": "am_demonstration",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "physical",
      "fire"
    ],
    "cdBase": 12,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area",
      "duration"
    ]
  },
  "call_homunculus": {
    "id": "call_homunculus",
    "name": "生命體召喚",
    "icon": "am_callhomun",
    "type": "orbit",
    "tags": [
      "orbit",
      "melee",
      "physical",
      "neutral"
    ],
    "cdBase": 26,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "duration"
    ]
  },
  "summon_flora": {
    "id": "summon_flora",
    "name": "生物調撥",
    "icon": "am_cannibalize",
    "type": "zone",
    "tags": [
      "ground",
      "area",
      "persistent",
      "physical",
      "neutral"
    ],
    "cdBase": 16,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area",
      "duration"
    ]
  },
  "potion_pitcher": {
    "id": "potion_pitcher",
    "name": "藥水投擲",
    "icon": "am_potionpitcher",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 14,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "chemical_protection": {
    "id": "chemical_protection",
    "name": "化學保護",
    "icon": "am_cp_armor",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 26,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "warmth_sun": {
    "id": "warmth_sun",
    "name": "太陽的溫暖",
    "icon": "sg_sun_warm",
    "type": "zone",
    "tags": [
      "aura",
      "area",
      "persistent",
      "melee",
      "physical",
      "fire"
    ],
    "cdBase": 16,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area",
      "duration"
    ]
  },
  "solar_burst": {
    "id": "solar_burst",
    "name": "太陽爆發",
    "icon": "sj_solarburst",
    "type": "aoe",
    "tags": [
      "melee",
      "area",
      "physical",
      "fire"
    ],
    "cdBase": 9,
    "dmgBase": 50,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "fire",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "area"
    ],
    "range": 170,
    "sound": "ef_firehit",
    "hit": {
      "knock": 110,
      "sound": "ef_firehit"
    }
  },
  "full_moon_kick": {
    "id": "full_moon_kick",
    "name": "滿月踢",
    "icon": "sj_fullmoonkick",
    "type": "aoe",
    "tags": [
      "aura",
      "area",
      "melee",
      "physical",
      "neutral"
    ],
    "cdBase": 9,
    "dmgBase": 42,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "area",
      "dmg"
    ],
    "radius": 140,
    "sound": "hit_fist4",
    "hit": {
      "knock": 160
    }
  },
  "new_moon_kick": {
    "id": "new_moon_kick",
    "name": "新月踢",
    "icon": "sj_newmoonkick",
    "type": "single",
    "tags": [
      "melee",
      "single",
      "physical",
      "neutral"
    ],
    "cdBase": 8,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd"
    ]
  },
  "falling_star": {
    "id": "falling_star",
    "name": "流星墜落",
    "icon": "sj_fallingstar",
    "type": "multi",
    "tags": [
      "melee",
      "multi",
      "physical",
      "neutral"
    ],
    "cdBase": 8,
    "dmgBase": 24,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "range": 480,
    "count": 4,
    "burstGap": 0.4,
    "splash": 45,
    "target": "random",
    "sound": "meteor",
    "hit": {
      "knock": 60,
      "sound": "ef_hit2"
    }
  },
  "union": {
    "id": "union",
    "name": "太陽和月亮和星星的融合",
    "icon": "sg_fusion",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 40,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "esma": {
    "id": "esma",
    "name": "艾斯麻",
    "icon": "sl_sma",
    "type": "multi",
    "tags": [
      "ranged_strike",
      "multi",
      "burst",
      "magic",
      "ghost",
      "cast"
    ],
    "cdBase": 5,
    "dmgBase": 18,
    "dmgScale": 1,
    "castTime": 2,
    "castKind": "single",
    "element": "ghost",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count"
    ],
    "range": 420,
    "count": 1,
    "burst": 1,
    "burstGap": 0.12,
    "target": "nearest",
    "sound": "ef_soulstrike",
    "hit": {
      "sound": "ef_hit2"
    }
  },
  "estin": {
    "id": "estin",
    "name": "艾斯提",
    "icon": "sl_stin",
    "type": "aoe",
    "tags": [
      "ranged_strike",
      "area",
      "magic",
      "wind",
      "cast"
    ],
    "cdBase": 6,
    "dmgBase": 26,
    "dmgScale": 1,
    "castTime": 2,
    "castKind": "single",
    "element": "wind",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd",
      "count",
      "area"
    ],
    "range": 380,
    "count": 1,
    "splash": 75,
    "splashPct": 1,
    "target": "nearest",
    "sound": "ef_thunderstorm",
    "hit": {
      "knock": 260
    }
  },
  "estun": {
    "id": "estun",
    "name": "艾斯敦",
    "icon": "sl_stun",
    "type": "single",
    "tags": [
      "ranged_strike",
      "single",
      "magic",
      "neutral",
      "cast"
    ],
    "cdBase": 6,
    "dmgBase": 28,
    "dmgScale": 1,
    "castTime": 2,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "dmg",
      "cd"
    ],
    "count": 1,
    "target": "strongest",
    "sound": "ef_soulstrike",
    "effects": [
      {
        "key": "stun",
        "base": 1.4,
        "step": 0.2
      }
    ],
    "hit": {
      "stun": 1.4,
      "stunChance": 1,
      "sound": "ef_hit2"
    }
  },
  "kaizel": {
    "id": "kaizel",
    "name": "凱易哲",
    "icon": "sl_kaizel",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 60,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "kaahi": {
    "id": "kaahi",
    "name": "凱阿希",
    "icon": "sl_kaahi",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 24,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  },
  "kaupe": {
    "id": "kaupe",
    "name": "凱誣僕",
    "icon": "sl_kaupe",
    "type": "buff",
    "tags": [
      "buff"
    ],
    "cdBase": 20,
    "dmgBase": 0,
    "dmgScale": 1,
    "castTime": 0,
    "castKind": "single",
    "element": "neutral",
    "isBolt": false,
    "countStep": 1,
    "basicExp": 0.5,
    "noRepeat": false,
    "aspects": [
      "cd",
      "duration"
    ]
  }
};

export const PASSIVE_SKILL_SPECS: Readonly<Record<string, PassiveSkillSpec>> = {
  "sword_mastery": {
    "id": "sword_mastery",
    "name": "單手劍使用熟練度",
    "icon": "sm_sword",
    "stats": {
      "damageMult": 0.08
    }
  },
  "two_hand": {
    "id": "two_hand",
    "name": "雙手劍使用熟練度",
    "icon": "sm_twohand",
    "stats": {
      "areaMult": 0.08
    }
  },
  "auto_berserk": {
    "id": "auto_berserk",
    "name": "狂暴狀態",
    "icon": "sm_autoberserk",
    "stats": {
      "lowHpDamage": 0.2
    }
  },
  "sp_recovery": {
    "id": "sp_recovery",
    "name": "禪心",
    "icon": "mg_srecovery",
    "stats": {
      "haste": 0.06
    }
  },
  "energy_coat": {
    "id": "energy_coat",
    "name": "能量外套",
    "icon": "mg_energycoat",
    "stats": {
      "damageReduction": 0.06
    }
  },
  "stone_curse": {
    "id": "stone_curse",
    "name": "石化術",
    "icon": "mg_stonecurse",
    "stats": {
      "petrifyChance": 0.02
    }
  },
  "owls_eye": {
    "id": "owls_eye",
    "name": "梟之眼",
    "icon": "ac_owl",
    "stats": {
      "critChance": 0.04
    }
  },
  "vultures_eye": {
    "id": "vultures_eye",
    "name": "鷹眼",
    "icon": "ac_vulture",
    "stats": {
      "projSpeedMult": 0.1,
      "areaMult": 0.06
    }
  },
  "making_arrow": {
    "id": "making_arrow",
    "name": "製作箭",
    "icon": "ac_makingarrow",
    "stats": {
      "extraProjectiles": 1
    }
  },
  "increase_agi": {
    "id": "increase_agi",
    "name": "加速術",
    "icon": "al_incagi",
    "stats": {
      "speedMult": 0.08,
      "haste": 0.04
    }
  },
  "angelus": {
    "id": "angelus",
    "name": "天使之護",
    "icon": "al_angelus",
    "stats": {
      "armor": 2
    }
  },
  "divine_protection": {
    "id": "divine_protection",
    "name": "天使之護",
    "icon": "al_dp",
    "stats": {
      "damageReduction": 0.05,
      "maxHp": 20
    }
  },
  "demon_bane": {
    "id": "demon_bane",
    "name": "天使之擊",
    "icon": "al_demonbane",
    "stats": {
      "bossUndeadMult": 0.12
    }
  },
  "double_attack": {
    "id": "double_attack",
    "name": "二刀連擊",
    "icon": "tf_double",
    "stats": {
      "doubleChance": 0.05
    }
  },
  "improve_dodge": {
    "id": "improve_dodge",
    "name": "殘影",
    "icon": "tf_miss",
    "stats": {
      "flee": 0.04,
      "speedMult": 0.03
    }
  },
  "steal": {
    "id": "steal",
    "name": "偷竊",
    "icon": "tf_steal",
    "stats": {
      "extraGemChance": 0.06
    }
  },
  "overcharge": {
    "id": "overcharge",
    "name": "高價賣出",
    "icon": "mc_overcharge",
    "stats": {
      "expMult": 0.08
    }
  },
  "discount": {
    "id": "discount",
    "name": "低價買進",
    "icon": "mc_discount",
    "stats": {
      "potionMult": 0.25,
      "potionDropMult": 0.3
    }
  },
  "pushcart": {
    "id": "pushcart",
    "name": "手推車使用",
    "icon": "mc_pushcart",
    "stats": {
      "damageMult": 0.05,
      "maxHp": 15
    }
  },
  "peaceful_break": {
    "id": "peaceful_break",
    "name": "平安的休息",
    "icon": "tk_hptime",
    "stats": {
      "regenStill": 2
    }
  },
  "kihop": {
    "id": "kihop",
    "name": "氣合",
    "icon": "tk_power",
    "stats": {
      "damageMult": 0.06
    }
  },
  "mild_wind": {
    "id": "mild_wind",
    "name": "溫和之風",
    "icon": "tk_sevenwind",
    "stats": {
      "areaMult": 0.07,
      "critChance": 0.02
    }
  },
  "dagger_throwing": {
    "id": "dagger_throwing",
    "name": "飛刀修練",
    "icon": "nj_tobidougu",
    "stats": {
      "damageMult": 0.08,
      "projSpeedMult": 0.06
    }
  },
  "cicada": {
    "id": "cicada",
    "name": "金蟬脫殼",
    "icon": "nj_utsusemi",
    "stats": {
      "flee": 0.05
    }
  },
  "ninja_soul": {
    "id": "ninja_soul",
    "name": "靈魂",
    "icon": "nj_nen",
    "stats": {
      "damageMult": 0.1,
      "maxHp": -5
    }
  },
  "single_action": {
    "id": "single_action",
    "name": "單槍射擊",
    "icon": "gs_singleaction",
    "stats": {
      "damageMult": 0.06,
      "critChance": 0.03
    }
  },
  "snake_eye": {
    "id": "snake_eye",
    "name": "瞄準之眼",
    "icon": "gs_snakeeye",
    "stats": {
      "projSpeedMult": 0.1,
      "areaMult": 0.06
    }
  },
  "chain_action": {
    "id": "chain_action",
    "name": "連鎖衝擊",
    "icon": "gs_chainaction",
    "stats": {
      "doubleChance": 0.05
    }
  },
  "madness_canceller": {
    "id": "madness_canceller",
    "name": "瘋狂凱斯樂",
    "icon": "gs_madnesscancel",
    "stats": {
      "haste": 0.06
    }
  },
  "peco": {
    "id": "peco",
    "name": "大嘴鳥",
    "icon": "kn_riding",
    "stats": {}
  },
  "homunculus": {
    "id": "homunculus",
    "name": "凡尼米斯",
    "icon": "am_callhomun",
    "stats": {}
  }
};
