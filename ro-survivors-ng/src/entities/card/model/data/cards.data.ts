/**
 * 完整卡片目錄與篩選部位靜態資料（共 119 張卡片）。
 * 來源：ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js 及 assets/manifest.json
 * 識別名稱：Zt (bG), x0, manifest.cards
 */

import type { CardDefinition, CardFilterOption } from '../types';

// 來源：build/soul_linker-JI7_ZzFw.js 的 YY、RA、Ku、_f、qA。
export const CARD_ART_ALIASES: Readonly<Partial<Record<number, number>>> = {
  94147: 4147, 94148: 4147,
  95061: 4060, 95062: 4060, 95063: 4060, 95064: 4060, 95065: 4060,
  95092: 4091, 95093: 4091,
};

/** 卡片庫 8 個篩選部位頁籤（對應 bundle x0） */
export const CARD_FILTER_SLOTS: readonly CardFilterOption[] = [
  { id: 'all', label: "Todo" },
  { id: 'weapon', label: "Arma" },
  { id: 'headgear', label: "Casco" },
  { id: 'armor', label: "Armadura" },
  { id: 'shield', label: "Escudo" },
  { id: 'garment', label: "Capa" },
  { id: 'shoes', label: "Calzado" },
  { id: 'accessory', label: "Accesorio" },
];

/** 全部卡片靜態定義表（對應 bundle Zt / bG，共 119 張） */
export const CARD_CATALOG: Readonly<Record<number, CardDefinition>> = {
  "4001": {
    "id": 4001,
    "name": "Poring Card",
    "englishName": "Poring Card",
    "monster": "poring",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4001.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.03
          }
        ],
        "text": "+3% de Flee"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% de crítico"
      }
    ]
  },
  "4002": {
    "id": 4002,
    "name": "Fabre Card",
    "englishName": "Fabre Card",
    "monster": "fabre",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4002.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 30
          }
        ],
        "text": "+30 HP máximo"
      }
    ]
  },
  "4003": {
    "id": 4003,
    "name": "Pupa Card",
    "englishName": "Pupa Card",
    "monster": "pupa",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4003.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 40
          }
        ],
        "text": "+40 HP máximo"
      }
    ]
  },
  "4004": {
    "id": 4004,
    "name": "Drops Card",
    "englishName": "Drops Card",
    "monster": "drops",
    "compound": "accessory",
    "tier": 1,
    "image": "cards/4004.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "projSpeedMult",
            "value": 0.06
          }
        ],
        "text": "+6% de velocidad de proyectil"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.03
          }
        ],
        "text": "+3% de daño"
      }
    ]
  },
  "4006": {
    "id": 4006,
    "name": "Lunatic Card",
    "englishName": "Lunatic Card",
    "monster": "lunatic",
    "compound": "garment",
    "tier": 1,
    "image": "cards/4006.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% de crítico"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.02
          }
        ],
        "text": "+2% de Flee"
      }
    ]
  },
  "4007": {
    "id": 4007,
    "name": "Pecopeco Egg Card",
    "englishName": "Pecopeco Egg Card",
    "monster": "peco_egg",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4007.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.03
          }
        ],
        "text": "-3% de daño recibido"
      }
    ]
  },
  "4008": {
    "id": 4008,
    "name": "Picky Card",
    "englishName": "Picky Card",
    "monster": "picky",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4008.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.03
          }
        ],
        "text": "+3% de daño"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 10
          }
        ],
        "text": "+10 HP máximo"
      }
    ]
  },
  "4009": {
    "id": 4009,
    "name": "Chonchon Card",
    "englishName": "Chonchon Card",
    "monster": "chonchon",
    "compound": "garment",
    "tier": 1,
    "image": "cards/4009.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.05
          }
        ],
        "text": "+5% de velocidad de movimiento"
      }
    ]
  },
  "4010": {
    "id": 4010,
    "name": "Willow Card",
    "englishName": "Willow Card",
    "monster": "willow",
    "compound": "headgear",
    "tier": 2,
    "image": "cards/4010.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 de Celeridad"
      }
    ]
  },
  "4012": {
    "id": 4012,
    "name": "Thiefbug Egg Card",
    "englishName": "Thiefbug Egg Card",
    "monster": "thief_bug_egg",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4012.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 25
          }
        ],
        "text": "+25 HP máximo"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 de armadura"
      }
    ]
  },
  "4014": {
    "id": 4014,
    "name": "Roda Frog Card",
    "englishName": "Roda Frog Card",
    "monster": "roda_frog",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4014.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 40
          }
        ],
        "text": "+40 HP máximo"
      }
    ]
  },
  "4015": {
    "id": 4015,
    "name": "Condor Card",
    "englishName": "Condor Card",
    "monster": "condor",
    "compound": "accessory",
    "tier": 1,
    "image": "cards/4015.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.05
          }
        ],
        "text": "+5% de Flee"
      }
    ]
  },
  "4016": {
    "id": 4016,
    "name": "Thief Bug Card",
    "englishName": "Thief Bug Card",
    "monster": "thief_bug",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4016.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.03
          }
        ],
        "text": "+3% de Flee"
      }
    ]
  },
  "4017": {
    "id": 4017,
    "name": "Savage Bebe Card",
    "englishName": "Savage Bebe Card",
    "monster": "savage_babe",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4017.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "stunChance",
            "value": 0.05
          }
        ],
        "text": "+5% de aturdir al golpear"
      }
    ]
  },
  "4019": {
    "id": 4019,
    "name": "Hornet Card",
    "englishName": "Hornet Card",
    "monster": "hornet",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4019.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.03
          }
        ],
        "text": "+3% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.01
          }
        ],
        "text": "+1% de crítico"
      }
    ]
  },
  "4020": {
    "id": 4020,
    "name": "Familiar Card",
    "englishName": "Familiar Card",
    "monster": "familiar",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4020.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "stunChance",
            "value": 0.03
          }
        ],
        "text": "+3% de aturdir al golpear"
      }
    ]
  },
  "4021": {
    "id": 4021,
    "name": "Rocker Card",
    "englishName": "Rocker Card",
    "monster": "rocker",
    "compound": "accessory",
    "tier": 1,
    "image": "cards/4021.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.04
          }
        ],
        "text": "+4% de daño"
      }
    ]
  },
  "4022": {
    "id": 4022,
    "name": "Spore Card",
    "englishName": "Spore Card",
    "monster": "spore",
    "compound": "armor",
    "tier": 2,
    "image": "cards/4022.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "armor",
            "value": 2
          }
        ],
        "text": "+2 de armadura"
      }
    ]
  },
  "4023": {
    "id": 4023,
    "name": "Baby Desert Wolf Card",
    "englishName": "Baby Desert Wolf Card",
    "monster": "baby_desert_wolf",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4023.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.03
          }
        ],
        "text": "+3 de Celeridad"
      }
    ]
  },
  "4024": {
    "id": 4024,
    "name": "Plankton Card",
    "englishName": "Plankton Card",
    "monster": "plankton",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4024.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "stunChance",
            "value": 0.04
          }
        ],
        "text": "+4% de aturdir al golpear"
      }
    ]
  },
  "4025": {
    "id": 4025,
    "name": "Skeleton Card",
    "englishName": "Skeleton Card",
    "monster": "skeleton",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4025.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.04
          }
        ],
        "text": "+4% de daño"
      },
      {
        "effects": [
          {
            "stat": "stunChance",
            "value": 0.02
          }
        ],
        "text": "+2% de aturdir al golpear"
      }
    ]
  },
  "4026": {
    "id": 4026,
    "name": "Female Thiefbug Card",
    "englishName": "Female Thiefbug Card",
    "monster": "thief_bug_female",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4026.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% de crítico"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.02
          }
        ],
        "text": "+2% de daño"
      }
    ]
  },
  "4027": {
    "id": 4027,
    "name": "Kukre Card",
    "englishName": "Kukre Card",
    "monster": "kukre",
    "compound": "accessory",
    "tier": 1,
    "image": "cards/4027.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "agi",
            "value": 2
          }
        ],
        "text": "+2 AGI"
      }
    ]
  },
  "4028": {
    "id": 4028,
    "name": "Tarou Card",
    "englishName": "Tarou Card",
    "monster": "tarou",
    "compound": "accessory",
    "tier": 1,
    "image": "cards/4028.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "str",
            "value": 2
          }
        ],
        "text": "+2 STR"
      }
    ]
  },
  "4029": {
    "id": 4029,
    "name": "Wolf Card",
    "englishName": "Wolf Card",
    "monster": "wolf",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4029.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.03
          }
        ],
        "text": "+3% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% de crítico"
      }
    ]
  },
  "4030": {
    "id": 4030,
    "name": "Mandragora Card",
    "englishName": "Mandragora Card",
    "monster": "mandragora",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4030.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño"
      }
    ]
  },
  "4033": {
    "id": 4033,
    "name": "PoPoring Card",
    "englishName": "PoPoring Card",
    "monster": "poporing",
    "compound": "headgear",
    "tier": 2,
    "image": "cards/4033.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "regen",
            "value": 0.5
          }
        ],
        "text": "+0,5 HP/s"
      }
    ]
  },
  "4034": {
    "id": 4034,
    "name": "Wormtail Card",
    "englishName": "Wormtail Card",
    "monster": "worm_tail",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4034.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "dex",
            "value": 2
          }
        ],
        "text": "+2 DEX"
      }
    ]
  },
  "4035": {
    "id": 4035,
    "name": "Hydra Card",
    "englishName": "Hydra Card",
    "monster": "hydra",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4035.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño"
      }
    ]
  },
  "4037": {
    "id": 4037,
    "name": "Snake Card",
    "englishName": "Snake Card",
    "monster": "snake",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4037.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% de crítico"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.02
          }
        ],
        "text": "+2% de daño"
      }
    ]
  },
  "4038": {
    "id": 4038,
    "name": "Zombie Card",
    "englishName": "Zombie Card",
    "monster": "zombie",
    "compound": "armor",
    "tier": 2,
    "image": "cards/4038.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "regen",
            "value": 1
          }
        ],
        "text": "+1 HP/s"
      }
    ]
  },
  "4040": {
    "id": 4040,
    "name": "Creamy Card",
    "englishName": "Creamy Card",
    "monster": "creamy",
    "compound": "accessory",
    "tier": 1,
    "image": "cards/4040.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.04
          }
        ],
        "text": "+4% de velocidad de movimiento"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.02
          }
        ],
        "text": "+2% de Flee"
      }
    ]
  },
  "4041": {
    "id": 4041,
    "name": "Coco Card",
    "englishName": "Coco Card",
    "monster": "coco",
    "compound": "headgear",
    "tier": 3,
    "image": "cards/4041.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 de armadura"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 20
          }
        ],
        "text": "+20 HP máximo"
      }
    ]
  },
  "4044": {
    "id": 4044,
    "name": "Smokie Card",
    "englishName": "Smokie Card",
    "monster": "smokie",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4044.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "pickupRadius",
            "value": 15.6
          }
        ],
        "text": "+12% de radio de recogida"
      },
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.03
          }
        ],
        "text": "+3% de velocidad de movimiento"
      }
    ]
  },
  "4047": {
    "id": 4047,
    "name": "Ghostring Card",
    "englishName": "Ghostring Card",
    "monster": "ghostring",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4047.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.12
          }
        ],
        "text": "+12% de Flee"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": -0.5
          }
        ],
        "text": "+-0,5 HP/s"
      }
    ]
  },
  "4048": {
    "id": 4048,
    "name": "Poison Spore Card",
    "englishName": "Poison Spore Card",
    "monster": "poison_spore",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4048.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "str",
            "value": 2
          }
        ],
        "text": "+2 STR"
      }
    ]
  },
  "4049": {
    "id": 4049,
    "name": "Vadon Card",
    "englishName": "Vadon Card",
    "monster": "vadon",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4049.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño"
      }
    ]
  },
  "4052": {
    "id": 4052,
    "name": "Elder Willow Card",
    "englishName": "Elder Willow Card",
    "monster": "elder_willow",
    "compound": "headgear",
    "tier": 2,
    "image": "cards/4052.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "int",
            "value": 2
          }
        ],
        "text": "+2 INT"
      }
    ]
  },
  "4054": {
    "id": 4054,
    "name": "Angelring Card",
    "englishName": "Angelring Card",
    "monster": "angeling",
    "compound": "armor",
    "tier": 2,
    "image": "cards/4054.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 60
          }
        ],
        "text": "+60 HP máximo"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 2
          }
        ],
        "text": "+2 de armadura"
      }
    ]
  },
  "4055": {
    "id": 4055,
    "name": "Marina Card",
    "englishName": "Marina Card",
    "monster": "marina",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4055.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "stunChance",
            "value": 0.05
          }
        ],
        "text": "+5% de aturdir al golpear"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.02
          }
        ],
        "text": "+2% de daño"
      }
    ]
  },
  "4060": {
    "id": 4060,
    "name": "Goblin Card",
    "englishName": "Goblin Card",
    "monster": "goblin",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4060.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.08
          }
        ],
        "text": "+8% de daño"
      }
    ]
  },
  "4061": {
    "id": 4061,
    "name": "Cornutus Card",
    "englishName": "Cornutus Card",
    "monster": "cornutus",
    "compound": "armor",
    "tier": 2,
    "image": "cards/4061.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 de armadura"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.03
          }
        ],
        "text": "-3% de daño recibido"
      }
    ]
  },
  "4066": {
    "id": 4066,
    "name": "Orc Warrior Card",
    "englishName": "Orc Warrior Card",
    "monster": "orc_warrior",
    "compound": "shield",
    "tier": 2,
    "image": "cards/4066.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.08
          }
        ],
        "text": "-8% de daño recibido"
      }
    ]
  },
  "4069": {
    "id": 4069,
    "name": "Drainliar Card",
    "englishName": "Drainliar Card",
    "monster": "drainliar",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4069.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño"
      }
    ]
  },
  "4073": {
    "id": 4073,
    "name": "Pirate Skel Card",
    "englishName": "Pirate Skel Card",
    "monster": "pirate_skel",
    "compound": "accessory",
    "tier": 1,
    "image": "cards/4073.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "zenyMult",
            "value": 0.15
          }
        ],
        "text": "+15% de zeny"
      }
    ]
  },
  "4074": {
    "id": 4074,
    "name": "Bigfoot Card",
    "englishName": "Bigfoot Card",
    "monster": "bigfoot",
    "compound": "shield",
    "tier": 2,
    "image": "cards/4074.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.03
          }
        ],
        "text": "-3% de daño recibido"
      }
    ]
  },
  "4075": {
    "id": 4075,
    "name": "Argos Card",
    "englishName": "Argos Card",
    "monster": "argos",
    "compound": "shield",
    "tier": 3,
    "image": "cards/4075.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 de armadura"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.02
          }
        ],
        "text": "-2% de daño recibido"
      }
    ]
  },
  "4077": {
    "id": 4077,
    "name": "Phen Card",
    "englishName": "Phen Card",
    "monster": "phen",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4077.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 de Celeridad"
      }
    ]
  },
  "4080": {
    "id": 4080,
    "name": "Flora Card",
    "englishName": "Flora Card",
    "monster": "flora",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4080.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño"
      }
    ]
  },
  "4084": {
    "id": 4084,
    "name": "Marine Sphere Card",
    "englishName": "Marine Sphere Card",
    "monster": "marine_sphere",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4084.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.05
          }
        ],
        "text": "+5% de área"
      }
    ]
  },
  "4085": {
    "id": 4085,
    "name": "Orc Skeleton Card",
    "englishName": "Orc Skeleton Card",
    "monster": "orc_skeleton",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4085.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.12
          }
        ],
        "text": "+12% de daño a jefes y no-muertos"
      }
    ]
  },
  "4086": {
    "id": 4086,
    "name": "Soldier Skeleton Card",
    "englishName": "Soldier Skeleton Card",
    "monster": "skel_soldier",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4086.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.05
          }
        ],
        "text": "+5% de crítico"
      }
    ]
  },
  "4089": {
    "id": 4089,
    "name": "Swordfish Card",
    "englishName": "Swordfish Card",
    "monster": "sword_fish",
    "compound": "armor",
    "tier": 1,
    "image": "cards/4089.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 de armadura"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.03
          }
        ],
        "text": "-3% de daño recibido"
      }
    ]
  },
  "4090": {
    "id": 4090,
    "name": "Munak Card",
    "englishName": "Munak Card",
    "monster": "munak",
    "compound": "shield",
    "tier": 2,
    "image": "cards/4090.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "armor",
            "value": 2
          }
        ],
        "text": "+2 de armadura"
      }
    ]
  },
  "4091": {
    "id": 4091,
    "name": "Kobold Card",
    "englishName": "Kobold Card",
    "monster": "kobold",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4091.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.05
          }
        ],
        "text": "+5% de crítico"
      }
    ]
  },
  "4093": {
    "id": 4093,
    "name": "Obeaune Card",
    "englishName": "Obeaune Card",
    "monster": "obeaune",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4093.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 25
          }
        ],
        "text": "+25 HP máximo"
      }
    ]
  },
  "4094": {
    "id": 4094,
    "name": "Archer Skeleton Card",
    "englishName": "Archer Skeleton Card",
    "monster": "skel_archer",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4094.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% de crítico"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño crítico"
      }
    ]
  },
  "4095": {
    "id": 4095,
    "name": "Marse Card",
    "englishName": "Marse Card",
    "monster": "marse",
    "compound": "garment",
    "tier": 2,
    "image": "cards/4095.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.05
          }
        ],
        "text": "+5% de Flee"
      }
    ]
  },
  "4098": {
    "id": 4098,
    "name": "Dokkaebi Card",
    "englishName": "Dokkaebi Card",
    "monster": "dokebi",
    "compound": "armor",
    "tier": 2,
    "image": "cards/4098.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.04
          }
        ],
        "text": "+4% de Flee"
      },
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.02
          }
        ],
        "text": "+2% de velocidad de movimiento"
      }
    ]
  },
  "4100": {
    "id": 4100,
    "name": "Sohee Card",
    "englishName": "Sohee Card",
    "monster": "sohee",
    "compound": "shoes",
    "tier": 2,
    "image": "cards/4100.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 de Celeridad"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 15
          }
        ],
        "text": "+15 HP máximo"
      }
    ]
  },
  "4102": {
    "id": 4102,
    "name": "Whisper Card",
    "englishName": "Whisper Card",
    "monster": "whisper",
    "compound": "garment",
    "tier": 1,
    "image": "cards/4102.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.08
          }
        ],
        "text": "+8% de Flee"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": -0.04
          }
        ],
        "text": "+4% de daño recibido"
      }
    ]
  },
  "4103": {
    "id": 4103,
    "name": "Horong Card",
    "englishName": "Horong Card",
    "monster": "horong",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4103.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.04
          }
        ],
        "text": "+4% de área"
      }
    ]
  },
  "4111": {
    "id": 4111,
    "name": "Strouf Card",
    "englishName": "Strouf Card",
    "monster": "strouf",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4111.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "bossEliteMult",
            "value": 0.08
          }
        ],
        "text": "+8% de daño a jefes y élites"
      }
    ]
  },
  "4114": {
    "id": 4114,
    "name": "Argiope Card",
    "englishName": "Argiope Card",
    "monster": "argiope",
    "compound": "armor",
    "tier": 3,
    "image": "cards/4114.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 de armadura"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 25
          }
        ],
        "text": "+25 HP máximo"
      }
    ]
  },
  "4118": {
    "id": 4118,
    "name": "Earth Petite Card",
    "englishName": "Earth Petite Card",
    "monster": "petite",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4118.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño"
      }
    ]
  },
  "4120": {
    "id": 4120,
    "name": "Sky Petite Card",
    "englishName": "Sky Petite Card",
    "monster": "petite_sky",
    "compound": "shield",
    "tier": 3,
    "image": "cards/4120.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.04
          }
        ],
        "text": "-4% de daño recibido"
      }
    ]
  },
  "4123": {
    "id": 4123,
    "name": "Eddga Card",
    "englishName": "Eddga Card",
    "monster": "eddga",
    "compound": "shoes",
    "tier": 2,
    "image": "cards/4123.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.12
          }
        ],
        "text": "+12% de velocidad de movimiento"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 2
          }
        ],
        "text": "+2 de armadura"
      }
    ]
  },
  "4125": {
    "id": 4125,
    "name": "Deviace Card",
    "englishName": "Deviace Card",
    "monster": "deviace",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4125.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.06
          }
        ],
        "text": "+6% de daño"
      }
    ]
  },
  "4128": {
    "id": 4128,
    "name": "Golden Thiefbug Card",
    "englishName": "Golden Thiefbug Card",
    "monster": "golden_thief_bug",
    "compound": "shield",
    "tier": 1,
    "image": "cards/4128.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.15
          }
        ],
        "text": "-15% de daño recibido"
      }
    ]
  },
  "4131": {
    "id": 4131,
    "name": "Moonlight Flower Card",
    "englishName": "Moonlight Flower Card",
    "monster": "moonlight",
    "compound": "shoes",
    "tier": 2,
    "image": "cards/4131.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.08
          }
        ],
        "text": "+8% de velocidad de movimiento"
      },
      {
        "effects": [
          {
            "stat": "regenMoving",
            "value": 0.6
          }
        ],
        "text": "+0,6 HP/s al moverte"
      }
    ]
  },
  "4137": {
    "id": 4137,
    "name": "Drake Card",
    "englishName": "Drake Card",
    "monster": "drake",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4137.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "bossEliteMult",
            "value": 0.15
          }
        ],
        "text": "+15% de daño a jefes y élites"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño"
      }
    ]
  },
  "4143": {
    "id": 4143,
    "name": "Orc Hero Card",
    "englishName": "Orc Hero Card",
    "monster": "orc_hero",
    "compound": "headgear",
    "tier": 3,
    "image": "cards/4143.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "armor",
            "value": 3
          }
        ],
        "text": "+3 de armadura"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 40
          }
        ],
        "text": "+40 HP máximo"
      }
    ]
  },
  "4144": {
    "id": 4144,
    "name": "Osiris Card",
    "englishName": "Osiris Card",
    "monster": "osiris",
    "compound": "accessory",
    "tier": 3,
    "image": "cards/4144.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "revives",
            "value": 1
          }
        ],
        "text": "Revives una vez por partida con toda la vida"
      }
    ]
  },
  "4147": {
    "id": 4147,
    "name": "Baphomet Card",
    "englishName": "Baphomet Card",
    "monster": "baphomet",
    "compound": "weapon",
    "tier": 1,
    "image": "cards/4147.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.2
          }
        ],
        "text": "+20% de área"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% de daño"
      }
    ]
  },
  "4155": {
    "id": 4155,
    "name": "Goblin Leader Card",
    "englishName": "Goblin Leader Card",
    "monster": "goblin_leader",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4155.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.08
          }
        ],
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% de crítico"
      }
    ]
  },
  "4156": {
    "id": 4156,
    "name": "Goblin Steamrider Card",
    "englishName": "Goblin Steamrider Card",
    "monster": "goblin_steam",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4156.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% de crítico"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.1
          }
        ],
        "text": "+10% de daño crítico"
      }
    ]
  },
  "4157": {
    "id": 4157,
    "name": "Goblin Archer Card",
    "englishName": "Goblin Archer Card",
    "monster": "goblin_archer",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4157.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% de crítico"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.1
          }
        ],
        "text": "+10% de daño crítico"
      }
    ]
  },
  "4159": {
    "id": 4159,
    "name": "Nine Tail Card",
    "englishName": "Nine Tail Card",
    "monster": "nine_tail",
    "compound": "garment",
    "tier": 2,
    "image": "cards/4159.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "agi",
            "value": 2
          }
        ],
        "text": "+2 AGI"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.025
          }
        ],
        "text": "+2,5% de Flee"
      }
    ]
  },
  "4172": {
    "id": 4172,
    "name": "The Paper Card",
    "englishName": "The Paper Card",
    "monster": "the_paper",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4172.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.2
          }
        ],
        "text": "+20% de daño crítico"
      }
    ]
  },
  "4174": {
    "id": 4174,
    "name": "Devilring Card",
    "englishName": "Devilring Card",
    "monster": "deviling",
    "compound": "garment",
    "tier": 2,
    "image": "cards/4174.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.12
          }
        ],
        "text": "-12% de daño recibido"
      }
    ]
  },
  "4178": {
    "id": 4178,
    "name": "Dragon Tail Card",
    "englishName": "Dragon Tail Card",
    "monster": "dragon_tail",
    "compound": "garment",
    "tier": 2,
    "image": "cards/4178.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.04
          }
        ],
        "text": "+4% de velocidad de movimiento"
      }
    ]
  },
  "4179": {
    "id": 4179,
    "name": "Dragonfly Card",
    "englishName": "Dragonfly Card",
    "monster": "dragon_fly",
    "compound": "garment",
    "tier": 1,
    "image": "cards/4179.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "agi",
            "value": 1
          }
        ],
        "text": "+1 AGI"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.02
          }
        ],
        "text": "+2% de Flee"
      }
    ]
  },
  "4183": {
    "id": 4183,
    "name": "Wandering Wolf Card",
    "englishName": "Wandering Wolf Card",
    "monster": "vagabond_wolf",
    "compound": "garment",
    "tier": 2,
    "image": "cards/4183.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "str",
            "value": 1
          }
        ],
        "text": "+1 STR"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.04
          }
        ],
        "text": "+4% de daño"
      }
    ]
  },
  "4195": {
    "id": 4195,
    "name": "Leaf Cat Card",
    "englishName": "Leaf Cat Card",
    "monster": "leaf_cat",
    "compound": "armor",
    "tier": 2,
    "image": "cards/4195.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.05
          }
        ],
        "text": "-5% de daño recibido"
      }
    ]
  },
  "4197": {
    "id": 4197,
    "name": "Mastering Card",
    "englishName": "Mastering Card",
    "monster": "mastering",
    "compound": "accessory",
    "tier": 1,
    "image": "cards/4197.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.06
          }
        ],
        "text": "+6% de Flee"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% de crítico"
      }
    ]
  },
  "4199": {
    "id": 4199,
    "name": "Merman Card",
    "englishName": "Merman Card",
    "monster": "merman",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4199.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "regen",
            "value": 0.6
          }
        ],
        "text": "+0,6 HP/s"
      }
    ]
  },
  "4210": {
    "id": 4210,
    "name": "Wanderer Card",
    "englishName": "Wanderer Card",
    "monster": "wanderer",
    "compound": "shoes",
    "tier": 2,
    "image": "cards/4210.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.06
          }
        ],
        "text": "+6% de Flee"
      },
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.04
          }
        ],
        "text": "+4% de velocidad de movimiento"
      }
    ]
  },
  "4211": {
    "id": 4211,
    "name": "Vocal Card",
    "englishName": "Vocal Card",
    "monster": "vocal",
    "compound": "headgear",
    "tier": 1,
    "image": "cards/4211.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.06
          }
        ],
        "text": "+6% de velocidad de movimiento"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.03
          }
        ],
        "text": "+3% de Flee"
      }
    ]
  },
  "4212": {
    "id": 4212,
    "name": "Bongun Card",
    "englishName": "Bongun Card",
    "monster": "bon_gun",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4212.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "vit",
            "value": 2
          }
        ],
        "text": "+2 VIT"
      }
    ]
  },
  "4217": {
    "id": 4217,
    "name": "Enchanted Peach Tree Card",
    "englishName": "Enchanted Peach Tree Card",
    "monster": "live_peach_tree",
    "compound": "headgear",
    "tier": 2,
    "image": "cards/4217.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "regen",
            "value": 1.2
          }
        ],
        "text": "+1,2 HP/s"
      }
    ]
  },
  "4221": {
    "id": 4221,
    "name": "Skeleton General Card",
    "englishName": "Skeleton General Card",
    "monster": "skeleton_general",
    "compound": "shoes",
    "tier": 2,
    "image": "cards/4221.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.06
          }
        ],
        "text": "+6% de velocidad de movimiento"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño a jefes y no-muertos"
      }
    ]
  },
  "4225": {
    "id": 4225,
    "name": "Stone Shooter Card",
    "englishName": "Stone Shooter Card",
    "monster": "stone_shooter",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4225.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño"
      }
    ]
  },
  "4227": {
    "id": 4227,
    "name": "Spring Rabbit Card",
    "englishName": "Spring Rabbit Card",
    "monster": "spring_rabbit",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4227.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "potionMult",
            "value": 0.5
          }
        ],
        "text": "+50% curación de la carne"
      }
    ]
  },
  "4239": {
    "id": 4239,
    "name": "Iron Fist Card",
    "englishName": "Iron Fist Card",
    "monster": "iron_fist",
    "compound": "weapon",
    "tier": 2,
    "image": "cards/4239.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "expMult",
            "value": 0.08
          }
        ],
        "text": "+8% de EXP"
      }
    ]
  },
  "4259": {
    "id": 4259,
    "name": "Wooden Golem Card",
    "englishName": "Wooden Golem Card",
    "monster": "wooden_golem",
    "compound": "armor",
    "tier": 2,
    "image": "cards/4259.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "armor",
            "value": 2
          }
        ],
        "text": "+2 de armadura"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 1
          }
        ],
        "text": "+1 HP/s"
      }
    ]
  },
  "4266": {
    "id": 4266,
    "name": "Eclipse Card",
    "englishName": "Eclipse Card",
    "monster": "eclipse",
    "compound": "garment",
    "tier": 1,
    "image": "cards/4266.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 50
          }
        ],
        "text": "+50 HP máximo"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 de armadura"
      }
    ]
  },
  "4283": {
    "id": 4283,
    "name": "Greatest General Card",
    "englishName": "Greatest General Card",
    "monster": "greatest_general",
    "compound": "accessory",
    "tier": 2,
    "image": "cards/4283.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 30
          }
        ],
        "text": "+30 HP máximo"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 de armadura"
      }
    ]
  },
  "4287": {
    "id": 4287,
    "name": "Kapha Card",
    "englishName": "Kapha Card",
    "monster": "kapha",
    "compound": "garment",
    "tier": 2,
    "image": "cards/4287.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.04
          }
        ],
        "text": "-4% de daño recibido"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 30
          }
        ],
        "text": "+30 HP máximo"
      }
    ]
  },
  "4290": {
    "id": 4290,
    "name": "Cat O' Nine Tails Card",
    "englishName": "Cat O' Nine Tails Card",
    "monster": "cat_o_nine_tail",
    "compound": "shoes",
    "tier": 2,
    "image": "cards/4290.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 50
          }
        ],
        "text": "+50 HP máximo"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 0.5
          }
        ],
        "text": "+0,5 HP/s"
      }
    ]
  },
  "4291": {
    "id": 4291,
    "name": "Kobold Leader Card",
    "englishName": "Kobold Leader Card",
    "monster": "kobold_leader",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4291.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.08
          }
        ],
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% de crítico"
      }
    ]
  },
  "4292": {
    "id": 4292,
    "name": "Kobold Archer Card",
    "englishName": "Kobold Archer Card",
    "monster": "kobold_archer",
    "compound": "weapon",
    "tier": 3,
    "image": "cards/4292.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% de crítico"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.1
          }
        ],
        "text": "+10% de daño crítico"
      }
    ]
  },
  "4296": {
    "id": 4296,
    "name": "Cramp Card",
    "englishName": "Cramp Card",
    "monster": "cramp",
    "compound": "headgear",
    "tier": 1,
    "image": "cards/4296.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "zenyMult",
            "value": 0.12
          }
        ],
        "text": "+12% de zeny"
      }
    ]
  },
  "4306": {
    "id": 4306,
    "name": "Toad Card",
    "englishName": "Toad Card",
    "monster": "toad",
    "compound": "garment",
    "tier": 1,
    "image": "cards/4306.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.05
          }
        ],
        "text": "+5% de Flee"
      }
    ]
  },
  "4314": {
    "id": 4314,
    "name": "Penomena Card",
    "englishName": "Penomena Card",
    "monster": "penomena",
    "compound": "shield",
    "tier": 1,
    "image": "cards/4314.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.06
          }
        ],
        "text": "-6% de daño recibido"
      }
    ]
  },
  "4328": {
    "id": 4328,
    "name": "Yao Jun Card",
    "englishName": "Yao Jun Card",
    "monster": "hyegun",
    "compound": "garment",
    "tier": 2,
    "image": "cards/4328.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.06
          }
        ],
        "text": "-6% de daño recibido"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.03
          }
        ],
        "text": "+3% de Flee"
      }
    ]
  },
  "4330": {
    "id": 4330,
    "name": "Dark Snake Lord Card",
    "englishName": "Dark Snake Lord Card",
    "monster": "dark_snake_lord",
    "compound": "headgear",
    "tier": 1,
    "image": "cards/4330.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "int",
            "value": 3
          }
        ],
        "text": "+3 INT"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.06
          }
        ],
        "text": "+6 de Celeridad"
      }
    ]
  },
  "4372": {
    "id": 4372,
    "name": "White Lady Card",
    "englishName": "White Lady Card",
    "monster": "bacsojin",
    "compound": "headgear",
    "tier": 2,
    "image": "cards/4372.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHpPct",
            "value": 0.08
          }
        ],
        "text": "+8% de HP máximo"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 1
          }
        ],
        "text": "+1 HP/s"
      }
    ]
  },
  "4524": {
    "id": 4524,
    "name": "King Dramoh Card",
    "englishName": "King Dramoh Card",
    "monster": "king_dramoh",
    "compound": "headgear",
    "tier": 2,
    "image": "cards/4524.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "str",
            "value": 2
          }
        ],
        "text": "+2 STR"
      }
    ]
  },
  "4525": {
    "id": 4525,
    "name": "Kraken Card",
    "englishName": "Kraken Card",
    "monster": "kraken",
    "compound": "garment",
    "tier": 2,
    "image": "cards/4525.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.08
          }
        ],
        "text": "+8% de Flee"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% de crítico"
      }
    ]
  },
  "94147": {
    "id": 94147,
    "name": "Baphomet Card [Prize]",
    "monster": "baphomet",
    "compound": "weapon",
    "tier": 1,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.2
          }
        ],
        "text": "+20% de área"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% de daño"
      }
    ]
  },
  "94148": {
    "id": 94148,
    "name": "Baphomet Card [Prize · Expired]",
    "monster": "baphomet",
    "compound": "weapon",
    "tier": 1,
    "bonuses": []
  },
  "95061": {
    "id": 95061,
    "name": "Goblin Card I",
    "monster": "goblin_1",
    "compound": "weapon",
    "tier": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.04
          }
        ],
        "text": "+4% de crítico"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.08
          }
        ],
        "text": "+8% de daño crítico"
      }
    ]
  },
  "95062": {
    "id": 95062,
    "name": "Goblin Card II",
    "monster": "goblin_2",
    "compound": "armor",
    "tier": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 30
          }
        ],
        "text": "+30 HP máximo"
      }
    ]
  },
  "95063": {
    "id": 95063,
    "name": "Goblin Card III",
    "monster": "goblin_3",
    "compound": "shoes",
    "tier": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.05
          }
        ],
        "text": "+5% de velocidad de movimiento"
      }
    ]
  },
  "95064": {
    "id": 95064,
    "name": "Goblin Card IV",
    "monster": "goblin_4",
    "compound": "shield",
    "tier": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.03
          }
        ],
        "text": "-3% de daño recibido"
      }
    ]
  },
  "95065": {
    "id": 95065,
    "name": "Goblin Card V",
    "monster": "goblin_5",
    "compound": "garment",
    "tier": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.03
          }
        ],
        "text": "+3% de Flee"
      }
    ]
  },
  "95092": {
    "id": 95092,
    "name": "Kobold Card II",
    "monster": "kobold_2",
    "compound": "headgear",
    "tier": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 de Celeridad"
      }
    ]
  },
  "95093": {
    "id": 95093,
    "name": "Kobold Card III",
    "monster": "kobold_3",
    "compound": "accessory",
    "tier": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% de daño"
      }
    ]
  },
  "300297": {
    "id": 300297,
    "name": "Goblin King Card",
    "englishName": "Goblin King Card",
    "monster": "goblin_king",
    "compound": "shoes",
    "tier": 3,
    "image": "cards/300297.png",
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% de daño"
      }
    ]
  }
};
