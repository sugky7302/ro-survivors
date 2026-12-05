/**
 * 全部 23 職業的天賦分支、職業階級中繼與天賦樹常數。
 * 來源：ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js 及 build/main-B5fPZH1M.js
 * 識別名稱：dK (k), J, c, JT (P), cK, XK, Sb
 */

import type { TalentBranchDefinition, TalentJobMeta } from '../types';

/** 每層天賦解鎖所需前置同分支點數（對應 bundle JT / P = 5） */
export const TALENT_POINTS_PER_ROW = 5;

/** 天賦樹最小顯示欄數（對應 bundle cK = 4） */
export const TALENT_MIN_COLUMNS = 4;

/** 職業等級對應點數上限（一轉 50、二轉 50、三轉 70，對應 bundle XK） */
export const TALENT_RANK_POINT_CAPS: Readonly<Record<number, number>> = {
  1: 50,
  2: 50,
  3: 70,
};

/** 重置二轉專精鎖定所需卡普拉點數（對應 bundle Sb = 200） */
export const SPEC_RESET_KAFRA_COST = 200;

/** 23 職業階級與血統中繼（供天賦規則查表，不跨 entity 匯入 job） */
export const TALENT_JOB_META: Readonly<Record<string, TalentJobMeta>> = {
  "swordsman": {
    "id": "swordsman",
    "rank": 1
  },
  "mage": {
    "id": "mage",
    "rank": 1
  },
  "archer": {
    "id": "archer",
    "rank": 1
  },
  "acolyte": {
    "id": "acolyte",
    "rank": 1
  },
  "thief": {
    "id": "thief",
    "rank": 1
  },
  "merchant": {
    "id": "merchant",
    "rank": 1
  },
  "taekwon": {
    "id": "taekwon",
    "rank": 1
  },
  "ninja": {
    "id": "ninja",
    "rank": 1
  },
  "gunslinger": {
    "id": "gunslinger",
    "rank": 1
  },
  "knight": {
    "id": "knight",
    "rank": 2,
    "base": "swordsman"
  },
  "crusader": {
    "id": "crusader",
    "rank": 2,
    "base": "swordsman"
  },
  "wizard": {
    "id": "wizard",
    "rank": 2,
    "base": "mage"
  },
  "sage": {
    "id": "sage",
    "rank": 2,
    "base": "mage"
  },
  "hunter": {
    "id": "hunter",
    "rank": 2,
    "base": "archer"
  },
  "bard": {
    "id": "bard",
    "rank": 2,
    "base": "archer"
  },
  "priest": {
    "id": "priest",
    "rank": 2,
    "base": "acolyte"
  },
  "monk": {
    "id": "monk",
    "rank": 2,
    "base": "acolyte"
  },
  "assassin": {
    "id": "assassin",
    "rank": 2,
    "base": "thief"
  },
  "rogue": {
    "id": "rogue",
    "rank": 2,
    "base": "thief"
  },
  "blacksmith": {
    "id": "blacksmith",
    "rank": 2,
    "base": "merchant"
  },
  "alchemist": {
    "id": "alchemist",
    "rank": 2,
    "base": "merchant"
  },
  "star_gladiator": {
    "id": "star_gladiator",
    "rank": 2,
    "base": "taekwon"
  },
  "soul_linker": {
    "id": "soul_linker",
    "rank": 2,
    "base": "taekwon"
  }
};

/** 全部 23 職業的 3 條天賦分支定義（對應 bundle dK / k） */
export const TALENT_BRANCHES_BY_JOB: Readonly<Record<string, readonly TalentBranchDefinition[]>> = {
  "swordsman": [
    {
      "index": 0,
      "name": "Armas",
      "desc": "Bash, Magnum Break y el dominio de la espada.",
      "icon": "sm_bash"
    },
    {
      "index": 1,
      "name": "Furia",
      "desc": "Ataques básicos rápidos, críticos y más peligro con poca vida.",
      "icon": "sm_autoberserk"
    },
    {
      "index": 2,
      "name": "Protección",
      "desc": "Vida, armadura y recuperación. Provoke y Endure.",
      "icon": "sm_endure"
    }
  ],
  "mage": [
    {
      "index": 0,
      "name": "Fuego",
      "desc": "Fire Bolt, Fire Wall y llamas orbitales.",
      "icon": "mg_firebolt"
    },
    {
      "index": 1,
      "name": "Hielo",
      "desc": "Congela y controla a la horda.",
      "icon": "mg_frostdiver"
    },
    {
      "index": 2,
      "name": "Arcano",
      "desc": "Almas, rayos y tormentas. Enfriamiento y casteo.",
      "icon": "mg_soulstrike"
    }
  ],
  "archer": [
    {
      "index": 0,
      "name": "Tirador",
      "desc": "Ataque básico, críticos, Double Strafe y Retirada.",
      "icon": "ac_double"
    },
    {
      "index": 1,
      "name": "Arcano",
      "desc": "Celeridad, área, Arcane Shot y Flecha ígnea.",
      "icon": "ac_arcaneshot"
    },
    {
      "index": 2,
      "name": "Asedio",
      "desc": "Arrow Shower, Arrow Rain y Arrow Repel: aguanta la posición y cubre el campo de flechas.",
      "icon": "ac_shower"
    }
  ],
  "acolyte": [
    {
      "index": 0,
      "name": "Sagrado",
      "desc": "Heal, Aqua Benedicta y Blessing: aguantar curándote en medio de la horda.",
      "icon": "al_heal"
    },
    {
      "index": 1,
      "name": "Exorcismo",
      "desc": "Holy Light, Signum Crucis y Decrease AGI: la luz que purga, marca y frena.",
      "icon": "al_holylight"
    },
    {
      "index": 2,
      "name": "Retribution",
      "desc": "Golpe sagrado, ataques con maza, nudillos o libro y Ruwach: la build de cara al Monk.",
      "icon": "pr_macemastery"
    }
  ],
  "thief": [
    {
      "index": 0,
      "name": "Asesinato",
      "desc": "Envenom, Poison Bomb y venenos que pudren a la horda.",
      "icon": "tf_poison"
    },
    {
      "index": 1,
      "name": "Combate",
      "desc": "Golpes dobles, cuchillos, arena, piedras y botín.",
      "icon": "tf_double"
    },
    {
      "index": 2,
      "name": "Sombras",
      "desc": "Hiding, Shadowstep y Caltrops: escapar y no caer nunca.",
      "icon": "tf_hiding"
    }
  ],
  "merchant": [
    {
      "index": 0,
      "name": "Comercio",
      "desc": "Zeny Rain, Vending y zeny: el dinero como arma.",
      "icon": "mc_overcharge"
    },
    {
      "index": 1,
      "name": "Carro",
      "desc": "Cart Revolution y Cart Rush: el carro como arma y escudo.",
      "icon": "mc_cartrevolution"
    },
    {
      "index": 2,
      "name": "Herrería",
      "desc": "Mammonite, gritos y el golpe del arma.",
      "icon": "mc_mammonite"
    }
  ],
  "taekwon": [
    {
      "index": 0,
      "name": "Tormenta",
      "desc": "Tornado Kick y Roundhouse: patadas que barren todo.",
      "icon": "tk_stormkick"
    },
    {
      "index": 1,
      "name": "Combate",
      "desc": "Heel Drop y Counter Kick: golpes que aturden.",
      "icon": "tk_downkick"
    },
    {
      "index": 2,
      "name": "Disciplina",
      "desc": "Sprint, meditación y aguante.",
      "icon": "tk_hptime"
    }
  ],
  "ninja": [
    {
      "index": 0,
      "name": "Arrojadizas",
      "desc": "Shuriken y Huuma: lluvia de acero.",
      "icon": "nj_syuriken"
    },
    {
      "index": 1,
      "name": "Ninjutsu",
      "desc": "Flaming Petals y Lightning Strike: fuego y rayo ninja.",
      "icon": "nj_kouenka"
    },
    {
      "index": 2,
      "name": "Sigilo",
      "desc": "Kunais, Flee y críticos.",
      "icon": "nj_utsusemi"
    }
  ],
  "gunslinger": [
    {
      "index": 0,
      "name": "Pistolero",
      "desc": "Triple Action y Rapid Shower: ráfagas de revólver.",
      "icon": "gs_tripleaction"
    },
    {
      "index": 1,
      "name": "Escopeta",
      "desc": "Spread Attack y Desperado: destrucción a corta distancia.",
      "icon": "gs_spreadattack"
    },
    {
      "index": 2,
      "name": "Francotirador",
      "desc": "Tracking y Ground Drift: disparos certeros y granadas.",
      "icon": "gs_tracking"
    }
  ],
  "knight": [
    {
      "index": 0,
      "name": "Caballería",
      "desc": "Riding te monta en el Peco Peco: pisotón, galope, Brandish Spear y Charge Attack.",
      "icon": "kn_riding"
    },
    {
      "index": 1,
      "name": "Lanza",
      "desc": "Pierce y Spear Boomerang: estocadas y lanzas que vuelven.",
      "icon": "kn_spearmastery"
    },
    {
      "index": 2,
      "name": "Espadón",
      "desc": "Counter Attack y Bowling Bash: la espada a dos manos, para aguantar el golpe y devolverlo.",
      "icon": "kn_twohandquicken"
    }
  ],
  "crusader": [
    {
      "index": 0,
      "name": "Caballería sagrada",
      "desc": "Grand Peco te monta en tu Peco: pisotón sagrado, Spear Quicken y Shield Charge.",
      "icon": "sl_crusader"
    },
    {
      "index": 1,
      "name": "Fe",
      "desc": "Holy Cross y Grand Cross: la luz como arma, a costa de tu vida.",
      "icon": "cr_holycross"
    },
    {
      "index": 2,
      "name": "Escudo",
      "desc": "Shield Boomerang y Auto Guard: el escudo para golpear y para no caer.",
      "icon": "cr_shieldboomerang"
    }
  ],
  "wizard": [
    {
      "index": 0,
      "name": "Fuego",
      "desc": "Meteor Storm y Fire Pillar: el cielo y el suelo arden.",
      "icon": "so_summon_agni"
    },
    {
      "index": 1,
      "name": "Hielo",
      "desc": "Frost Nova y Storm Gust: congela a la horda entera.",
      "icon": "wl_jackfrost"
    },
    {
      "index": 2,
      "name": "Tormenta",
      "desc": "Jupitel Thunder y Lord of Vermilion: rayos que no paran.",
      "icon": "wz_yupitel"
    }
  ],
  "sage": [
    {
      "index": 0,
      "name": "Campos",
      "desc": "Volcano y Deluge: campos en el suelo que te refuerzan mientras estás dentro.",
      "icon": "so_warmer"
    },
    {
      "index": 1,
      "name": "Tierra",
      "desc": "Earth Spike y Heaven's Drive: la tierra se levanta contra la horda.",
      "icon": "sa_seismicweapon"
    },
    {
      "index": 2,
      "name": "Erudito",
      "desc": "Hindsight y Abracadabra: conjuros que salen solos y magia caprichosa.",
      "icon": "sa_autospell"
    }
  ],
  "hunter": [
    {
      "index": 0,
      "name": "Halcón",
      "desc": "Blitz Beat y Detecting: tu halcón caza contigo y señala a las presas.",
      "icon": "ht_falcon"
    },
    {
      "index": 1,
      "name": "Trampas",
      "desc": "Claymore Trap y Sandman: el suelo que pisan es tuyo.",
      "icon": "ht_claymoretrap"
    },
    {
      "index": 2,
      "name": "Caza mayor",
      "desc": "Beast Strafing y Phantasmic Arrow: flechas para las presas grandes.",
      "icon": "ra_wugmastery"
    }
  ],
  "bard": [
    {
      "index": 0,
      "name": "Actuación",
      "desc": "Arrow Vulcan y Dissonance: flechas y notas contra la horda.",
      "icon": "tr_rhythmshooting"
    },
    {
      "index": 1,
      "name": "Conjunto",
      "desc": "Lullaby y Loki's Veil: la horda duerme o no acierta.",
      "icon": "bd_adaptation"
    },
    {
      "index": 2,
      "name": "Himnos",
      "desc": "A Drum on the Battlefield e Invulnerable Siegfried: canciones que te hacen más fuerte.",
      "icon": "ba_poembragi"
    }
  ],
  "priest": [
    {
      "index": 0,
      "name": "Santuario",
      "desc": "Sanctuary y Safety Wall: suelo sagrado y barreras para no caer.",
      "icon": "pr_sanctuary"
    },
    {
      "index": 1,
      "name": "Exorcismo",
      "desc": "Benedictio y Magnus Exorcismus: la luz que purga a la horda.",
      "icon": "pr_magnus"
    },
    {
      "index": 2,
      "name": "Liturgia",
      "desc": "Impositio Manus y Magnificat: bendiciones que te hacen más fuerte y más rápido.",
      "icon": "pr_impositio"
    }
  ],
  "monk": [
    {
      "index": 0,
      "name": "Esferas",
      "desc": "Call Spirits y Finger Offensive: tu ki, en esferas que giran y que disparas.",
      "icon": "mo_callspirits"
    },
    {
      "index": 1,
      "name": "Combo",
      "desc": "Chain Combo y Combo Finish: golpes encadenados que acaban en un remate.",
      "icon": "ch_chaincrush"
    },
    {
      "index": 2,
      "name": "Asura",
      "desc": "Fury y Asura Strike: todo tu ki en un solo golpe.",
      "icon": "mo_extremityfist"
    }
  ],
  "assassin": [
    {
      "index": 0,
      "name": "Katar",
      "desc": "Sonic Blow y Grimtooth: cuchilladas que no se ven venir.",
      "icon": "as_katar"
    },
    {
      "index": 1,
      "name": "Venenos",
      "desc": "Enchant Poison y Venom Dust: todo lo que tocas se envenena.",
      "icon": "as_venomdust"
    },
    {
      "index": 2,
      "name": "Sombras",
      "desc": "Cloaking y Venom Knife: desapareces y atacas desde donde no te ven.",
      "icon": "as_cloaking"
    }
  ],
  "rogue": [
    {
      "index": 0,
      "name": "Asalto",
      "desc": "Back Stab y Raid: siempre por la espalda.",
      "icon": "rg_backstap"
    },
    {
      "index": 1,
      "name": "Despojo",
      "desc": "Divest Weapon e Intimidate: deja a la horda sin armas ni ganas de pelear.",
      "icon": "rg_stripweapon"
    },
    {
      "index": 2,
      "name": "Picardía",
      "desc": "Steal Coin y Graffiti: zeny ajeno y trucos sucios.",
      "icon": "rg_stealcoin"
    }
  ],
  "blacksmith": [
    {
      "index": 0,
      "name": "Furia",
      "desc": "Axe Tornado y Axe Boomerang: el hacha que gira y que vuela.",
      "icon": "nc_axetornado"
    },
    {
      "index": 1,
      "name": "Forja",
      "desc": "Weapon Perfection y Rush Quake: un arma perfecta y un martillazo que sacude el suelo.",
      "icon": "bs_weaponperfect"
    },
    {
      "index": 2,
      "name": "Mena",
      "desc": "Greed y Ore Discovery: botín, zeny y lluvias de mineral.",
      "icon": "bs_findingore"
    }
  ],
  "alchemist": [
    {
      "index": 0,
      "name": "Química",
      "desc": "Acid Terror y Demonstration: ácidos que corroen y botellas que arden.",
      "icon": "am_acidterror"
    },
    {
      "index": 1,
      "name": "Bioética",
      "desc": "Call Homunculus y Summon Flora: criaturas que pelean a tu lado.",
      "icon": "am_bioethics"
    },
    {
      "index": 2,
      "name": "Farmacia",
      "desc": "Potion Pitcher y Chemical Protection: pociones y protecciones para no caer.",
      "icon": "am_potionpitcher"
    }
  ],
  "star_gladiator": [
    {
      "index": 0,
      "name": "Sol",
      "desc": "Warmth of the Sun y Solar Burst: el sol que quema a la horda.",
      "icon": "sj_sunstance"
    },
    {
      "index": 1,
      "name": "Luna",
      "desc": "Full Moon Kick y New Moon Kick: patadas que barren y que caen del cielo.",
      "icon": "sj_lunarstance"
    },
    {
      "index": 2,
      "name": "Estrellas",
      "desc": "Falling Star y Union: estrellas que caen y el poder de los tres astros.",
      "icon": "sj_starstance"
    }
  ],
  "soul_linker": [
    {
      "index": 0,
      "name": "Conjuro",
      "desc": "Esma y Estin: el espíritu como arma.",
      "icon": "sl_sma"
    },
    {
      "index": 1,
      "name": "Espíritus",
      "desc": "Estun, Kaizel y el espíritu de cada job: un poco de todos.",
      "icon": "sl_soullinker"
    },
    {
      "index": 2,
      "name": "Ka",
      "desc": "Kaahi y Kaupe: curarte con cada golpe y esquivar los que importan.",
      "icon": "sl_kaahi"
    }
  ]
};
