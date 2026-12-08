/**
 * 戰鬥主動／被動技能完整靜態規格（168 主動＋31 被動＝199 技能）。
 * 來源：build/soul_linker-JI7_ZzFw.js（Build 7e733d390），識別名稱：`mod.g`（`we`）。
 */

import { SkillTag, type SkillCastMode, type SkillType } from '../skill';

/** 戰鬥規格使用的技能原型相容名稱。 */
export type ActiveSkillArchetype = SkillType;

/** 原作執行器使用額外旗標辨識詠唱、混合攻擊與普通攻擊。 */
type RuntimeSkillTag = SkillTag | 'cast' | 'hybrid' | 'basic';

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
  readonly burnTime?: number;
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
  readonly tags: readonly RuntimeSkillTag[];
  readonly cdBase: number;
  readonly dmgBase: number;
  readonly dmgScale: number;
  readonly castTime: number;
  readonly castKind: SkillCastMode;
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
    "name": "Bash",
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
    "name": "Magnum Break",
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
    "name": "Sword Dance",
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
    "name": "Provoke",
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
    "name": "Demoralizing Shout",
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
    "name": "Shield Bash",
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
    "name": "Endure",
    "icon": "sm_endure",
    "type": "buff",
    "tags": [
      SkillTag.Healing,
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
    "name": "Increase HP Recovery",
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
    "name": "Fire Bolt",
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
    "name": "Cold Bolt",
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
    "sound": "ef_icearrow",
    "hit": {
      "slow": 1.7
    }
  },
  "lightning": {
    "id": "lightning",
    "name": "Lightning Bolt",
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
    "name": "Soul Strike",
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
    "name": "Napalm Beat",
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
    "name": "Fire Wall",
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
    "name": "Frost Diver",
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
    "name": "Sight",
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
    "name": "Thunderstorm",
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
    "name": "Double Strafe",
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
    "name": "Arrow Shower",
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
    "name": "Arrow Rain",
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
    "name": "Retirada",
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
    "name": "Arcane Shot",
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
    "name": "Flecha ígnea",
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
    "name": "Arrow Repel",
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
    "name": "Improve Concentration",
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
    "name": "Heal",
    "icon": "al_heal",
    "type": "aoe",
    "tags": [
      SkillTag.Healing,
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
    "name": "Holy Light",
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
    "name": "Ruwach",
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
    "name": "Decrease AGI",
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
    "name": "Signum Crucis",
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
    "name": "Aqua Benedicta",
    "icon": "al_holywater",
    "type": "zone",
    "tags": [
      SkillTag.Healing,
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
    "name": "Blessing",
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
    "name": "Golpe sagrado",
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
    "name": "Envenom",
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
    "name": "Sand Attack",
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
    "name": "Throw Stone",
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
    "name": "Hiding",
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
    "name": "Poison Bomb",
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
    "name": "Shadowstep",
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
    "name": "Fan of Knives",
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
    "name": "Caltrops",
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
    "name": "Mammonite",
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
    "name": "Cart Revolution",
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
    "name": "Crazy Uproar",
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
    "name": "Enlarge Weight Limit",
    "icon": "mc_inccarry",
    "type": "buff",
    "tags": [
      SkillTag.Healing,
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
    "name": "Zeny Rain",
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
    "name": "Cart Rush",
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
    "name": "Vending",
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
    "name": "Tornado Kick",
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
    "name": "Heel Drop",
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
    "name": "Roundhouse",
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
    "name": "Counter Kick",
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
    "name": "Sprint",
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
    "name": "Throw Shuriken",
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
    "name": "Throw Kunai",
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
    "name": "Throw Huuma Shuriken",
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
    "name": "Flaming Petals",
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
    "name": "Lightning Strike",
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
    "name": "Triple Action",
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
    "name": "Rapid Shower",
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
    "name": "Spread Attack",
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
    "name": "Desperado",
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
    "name": "Ground Drift",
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
    "name": "Tracking",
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
    "name": "Ataque: Arco",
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
    "name": "Ataque: Arma de fuego",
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
    "name": "Ataque: Huuma",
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
    "name": "Ataque: Báculo",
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
    "name": "Ataque: Infusión elemental",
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
    "name": "Ataque: Infusión elemental (cuerpo a cuerpo)",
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
    "name": "Ataque: Espada",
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
    "name": "Ataque: Espada a dos manos",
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
    "name": "Ataque: Hacha",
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
    "name": "Ataque: Hacha a dos manos",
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
    "name": "Ataque: Lanza",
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
    "name": "Ataque: Lanza a dos manos",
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
    "name": "Ataque: Daga",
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
    "name": "Ataque: Maza",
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
    "name": "Ataque: Puños",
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
    "name": "Ataque: Katar",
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
    "name": "Ataque: Nudillos",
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
    "name": "Ataque: Libro",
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
    "name": "Ataque: Instrumento",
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
    "name": "Ataque: Látigo",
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
    "name": "Brandish Spear",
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
    "dmgScale": 1.3,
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
    "name": "Charge Attack",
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
    "dmgScale": 1.3,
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
    "name": "Pierce",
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
    "dmgScale": 1.3,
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
    "name": "Spear Boomerang",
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
    "dmgScale": 1.3,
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
    "name": "Counter Attack",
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
    "dmgScale": 1.3,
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
    "name": "Bowling Bash",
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
    "dmgScale": 1.3,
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
    "name": "Spear Quicken",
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
    "name": "Shield Charge",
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
    "dmgScale": 1.3,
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
    "name": "Holy Cross",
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
    "dmgScale": 1.3,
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
    "name": "Grand Cross",
    "icon": "cr_grandcross",
    "type": "aoe",
    "tags": [
      SkillTag.Healing,
      "aura",
      "area",
      "melee",
      "physical",
      "holy",
      "cast"
    ],
    "cdBase": 12,
    "dmgBase": 70,
    "dmgScale": 1.3,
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
    "name": "Shield Boomerang",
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
    "dmgScale": 1.3,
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
    "name": "Auto Guard",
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
    "name": "Meteor Storm",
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
    "dmgScale": 1.3,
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
    "name": "Fire Pillar",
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
    "dmgScale": 1.3,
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
    "name": "Frost Nova",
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
    "dmgScale": 1.3,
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
    "name": "Storm Gust",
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
    "dmgScale": 1.3,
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
    "name": "Jupitel Thunder",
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
    "dmgScale": 1.3,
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
    "name": "Lord of Vermilion",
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
    "dmgScale": 1.3,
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
    "name": "Volcano",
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
    "dmgScale": 1.3,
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
    "name": "Deluge",
    "icon": "sa_deluge",
    "type": "zone",
    "tags": [
      SkillTag.Healing,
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
    "name": "Earth Spike",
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
    "dmgScale": 1.3,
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
    "name": "Heaven's Drive",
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
    "dmgScale": 1.3,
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
    "name": "Hindsight",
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
    "name": "Abracadabra",
    "icon": "sa_abracadabra",
    "type": "aoe",
    "tags": [
      SkillTag.Healing,
      "aura",
      "area",
      "magic",
      "neutral"
    ],
    "cdBase": 14,
    "dmgBase": 0,
    "dmgScale": 1.3,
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
    "name": "Blitz Beat",
    "icon": "ht_blitzbeat",
    "type": "multi",
    "tags": [
      SkillTag.Summon,
      "ranged_strike",
      "multi",
      "burst",
      "physical",
      "neutral"
    ],
    "cdBase": 6,
    "dmgBase": 0,
    "dmgScale": 1.3,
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
    "name": "Detecting",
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
    "name": "Claymore Trap",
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
    "dmgScale": 1.3,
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
    "name": "Sandman",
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
    "name": "Beast Strafing",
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
    "dmgScale": 1.3,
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
    "name": "Phantasmic Arrow",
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
    "dmgScale": 1.3,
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
    "name": "Arrow Vulcan",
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
    "dmgScale": 1.3,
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
    "name": "Dissonance",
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
    "dmgScale": 1.3,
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
    "name": "Lullaby",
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
    "name": "Loki's Veil",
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
    "name": "A Drum on the Battlefield",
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
    "name": "Invulnerable Siegfried",
    "icon": "bd_siegfried",
    "type": "buff",
    "tags": [
      SkillTag.Healing,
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
    "name": "Sanctuary",
    "icon": "pr_sanctuary",
    "type": "zone",
    "tags": [
      SkillTag.Healing,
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
    "name": "Safety Wall",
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
    "name": "Benedictio",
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
    "dmgScale": 1.3,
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
    "name": "Magnus Exorcismus",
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
    "dmgScale": 1.3,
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
    "name": "Impositio Manus",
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
    "name": "Magnificat",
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
    "name": "Call Spirits",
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
    "name": "Finger Offensive",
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
    "dmgScale": 1.3,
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
    "name": "Chain Combo",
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
    "dmgScale": 1.3,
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
    "name": "Combo Finish",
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
    "dmgScale": 1.3,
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
    "name": "Fury",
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
    "name": "Asura Strike",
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
    "dmgScale": 1.3,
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
    "name": "Sonic Blow",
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
    "dmgScale": 1.3,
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
    "name": "Grimtooth",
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
    "dmgScale": 1.3,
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
    "name": "Enchant Poison",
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
    "name": "Venom Dust",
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
    "dmgScale": 1.3,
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
    "name": "Cloaking",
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
    "name": "Venom Knife",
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
    "dmgScale": 1.3,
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
    "name": "Back Stab",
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
    "dmgScale": 1.3,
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
    "name": "Raid",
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
    "dmgScale": 1.3,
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
    "name": "Divest Weapon",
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
    "name": "Intimidate",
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
    "dmgScale": 1.3,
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
    "name": "Steal Coin",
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
    "dmgScale": 1.3,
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
    "name": "Graffiti",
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
    "dmgScale": 1.3,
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
    "name": "Axe Tornado",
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
    "dmgScale": 1.3,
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
    "name": "Axe Boomerang",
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
    "dmgScale": 1.3,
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
    "name": "Weapon Perfection",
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
    "name": "Rush Quake",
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
    "dmgScale": 1.3,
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
    "name": "Greed",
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
    "dmgScale": 1.3,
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
    "name": "Ore Discovery",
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
    "dmgScale": 1.3,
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
    "name": "Acid Terror",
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
    "dmgScale": 1.3,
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
    "name": "Demonstration",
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
    "dmgScale": 1.3,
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
    "name": "Call Homunculus",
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
    "name": "Summon Flora",
    "icon": "am_cannibalize",
    "type": "zone",
    "tags": [
      SkillTag.Summon,
      "ground",
      "area",
      "persistent",
      "physical",
      "neutral"
    ],
    "cdBase": 16,
    "dmgBase": 0,
    "dmgScale": 1.3,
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
    "name": "Potion Pitcher",
    "icon": "am_potionpitcher",
    "type": "buff",
    "tags": [
      SkillTag.Healing,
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
    "name": "Chemical Protection",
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
    "name": "Warmth of the Sun",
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
    "dmgScale": 1.3,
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
    "name": "Solar Burst",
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
    "dmgScale": 1.3,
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
    "name": "Full Moon Kick",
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
    "dmgScale": 1.3,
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
    "name": "New Moon Kick",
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
    "dmgScale": 1.3,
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
    "name": "Falling Star",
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
    "dmgScale": 1.3,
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
    "name": "Union of the Sun, Moon and Stars",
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
    "name": "Esma",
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
    "dmgScale": 1.3,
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
    "name": "Estin",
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
    "dmgScale": 1.3,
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
    "name": "Estun",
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
    "dmgScale": 1.3,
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
    "name": "Kaizel",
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
    "name": "Kaahi",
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
    "name": "Kaupe",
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
    "name": "Sword Mastery",
    "icon": "sm_sword",
    "stats": {
      "damageMult": 0.08
    }
  },
  "two_hand": {
    "id": "two_hand",
    "name": "Two-Hand Mastery",
    "icon": "sm_twohand",
    "stats": {
      "areaMult": 0.08
    }
  },
  "auto_berserk": {
    "id": "auto_berserk",
    "name": "Auto Berserk",
    "icon": "sm_autoberserk",
    "stats": {
      "lowHpDamage": 0.2
    }
  },
  "sp_recovery": {
    "id": "sp_recovery",
    "name": "Increase SP Recovery",
    "icon": "mg_srecovery",
    "stats": {
      "haste": 0.06
    }
  },
  "energy_coat": {
    "id": "energy_coat",
    "name": "Energy Coat",
    "icon": "mg_energycoat",
    "stats": {
      "damageReduction": 0.06
    }
  },
  "stone_curse": {
    "id": "stone_curse",
    "name": "Stone Curse",
    "icon": "mg_stonecurse",
    "stats": {
      "petrifyChance": 0.02
    }
  },
  "owls_eye": {
    "id": "owls_eye",
    "name": "Owl's Eye",
    "icon": "ac_owl",
    "stats": {
      "critChance": 0.04
    }
  },
  "vultures_eye": {
    "id": "vultures_eye",
    "name": "Vulture's Eye",
    "icon": "ac_vulture",
    "stats": {
      "projSpeedMult": 0.1,
      "areaMult": 0.06
    }
  },
  "making_arrow": {
    "id": "making_arrow",
    "name": "Arrow Crafting",
    "icon": "ac_makingarrow",
    "stats": {
      "extraProjectiles": 1
    }
  },
  "increase_agi": {
    "id": "increase_agi",
    "name": "Increase AGI",
    "icon": "al_incagi",
    "stats": {
      "speedMult": 0.08,
      "haste": 0.04
    }
  },
  "angelus": {
    "id": "angelus",
    "name": "Angelus",
    "icon": "al_angelus",
    "stats": {
      "armor": 2
    }
  },
  "divine_protection": {
    "id": "divine_protection",
    "name": "Divine Protection",
    "icon": "al_dp",
    "stats": {
      "damageReduction": 0.05,
      "maxHp": 20
    }
  },
  "demon_bane": {
    "id": "demon_bane",
    "name": "Demon Bane",
    "icon": "al_demonbane",
    "stats": {
      "bossUndeadMult": 0.12
    }
  },
  "double_attack": {
    "id": "double_attack",
    "name": "Double Attack",
    "icon": "tf_double",
    "stats": {
      "doubleChance": 0.05
    }
  },
  "improve_dodge": {
    "id": "improve_dodge",
    "name": "Improve Dodge",
    "icon": "tf_miss",
    "stats": {
      "flee": 0.04,
      "speedMult": 0.03
    }
  },
  "steal": {
    "id": "steal",
    "name": "Steal",
    "icon": "tf_steal",
    "stats": {
      "extraGemChance": 0.06
    }
  },
  "overcharge": {
    "id": "overcharge",
    "name": "Overcharge",
    "icon": "mc_overcharge",
    "stats": {
      "expMult": 0.08
    }
  },
  "discount": {
    "id": "discount",
    "name": "Discount",
    "icon": "mc_discount",
    "stats": {
      "potionMult": 0.25,
      "potionDropMult": 0.3
    }
  },
  "pushcart": {
    "id": "pushcart",
    "name": "Pushcart",
    "icon": "mc_pushcart",
    "stats": {
      "damageMult": 0.05,
      "maxHp": 15
    }
  },
  "peaceful_break": {
    "id": "peaceful_break",
    "name": "Peaceful Break",
    "icon": "tk_hptime",
    "stats": {
      "regenStill": 2
    }
  },
  "kihop": {
    "id": "kihop",
    "name": "Kihop",
    "icon": "tk_power",
    "stats": {
      "damageMult": 0.06
    }
  },
  "mild_wind": {
    "id": "mild_wind",
    "name": "Mild Wind",
    "icon": "tk_sevenwind",
    "stats": {
      "areaMult": 0.07,
      "critChance": 0.02
    }
  },
  "dagger_throwing": {
    "id": "dagger_throwing",
    "name": "Dagger Throwing Practice",
    "icon": "nj_tobidougu",
    "stats": {
      "damageMult": 0.08,
      "projSpeedMult": 0.06
    }
  },
  "cicada": {
    "id": "cicada",
    "name": "Cicada Skin Shed",
    "icon": "nj_utsusemi",
    "stats": {
      "flee": 0.05
    }
  },
  "ninja_soul": {
    "id": "ninja_soul",
    "name": "Soul",
    "icon": "nj_nen",
    "stats": {
      "damageMult": 0.1,
      "maxHp": -5
    }
  },
  "single_action": {
    "id": "single_action",
    "name": "Single Action",
    "icon": "gs_singleaction",
    "stats": {
      "damageMult": 0.06,
      "critChance": 0.03
    }
  },
  "snake_eye": {
    "id": "snake_eye",
    "name": "Snake Eye",
    "icon": "gs_snakeeye",
    "stats": {
      "projSpeedMult": 0.1,
      "areaMult": 0.06
    }
  },
  "chain_action": {
    "id": "chain_action",
    "name": "Chain Action",
    "icon": "gs_chainaction",
    "stats": {
      "doubleChance": 0.05
    }
  },
  "madness_canceller": {
    "id": "madness_canceller",
    "name": "Madness Canceller",
    "icon": "gs_madnesscancel",
    "stats": {
      "haste": 0.06
    }
  },
  "peco": {
    "id": "peco",
    "name": "Peco Peco",
    "icon": "kn_riding",
    "stats": {}
  },
  "homunculus": {
    "id": "homunculus",
    "name": "Vanilmirth",
    "icon": "am_callhomun",
    "stats": {}
  }
};
