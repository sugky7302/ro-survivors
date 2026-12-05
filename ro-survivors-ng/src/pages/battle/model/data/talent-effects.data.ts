/**
 * 天賦進階效果完整靜態表（extByRank、gearStat、modHitByRank、modAlso、modOwn）
 * 與通用天賦鉤子表（h5 / p5 / f5 / g5 / v5 / b5 / y5 / _5）。
 * 來源：build/soul_linker-JI7_ZzFw.js（Build 7e733d390），識別名稱：`mod.d`、`le.*`、`_5`。
 */

import type { SkillHitFlags } from './skill-specs.data';

export interface TalentGearStatDetail {
  readonly weapons: readonly string[];
  readonly statByRank?: readonly Readonly<Record<string, number>>[];
  readonly extByRank?: readonly Readonly<Record<string, number>>[];
}

export interface TalentEffectDetail {
  readonly extByRank?: readonly Readonly<Record<string, number>>[];
  readonly gearStat?: TalentGearStatDetail;
  readonly modHitSkill?: string;
  readonly modHitByRank?: readonly SkillHitFlags[];
  readonly modAlso?: readonly string[];
  readonly modOwn?: Readonly<Record<string, number>>;
}

export interface FinAutoHookSpec {
  readonly skill: string;
  readonly chance: number;
  readonly mult: number;
}

export interface FinFieldHookSpec {
  readonly skill: string;
  readonly pctPerSec: number;
  readonly secs: number;
}

export interface FinExecuteHookSpec {
  readonly skill: string;
  readonly hp: number;
}

export interface FinLeechHookSpec {
  readonly skill: string;
  readonly v: number;
}

export interface FinEmpowerHookSpec {
  readonly skill: string;
  readonly buff: string;
  readonly v: number;
  readonly secs: number;
}

export interface StepCastBuffHookSpec {
  readonly k: string;
  readonly skill: string;
  readonly buff: string;
  readonly secs: number;
}

export const TALENT_EFFECT_DETAILS: Readonly<Record<string, TalentEffectDetail>> = {
  "swordsman.0.fatal_blow": {
    "modHitSkill": "bash",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.05
      },
      {
        "stun": 1,
        "stunChance": 0.1
      },
      {
        "stun": 1,
        "stunChance": 0.15
      }
    ]
  },
  "swordsman.0.magnum_mark": {
    "modHitSkill": "magnum",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "swordsman.0.magnum_inferno": {
    "extByRank": [
      {
        "magnumInferno": 1
      }
    ]
  },
  "swordsman.0.shout_weaken": {
    "modHitSkill": "demoralizing_shout",
    "modHitByRank": [
      {
        "weaken": 0.02
      },
      {
        "weaken": 0.04
      },
      {
        "weaken": 0.06
      },
      {
        "weaken": 0.08
      },
      {
        "weaken": 0.1
      }
    ]
  },
  "swordsman.0.shout_dread": {
    "modHitSkill": "demoralizing_shout",
    "modHitByRank": [
      {
        "slow": 1.5
      },
      {
        "slow": 3
      }
    ]
  },
  "swordsman.1.auto_berserk": {
    "gearStat": {
      "weapons": [
        "양손검"
      ],
      "statByRank": [
        {
          "lowHpDamage": 0.08,
          "reachMult": 0.25
        },
        {
          "lowHpDamage": 0.16,
          "reachMult": 0.25
        },
        {
          "lowHpDamage": 0.24,
          "reachMult": 0.25
        }
      ]
    }
  },
  "swordsman.1.cleave": {
    "extByRank": [
      {
        "danceReach": 1
      }
    ]
  },
  "swordsman.1.adrenaline": {
    "extByRank": [
      {
        "areaSkillDmg": 0.15
      },
      {
        "areaSkillDmg": 0.3
      }
    ]
  },
  "swordsman.2.endure_cd": {
    "extByRank": [
      {
        "endureSecs": 1
      },
      {
        "endureSecs": 2
      },
      {
        "endureSecs": 3
      }
    ]
  },
  "swordsman.2.guard_up": {
    "extByRank": [
      {
        "guardUp": 0.15
      },
      {
        "guardUp": 0.3
      },
      {
        "guardUp": 0.45
      }
    ]
  },
  "swordsman.2.taunt": {
    "modHitSkill": "provoke",
    "modHitByRank": [
      {
        "mark": 0.06
      },
      {
        "mark": 0.12
      }
    ]
  },
  "swordsman.2.endure_heal": {
    "extByRank": [
      {
        "endureHeal": 0.05
      },
      {
        "endureHeal": 0.1
      }
    ]
  },
  "swordsman.2.bulldozer": {
    "modHitSkill": "shield_bash",
    "modHitByRank": [
      {
        "drag": 0.15
      }
    ]
  },
  "swordsman.2.wall": {
    "extByRank": [
      {
        "wallRage": 0.05
      },
      {
        "wallRage": 0.1
      }
    ]
  },
  "swordsman.2.last_breath": {
    "extByRank": [
      {
        "lastBreath": 1
      }
    ]
  },
  "mage.0.combustion": {
    "modHitSkill": "elem:fire",
    "modHitByRank": [
      {
        "burn": 0.225
      },
      {
        "burn": 0.45
      },
      {
        "burn": 0.675
      }
    ]
  },
  "mage.1.freeze": {
    "modHitSkill": "elem:water",
    "modHitByRank": [
      {
        "freezeChance": 0.06
      },
      {
        "freezeChance": 0.12
      },
      {
        "freezeChance": 0.18
      },
      {
        "freezeChance": 0.24
      },
      {
        "freezeChance": 0.3
      }
    ]
  },
  "mage.1.shatter": {
    "modHitSkill": "elem:water",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 3
      },
      {
        "mark": 0.1,
        "markTime": 3
      }
    ]
  },
  "mage.1.glaciation": {
    "modHitSkill": "frost_diver",
    "modHitByRank": [
      {
        "freeze": 0.3
      },
      {
        "freeze": 0.6
      },
      {
        "freeze": 0.9
      },
      {
        "freeze": 1.2
      },
      {
        "freeze": 1.5
      }
    ]
  },
  "mage.1.ice_rain": {
    "modHitSkill": "elem:water",
    "modHitByRank": [
      {
        "frozenBonus": 0.2
      },
      {
        "frozenBonus": 0.4
      },
      {
        "frozenBonus": 0.6
      },
      {
        "frozenBonus": 0.8
      },
      {
        "frozenBonus": 1
      }
    ]
  },
  "mage.1.frost_area": {
    "modHitSkill": "frost_diver",
    "modHitByRank": [
      {
        "freezeNova": 2
      }
    ]
  },
  "mage.1.eternal_winter": {
    "extByRank": [
      {
        "iceBurst": 1
      }
    ]
  },
  "mage.2.soul_split": {
    "modHitSkill": "soul_strike",
    "modHitByRank": [
      {
        "soulSplit": 0.2
      },
      {
        "soulSplit": 0.4
      },
      {
        "soulSplit": 0.6
      },
      {
        "soulSplit": 0.8
      },
      {
        "soulSplit": 1
      }
    ]
  },
  "mage.2.soul_ward": {
    "modHitSkill": "soul_strike",
    "modHitByRank": [
      {
        "soulWard": 0.02
      }
    ]
  },
  "archer.0.serrated": {
    "modHitSkill": "basic",
    "modHitByRank": [
      {
        "critBonus": 0.03
      },
      {
        "critBonus": 0.06
      },
      {
        "critBonus": 0.09
      }
    ]
  },
  "archer.0.ds_ramp": {
    "extByRank": [
      {
        "preyMark": 0.08
      },
      {
        "preyMark": 0.16
      }
    ]
  },
  "archer.1.live_flame": {
    "modHitSkill": "fire_arrow",
    "modHitByRank": [
      {
        "burn": 0.3
      },
      {
        "burn": 0.6
      },
      {
        "burn": 0.9
      },
      {
        "burn": 1.2
      },
      {
        "burn": 1.5
      }
    ]
  },
  "archer.1.gravity": {
    "modHitSkill": "arcane_shot",
    "modHitByRank": [
      {
        "slow": 1
      },
      {
        "slow": 2
      }
    ]
  },
  "archer.2.mark_prey": {
    "modHitSkill": "arrow_shower",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 3
      },
      {
        "mark": 0.1,
        "markTime": 3
      },
      {
        "mark": 0.15,
        "markTime": 3
      }
    ]
  },
  "archer.2.weighted": {
    "modHitSkill": "arrow_rain",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "archer.2.repel_wide": {
    "modHitSkill": "arrow_repel",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      },
      {
        "stun": 1,
        "stunChance": 0.18
      }
    ]
  },
  "acolyte.0.grace_dmg": {
    "extByRank": [
      {
        "graceDmg": 0.25
      },
      {
        "graceDmg": 0.5
      }
    ]
  },
  "acolyte.0.aqua_heal": {
    "extByRank": [
      {
        "aquaHeal": 0.05
      },
      {
        "aquaHeal": 0.1
      },
      {
        "aquaHeal": 0.15
      }
    ]
  },
  "acolyte.0.bless_haste": {
    "extByRank": [
      {
        "blessHaste": 15
      }
    ]
  },
  "acolyte.0.aqua_slow": {
    "modHitSkill": "aqua_benedicta",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "acolyte.0.basilica": {
    "extByRank": [
      {
        "basilicaHp": 4
      },
      {
        "basilicaHp": 8
      },
      {
        "basilicaHp": 12
      }
    ]
  },
  "acolyte.0.fountain": {
    "extByRank": [
      {
        "fountain": 1
      }
    ]
  },
  "acolyte.1.lex_divina": {
    "modHitSkill": "holy_light",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.1
      },
      {
        "stun": 1,
        "stunChance": 0.2
      }
    ]
  },
  "acolyte.1.sin": {
    "modHitSkill": "decrease_agi",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "acolyte.1.lex_aeterna": {
    "extByRank": [
      {
        "lexAeterna": 0.05
      },
      {
        "lexAeterna": 0.1
      },
      {
        "lexAeterna": 0.15
      }
    ]
  },
  "acolyte.1.condemn": {
    "modHitSkill": "signum_crucis",
    "modHitByRank": [
      {
        "mark": 0.04,
        "markTime": 2
      },
      {
        "mark": 0.08,
        "markTime": 2
      },
      {
        "mark": 0.12,
        "markTime": 2
      }
    ]
  },
  "acolyte.1.crucis_dur": {
    "extByRank": [
      {
        "groundDur": 0.15
      },
      {
        "groundDur": 0.3
      },
      {
        "groundDur": 0.45
      }
    ],
    "modAlso": [
      "aqua_benedicta"
    ]
  },
  "acolyte.1.purify": {
    "extByRank": [
      {
        "purify": 0.1
      },
      {
        "purify": 0.2
      }
    ]
  },
  "acolyte.1.divine_judgement": {
    "extByRank": [
      {
        "divineJudgement": 1
      }
    ]
  },
  "acolyte.2.fervor": {
    "extByRank": [
      {
        "fervorCharges": 1
      },
      {
        "fervorCharges": 2
      }
    ]
  },
  "acolyte.2.smite_cd": {
    "modHitSkill": "basic",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ],
    "modAlso": [
      "holy_smite"
    ]
  },
  "acolyte.2.blessed_hand": {
    "modHitSkill": "holy_smite",
    "modHitByRank": [
      {
        "stun": 1
      }
    ]
  },
  "acolyte.2.holy_rhythm": {
    "modAlso": [
      "holy_smite"
    ],
    "modOwn": {
      "dmg": 0.06
    }
  },
  "acolyte.2.bless_proc": {
    "extByRank": [
      {
        "blessProc": 0.02,
        "blessCrit": 0.02
      },
      {
        "blessProc": 0.04,
        "blessCrit": 0.04
      },
      {
        "blessProc": 0.06,
        "blessCrit": 0.06
      }
    ]
  },
  "acolyte.2.light_strike": {
    "extByRank": [
      {
        "sentinel": 1
      }
    ]
  },
  "thief.0.poison": {
    "modHitSkill": "envenom",
    "modHitByRank": [
      {
        "poisonMult": 0.05
      },
      {
        "poisonMult": 0.1
      },
      {
        "poisonMult": 0.15
      },
      {
        "poisonMult": 0.2
      },
      {
        "poisonMult": 0.25
      }
    ]
  },
  "thief.0.toxin": {
    "modHitSkill": "poison_bomb",
    "modHitByRank": [
      {
        "poisonTime": 1
      },
      {
        "poisonTime": 2
      }
    ]
  },
  "thief.1.dagger": {
    "gearStat": {
      "weapons": [
        "단검",
        "카타르"
      ],
      "statByRank": [
        {
          "basicExpBonus": 0.05
        },
        {
          "basicExpBonus": 0.1
        },
        {
          "basicExpBonus": 0.15
        },
        {
          "basicExpBonus": 0.2
        },
        {
          "basicExpBonus": 0.25
        }
      ]
    }
  },
  "thief.1.blind": {
    "modHitSkill": "sand_attack",
    "modHitByRank": [
      {
        "blind": 0.5
      },
      {
        "blind": 1
      },
      {
        "blind": 1.5
      }
    ]
  },
  "thief.1.strip": {
    "modHitSkill": "basic",
    "modHitByRank": [
      {
        "mark": 0.1,
        "markTime": 2
      },
      {
        "mark": 0.2,
        "markTime": 2
      },
      {
        "mark": 0.3,
        "markTime": 2
      }
    ]
  },
  "thief.1.stone_stun": {
    "extByRank": [
      {
        "stoneShatter": 0.2
      },
      {
        "stoneShatter": 0.4
      }
    ]
  },
  "thief.2.ambush": {
    "extByRank": [
      {
        "critSplash": 0.3
      }
    ]
  },
  "thief.2.dimension_door": {
    "extByRank": [
      {
        "stepLifesteal": 0.001
      },
      {
        "stepLifesteal": 0.001
      },
      {
        "stepLifesteal": 0.001
      }
    ]
  },
  "merchant.0.zeny_mark": {
    "modHitSkill": "zeny_rain",
    "modHitByRank": [
      {
        "zenyMark": 2
      },
      {
        "zenyMark": 4
      },
      {
        "zenyMark": 6
      }
    ]
  },
  "merchant.0.vend_double": {
    "extByRank": [
      {
        "vendDouble": 1
      }
    ]
  },
  "merchant.0.zeny_pierce": {
    "modHitSkill": "cart_revolution",
    "modHitByRank": [
      {
        "zenyVuln": 1
      }
    ]
  },
  "merchant.0.vending": {
    "extByRank": [
      {
        "greatMerchant": 1
      }
    ]
  },
  "merchant.1.rush_stun": {
    "extByRank": [
      {
        "rushCart": 0.2
      },
      {
        "rushCart": 0.4
      },
      {
        "rushCart": 0.6
      },
      {
        "rushCart": 0.8
      },
      {
        "rushCart": 1
      }
    ]
  },
  "merchant.2.mammo_area": {
    "modHitSkill": "mammonite",
    "modHitByRank": [
      {
        "zenyBonus": 0.1
      },
      {
        "zenyBonus": 0.2
      }
    ]
  },
  "merchant.2.hammerfall": {
    "modHitSkill": "mammonite",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.05
      },
      {
        "stun": 1,
        "stunChance": 0.1
      },
      {
        "stun": 1,
        "stunChance": 0.15
      },
      {
        "stun": 1,
        "stunChance": 0.2
      },
      {
        "stun": 1,
        "stunChance": 0.25
      }
    ]
  },
  "merchant.2.melt": {
    "extByRank": [
      {
        "meltdown": 0.05
      },
      {
        "meltdown": 0.1
      }
    ]
  },
  "merchant.2.maximize": {
    "modHitSkill": "mammonite",
    "modHitByRank": [
      {
        "zenyCost": 5
      }
    ]
  },
  "taekwon.0.dizzy": {
    "modHitSkill": "tornado_kick",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.04
      },
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.12
      }
    ]
  },
  "taekwon.1.concussion": {
    "modHitSkill": "heel_drop",
    "modHitByRank": [
      {
        "stun": 0.3
      },
      {
        "stun": 0.6
      },
      {
        "stun": 0.9
      }
    ]
  },
  "ninja.1.ice": {
    "modHitSkill": "lightning_strike",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "ninja.2.mist": {
    "modHitSkill": "kunai",
    "modHitByRank": [
      {
        "blind": 0.5
      },
      {
        "blind": 1
      }
    ]
  },
  "ninja.2.kunai_poison": {
    "modHitSkill": "kunai",
    "modHitByRank": [
      {
        "poison": 1.5
      },
      {
        "poison": 3
      },
      {
        "poison": 4.5
      }
    ]
  },
  "gunslinger.0.fling": {
    "modHitSkill": "triple_action",
    "modHitByRank": [
      {
        "mark": 0.04,
        "markTime": 3
      },
      {
        "mark": 0.08,
        "markTime": 3
      }
    ]
  },
  "gunslinger.1.knockback": {
    "modHitSkill": "spread_attack",
    "modHitByRank": [
      {
        "slow": 0.4
      },
      {
        "slow": 0.8
      }
    ]
  },
  "gunslinger.1.dust": {
    "modHitSkill": "desperado",
    "modHitByRank": [
      {
        "blind": 0.5
      },
      {
        "blind": 1
      }
    ]
  },
  "gunslinger.2.drift_stun": {
    "modHitSkill": "ground_drift",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.05
      },
      {
        "stun": 1,
        "stunChance": 0.1
      }
    ]
  },
  "knight.0.p0": {
    "extByRank": [
      {
        "pecoRide": 1
      }
    ]
  },
  "knight.0.p1": {
    "extByRank": [
      {
        "pecoTrample": 4
      },
      {
        "pecoTrample": 8
      },
      {
        "pecoTrample": 12
      },
      {
        "pecoTrample": 16
      },
      {
        "pecoTrample": 20
      }
    ]
  },
  "knight.0.p2": {
    "extByRank": [
      {
        "pecoGallop": 0.03
      },
      {
        "pecoGallop": 0.06
      },
      {
        "pecoGallop": 0.09
      },
      {
        "pecoGallop": 0.12
      },
      {
        "pecoGallop": 0.15
      }
    ]
  },
  "knight.0.s1a2": {
    "modHitSkill": "brandish_spear",
    "modHitByRank": [
      {
        "slow": 0.6
      },
      {
        "slow": 1.2
      },
      {
        "slow": 1.8
      }
    ]
  },
  "knight.0.s1a3": {
    "modHitSkill": "brandish_spear",
    "modHitByRank": [
      {
        "knock": 60
      },
      {
        "knock": 120
      }
    ]
  },
  "knight.0.s1af": {
    "modHitSkill": "brandish_spear",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 1
      }
    ]
  },
  "knight.0.s1b3": {
    "modHitSkill": "brandish_spear",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      }
    ]
  },
  "knight.0.s2a3": {
    "modHitSkill": "charge_attack",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.1
      },
      {
        "stun": 1,
        "stunChance": 0.2
      }
    ]
  },
  "knight.0.s2af": {
    "extByRank": [
      {
        "chargePath": 1
      }
    ]
  },
  "knight.0.s2b2": {
    "modHitSkill": "charge_attack",
    "modHitByRank": [
      {
        "weaken": 0.1,
        "weakenTime": 5
      },
      {
        "weaken": 0.2,
        "weakenTime": 5
      },
      {
        "weaken": 0.3,
        "weakenTime": 5
      }
    ]
  },
  "knight.0.s2b3": {
    "modHitSkill": "charge_attack",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "knight.0.s2bf": {
    "extByRank": [
      {
        "fin.refresh.charge_attack": 1
      }
    ]
  },
  "knight.1.s1a3": {
    "modHitSkill": "pierce",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "knight.1.s1af": {
    "extByRank": [
      {
        "fin.chain.pierce": 1
      }
    ]
  },
  "knight.1.s1b2": {
    "modHitSkill": "pierce",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      },
      {
        "mark": 0.15,
        "markTime": 4
      }
    ]
  },
  "knight.1.s1b3": {
    "modHitSkill": "pierce",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "knight.1.s1bf": {
    "extByRank": [
      {
        "fin.execute.pierce": 1
      }
    ]
  },
  "knight.1.s2af": {
    "extByRank": [
      {
        "fin.auto.spear_boomerang": 1
      }
    ]
  },
  "knight.1.s2b2": {
    "modHitSkill": "spear_boomerang",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      },
      {
        "stun": 1,
        "stunChance": 0.24
      }
    ]
  },
  "knight.1.s2b3": {
    "modHitSkill": "spear_boomerang",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      }
    ]
  },
  "knight.2.s1a3": {
    "modHitSkill": "auto_counter",
    "modHitByRank": [
      {
        "weaken": 0.1,
        "weakenTime": 5
      },
      {
        "weaken": 0.2,
        "weakenTime": 5
      }
    ]
  },
  "knight.2.s1af": {
    "extByRank": [
      {
        "fin.leech.auto_counter": 1
      }
    ]
  },
  "knight.2.s1b2": {
    "extByRank": [
      {
        "riposte": 0.1
      },
      {
        "riposte": 0.2
      },
      {
        "riposte": 0.3
      }
    ]
  },
  "knight.2.s1b3": {
    "modHitSkill": "auto_counter",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      }
    ]
  },
  "knight.2.s2a2": {
    "modHitSkill": "bowling_bash",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      },
      {
        "stun": 1,
        "stunChance": 0.24
      }
    ]
  },
  "knight.2.s2af": {
    "extByRank": [
      {
        "fin.chain.bowling_bash": 1
      }
    ]
  },
  "knight.2.s2b2": {
    "modHitSkill": "bowling_bash",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "knight.2.s2b3": {
    "modHitSkill": "bowling_bash",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "knight.2.s2bf": {
    "extByRank": [
      {
        "fin.execute.bowling_bash": 1
      }
    ]
  },
  "crusader.0.p0": {
    "extByRank": [
      {
        "pecoRide": 1
      }
    ]
  },
  "crusader.0.p1": {
    "extByRank": [
      {
        "pecoTrample": 3
      },
      {
        "pecoTrample": 6
      },
      {
        "pecoTrample": 9
      },
      {
        "pecoTrample": 12
      },
      {
        "pecoTrample": 15
      }
    ]
  },
  "crusader.0.p2": {
    "extByRank": [
      {
        "pecoTrampleMark": 0.04
      },
      {
        "pecoTrampleMark": 0.08
      },
      {
        "pecoTrampleMark": 0.12
      },
      {
        "pecoTrampleMark": 0.16
      },
      {
        "pecoTrampleMark": 0.2
      }
    ]
  },
  "crusader.0.p3": {
    "extByRank": [
      {
        "pecoGallop": 0.03
      },
      {
        "pecoGallop": 0.06
      },
      {
        "pecoGallop": 0.09
      },
      {
        "pecoGallop": 0.12
      },
      {
        "pecoGallop": 0.15
      }
    ]
  },
  "crusader.0.s1a3": {
    "extByRank": [
      {
        "quickenCrit": 0.02
      },
      {
        "quickenCrit": 0.04
      }
    ]
  },
  "crusader.0.s1b1": {
    "extByRank": [
      {
        "step.damage.spear_quicken": 0.03
      },
      {
        "step.damage.spear_quicken": 0.06
      },
      {
        "step.damage.spear_quicken": 0.09
      }
    ]
  },
  "crusader.0.s1b2": {
    "extByRank": [
      {
        "step.speed.spear_quicken": 0.04
      },
      {
        "step.speed.spear_quicken": 0.08
      },
      {
        "step.speed.spear_quicken": 0.12
      }
    ]
  },
  "crusader.0.s1b3": {
    "extByRank": [
      {
        "step.crit.spear_quicken": 0.02
      },
      {
        "step.crit.spear_quicken": 0.04
      }
    ]
  },
  "crusader.0.s1bf": {
    "extByRank": [
      {
        "crusade": 1
      }
    ]
  },
  "crusader.0.s2a3": {
    "modHitSkill": "shield_charge",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.1
      },
      {
        "stun": 1,
        "stunChance": 0.2
      }
    ]
  },
  "crusader.0.s2b2": {
    "modHitSkill": "shield_charge",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      },
      {
        "weaken": 0.24,
        "weakenTime": 5
      }
    ]
  },
  "crusader.0.s2b3": {
    "modHitSkill": "shield_charge",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "crusader.0.s2bf": {
    "extByRank": [
      {
        "fin.refresh.shield_charge": 1
      }
    ]
  },
  "crusader.1.s1a3": {
    "modHitSkill": "holy_cross",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      },
      {
        "mark": 0.15,
        "markTime": 4
      }
    ]
  },
  "crusader.1.s1af": {
    "extByRank": [
      {
        "fin.auto.holy_cross": 1
      }
    ]
  },
  "crusader.1.s1b2": {
    "modHitSkill": "holy_cross",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "crusader.1.s1b3": {
    "modHitSkill": "holy_cross",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      }
    ]
  },
  "crusader.1.s2a2": {
    "modHitSkill": "grand_cross",
    "modHitByRank": [
      {
        "blind": 0.6
      },
      {
        "blind": 1.2
      },
      {
        "blind": 1.8
      }
    ]
  },
  "crusader.1.s2a3": {
    "extByRank": [
      {
        "gcCost": 0.2
      },
      {
        "gcCost": 0.4
      }
    ]
  },
  "crusader.1.s2af": {
    "extByRank": [
      {
        "fin.field.grand_cross": 1
      }
    ]
  },
  "crusader.1.s2b3": {
    "modHitSkill": "grand_cross",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "crusader.1.s2bf": {
    "extByRank": [
      {
        "gcHeal": 1
      }
    ]
  },
  "crusader.2.p2": {
    "extByRank": [
      {
        "reflect": 0.06
      },
      {
        "reflect": 0.12
      },
      {
        "reflect": 0.18
      },
      {
        "reflect": 0.24
      },
      {
        "reflect": 0.3
      }
    ]
  },
  "crusader.2.s1af": {
    "extByRank": [
      {
        "fin.chain.shield_boomerang": 1
      }
    ]
  },
  "crusader.2.s1b2": {
    "modHitSkill": "shield_boomerang",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      },
      {
        "stun": 1,
        "stunChance": 0.24
      }
    ]
  },
  "crusader.2.s1b3": {
    "modHitSkill": "shield_boomerang",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "crusader.2.s2a2": {
    "extByRank": [
      {
        "guardBurst": 12
      },
      {
        "guardBurst": 24
      },
      {
        "guardBurst": 36
      }
    ]
  },
  "crusader.2.s2a3": {
    "extByRank": [
      {
        "guardCap": 0.05
      },
      {
        "guardCap": 0.1
      }
    ]
  },
  "crusader.2.s2b1": {
    "extByRank": [
      {
        "guardHeal": 0.01
      },
      {
        "guardHeal": 0.02
      },
      {
        "guardHeal": 0.03
      }
    ]
  },
  "crusader.2.s2b3": {
    "extByRank": [
      {
        "step.damage.auto_guard": 0.04
      },
      {
        "step.damage.auto_guard": 0.08
      }
    ]
  },
  "wizard.0.s1b2": {
    "modHitSkill": "meteor_storm",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.05
      },
      {
        "stun": 1,
        "stunChance": 0.1
      },
      {
        "stun": 1,
        "stunChance": 0.15
      }
    ]
  },
  "wizard.0.s1b3": {
    "modHitSkill": "meteor_storm",
    "modHitByRank": [
      {
        "poison": 3
      },
      {
        "poison": 6
      }
    ]
  },
  "wizard.0.s2a3": {
    "modHitSkill": "fire_pillar",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      },
      {
        "mark": 0.15,
        "markTime": 4
      }
    ]
  },
  "wizard.0.s2af": {
    "extByRank": [
      {
        "fin.field.fire_pillar": 1
      }
    ]
  },
  "wizard.0.s2b2": {
    "modHitSkill": "fire_pillar",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "wizard.0.s2b3": {
    "modHitSkill": "fire_pillar",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "wizard.0.s2bf": {
    "extByRank": [
      {
        "fin.auto.fire_pillar": 1
      }
    ]
  },
  "wizard.1.s1a3": {
    "modHitSkill": "frost_nova",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "wizard.1.s1af": {
    "extByRank": [
      {
        "fin.auto.frost_nova": 1
      }
    ]
  },
  "wizard.1.s1b2": {
    "modHitSkill": "frost_nova",
    "modHitByRank": [
      {
        "freeze": 0.3
      },
      {
        "freeze": 0.6
      },
      {
        "freeze": 0.9
      }
    ]
  },
  "wizard.1.s1b3": {
    "extByRank": [
      {
        "shatter": 0.06
      },
      {
        "shatter": 0.12
      }
    ]
  },
  "wizard.1.s2a2": {
    "modHitSkill": "storm_gust",
    "modHitByRank": [
      {
        "slow": 0.6
      },
      {
        "slow": 1.2
      },
      {
        "slow": 1.8
      }
    ]
  },
  "wizard.1.s2af": {
    "modHitSkill": "storm_gust",
    "modHitByRank": [
      {
        "freeze": 1,
        "freezeChance": 1
      }
    ]
  },
  "wizard.1.s2b3": {
    "modHitSkill": "storm_gust",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "wizard.2.s1af": {
    "extByRank": [
      {
        "fin.chain.jupitel_thunder": 1
      }
    ]
  },
  "wizard.2.s1b2": {
    "modHitSkill": "jupitel_thunder",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      },
      {
        "stun": 1,
        "stunChance": 0.18
      }
    ]
  },
  "wizard.2.s1b3": {
    "modHitSkill": "jupitel_thunder",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "wizard.2.s2a2": {
    "modHitSkill": "lord_of_vermilion",
    "modHitByRank": [
      {
        "blind": 0.6
      },
      {
        "blind": 1.2
      },
      {
        "blind": 1.8
      }
    ]
  },
  "wizard.2.s2b2": {
    "modHitSkill": "lord_of_vermilion",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "wizard.2.s2b3": {
    "modHitSkill": "lord_of_vermilion",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "wizard.2.s2bf": {
    "extByRank": [
      {
        "fin.field.lord_of_vermilion": 1
      }
    ]
  },
  "sage.0.s1a3": {
    "extByRank": [
      {
        "volcanoBuff": 0.03
      },
      {
        "volcanoBuff": 0.06
      }
    ]
  },
  "sage.0.s1b2": {
    "extByRank": [
      {
        "step.damage.volcano": 0.03
      },
      {
        "step.damage.volcano": 0.06
      },
      {
        "step.damage.volcano": 0.09
      }
    ]
  },
  "sage.0.s2a1": {
    "extByRank": [
      {
        "delugeHeal": 0.004
      },
      {
        "delugeHeal": 0.008
      },
      {
        "delugeHeal": 0.012
      }
    ]
  },
  "sage.0.s2b1": {
    "modHitSkill": "deluge",
    "modHitByRank": [
      {
        "slow": 0.4
      },
      {
        "slow": 0.8
      },
      {
        "slow": 1.2
      }
    ]
  },
  "sage.0.s2b2": {
    "modHitSkill": "deluge",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      },
      {
        "weaken": 0.24,
        "weakenTime": 5
      }
    ]
  },
  "sage.0.s2b3": {
    "extByRank": [
      {
        "step.speed.deluge": 0.04
      },
      {
        "step.speed.deluge": 0.08
      }
    ]
  },
  "sage.0.s2bf": {
    "modHitSkill": "deluge",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 1
      }
    ]
  },
  "sage.1.s1a3": {
    "modHitSkill": "earth_spike",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      },
      {
        "mark": 0.15,
        "markTime": 4
      }
    ]
  },
  "sage.1.s1af": {
    "extByRank": [
      {
        "fin.auto.earth_spike": 1
      }
    ]
  },
  "sage.1.s1b2": {
    "modHitSkill": "earth_spike",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      },
      {
        "stun": 1,
        "stunChance": 0.18
      }
    ]
  },
  "sage.1.s1b3": {
    "modHitSkill": "earth_spike",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "sage.1.s2a2": {
    "modHitSkill": "heavens_drive",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      },
      {
        "slow": 1.5
      }
    ]
  },
  "sage.1.s2af": {
    "extByRank": [
      {
        "fin.field.heavens_drive": 1
      }
    ]
  },
  "sage.1.s2b3": {
    "modHitSkill": "heavens_drive",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "sage.2.s1a1": {
    "extByRank": [
      {
        "hindChance": 0.03
      },
      {
        "hindChance": 0.06
      },
      {
        "hindChance": 0.09
      }
    ]
  },
  "sage.2.s1a3": {
    "extByRank": [
      {
        "hindTwice": 1
      }
    ]
  },
  "sage.2.s1af": {
    "extByRank": [
      {
        "hindAlways": 1
      }
    ]
  },
  "sage.2.s1b1": {
    "extByRank": [
      {
        "hindDmg": 0.1
      },
      {
        "hindDmg": 0.2
      },
      {
        "hindDmg": 0.3
      }
    ]
  },
  "sage.2.s1b3": {
    "extByRank": [
      {
        "step.damage.hindsight": 0.03
      },
      {
        "step.damage.hindsight": 0.06
      }
    ]
  },
  "sage.2.s2a2": {
    "extByRank": [
      {
        "abraLuck": 0.5
      },
      {
        "abraLuck": 1
      }
    ]
  },
  "sage.2.s2a3": {
    "extByRank": [
      {
        "step.crit.abracadabra": 0.02
      },
      {
        "step.crit.abracadabra": 0.04
      },
      {
        "step.crit.abracadabra": 0.06
      }
    ]
  },
  "sage.2.s2b2": {
    "extByRank": [
      {
        "step.speed.abracadabra": 0.04
      },
      {
        "step.speed.abracadabra": 0.08
      },
      {
        "step.speed.abracadabra": 0.12
      }
    ]
  },
  "sage.2.s2b3": {
    "extByRank": [
      {
        "step.damage.abracadabra": 0.03
      },
      {
        "step.damage.abracadabra": 0.06
      }
    ]
  },
  "sage.2.s2bf": {
    "extByRank": [
      {
        "fin.auto.abracadabra": 1
      }
    ]
  },
  "hunter.0.steel_crow": {
    "modHitSkill": "blitz_beat",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "hunter.0.auto_blitz": {
    "extByRank": [
      {
        "autoBlitz": 1
      }
    ]
  },
  "hunter.0.dive": {
    "modHitSkill": "blitz_beat",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      }
    ]
  },
  "hunter.0.deadly_dive": {
    "extByRank": [
      {
        "deadlyDive": 1
      }
    ]
  },
  "hunter.0.detect_mark": {
    "extByRank": [
      {
        "detectMark": 0.04
      },
      {
        "detectMark": 0.08
      },
      {
        "detectMark": 0.12
      }
    ]
  },
  "hunter.0.prey_chain": {
    "extByRank": [
      {
        "preyChain": 1
      }
    ]
  },
  "hunter.0.hunt_focus": {
    "extByRank": [
      {
        "detectDamage": 0.04
      },
      {
        "detectDamage": 0.08
      },
      {
        "detectDamage": 0.12
      }
    ]
  },
  "hunter.0.hunt_crit": {
    "extByRank": [
      {
        "detectCrit": 0.03
      },
      {
        "detectCrit": 0.06
      }
    ]
  },
  "hunter.0.hunt_speed": {
    "extByRank": [
      {
        "detectSpeed": 0.05
      },
      {
        "detectSpeed": 0.1
      },
      {
        "detectSpeed": 0.15
      }
    ]
  },
  "hunter.0.kill_order": {
    "extByRank": [
      {
        "killOrder": 1
      }
    ]
  },
  "hunter.1.rearm": {
    "extByRank": [
      {
        "trapRearm": 1
      }
    ]
  },
  "hunter.1.fire_trap": {
    "modHitSkill": "claymore_trap",
    "modHitByRank": [
      {
        "poison": 3
      },
      {
        "poison": 6
      }
    ]
  },
  "hunter.1.big_charge": {
    "extByRank": [
      {
        "bigCharge": 1
      }
    ]
  },
  "hunter.1.sleep_extra": {
    "extByRank": [
      {
        "sleepExtra": 0.3
      },
      {
        "sleepExtra": 0.6
      },
      {
        "sleepExtra": 0.9
      }
    ]
  },
  "hunter.1.nightmare": {
    "extByRank": [
      {
        "sleepVuln": 0.05
      },
      {
        "sleepVuln": 0.1
      },
      {
        "sleepVuln": 0.15
      }
    ]
  },
  "hunter.1.sleep_spread": {
    "extByRank": [
      {
        "sleepSpread": 1
      }
    ]
  },
  "hunter.1.sand_weaken": {
    "extByRank": [
      {
        "sandWeaken": 0.06
      },
      {
        "sandWeaken": 0.12
      },
      {
        "sandWeaken": 0.18
      }
    ]
  },
  "hunter.1.sand_slow": {
    "extByRank": [
      {
        "sandSlow": 0.6
      },
      {
        "sandSlow": 1.2
      },
      {
        "sandSlow": 1.8
      }
    ]
  },
  "hunter.1.sand_field": {
    "extByRank": [
      {
        "sandField": 1
      }
    ]
  },
  "hunter.2.blood_trail": {
    "modHitSkill": "beast_strafing",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "hunter.2.steel_tip": {
    "modHitSkill": "beast_strafing",
    "modHitByRank": [
      {
        "mark": 0.04,
        "markTime": 4
      },
      {
        "mark": 0.08,
        "markTime": 4
      },
      {
        "mark": 0.12,
        "markTime": 4
      }
    ]
  },
  "hunter.2.heavy_shot": {
    "extByRank": [
      {
        "heavyShot": 1
      }
    ]
  },
  "hunter.2.phantasm_stun": {
    "modHitSkill": "phantasmic_arrow",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      },
      {
        "stun": 1,
        "stunChance": 0.24
      }
    ]
  },
  "hunter.2.ghost_trail": {
    "extByRank": [
      {
        "ghostTrail": 1
      }
    ]
  },
  "hunter.2.execute": {
    "extByRank": [
      {
        "executeLow": 0.05
      },
      {
        "executeLow": 0.1
      },
      {
        "executeLow": 0.15
      }
    ]
  },
  "hunter.2.mortal_aim": {
    "modHitSkill": "phantasmic_arrow",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "hunter.2.coup_de_grace": {
    "extByRank": [
      {
        "coupDeGrace": 1
      }
    ]
  },
  "bard.0.s1af": {
    "extByRank": [
      {
        "fin.auto.arrow_vulcan": 1
      }
    ]
  },
  "bard.0.s1b2": {
    "modHitSkill": "arrow_vulcan",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "bard.0.s1b3": {
    "modHitSkill": "arrow_vulcan",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "bard.0.s2a2": {
    "modHitSkill": "dissonance",
    "modHitByRank": [
      {
        "weaken": 0.06,
        "weakenTime": 3
      },
      {
        "weaken": 0.12,
        "weakenTime": 3
      },
      {
        "weaken": 0.18,
        "weakenTime": 3
      }
    ]
  },
  "bard.0.s2af": {
    "extByRank": [
      {
        "fin.field.dissonance": 1
      }
    ]
  },
  "bard.0.s2b2": {
    "modHitSkill": "dissonance",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      },
      {
        "stun": 1,
        "stunChance": 0.18
      }
    ]
  },
  "bard.0.s2b3": {
    "modHitSkill": "dissonance",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "bard.1.s1a1": {
    "extByRank": [
      {
        "lullabyTime": 0.3
      },
      {
        "lullabyTime": 0.6
      },
      {
        "lullabyTime": 0.9
      }
    ]
  },
  "bard.1.s1b1": {
    "extByRank": [
      {
        "sleepVuln": 0.06
      },
      {
        "sleepVuln": 0.12
      },
      {
        "sleepVuln": 0.18
      }
    ]
  },
  "bard.1.s1b2": {
    "extByRank": [
      {
        "dontForget": 0.25
      },
      {
        "dontForget": 0.5
      },
      {
        "dontForget": 0.75
      }
    ]
  },
  "bard.1.s1b3": {
    "extByRank": [
      {
        "step.damage.lullaby": 0.03
      },
      {
        "step.damage.lullaby": 0.06
      }
    ]
  },
  "bard.1.s2b1": {
    "extByRank": [
      {
        "veilDmg": 10
      },
      {
        "veilDmg": 20
      },
      {
        "veilDmg": 30
      }
    ]
  },
  "bard.1.s2b2": {
    "extByRank": [
      {
        "step.crit.lokis_veil": 0.02
      },
      {
        "step.crit.lokis_veil": 0.04
      },
      {
        "step.crit.lokis_veil": 0.06
      }
    ]
  },
  "bard.1.s2b3": {
    "extByRank": [
      {
        "step.speed.lokis_veil": 0.04
      },
      {
        "step.speed.lokis_veil": 0.08
      }
    ]
  },
  "bard.1.s2bf": {
    "extByRank": [
      {
        "fin.empower.lokis_veil": 1
      }
    ]
  },
  "bard.2.s1a3": {
    "extByRank": [
      {
        "drumArmor": 0.5
      },
      {
        "drumArmor": 1
      }
    ]
  },
  "bard.2.s1b1": {
    "extByRank": [
      {
        "drumPower": 0.03
      },
      {
        "drumPower": 0.06
      },
      {
        "drumPower": 0.09
      }
    ]
  },
  "bard.2.s1b2": {
    "extByRank": [
      {
        "step.crit.drum_battlefield": 0.02
      },
      {
        "step.crit.drum_battlefield": 0.04
      },
      {
        "step.crit.drum_battlefield": 0.06
      }
    ]
  },
  "bard.2.s1b3": {
    "extByRank": [
      {
        "step.speed.drum_battlefield": 0.04
      },
      {
        "step.speed.drum_battlefield": 0.08
      }
    ]
  },
  "bard.2.s1bf": {
    "extByRank": [
      {
        "fin.empower.drum_battlefield": 1
      }
    ]
  },
  "bard.2.s2a2": {
    "extByRank": [
      {
        "siegPower": 0.03
      },
      {
        "siegPower": 0.06
      },
      {
        "siegPower": 0.09
      }
    ]
  },
  "bard.2.s2b1": {
    "extByRank": [
      {
        "siegHeal": 0.08
      },
      {
        "siegHeal": 0.16
      },
      {
        "siegHeal": 0.24
      }
    ]
  },
  "bard.2.s2b2": {
    "extByRank": [
      {
        "step.damage.siegfried": 0.03
      },
      {
        "step.damage.siegfried": 0.06
      },
      {
        "step.damage.siegfried": 0.09
      }
    ]
  },
  "bard.2.s2b3": {
    "extByRank": [
      {
        "step.speed.siegfried": 0.04
      },
      {
        "step.speed.siegfried": 0.08
      }
    ]
  },
  "bard.2.s2bf": {
    "extByRank": [
      {
        "encore": 1
      }
    ]
  },
  "priest.0.s1a3": {
    "extByRank": [
      {
        "sanctHeal": 0.003
      },
      {
        "sanctHeal": 0.006
      }
    ]
  },
  "priest.0.s1af": {
    "extByRank": [
      {
        "sanctHeal": 0.01
      }
    ]
  },
  "priest.0.s1b2": {
    "modHitSkill": "sanctuary",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      },
      {
        "slow": 1.5
      }
    ]
  },
  "priest.0.s1b3": {
    "modHitSkill": "sanctuary",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "priest.0.s2a1": {
    "extByRank": [
      {
        "wallHits": 1
      },
      {
        "wallHits": 2
      },
      {
        "wallHits": 3
      }
    ]
  },
  "priest.0.s2a3": {
    "extByRank": [
      {
        "step.speed.safety_wall": 0.04
      },
      {
        "step.speed.safety_wall": 0.08
      }
    ]
  },
  "priest.0.s2b1": {
    "extByRank": [
      {
        "wallHeal": 0.02
      },
      {
        "wallHeal": 0.04
      },
      {
        "wallHeal": 0.06
      }
    ]
  },
  "priest.0.s2b2": {
    "extByRank": [
      {
        "step.damage.safety_wall": 0.03
      },
      {
        "step.damage.safety_wall": 0.06
      },
      {
        "step.damage.safety_wall": 0.09
      }
    ]
  },
  "priest.0.s2b3": {
    "extByRank": [
      {
        "step.crit.safety_wall": 0.02
      },
      {
        "step.crit.safety_wall": 0.04
      }
    ]
  },
  "priest.1.s1a2": {
    "modHitSkill": "benedictio",
    "modHitByRank": [
      {
        "mark": 0.04
      },
      {
        "mark": 0.08
      },
      {
        "mark": 0.12
      }
    ]
  },
  "priest.1.s1af": {
    "extByRank": [
      {
        "fin.auto.benedictio": 1
      }
    ]
  },
  "priest.1.s1b2": {
    "modHitSkill": "benedictio",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "priest.1.s1b3": {
    "modHitSkill": "benedictio",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      }
    ]
  },
  "priest.1.s2a3": {
    "modHitSkill": "magnus_exorcismus",
    "modHitByRank": [
      {
        "blind": 0.6
      },
      {
        "blind": 1.2
      },
      {
        "blind": 1.8
      }
    ]
  },
  "priest.1.s2b3": {
    "modHitSkill": "magnus_exorcismus",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "priest.1.s2bf": {
    "extByRank": [
      {
        "fin.field.magnus_exorcismus": 1
      }
    ]
  },
  "priest.2.p3": {
    "modHitSkill": "basic",
    "modHitByRank": [
      {
        "undeadMult": 1.15
      },
      {
        "undeadMult": 1.3
      },
      {
        "undeadMult": 1.45
      },
      {
        "undeadMult": 1.6
      },
      {
        "undeadMult": 1.75
      }
    ]
  },
  "priest.2.s1a1": {
    "extByRank": [
      {
        "impoPower": 0.03
      },
      {
        "impoPower": 0.06
      },
      {
        "impoPower": 0.09
      }
    ]
  },
  "priest.2.s1b1": {
    "extByRank": [
      {
        "step.crit.impositio": 0.02
      },
      {
        "step.crit.impositio": 0.04
      },
      {
        "step.crit.impositio": 0.06
      }
    ]
  },
  "priest.2.s1b2": {
    "extByRank": [
      {
        "step.speed.impositio": 0.04
      },
      {
        "step.speed.impositio": 0.08
      },
      {
        "step.speed.impositio": 0.12
      }
    ]
  },
  "priest.2.s1b3": {
    "extByRank": [
      {
        "step.damage.impositio": 0.03
      },
      {
        "step.damage.impositio": 0.06
      }
    ]
  },
  "priest.2.s2a1": {
    "extByRank": [
      {
        "magniPower": 5
      },
      {
        "magniPower": 10
      },
      {
        "magniPower": 15
      }
    ]
  },
  "priest.2.s2b1": {
    "extByRank": [
      {
        "magniRegen": 0.005
      },
      {
        "magniRegen": 0.01
      },
      {
        "magniRegen": 0.015
      }
    ]
  },
  "priest.2.s2b2": {
    "extByRank": [
      {
        "step.damage.magnificat": 0.03
      },
      {
        "step.damage.magnificat": 0.06
      },
      {
        "step.damage.magnificat": 0.09
      }
    ]
  },
  "priest.2.s2b3": {
    "extByRank": [
      {
        "step.crit.magnificat": 0.02
      },
      {
        "step.crit.magnificat": 0.04
      }
    ]
  },
  "priest.2.s2bf": {
    "extByRank": [
      {
        "liturgy": 1
      }
    ]
  },
  "monk.0.s1b2": {
    "modHitSkill": "call_spirits",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.05
      },
      {
        "stun": 1,
        "stunChance": 0.1
      },
      {
        "stun": 1,
        "stunChance": 0.15
      }
    ]
  },
  "monk.0.s1b3": {
    "modHitSkill": "call_spirits",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "monk.0.s1bf": {
    "extByRank": [
      {
        "fin.leech.call_spirits": 1
      }
    ]
  },
  "monk.0.s2af": {
    "extByRank": [
      {
        "fin.auto.finger_offensive": 1
      }
    ]
  },
  "monk.0.s2b2": {
    "modHitSkill": "finger_offensive",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "monk.0.s2b3": {
    "modHitSkill": "finger_offensive",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "monk.1.s1a2": {
    "modHitSkill": "chain_combo",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.05
      },
      {
        "stun": 1,
        "stunChance": 0.1
      },
      {
        "stun": 1,
        "stunChance": 0.15
      }
    ]
  },
  "monk.1.s1af": {
    "extByRank": [
      {
        "fin.chain.chain_combo": 1
      }
    ]
  },
  "monk.1.s1b2": {
    "extByRank": [
      {
        "comboLink": 0.25
      },
      {
        "comboLink": 0.5
      },
      {
        "comboLink": 0.75
      }
    ]
  },
  "monk.1.s1b3": {
    "modHitSkill": "chain_combo",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      }
    ]
  },
  "monk.1.s2a2": {
    "modHitSkill": "combo_finish",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      },
      {
        "mark": 0.15,
        "markTime": 4
      }
    ]
  },
  "monk.1.s2a3": {
    "modHitSkill": "combo_finish",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "monk.1.s2b3": {
    "modHitSkill": "combo_finish",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "monk.1.s2bf": {
    "extByRank": [
      {
        "fin.execute.combo_finish": 1
      }
    ]
  },
  "monk.2.s1a3": {
    "extByRank": [
      {
        "furyHaste": 5
      },
      {
        "furyHaste": 10
      }
    ]
  },
  "monk.2.s1b1": {
    "extByRank": [
      {
        "furyCrit": 0.02
      },
      {
        "furyCrit": 0.04
      },
      {
        "furyCrit": 0.06
      }
    ]
  },
  "monk.2.s1b2": {
    "extByRank": [
      {
        "step.damage.fury": 0.03
      },
      {
        "step.damage.fury": 0.06
      },
      {
        "step.damage.fury": 0.09
      }
    ]
  },
  "monk.2.s1b3": {
    "extByRank": [
      {
        "step.speed.fury": 0.04
      },
      {
        "step.speed.fury": 0.08
      }
    ]
  },
  "monk.2.s2a2": {
    "modHitSkill": "asura_strike",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      },
      {
        "stun": 1,
        "stunChance": 0.24
      }
    ]
  },
  "monk.2.s2af": {
    "extByRank": [
      {
        "fin.field.asura_strike": 1
      }
    ]
  },
  "monk.2.s2b2": {
    "modHitSkill": "asura_strike",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "monk.2.s2b3": {
    "modHitSkill": "asura_strike",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "assassin.0.s1a3": {
    "modHitSkill": "sonic_blow",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "assassin.0.s1af": {
    "extByRank": [
      {
        "fin.auto.sonic_blow": 1
      }
    ]
  },
  "assassin.0.s1b2": {
    "modHitSkill": "sonic_blow",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      },
      {
        "stun": 1,
        "stunChance": 0.18
      }
    ]
  },
  "assassin.0.s1b3": {
    "modHitSkill": "sonic_blow",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "assassin.0.s1bf": {
    "extByRank": [
      {
        "fin.execute.sonic_blow": 1
      }
    ]
  },
  "assassin.0.s2a2": {
    "modHitSkill": "grimtooth",
    "modHitByRank": [
      {
        "bleed": 0.2
      },
      {
        "bleed": 0.4
      },
      {
        "bleed": 0.6
      }
    ]
  },
  "assassin.0.s2af": {
    "extByRank": [
      {
        "fin.chain.grimtooth": 1
      }
    ]
  },
  "assassin.0.s2b2": {
    "modHitSkill": "grimtooth",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      },
      {
        "mark": 0.15,
        "markTime": 4
      }
    ]
  },
  "assassin.0.s2b3": {
    "modHitSkill": "grimtooth",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "assassin.1.s1a2": {
    "extByRank": [
      {
        "epPoison": 0.2
      },
      {
        "epPoison": 0.4
      },
      {
        "epPoison": 0.6
      }
    ]
  },
  "assassin.1.s1b1": {
    "extByRank": [
      {
        "step.speed.enchant_poison": 0.04
      },
      {
        "step.speed.enchant_poison": 0.08
      },
      {
        "step.speed.enchant_poison": 0.12
      }
    ]
  },
  "assassin.1.s1b2": {
    "extByRank": [
      {
        "step.crit.enchant_poison": 0.02
      },
      {
        "step.crit.enchant_poison": 0.04
      },
      {
        "step.crit.enchant_poison": 0.06
      }
    ]
  },
  "assassin.1.s1b3": {
    "extByRank": [
      {
        "step.damage.enchant_poison": 0.03
      },
      {
        "step.damage.enchant_poison": 0.06
      }
    ]
  },
  "assassin.1.s2a3": {
    "modHitSkill": "venom_dust",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "assassin.1.s2b2": {
    "modHitSkill": "venom_dust",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      },
      {
        "weaken": 0.24,
        "weakenTime": 5
      }
    ]
  },
  "assassin.2.s1a3": {
    "extByRank": [
      {
        "cloakCrit": 0.3
      }
    ]
  },
  "assassin.2.s1b1": {
    "extByRank": [
      {
        "cloakDmg": 0.05
      },
      {
        "cloakDmg": 0.1
      },
      {
        "cloakDmg": 0.15
      }
    ]
  },
  "assassin.2.s1b2": {
    "extByRank": [
      {
        "step.speed.cloaking": 0.04
      },
      {
        "step.speed.cloaking": 0.08
      },
      {
        "step.speed.cloaking": 0.12
      }
    ]
  },
  "assassin.2.s1b3": {
    "extByRank": [
      {
        "step.crit.cloaking": 0.02
      },
      {
        "step.crit.cloaking": 0.04
      }
    ]
  },
  "assassin.2.s1bf": {
    "extByRank": [
      {
        "fin.empower.cloaking": 1
      }
    ]
  },
  "assassin.2.s2a3": {
    "modHitSkill": "venom_knife",
    "modHitByRank": [
      {
        "poison": 4
      },
      {
        "poison": 8
      },
      {
        "poison": 12
      }
    ]
  },
  "assassin.2.s2af": {
    "extByRank": [
      {
        "fin.auto.venom_knife": 1
      }
    ]
  },
  "assassin.2.s2b2": {
    "modHitSkill": "venom_knife",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "assassin.2.s2b3": {
    "modHitSkill": "venom_knife",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "rogue.0.s1a2": {
    "modHitSkill": "back_stab",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "rogue.0.s1a3": {
    "modHitSkill": "back_stab",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      }
    ]
  },
  "rogue.0.s1af": {
    "extByRank": [
      {
        "fin.refresh.back_stab": 1
      }
    ]
  },
  "rogue.0.s1b2": {
    "modHitSkill": "back_stab",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "rogue.0.s1b3": {
    "modHitSkill": "back_stab",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "rogue.0.s2a2": {
    "modHitSkill": "raid",
    "modHitByRank": [
      {
        "blind": 0.5
      },
      {
        "blind": 1
      },
      {
        "blind": 1.5
      }
    ]
  },
  "rogue.0.s2b2": {
    "modHitSkill": "raid",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      },
      {
        "weaken": 0.24,
        "weakenTime": 5
      }
    ]
  },
  "rogue.0.s2b3": {
    "modHitSkill": "raid",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      }
    ]
  },
  "rogue.0.s2bf": {
    "extByRank": [
      {
        "fin.leech.raid": 1
      }
    ]
  },
  "rogue.1.s1a2": {
    "extByRank": [
      {
        "divestTime": 1
      },
      {
        "divestTime": 2
      },
      {
        "divestTime": 3
      }
    ]
  },
  "rogue.1.s1b1": {
    "extByRank": [
      {
        "divestWeak": 0.05
      },
      {
        "divestWeak": 0.1
      },
      {
        "divestWeak": 0.15
      }
    ]
  },
  "rogue.1.s1b2": {
    "extByRank": [
      {
        "divestVuln": 0.06
      },
      {
        "divestVuln": 0.12
      },
      {
        "divestVuln": 0.18
      }
    ]
  },
  "rogue.1.s1b3": {
    "extByRank": [
      {
        "step.damage.divest_weapon": 0.03
      },
      {
        "step.damage.divest_weapon": 0.06
      }
    ]
  },
  "rogue.1.s1bf": {
    "extByRank": [
      {
        "fin.auto.divest_weapon": 1
      }
    ]
  },
  "rogue.1.s2a3": {
    "modHitSkill": "intimidate",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      },
      {
        "stun": 1,
        "stunChance": 0.24
      }
    ]
  },
  "rogue.1.s2af": {
    "extByRank": [
      {
        "fin.chain.intimidate": 1
      }
    ]
  },
  "rogue.1.s2b2": {
    "modHitSkill": "intimidate",
    "modHitByRank": [
      {
        "mark": 0.08,
        "markTime": 5
      },
      {
        "mark": 0.16,
        "markTime": 5
      },
      {
        "mark": 0.24,
        "markTime": 5
      }
    ]
  },
  "rogue.1.s2b3": {
    "modHitSkill": "intimidate",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "rogue.1.s2bf": {
    "extByRank": [
      {
        "fin.execute.intimidate": 1
      }
    ]
  },
  "rogue.2.s1a3": {
    "extByRank": [
      {
        "coinZeny": 0.5
      },
      {
        "coinZeny": 1
      },
      {
        "coinZeny": 1.5
      }
    ]
  },
  "rogue.2.s1af": {
    "extByRank": [
      {
        "fin.auto.steal_coin": 1
      }
    ]
  },
  "rogue.2.s1b2": {
    "modHitSkill": "steal_coin",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "rogue.2.s1b3": {
    "modHitSkill": "steal_coin",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      }
    ]
  },
  "rogue.2.s2a3": {
    "modHitSkill": "graffiti",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "rogue.2.s2b2": {
    "modHitSkill": "graffiti",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 1
      },
      {
        "mark": 0.1,
        "markTime": 1
      },
      {
        "mark": 0.15,
        "markTime": 1
      }
    ]
  },
  "rogue.2.s2b3": {
    "modHitSkill": "graffiti",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "blacksmith.0.s1af": {
    "extByRank": [
      {
        "fin.auto.axe_tornado": 1
      }
    ]
  },
  "blacksmith.0.s1b2": {
    "modHitSkill": "axe_tornado",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "blacksmith.0.s1b3": {
    "modHitSkill": "axe_tornado",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      }
    ]
  },
  "blacksmith.0.s2af": {
    "extByRank": [
      {
        "fin.chain.axe_boomerang": 1
      }
    ]
  },
  "blacksmith.0.s2b2": {
    "modHitSkill": "axe_boomerang",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "blacksmith.0.s2b3": {
    "modHitSkill": "axe_boomerang",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "blacksmith.1.s1a3": {
    "extByRank": [
      {
        "wpHaste": 6
      },
      {
        "wpHaste": 12
      }
    ]
  },
  "blacksmith.1.s1b1": {
    "extByRank": [
      {
        "wpBoss": 0.05
      },
      {
        "wpBoss": 0.1
      },
      {
        "wpBoss": 0.15
      }
    ]
  },
  "blacksmith.1.s1b2": {
    "extByRank": [
      {
        "step.crit.weapon_perfection": 0.02
      },
      {
        "step.crit.weapon_perfection": 0.04
      },
      {
        "step.crit.weapon_perfection": 0.06
      }
    ]
  },
  "blacksmith.1.s1b3": {
    "extByRank": [
      {
        "step.speed.weapon_perfection": 0.04
      },
      {
        "step.speed.weapon_perfection": 0.08
      }
    ]
  },
  "blacksmith.1.s1bf": {
    "extByRank": [
      {
        "fin.empower.weapon_perfection": 1
      }
    ]
  },
  "blacksmith.1.s2a2": {
    "modHitSkill": "rush_quake",
    "modHitByRank": [
      {
        "mark": 0.06,
        "markTime": 4
      },
      {
        "mark": 0.12,
        "markTime": 4
      },
      {
        "mark": 0.18,
        "markTime": 4
      }
    ]
  },
  "blacksmith.1.s2a3": {
    "modHitSkill": "rush_quake",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "blacksmith.1.s2af": {
    "extByRank": [
      {
        "fin.field.rush_quake": 1
      }
    ]
  },
  "blacksmith.1.s2b3": {
    "modHitSkill": "rush_quake",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      }
    ]
  },
  "blacksmith.2.s1a3": {
    "modHitSkill": "greed",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "blacksmith.2.s1af": {
    "extByRank": [
      {
        "fin.auto.greed": 1
      }
    ]
  },
  "blacksmith.2.s1b2": {
    "extByRank": [
      {
        "greedZeny": 1
      },
      {
        "greedZeny": 2
      },
      {
        "greedZeny": 3
      }
    ]
  },
  "blacksmith.2.s1b3": {
    "modHitSkill": "greed",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "blacksmith.2.s1bf": {
    "extByRank": [
      {
        "fin.leech.greed": 1
      }
    ]
  },
  "blacksmith.2.s2b2": {
    "modHitSkill": "ore_discovery",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      },
      {
        "stun": 1,
        "stunChance": 0.24
      }
    ]
  },
  "blacksmith.2.s2b3": {
    "modHitSkill": "ore_discovery",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "alchemist.0.s1af": {
    "extByRank": [
      {
        "fin.chain.acid_terror": 1
      }
    ]
  },
  "alchemist.0.s1b2": {
    "modHitSkill": "acid_terror",
    "modHitByRank": [
      {
        "mark": 0.04
      },
      {
        "mark": 0.08
      },
      {
        "mark": 0.12
      }
    ]
  },
  "alchemist.0.s1b3": {
    "modHitSkill": "acid_terror",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "alchemist.0.s2a3": {
    "modHitSkill": "demonstration",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "alchemist.0.s2b3": {
    "modHitSkill": "demonstration",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "alchemist.0.s2bf": {
    "extByRank": [
      {
        "fin.auto.demonstration": 1
      }
    ]
  },
  "alchemist.1.s1a2": {
    "extByRank": [
      {
        "homunHaste": 0.1
      },
      {
        "homunHaste": 0.2
      },
      {
        "homunHaste": 0.3
      }
    ]
  },
  "alchemist.1.s1b2": {
    "modHitSkill": "call_homunculus",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "alchemist.1.s1b3": {
    "modHitSkill": "call_homunculus",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      }
    ]
  },
  "alchemist.1.s2a2": {
    "modHitSkill": "summon_flora",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      },
      {
        "slow": 1.5
      }
    ]
  },
  "alchemist.1.s2b2": {
    "modHitSkill": "summon_flora",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      },
      {
        "weaken": 0.24,
        "weakenTime": 5
      }
    ]
  },
  "alchemist.1.s2b3": {
    "modHitSkill": "summon_flora",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "alchemist.1.s2bf": {
    "extByRank": [
      {
        "fin.leech.summon_flora": 1
      }
    ]
  },
  "alchemist.2.s1a1": {
    "extByRank": [
      {
        "pitcherHeal": 0.02
      },
      {
        "pitcherHeal": 0.04
      },
      {
        "pitcherHeal": 0.06
      }
    ]
  },
  "alchemist.2.s1a3": {
    "extByRank": [
      {
        "pitcherRegen": 0.005
      },
      {
        "pitcherRegen": 0.01
      }
    ]
  },
  "alchemist.2.s1b1": {
    "extByRank": [
      {
        "pitcherBurst": 20
      },
      {
        "pitcherBurst": 40
      },
      {
        "pitcherBurst": 60
      }
    ]
  },
  "alchemist.2.s1b2": {
    "extByRank": [
      {
        "step.damage.potion_pitcher": 0.03
      },
      {
        "step.damage.potion_pitcher": 0.06
      },
      {
        "step.damage.potion_pitcher": 0.09
      }
    ]
  },
  "alchemist.2.s1b3": {
    "extByRank": [
      {
        "step.speed.potion_pitcher": 0.04
      },
      {
        "step.speed.potion_pitcher": 0.08
      }
    ]
  },
  "alchemist.2.s1bf": {
    "extByRank": [
      {
        "fin.empower.potion_pitcher": 1
      }
    ]
  },
  "alchemist.2.s2a2": {
    "extByRank": [
      {
        "cpPower": 0.03
      },
      {
        "cpPower": 0.06
      },
      {
        "cpPower": 0.09
      }
    ]
  },
  "alchemist.2.s2af": {
    "extByRank": [
      {
        "cpPower": 0.08
      }
    ]
  },
  "alchemist.2.s2b1": {
    "extByRank": [
      {
        "cpThorns": 15
      },
      {
        "cpThorns": 30
      },
      {
        "cpThorns": 45
      }
    ]
  },
  "alchemist.2.s2b2": {
    "extByRank": [
      {
        "step.damage.chemical_protection": 0.03
      },
      {
        "step.damage.chemical_protection": 0.06
      },
      {
        "step.damage.chemical_protection": 0.09
      }
    ]
  },
  "alchemist.2.s2b3": {
    "extByRank": [
      {
        "step.speed.chemical_protection": 0.04
      },
      {
        "step.speed.chemical_protection": 0.08
      }
    ]
  },
  "star_gladiator.0.s1b2": {
    "modHitSkill": "warmth_sun",
    "modHitByRank": [
      {
        "poison": 3
      },
      {
        "poison": 6
      },
      {
        "poison": 9
      }
    ]
  },
  "star_gladiator.0.s1b3": {
    "modHitSkill": "warmth_sun",
    "modHitByRank": [
      {
        "blind": 0.6
      },
      {
        "blind": 1.2
      }
    ]
  },
  "star_gladiator.0.s2a3": {
    "modHitSkill": "solar_burst",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.08
      },
      {
        "stun": 1,
        "stunChance": 0.16
      }
    ]
  },
  "star_gladiator.0.s2af": {
    "extByRank": [
      {
        "fin.auto.solar_burst": 1
      }
    ]
  },
  "star_gladiator.0.s2b2": {
    "modHitSkill": "solar_burst",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "star_gladiator.0.s2b3": {
    "modHitSkill": "solar_burst",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      }
    ]
  },
  "star_gladiator.1.s1a3": {
    "modHitSkill": "full_moon_kick",
    "modHitByRank": [
      {
        "weaken": 0.06,
        "weakenTime": 3
      },
      {
        "weaken": 0.12,
        "weakenTime": 3
      }
    ]
  },
  "star_gladiator.1.s1af": {
    "extByRank": [
      {
        "fin.chain.full_moon_kick": 1
      }
    ]
  },
  "star_gladiator.1.s1b2": {
    "modHitSkill": "full_moon_kick",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      },
      {
        "stun": 1,
        "stunChance": 0.18
      }
    ]
  },
  "star_gladiator.1.s1b3": {
    "modHitSkill": "full_moon_kick",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "star_gladiator.1.s2a2": {
    "modHitSkill": "new_moon_kick",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.1
      },
      {
        "stun": 1,
        "stunChance": 0.2
      },
      {
        "stun": 1,
        "stunChance": 0.3
      }
    ]
  },
  "star_gladiator.1.s2a3": {
    "modHitSkill": "new_moon_kick",
    "modHitByRank": [
      {
        "slow": 0.5
      },
      {
        "slow": 1
      }
    ]
  },
  "star_gladiator.1.s2af": {
    "extByRank": [
      {
        "fin.refresh.new_moon_kick": 1
      }
    ]
  },
  "star_gladiator.1.s2b2": {
    "modHitSkill": "new_moon_kick",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      },
      {
        "mark": 0.15,
        "markTime": 4
      }
    ]
  },
  "star_gladiator.2.s1b2": {
    "modHitSkill": "falling_star",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      },
      {
        "stun": 1,
        "stunChance": 0.18
      }
    ]
  },
  "star_gladiator.2.s1b3": {
    "modHitSkill": "falling_star",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "star_gladiator.2.s2a3": {
    "extByRank": [
      {
        "unionPower": 0.04
      },
      {
        "unionPower": 0.08
      }
    ]
  },
  "star_gladiator.2.s2b1": {
    "extByRank": [
      {
        "step.crit.union": 0.02
      },
      {
        "step.crit.union": 0.04
      },
      {
        "step.crit.union": 0.06
      }
    ]
  },
  "star_gladiator.2.s2b2": {
    "extByRank": [
      {
        "step.speed.union": 0.04
      },
      {
        "step.speed.union": 0.08
      },
      {
        "step.speed.union": 0.12
      }
    ]
  },
  "star_gladiator.2.s2b3": {
    "extByRank": [
      {
        "step.damage.union": 0.03
      },
      {
        "step.damage.union": 0.06
      }
    ]
  },
  "soul_linker.0.s1a3": {
    "modHitSkill": "esma",
    "modHitByRank": [
      {
        "mark": 0.04,
        "markTime": 4
      },
      {
        "mark": 0.08,
        "markTime": 4
      },
      {
        "mark": 0.12,
        "markTime": 4
      }
    ]
  },
  "soul_linker.0.s1af": {
    "extByRank": [
      {
        "fin.auto.esma": 1
      }
    ]
  },
  "soul_linker.0.s1b2": {
    "modHitSkill": "esma",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      },
      {
        "critDmg": 0.3
      }
    ]
  },
  "soul_linker.0.s1b3": {
    "modHitSkill": "esma",
    "modHitByRank": [
      {
        "stun": 1,
        "stunChance": 0.06
      },
      {
        "stun": 1,
        "stunChance": 0.12
      }
    ]
  },
  "soul_linker.0.s2a2": {
    "modHitSkill": "estin",
    "modHitByRank": [
      {
        "slow": 0.6
      },
      {
        "slow": 1.2
      },
      {
        "slow": 1.8
      }
    ]
  },
  "soul_linker.0.s2af": {
    "extByRank": [
      {
        "fin.field.estin": 1
      }
    ]
  },
  "soul_linker.0.s2b2": {
    "modHitSkill": "estin",
    "modHitByRank": [
      {
        "bleed": 0.15
      },
      {
        "bleed": 0.3
      },
      {
        "bleed": 0.45
      }
    ]
  },
  "soul_linker.0.s2b3": {
    "modHitSkill": "estin",
    "modHitByRank": [
      {
        "weaken": 0.08,
        "weakenTime": 5
      },
      {
        "weaken": 0.16,
        "weakenTime": 5
      }
    ]
  },
  "soul_linker.0.s2bf": {
    "extByRank": [
      {
        "fin.chain.estin": 1
      }
    ]
  },
  "soul_linker.1.s1a1": {
    "modHitSkill": "estun",
    "modHitByRank": [
      {
        "stun": 0.3
      },
      {
        "stun": 0.6
      },
      {
        "stun": 0.9
      }
    ]
  },
  "soul_linker.1.s1af": {
    "modHitSkill": "estun",
    "modHitByRank": [
      {
        "stun": 2,
        "stunChance": 1
      }
    ]
  },
  "soul_linker.1.s1b2": {
    "modHitSkill": "estun",
    "modHitByRank": [
      {
        "mark": 0.05,
        "markTime": 4
      },
      {
        "mark": 0.1,
        "markTime": 4
      },
      {
        "mark": 0.15,
        "markTime": 4
      }
    ]
  },
  "soul_linker.1.s1b3": {
    "modHitSkill": "estun",
    "modHitByRank": [
      {
        "critDmg": 0.1
      },
      {
        "critDmg": 0.2
      }
    ]
  },
  "soul_linker.1.s2a1": {
    "extByRank": [
      {
        "kaizelHeal": 0.1
      },
      {
        "kaizelHeal": 0.2
      },
      {
        "kaizelHeal": 0.3
      }
    ]
  },
  "soul_linker.1.s2a3": {
    "extByRank": [
      {
        "step.speed.kaizel": 0.04
      },
      {
        "step.speed.kaizel": 0.08
      }
    ]
  },
  "soul_linker.1.s2b1": {
    "extByRank": [
      {
        "step.damage.kaizel": 0.03
      },
      {
        "step.damage.kaizel": 0.06
      },
      {
        "step.damage.kaizel": 0.09
      }
    ]
  },
  "soul_linker.1.s2b2": {
    "extByRank": [
      {
        "step.crit.kaizel": 0.02
      },
      {
        "step.crit.kaizel": 0.04
      },
      {
        "step.crit.kaizel": 0.06
      }
    ]
  },
  "soul_linker.1.s2b3": {
    "extByRank": [
      {
        "step.speed.kaizel": 0.03
      },
      {
        "step.speed.kaizel": 0.06
      }
    ]
  },
  "soul_linker.2.s1a1": {
    "extByRank": [
      {
        "kaahiHeal": 0.005
      },
      {
        "kaahiHeal": 0.01
      },
      {
        "kaahiHeal": 0.015
      }
    ]
  },
  "soul_linker.2.s1b1": {
    "extByRank": [
      {
        "kaahiThorn": 12
      },
      {
        "kaahiThorn": 24
      },
      {
        "kaahiThorn": 36
      }
    ]
  },
  "soul_linker.2.s1b2": {
    "extByRank": [
      {
        "step.damage.kaahi": 0.03
      },
      {
        "step.damage.kaahi": 0.06
      },
      {
        "step.damage.kaahi": 0.09
      }
    ]
  },
  "soul_linker.2.s1b3": {
    "extByRank": [
      {
        "step.speed.kaahi": 0.04
      },
      {
        "step.speed.kaahi": 0.08
      }
    ]
  },
  "soul_linker.2.s1bf": {
    "extByRank": [
      {
        "kaFull": 1
      }
    ]
  },
  "soul_linker.2.s2a1": {
    "extByRank": [
      {
        "kaupeCharges": 1
      },
      {
        "kaupeCharges": 2
      },
      {
        "kaupeCharges": 3
      }
    ]
  },
  "soul_linker.2.s2a3": {
    "extByRank": [
      {
        "step.speed.kaupe": 0.04
      },
      {
        "step.speed.kaupe": 0.08
      }
    ]
  },
  "soul_linker.2.s2b1": {
    "extByRank": [
      {
        "kaupeCounter": 20
      },
      {
        "kaupeCounter": 40
      },
      {
        "kaupeCounter": 60
      }
    ]
  },
  "soul_linker.2.s2b2": {
    "extByRank": [
      {
        "step.crit.kaupe": 0.02
      },
      {
        "step.crit.kaupe": 0.04
      },
      {
        "step.crit.kaupe": 0.06
      }
    ]
  },
  "soul_linker.2.s2b3": {
    "extByRank": [
      {
        "step.damage.kaupe": 0.03
      },
      {
        "step.damage.kaupe": 0.06
      }
    ]
  },
  "soul_linker.2.s2bf": {
    "extByRank": [
      {
        "fin.empower.kaupe": 1
      }
    ]
  }
};

export const FIN_AUTO_HOOKS: readonly FinAutoHookSpec[] = [
  {
    "skill": "spear_boomerang",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "holy_cross",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "fire_pillar",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "frost_nova",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "earth_spike",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "abracadabra",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "arrow_vulcan",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "benedictio",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "finger_offensive",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "sonic_blow",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "venom_knife",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "divest_weapon",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "steal_coin",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "axe_tornado",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "greed",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "demonstration",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "solar_burst",
    "chance": 0.12,
    "mult": 0.6
  },
  {
    "skill": "esma",
    "chance": 0.12,
    "mult": 0.6
  }
];
export const FIN_FIELD_HOOKS: readonly FinFieldHookSpec[] = [
  {
    "skill": "grand_cross",
    "pctPerSec": 0.15,
    "secs": 4
  },
  {
    "skill": "fire_pillar",
    "pctPerSec": 0.15,
    "secs": 4
  },
  {
    "skill": "lord_of_vermilion",
    "pctPerSec": 0.15,
    "secs": 4
  },
  {
    "skill": "heavens_drive",
    "pctPerSec": 0.15,
    "secs": 4
  },
  {
    "skill": "dissonance",
    "pctPerSec": 0.15,
    "secs": 4
  },
  {
    "skill": "magnus_exorcismus",
    "pctPerSec": 0.15,
    "secs": 4
  },
  {
    "skill": "asura_strike",
    "pctPerSec": 0.15,
    "secs": 4
  },
  {
    "skill": "rush_quake",
    "pctPerSec": 0.15,
    "secs": 4
  },
  {
    "skill": "estin",
    "pctPerSec": 0.15,
    "secs": 4
  }
];
export const FIN_CHAIN_SKILLS: readonly string[] = [
  "pierce",
  "bowling_bash",
  "shield_boomerang",
  "jupitel_thunder",
  "chain_combo",
  "grimtooth",
  "intimidate",
  "axe_boomerang",
  "acid_terror",
  "full_moon_kick",
  "estin"
];
export const FIN_EXECUTE_HOOKS: readonly FinExecuteHookSpec[] = [
  {
    "skill": "pierce",
    "hp": 0.2
  },
  {
    "skill": "bowling_bash",
    "hp": 0.2
  },
  {
    "skill": "combo_finish",
    "hp": 0.2
  },
  {
    "skill": "sonic_blow",
    "hp": 0.2
  },
  {
    "skill": "intimidate",
    "hp": 0.2
  }
];
export const FIN_REFRESH_SKILLS: readonly string[] = [
  "charge_attack",
  "shield_charge",
  "back_stab",
  "new_moon_kick"
];
export const FIN_LEECH_HOOKS: readonly FinLeechHookSpec[] = [
  {
    "skill": "auto_counter",
    "v": 0.15
  },
  {
    "skill": "call_spirits",
    "v": 0.1
  },
  {
    "skill": "raid",
    "v": 0.1
  },
  {
    "skill": "greed",
    "v": 0.1
  },
  {
    "skill": "summon_flora",
    "v": 0.1
  }
];
export const FIN_EMPOWER_HOOKS: readonly FinEmpowerHookSpec[] = [
  {
    "skill": "lokis_veil",
    "buff": "damage",
    "v": 0.15,
    "secs": 6
  },
  {
    "skill": "drum_battlefield",
    "buff": "damage",
    "v": 0.15,
    "secs": 8
  },
  {
    "skill": "cloaking",
    "buff": "damage",
    "v": 0.2,
    "secs": 6
  },
  {
    "skill": "weapon_perfection",
    "buff": "damage",
    "v": 0.15,
    "secs": 8
  },
  {
    "skill": "potion_pitcher",
    "buff": "crit",
    "v": 0.1,
    "secs": 6
  },
  {
    "skill": "kaupe",
    "buff": "speed",
    "v": 0.15,
    "secs": 6
  }
];
export const STEP_CAST_BUFF_HOOKS: readonly StepCastBuffHookSpec[] = [
  {
    "k": "step.crit.abracadabra",
    "skill": "abracadabra",
    "buff": "crit",
    "secs": 6
  },
  {
    "k": "step.crit.cloaking",
    "skill": "cloaking",
    "buff": "crit",
    "secs": 6
  },
  {
    "k": "step.crit.drum_battlefield",
    "skill": "drum_battlefield",
    "buff": "crit",
    "secs": 8
  },
  {
    "k": "step.crit.enchant_poison",
    "skill": "enchant_poison",
    "buff": "crit",
    "secs": 8
  },
  {
    "k": "step.crit.impositio",
    "skill": "impositio",
    "buff": "crit",
    "secs": 8
  },
  {
    "k": "step.crit.kaizel",
    "skill": "kaizel",
    "buff": "crit",
    "secs": 8
  },
  {
    "k": "step.crit.kaupe",
    "skill": "kaupe",
    "buff": "crit",
    "secs": 6
  },
  {
    "k": "step.crit.lokis_veil",
    "skill": "lokis_veil",
    "buff": "crit",
    "secs": 6
  },
  {
    "k": "step.crit.magnificat",
    "skill": "magnificat",
    "buff": "crit",
    "secs": 8
  },
  {
    "k": "step.crit.safety_wall",
    "skill": "safety_wall",
    "buff": "crit",
    "secs": 6
  },
  {
    "k": "step.crit.spear_quicken",
    "skill": "spear_quicken",
    "buff": "crit",
    "secs": 8
  },
  {
    "k": "step.crit.union",
    "skill": "union",
    "buff": "crit",
    "secs": 8
  },
  {
    "k": "step.crit.weapon_perfection",
    "skill": "weapon_perfection",
    "buff": "crit",
    "secs": 8
  },
  {
    "k": "step.damage.abracadabra",
    "skill": "abracadabra",
    "buff": "damage",
    "secs": 6
  },
  {
    "k": "step.damage.auto_guard",
    "skill": "auto_guard",
    "buff": "damage",
    "secs": 6
  },
  {
    "k": "step.damage.chemical_protection",
    "skill": "chemical_protection",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.divest_weapon",
    "skill": "divest_weapon",
    "buff": "damage",
    "secs": 6
  },
  {
    "k": "step.damage.enchant_poison",
    "skill": "enchant_poison",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.fury",
    "skill": "fury",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.hindsight",
    "skill": "hindsight",
    "buff": "damage",
    "secs": 6
  },
  {
    "k": "step.damage.impositio",
    "skill": "impositio",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.kaahi",
    "skill": "kaahi",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.kaizel",
    "skill": "kaizel",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.kaupe",
    "skill": "kaupe",
    "buff": "damage",
    "secs": 6
  },
  {
    "k": "step.damage.lullaby",
    "skill": "lullaby",
    "buff": "damage",
    "secs": 6
  },
  {
    "k": "step.damage.magnificat",
    "skill": "magnificat",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.potion_pitcher",
    "skill": "potion_pitcher",
    "buff": "damage",
    "secs": 6
  },
  {
    "k": "step.damage.safety_wall",
    "skill": "safety_wall",
    "buff": "damage",
    "secs": 6
  },
  {
    "k": "step.damage.siegfried",
    "skill": "siegfried",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.spear_quicken",
    "skill": "spear_quicken",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.union",
    "skill": "union",
    "buff": "damage",
    "secs": 8
  },
  {
    "k": "step.damage.volcano",
    "skill": "volcano",
    "buff": "damage",
    "secs": 6
  },
  {
    "k": "step.speed.abracadabra",
    "skill": "abracadabra",
    "buff": "speed",
    "secs": 6
  },
  {
    "k": "step.speed.chemical_protection",
    "skill": "chemical_protection",
    "buff": "speed",
    "secs": 8
  },
  {
    "k": "step.speed.cloaking",
    "skill": "cloaking",
    "buff": "speed",
    "secs": 6
  },
  {
    "k": "step.speed.deluge",
    "skill": "deluge",
    "buff": "speed",
    "secs": 6
  },
  {
    "k": "step.speed.drum_battlefield",
    "skill": "drum_battlefield",
    "buff": "speed",
    "secs": 8
  },
  {
    "k": "step.speed.enchant_poison",
    "skill": "enchant_poison",
    "buff": "speed",
    "secs": 8
  },
  {
    "k": "step.speed.fury",
    "skill": "fury",
    "buff": "speed",
    "secs": 8
  },
  {
    "k": "step.speed.impositio",
    "skill": "impositio",
    "buff": "speed",
    "secs": 8
  },
  {
    "k": "step.speed.kaahi",
    "skill": "kaahi",
    "buff": "speed",
    "secs": 8
  },
  {
    "k": "step.speed.kaizel",
    "skill": "kaizel",
    "buff": "speed",
    "secs": 6
  },
  {
    "k": "step.speed.kaupe",
    "skill": "kaupe",
    "buff": "speed",
    "secs": 6
  },
  {
    "k": "step.speed.lokis_veil",
    "skill": "lokis_veil",
    "buff": "speed",
    "secs": 6
  },
  {
    "k": "step.speed.potion_pitcher",
    "skill": "potion_pitcher",
    "buff": "speed",
    "secs": 6
  },
  {
    "k": "step.speed.safety_wall",
    "skill": "safety_wall",
    "buff": "speed",
    "secs": 6
  },
  {
    "k": "step.speed.siegfried",
    "skill": "siegfried",
    "buff": "speed",
    "secs": 8
  },
  {
    "k": "step.speed.spear_quicken",
    "skill": "spear_quicken",
    "buff": "speed",
    "secs": 8
  },
  {
    "k": "step.speed.union",
    "skill": "union",
    "buff": "speed",
    "secs": 8
  },
  {
    "k": "step.speed.weapon_perfection",
    "skill": "weapon_perfection",
    "buff": "speed",
    "secs": 8
  }
];

export const ALL_BUNDLE_TALENT_EXT_KEYS: readonly string[] = [
  "abraLuck",
  "aquaHeal",
  "areaSkillDmg",
  "autoBlitz",
  "basilicaHp",
  "bigCharge",
  "blessCrit",
  "blessHaste",
  "blessProc",
  "chargePath",
  "cloakCrit",
  "cloakDmg",
  "coinZeny",
  "comboLink",
  "coupDeGrace",
  "cpPower",
  "cpThorns",
  "critSplash",
  "crusade",
  "danceReach",
  "deadlyDive",
  "delugeHeal",
  "detectCrit",
  "detectDamage",
  "detectMark",
  "detectSpeed",
  "divestTime",
  "divestVuln",
  "divestWeak",
  "divineJudgement",
  "dontForget",
  "drumArmor",
  "drumPower",
  "encore",
  "endureHeal",
  "endureSecs",
  "epPoison",
  "executeLow",
  "fervorCharges",
  "fin.auto.abracadabra",
  "fin.auto.arrow_vulcan",
  "fin.auto.axe_tornado",
  "fin.auto.benedictio",
  "fin.auto.demonstration",
  "fin.auto.divest_weapon",
  "fin.auto.earth_spike",
  "fin.auto.esma",
  "fin.auto.finger_offensive",
  "fin.auto.fire_pillar",
  "fin.auto.frost_nova",
  "fin.auto.greed",
  "fin.auto.holy_cross",
  "fin.auto.solar_burst",
  "fin.auto.sonic_blow",
  "fin.auto.spear_boomerang",
  "fin.auto.steal_coin",
  "fin.auto.venom_knife",
  "fin.chain.acid_terror",
  "fin.chain.axe_boomerang",
  "fin.chain.bowling_bash",
  "fin.chain.chain_combo",
  "fin.chain.estin",
  "fin.chain.full_moon_kick",
  "fin.chain.grimtooth",
  "fin.chain.intimidate",
  "fin.chain.jupitel_thunder",
  "fin.chain.pierce",
  "fin.chain.shield_boomerang",
  "fin.empower.cloaking",
  "fin.empower.drum_battlefield",
  "fin.empower.kaupe",
  "fin.empower.lokis_veil",
  "fin.empower.potion_pitcher",
  "fin.empower.weapon_perfection",
  "fin.execute.bowling_bash",
  "fin.execute.combo_finish",
  "fin.execute.intimidate",
  "fin.execute.pierce",
  "fin.execute.sonic_blow",
  "fin.field.asura_strike",
  "fin.field.dissonance",
  "fin.field.estin",
  "fin.field.fire_pillar",
  "fin.field.grand_cross",
  "fin.field.heavens_drive",
  "fin.field.lord_of_vermilion",
  "fin.field.magnus_exorcismus",
  "fin.field.rush_quake",
  "fin.leech.auto_counter",
  "fin.leech.call_spirits",
  "fin.leech.greed",
  "fin.leech.raid",
  "fin.leech.summon_flora",
  "fin.refresh.back_stab",
  "fin.refresh.charge_attack",
  "fin.refresh.new_moon_kick",
  "fin.refresh.shield_charge",
  "fountain",
  "furyCrit",
  "furyHaste",
  "gcCost",
  "gcHeal",
  "ghostTrail",
  "graceDmg",
  "greatMerchant",
  "greedZeny",
  "groundDur",
  "guardBurst",
  "guardCap",
  "guardHeal",
  "guardUp",
  "heavyShot",
  "hindAlways",
  "hindChance",
  "hindDmg",
  "hindTwice",
  "homunHaste",
  "iceBurst",
  "impoPower",
  "kaFull",
  "kaahiHeal",
  "kaahiThorn",
  "kaizelHeal",
  "kaupeCharges",
  "kaupeCounter",
  "killOrder",
  "lastBreath",
  "lexAeterna",
  "liturgy",
  "lullabyTime",
  "magniPower",
  "magniRegen",
  "magnumInferno",
  "meltdown",
  "pecoGallop",
  "pecoRide",
  "pecoTrample",
  "pecoTrampleMark",
  "pitcherBurst",
  "pitcherHeal",
  "pitcherRegen",
  "preyChain",
  "preyMark",
  "purify",
  "quickenCrit",
  "reflect",
  "riposte",
  "rushCart",
  "sanctHeal",
  "sandField",
  "sandSlow",
  "sandWeaken",
  "sentinel",
  "shatter",
  "siegHeal",
  "siegPower",
  "sleepExtra",
  "sleepSpread",
  "sleepVuln",
  "step.crit.abracadabra",
  "step.crit.cloaking",
  "step.crit.drum_battlefield",
  "step.crit.enchant_poison",
  "step.crit.impositio",
  "step.crit.kaizel",
  "step.crit.kaupe",
  "step.crit.lokis_veil",
  "step.crit.magnificat",
  "step.crit.safety_wall",
  "step.crit.spear_quicken",
  "step.crit.union",
  "step.crit.weapon_perfection",
  "step.damage.abracadabra",
  "step.damage.auto_guard",
  "step.damage.chemical_protection",
  "step.damage.divest_weapon",
  "step.damage.enchant_poison",
  "step.damage.fury",
  "step.damage.hindsight",
  "step.damage.impositio",
  "step.damage.kaahi",
  "step.damage.kaizel",
  "step.damage.kaupe",
  "step.damage.lullaby",
  "step.damage.magnificat",
  "step.damage.potion_pitcher",
  "step.damage.safety_wall",
  "step.damage.siegfried",
  "step.damage.spear_quicken",
  "step.damage.union",
  "step.damage.volcano",
  "step.speed.abracadabra",
  "step.speed.chemical_protection",
  "step.speed.cloaking",
  "step.speed.deluge",
  "step.speed.drum_battlefield",
  "step.speed.enchant_poison",
  "step.speed.fury",
  "step.speed.impositio",
  "step.speed.kaahi",
  "step.speed.kaizel",
  "step.speed.kaupe",
  "step.speed.lokis_veil",
  "step.speed.potion_pitcher",
  "step.speed.safety_wall",
  "step.speed.siegfried",
  "step.speed.spear_quicken",
  "step.speed.union",
  "step.speed.weapon_perfection",
  "stepLifesteal",
  "stoneShatter",
  "trapRearm",
  "unionPower",
  "veilDmg",
  "vendDouble",
  "volcanoBuff",
  "wallHeal",
  "wallHits",
  "wallRage",
  "wpBoss",
  "wpHaste"
];
