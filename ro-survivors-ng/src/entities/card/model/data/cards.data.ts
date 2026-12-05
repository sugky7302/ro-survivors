/**
 * 完整卡片目錄與篩選部位靜態資料（共 119 張卡片）。
 * 來源：ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js 及 assets/manifest.json
 * 識別名稱：Zt (bG), x0, manifest.cards
 */

import type { CardDefinition, CardFilterOption } from '../types';

/** 卡片庫 8 個篩選部位頁籤（對應 bundle x0） */
export const CARD_FILTER_SLOTS: readonly CardFilterOption[] = [
  { id: 'all', label: '全部' },
  { id: 'weapon', label: '武器' },
  { id: 'headgear', label: '頭飾' },
  { id: 'armor', label: '護甲' },
  { id: 'shield', label: '盾牌' },
  { id: 'garment', label: '披肩' },
  { id: 'shoes', label: '鞋子' },
  { id: 'accessory', label: '飾品' },
];

/** 全部卡片靜態定義表（對應 bundle Zt / bG，共 119 張） */
export const CARD_CATALOG: Readonly<Record<number, CardDefinition>> = {
  "4001": {
    "id": 4001,
    "name": "Poring卡片",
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
        "text": "+3% 迴避"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% 爆擊"
      }
    ]
  },
  "4002": {
    "id": 4002,
    "name": "Fabre卡片",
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
        "text": "+30 最大 HP"
      }
    ]
  },
  "4003": {
    "id": 4003,
    "name": "Pupa卡片",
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
        "text": "+40 最大 HP"
      }
    ]
  },
  "4004": {
    "id": 4004,
    "name": "Drops卡片",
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
        "text": "+6% 投射物速度"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.03
          }
        ],
        "text": "+3% 傷害"
      }
    ]
  },
  "4006": {
    "id": 4006,
    "name": "Lunatic卡片",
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
        "text": "+3% 爆擊"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.02
          }
        ],
        "text": "+2% 迴避"
      }
    ]
  },
  "4007": {
    "id": 4007,
    "name": "Peco Peco Egg卡片",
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
        "text": "-3% 受到傷害"
      }
    ]
  },
  "4008": {
    "id": 4008,
    "name": "Picky卡片",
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
        "text": "+3% 傷害"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 10
          }
        ],
        "text": "+10 最大 HP"
      }
    ]
  },
  "4009": {
    "id": 4009,
    "name": "Chonchon卡片",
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
        "text": "+5% 移動速度"
      }
    ]
  },
  "4010": {
    "id": 4010,
    "name": "Willow卡片",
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
        "text": "+5 冷卻縮減"
      }
    ]
  },
  "4012": {
    "id": 4012,
    "name": "Thief Bug Egg卡片",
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
        "text": "+25 最大 HP"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 護甲"
      }
    ]
  },
  "4014": {
    "id": 4014,
    "name": "Roda Frog卡片",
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
        "text": "+40 最大 HP"
      }
    ]
  },
  "4015": {
    "id": 4015,
    "name": "Condor卡片",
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
        "text": "+5% 迴避"
      }
    ]
  },
  "4016": {
    "id": 4016,
    "name": "Thief Bug卡片",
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
        "text": "+3% 迴避"
      }
    ]
  },
  "4017": {
    "id": 4017,
    "name": "Savage Babe卡片",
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
        "text": "命中時 +5% 暈眩"
      }
    ]
  },
  "4019": {
    "id": 4019,
    "name": "Hornet卡片",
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
        "text": "+3% 傷害"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.01
          }
        ],
        "text": "+1% 爆擊"
      }
    ]
  },
  "4020": {
    "id": 4020,
    "name": "Familiar卡片",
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
        "text": "命中時 +3% 暈眩"
      }
    ]
  },
  "4021": {
    "id": 4021,
    "name": "Rocker卡片",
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
        "text": "+4% 傷害"
      }
    ]
  },
  "4022": {
    "id": 4022,
    "name": "Spore卡片",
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
        "text": "+2 護甲"
      }
    ]
  },
  "4023": {
    "id": 4023,
    "name": "Baby Desert Wolf卡片",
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
        "text": "+3 冷卻縮減"
      }
    ]
  },
  "4024": {
    "id": 4024,
    "name": "Plankton卡片",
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
        "text": "命中時 +4% 暈眩"
      }
    ]
  },
  "4025": {
    "id": 4025,
    "name": "Skeleton卡片",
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
        "text": "+4% 傷害"
      },
      {
        "effects": [
          {
            "stat": "stunChance",
            "value": 0.02
          }
        ],
        "text": "命中時 +2% 暈眩"
      }
    ]
  },
  "4026": {
    "id": 4026,
    "name": "Thief Bug Female卡片",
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
        "text": "+2% 爆擊"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.02
          }
        ],
        "text": "+2% 傷害"
      }
    ]
  },
  "4027": {
    "id": 4027,
    "name": "Kukre卡片",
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
    "name": "Tarou卡片",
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
    "name": "Wolf卡片",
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
        "text": "+3% 傷害"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% 爆擊"
      }
    ]
  },
  "4030": {
    "id": 4030,
    "name": "Mandragora卡片",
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
        "text": "+5% 傷害"
      }
    ]
  },
  "4033": {
    "id": 4033,
    "name": "Poporing卡片",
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
        "text": "+0.5 HP/秒"
      }
    ]
  },
  "4034": {
    "id": 4034,
    "name": "Wormtail卡片",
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
    "name": "Hydra卡片",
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
        "text": "+5% 傷害"
      }
    ]
  },
  "4037": {
    "id": 4037,
    "name": "Boa卡片",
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
        "text": "+3% 爆擊"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.02
          }
        ],
        "text": "+2% 傷害"
      }
    ]
  },
  "4038": {
    "id": 4038,
    "name": "Zombie卡片",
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
        "text": "+1 HP/秒"
      }
    ]
  },
  "4040": {
    "id": 4040,
    "name": "Creamy卡片",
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
        "text": "+4% 移動速度"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.02
          }
        ],
        "text": "+2% 迴避"
      }
    ]
  },
  "4041": {
    "id": 4041,
    "name": "Coco卡片",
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
        "text": "+1 護甲"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 20
          }
        ],
        "text": "+20 最大 HP"
      }
    ]
  },
  "4044": {
    "id": 4044,
    "name": "Smokie卡片",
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
        "text": "+12% 拾取範圍"
      },
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.03
          }
        ],
        "text": "+3% 移動速度"
      }
    ]
  },
  "4047": {
    "id": 4047,
    "name": "Ghostring卡片",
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
        "text": "+12% 迴避"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": -0.5
          }
        ],
        "text": "-0.5 HP/秒"
      }
    ]
  },
  "4048": {
    "id": 4048,
    "name": "Poison Spore卡片",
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
    "name": "Vadon卡片",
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
        "text": "+5% 傷害"
      }
    ]
  },
  "4052": {
    "id": 4052,
    "name": "Elder Willow卡片",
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
    "name": "Angeling卡片",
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
        "text": "+60 最大 HP"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 2
          }
        ],
        "text": "+2 護甲"
      }
    ]
  },
  "4055": {
    "id": 4055,
    "name": "Marina卡片",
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
        "text": "命中時 +5% 暈眩"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.02
          }
        ],
        "text": "+2% 傷害"
      }
    ]
  },
  "4060": {
    "id": 4060,
    "name": "Goblin卡片",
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
        "text": "+8% 傷害"
      }
    ]
  },
  "4061": {
    "id": 4061,
    "name": "Cornutus卡片",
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
        "text": "+1 護甲"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.03
          }
        ],
        "text": "-3% 受到傷害"
      }
    ]
  },
  "4066": {
    "id": 4066,
    "name": "Orc Warrior卡片",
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
        "text": "-8% 受到傷害"
      }
    ]
  },
  "4069": {
    "id": 4069,
    "name": "Drainliar卡片",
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
        "text": "+5% 傷害"
      }
    ]
  },
  "4073": {
    "id": 4073,
    "name": "Pirate Skeleton卡片",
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
        "text": "+15% 金幣"
      }
    ]
  },
  "4074": {
    "id": 4074,
    "name": "Bigfoot卡片",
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
        "text": "-3% 受到傷害"
      }
    ]
  },
  "4075": {
    "id": 4075,
    "name": "Argos卡片",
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
        "text": "+1 護甲"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.02
          }
        ],
        "text": "-2% 受到傷害"
      }
    ]
  },
  "4077": {
    "id": 4077,
    "name": "Phen卡片",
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
        "text": "+4 冷卻縮減"
      }
    ]
  },
  "4080": {
    "id": 4080,
    "name": "Flora卡片",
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
        "text": "+5% 傷害"
      }
    ]
  },
  "4084": {
    "id": 4084,
    "name": "Marine Sphere卡片",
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
        "text": "+5% 範圍"
      }
    ]
  },
  "4085": {
    "id": 4085,
    "name": "Orc Skeleton卡片",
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
        "text": "+12% 對頭目與不死族傷害"
      }
    ]
  },
  "4086": {
    "id": 4086,
    "name": "Soldier Skeleton卡片",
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
        "text": "+5% 爆擊"
      }
    ]
  },
  "4089": {
    "id": 4089,
    "name": "Sword Fish卡片",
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
        "text": "+1 護甲"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.03
          }
        ],
        "text": "-3% 受到傷害"
      }
    ]
  },
  "4090": {
    "id": 4090,
    "name": "Munak卡片",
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
        "text": "+2 護甲"
      }
    ]
  },
  "4091": {
    "id": 4091,
    "name": "Kobold卡片",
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
        "text": "+5% 爆擊"
      }
    ]
  },
  "4093": {
    "id": 4093,
    "name": "Obeaune卡片",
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
        "text": "+25 最大 HP"
      }
    ]
  },
  "4094": {
    "id": 4094,
    "name": "Archer Skeleton卡片",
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
        "text": "+2% 爆擊"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.05
          }
        ],
        "text": "+5% 爆擊傷害"
      }
    ]
  },
  "4095": {
    "id": 4095,
    "name": "Marse卡片",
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
        "text": "+5% 迴避"
      }
    ]
  },
  "4098": {
    "id": 4098,
    "name": "Dokebi卡片",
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
        "text": "+4% 迴避"
      },
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.02
          }
        ],
        "text": "+2% 移動速度"
      }
    ]
  },
  "4100": {
    "id": 4100,
    "name": "Sohee卡片",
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
        "text": "+4 冷卻縮減"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 15
          }
        ],
        "text": "+15 最大 HP"
      }
    ]
  },
  "4102": {
    "id": 4102,
    "name": "Whisper卡片",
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
        "text": "+8% 迴避"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": -0.04
          }
        ],
        "text": "+4% 受到傷害"
      }
    ]
  },
  "4103": {
    "id": 4103,
    "name": "Horong卡片",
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
        "text": "+4% 範圍"
      }
    ]
  },
  "4111": {
    "id": 4111,
    "name": "Strouf卡片",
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
        "text": "對頭目與菁英傷害 +8%"
      }
    ]
  },
  "4114": {
    "id": 4114,
    "name": "Argiope卡片",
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
        "text": "+1 護甲"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 25
          }
        ],
        "text": "+25 最大 HP"
      }
    ]
  },
  "4118": {
    "id": 4118,
    "name": "Petite卡片",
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
        "text": "+5% 傷害"
      }
    ]
  },
  "4120": {
    "id": 4120,
    "name": "Petite卡片",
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
        "text": "-4% 受到傷害"
      }
    ]
  },
  "4123": {
    "id": 4123,
    "name": "Eddga卡片",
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
        "text": "+12% 移動速度"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 2
          }
        ],
        "text": "+2 護甲"
      }
    ]
  },
  "4125": {
    "id": 4125,
    "name": "Deviace卡片",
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
        "text": "+6% 傷害"
      }
    ]
  },
  "4128": {
    "id": 4128,
    "name": "Golden Thief Bug卡片",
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
        "text": "-15% 受到傷害"
      }
    ]
  },
  "4131": {
    "id": 4131,
    "name": "Moonlight Flower卡片",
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
        "text": "+8% 移動速度"
      },
      {
        "effects": [
          {
            "stat": "regenMoving",
            "value": 0.6
          }
        ],
        "text": "移動時 +0.6 HP/秒"
      }
    ]
  },
  "4137": {
    "id": 4137,
    "name": "Drake卡片",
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
        "text": "對頭目與菁英傷害 +15%"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.05
          }
        ],
        "text": "+5% 傷害"
      }
    ]
  },
  "4143": {
    "id": 4143,
    "name": "Orc Hero卡片",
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
        "text": "+3 護甲"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 40
          }
        ],
        "text": "+40 最大 HP"
      }
    ]
  },
  "4144": {
    "id": 4144,
    "name": "Osiris卡片",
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
        "text": "每局可滿血復活一次"
      }
    ]
  },
  "4147": {
    "id": 4147,
    "name": "Baphomet卡片",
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
        "text": "+20% 範圍"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      }
    ]
  },
  "4155": {
    "id": 4155,
    "name": "Goblin Leader卡片",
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
        "text": "+8% 傷害"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% 爆擊"
      }
    ]
  },
  "4156": {
    "id": 4156,
    "name": "Goblin Steamrider卡片",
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
        "text": "+2% 爆擊"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.1
          }
        ],
        "text": "+10% 爆擊傷害"
      }
    ]
  },
  "4157": {
    "id": 4157,
    "name": "Goblin Archer卡片",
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
        "text": "+2% 爆擊"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.1
          }
        ],
        "text": "+10% 爆擊傷害"
      }
    ]
  },
  "4159": {
    "id": 4159,
    "name": "Nine Tail卡片",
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
        "text": "+2.5% 迴避"
      }
    ]
  },
  "4172": {
    "id": 4172,
    "name": "The Paper卡片",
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
        "text": "+20% 爆擊傷害"
      }
    ]
  },
  "4174": {
    "id": 4174,
    "name": "Deviling卡片",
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
        "text": "-12% 受到傷害"
      }
    ]
  },
  "4178": {
    "id": 4178,
    "name": "Dragon Tail卡片",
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
        "text": "+4% 移動速度"
      }
    ]
  },
  "4179": {
    "id": 4179,
    "name": "Dragon Fly卡片",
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
        "text": "+2% 迴避"
      }
    ]
  },
  "4183": {
    "id": 4183,
    "name": "Vagabond Wolf卡片",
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
        "text": "+4% 傷害"
      }
    ]
  },
  "4195": {
    "id": 4195,
    "name": "Leaf Cat卡片",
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
        "text": "-5% 受到傷害"
      }
    ]
  },
  "4197": {
    "id": 4197,
    "name": "Mastering卡片",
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
        "text": "+6% 迴避"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% 爆擊"
      }
    ]
  },
  "4199": {
    "id": 4199,
    "name": "Merman卡片",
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
        "text": "+0.6 HP/秒"
      }
    ]
  },
  "4210": {
    "id": 4210,
    "name": "Wanderer卡片",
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
        "text": "+6% 迴避"
      },
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.04
          }
        ],
        "text": "+4% 移動速度"
      }
    ]
  },
  "4211": {
    "id": 4211,
    "name": "Vocal卡片",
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
        "text": "+6% 移動速度"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.03
          }
        ],
        "text": "+3% 迴避"
      }
    ]
  },
  "4212": {
    "id": 4212,
    "name": "Bongun卡片",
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
    "name": "Live Peach Tree卡片",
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
        "text": "+1.2 HP/秒"
      }
    ]
  },
  "4221": {
    "id": 4221,
    "name": "Skeleton General卡片",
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
        "text": "+6% 移動速度"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.05
          }
        ],
        "text": "+5% 對頭目與不死族傷害"
      }
    ]
  },
  "4225": {
    "id": 4225,
    "name": "Stone Shooter卡片",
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
        "text": "+5% 傷害"
      }
    ]
  },
  "4227": {
    "id": 4227,
    "name": "Spring Rabbit卡片",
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
        "text": "+50% 肉的治療量"
      }
    ]
  },
  "4239": {
    "id": 4239,
    "name": "Iron Fist卡片",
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
        "text": "+8% 經驗值"
      }
    ]
  },
  "4259": {
    "id": 4259,
    "name": "Wooden Golem卡片",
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
        "text": "+2 護甲"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 1
          }
        ],
        "text": "+1 HP/秒"
      }
    ]
  },
  "4266": {
    "id": 4266,
    "name": "Eclipse卡片",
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
        "text": "+50 最大 HP"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 護甲"
      }
    ]
  },
  "4283": {
    "id": 4283,
    "name": "Greatest General卡片",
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
        "text": "+30 最大 HP"
      },
      {
        "effects": [
          {
            "stat": "armor",
            "value": 1
          }
        ],
        "text": "+1 護甲"
      }
    ]
  },
  "4287": {
    "id": 4287,
    "name": "Kapha卡片",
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
        "text": "-4% 受到傷害"
      },
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 30
          }
        ],
        "text": "+30 最大 HP"
      }
    ]
  },
  "4290": {
    "id": 4290,
    "name": "Cat O' Nine Tails卡片",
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
        "text": "+50 最大 HP"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 0.5
          }
        ],
        "text": "+0.5 HP/秒"
      }
    ]
  },
  "4291": {
    "id": 4291,
    "name": "Kobold Leader卡片",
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
        "text": "+8% 傷害"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% 爆擊"
      }
    ]
  },
  "4292": {
    "id": 4292,
    "name": "Kobold Archer卡片",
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
        "text": "+2% 爆擊"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.1
          }
        ],
        "text": "+10% 爆擊傷害"
      }
    ]
  },
  "4296": {
    "id": 4296,
    "name": "Cramp卡片",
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
        "text": "+12% 金幣"
      }
    ]
  },
  "4306": {
    "id": 4306,
    "name": "Toad卡片",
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
        "text": "+5% 迴避"
      }
    ]
  },
  "4314": {
    "id": 4314,
    "name": "Penomena卡片",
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
        "text": "-6% 受到傷害"
      }
    ]
  },
  "4328": {
    "id": 4328,
    "name": "Hyegun卡片",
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
        "text": "-6% 受到傷害"
      },
      {
        "effects": [
          {
            "stat": "flee",
            "value": 0.03
          }
        ],
        "text": "+3% 迴避"
      }
    ]
  },
  "4330": {
    "id": 4330,
    "name": "Evil Snake Lord卡片",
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
        "text": "+6 冷卻縮減"
      }
    ]
  },
  "4372": {
    "id": 4372,
    "name": "White Lady卡片",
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
        "text": "最大 HP +8%"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 1
          }
        ],
        "text": "+1 HP/秒"
      }
    ]
  },
  "4524": {
    "id": 4524,
    "name": "King Dramoh卡片",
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
    "name": "Kraken卡片",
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
        "text": "+8% 迴避"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.03
          }
        ],
        "text": "+3% 爆擊"
      }
    ]
  },
  "94147": {
    "id": 94147,
    "name": "Baphomet卡片",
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
        "text": "+20% 範圍"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      }
    ]
  },
  "94148": {
    "id": 94148,
    "name": "Baphomet卡片",
    "monster": "baphomet",
    "compound": "weapon",
    "tier": 1,
    "bonuses": []
  },
  "95061": {
    "id": 95061,
    "name": "Goblin卡片",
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
        "text": "+4% 爆擊"
      },
      {
        "effects": [
          {
            "stat": "critMult",
            "value": 0.08
          }
        ],
        "text": "+8% 爆擊傷害"
      }
    ]
  },
  "95062": {
    "id": 95062,
    "name": "Goblin卡片",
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
        "text": "+30 最大 HP"
      }
    ]
  },
  "95063": {
    "id": 95063,
    "name": "Goblin卡片",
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
        "text": "+5% 移動速度"
      }
    ]
  },
  "95064": {
    "id": 95064,
    "name": "Goblin卡片",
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
        "text": "-3% 受到傷害"
      }
    ]
  },
  "95065": {
    "id": 95065,
    "name": "Goblin卡片",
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
        "text": "+3% 迴避"
      }
    ]
  },
  "95092": {
    "id": 95092,
    "name": "Kobold卡片",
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
        "text": "+5 冷卻縮減"
      }
    ]
  },
  "95093": {
    "id": 95093,
    "name": "Kobold卡片",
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
        "text": "+5% 傷害"
      }
    ]
  },
  "300297": {
    "id": 300297,
    "name": "Goblin King卡片",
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
        "text": "+10% 傷害"
      }
    ]
  }
};
