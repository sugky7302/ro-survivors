/**
 * 完整關卡目錄、替代 MVP 認定表與特殊模式關卡定義（共 12 個選單關卡 + 3 個特殊關卡）。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js 及 build/soul_linker-JI7_ZzFw.js
 * 識別名稱：We, sn, pt (c5), mI, Ou, BA
 */

import type { SpecialStageDefinition, StageDefinition } from '../types';

/** 已看過關卡解鎖動畫之 localStorage 鍵值前綴（對應 bundle BA） */
export const STAGES_SEEN_KEY_PREFIX = 'ro-survivors.stages-seen.v1.';

/** 替代 MVP 擊殺認定對照表（對應 bundle mI） */
export const MVP_SUBSTITUTES: Readonly<Record<string, readonly string[]>> = {
  mastering: ['golden_thief_bug'],
  kraken: ['eddga', 'moonlight'],
};

/** 全部 12 個關卡選擇頁關卡（依主線順序排列，對應 bundle We + pt） */
export const STAGES: readonly StageDefinition[] = [
  {
    "id": "prontera",
    "name": "Campos de Prontera",
    "place": "Al sur de Prontera",
    "levels": "1–8",
    "tier": 1,
    "gsMin": 0,
    "monsters": [
      "poring",
      "lunatic",
      "fabre",
      "drops",
      "picky",
      "roda_frog",
      "condor",
      "savage_babe",
      "creamy",
      "hornet",
      "mandragora",
      "baby_desert_wolf",
      "rocker"
    ],
    "minis": [
      {
        "id": "eclipse",
        "t": 150
      },
      {
        "id": "toad",
        "t": 300
      },
      {
        "id": "dragon_fly",
        "t": 450
      },
      {
        "id": "vocal",
        "t": 600
      }
    ],
    "mvp": {
      "id": "mastering",
      "t": 720
    },
    "map": "prt_fild08",
    "runLength": 900,
    "jobCap": 12,
    "waves": [
      {
        "from": 0,
        "to": 90,
        "pool": [
          "poring",
          "lunatic",
          "fabre"
        ],
        "perSecond": 1.2,
        "maxAlive": 40
      },
      {
        "from": 90,
        "to": 180,
        "pool": [
          "poring",
          "lunatic",
          "drops",
          "picky",
          "roda_frog"
        ],
        "perSecond": 2,
        "maxAlive": 70
      },
      {
        "from": 180,
        "to": 300,
        "pool": [
          "drops",
          "picky",
          "roda_frog",
          "condor",
          "savage_babe"
        ],
        "perSecond": 2.8,
        "maxAlive": 100
      },
      {
        "from": 300,
        "to": 420,
        "pool": [
          "condor",
          "savage_babe",
          "creamy",
          "hornet",
          "mandragora"
        ],
        "perSecond": 3.5,
        "maxAlive": 140
      },
      {
        "from": 420,
        "to": 600,
        "pool": [
          "creamy",
          "hornet",
          "mandragora",
          "baby_desert_wolf",
          "rocker"
        ],
        "perSecond": 4.5,
        "maxAlive": 180
      },
      {
        "from": 600,
        "to": 720,
        "pool": [
          "hornet",
          "creamy",
          "baby_desert_wolf",
          "rocker"
        ],
        "perSecond": 5.5,
        "maxAlive": 220
      },
      {
        "from": 720,
        "to": 900,
        "pool": [
          "creamy",
          "baby_desert_wolf",
          "rocker",
          "hornet",
          "mandragora"
        ],
        "perSecond": 7,
        "maxAlive": 260
      }
    ]
  },
  {
    "id": "sewer",
    "name": "Alcantarillas de Prontera",
    "place": "Bajo las calles de Prontera",
    "levels": "9–12",
    "tier": 1,
    "gsMin": 20,
    "monsters": [
      "thief_bug",
      "familiar",
      "tarou",
      "thief_bug_egg",
      "plankton",
      "drainliar",
      "thief_bug_female",
      "cramp"
    ],
    "minis": [
      {
        "id": "tarou_bite",
        "t": 180
      },
      {
        "id": "tarou_plague",
        "t": 180
      },
      {
        "id": "tarou_burrow",
        "t": 180
      }
    ],
    "mvp": {
      "id": "golden_thief_bug",
      "t": 480
    },
    "map": "prt_sewer",
    "runLength": 660,
    "jobCap": 20,
    "waves": [
      {
        "from": 0,
        "to": 60,
        "pool": [
          "thief_bug",
          "familiar",
          "tarou"
        ],
        "perSecond": 1.2,
        "maxAlive": 45
      },
      {
        "from": 60,
        "to": 150,
        "pool": [
          "thief_bug",
          "familiar",
          "tarou",
          "thief_bug_egg"
        ],
        "perSecond": 1.9,
        "maxAlive": 70
      },
      {
        "from": 150,
        "to": 270,
        "pool": [
          "tarou",
          "plankton",
          "drainliar",
          "thief_bug"
        ],
        "perSecond": 2.6,
        "maxAlive": 95
      },
      {
        "from": 270,
        "to": 390,
        "pool": [
          "drainliar",
          "thief_bug_female",
          "plankton",
          "tarou"
        ],
        "perSecond": 3.3,
        "maxAlive": 120
      },
      {
        "from": 390,
        "to": 660,
        "pool": [
          "thief_bug_female",
          "cramp",
          "drainliar",
          "plankton"
        ],
        "perSecond": 4,
        "maxAlive": 145
      }
    ]
  },
  {
    "id": "sunken",
    "name": "Barco hundido",
    "place": "Costa de Alberta",
    "levels": "13–15",
    "tier": 1,
    "gsMin": 40,
    "story": "sunken_story",
    "monsters": [
      "kukre",
      "marina",
      "hydra",
      "whisper",
      "sword_fish",
      "pirate_skel"
    ],
    "minis": [
      {
        "id": "ghostring",
        "t": 180
      },
      {
        "id": "penomena",
        "t": 360
      }
    ],
    "mvp": {
      "id": "drake",
      "t": 600
    },
    "map": "sunken_deck",
    "runLength": 780,
    "jobCap": 25,
    "waves": [
      {
        "from": 0,
        "to": 60,
        "pool": [
          "kukre",
          "marina"
        ],
        "perSecond": 1.2,
        "maxAlive": 45
      },
      {
        "from": 60,
        "to": 150,
        "pool": [
          "kukre",
          "marina",
          "hydra",
          "whisper"
        ],
        "perSecond": 1.8,
        "maxAlive": 68
      },
      {
        "from": 150,
        "to": 240,
        "pool": [
          "marina",
          "hydra",
          "whisper",
          "sword_fish"
        ],
        "perSecond": 2.4,
        "maxAlive": 90
      },
      {
        "from": 240,
        "to": 330,
        "pool": [
          "whisper",
          "sword_fish",
          "pirate_skel"
        ],
        "perSecond": 3,
        "maxAlive": 113
      },
      {
        "from": 330,
        "to": 780,
        "pool": [
          "whisper",
          "sword_fish",
          "pirate_skel",
          "hydra"
        ],
        "perSecond": 3.6,
        "maxAlive": 135
      }
    ]
  },
  {
    "id": "byalan",
    "name": "Isla de Byalan",
    "place": "Mazmorra de Izlude",
    "levels": "16–20",
    "tier": 2,
    "gsMin": 110,
    "monsters": [
      "vadon",
      "cornutus",
      "marse",
      "obeaune",
      "marine_sphere",
      "phen",
      "merman"
    ],
    "minis": [
      {
        "id": "deviace",
        "t": 180
      },
      {
        "id": "strouf",
        "t": 360
      },
      {
        "id": "king_dramoh",
        "t": 540
      }
    ],
    "mvp": {
      "id": "kraken",
      "t": 720
    },
    "map": "byalan_field",
    "runLength": 900,
    "jobCap": 31,
    "gemExp": 0.4,
    "waves": [
      {
        "from": 0,
        "to": 60,
        "pool": [
          "vadon",
          "cornutus"
        ],
        "perSecond": 1.2,
        "maxAlive": 50
      },
      {
        "from": 60,
        "to": 150,
        "pool": [
          "vadon",
          "cornutus",
          "marse"
        ],
        "perSecond": 2,
        "maxAlive": 85
      },
      {
        "from": 150,
        "to": 270,
        "pool": [
          "cornutus",
          "marse",
          "obeaune",
          "marine_sphere"
        ],
        "perSecond": 2.8,
        "maxAlive": 120
      },
      {
        "from": 270,
        "to": 420,
        "pool": [
          "marse",
          "obeaune",
          "phen",
          "marine_sphere"
        ],
        "perSecond": 3.5,
        "maxAlive": 165
      },
      {
        "from": 420,
        "to": 600,
        "pool": [
          "obeaune",
          "phen",
          "merman",
          "marine_sphere"
        ],
        "perSecond": 4.5,
        "maxAlive": 210
      },
      {
        "from": 600,
        "to": 900,
        "pool": [
          "phen",
          "merman",
          "obeaune",
          "marse"
        ],
        "perSecond": 5.5,
        "maxAlive": 255
      }
    ]
  },
  {
    "id": "payon",
    "name": "Bosque de Payon",
    "place": "Alrededores de Payon",
    "levels": "21–25",
    "tier": 2,
    "gsMin": 135,
    "monsters": [
      "spore",
      "willow",
      "poporing",
      "snake",
      "worm_tail",
      "poison_spore",
      "smokie",
      "wolf",
      "elder_willow",
      "dragon_tail",
      "bigfoot",
      "greatest_general",
      "dokebi",
      "nine_tail"
    ],
    "minis": [
      {
        "id": "angeling",
        "t": 180
      },
      {
        "id": "deviling",
        "t": 360
      },
      {
        "id": "vagabond_wolf",
        "t": 600
      }
    ],
    "mvp": {
      "id": "eddga",
      "t": 840
    },
    "map": "pay_fild08",
    "runLength": 1020,
    "jobCap": 38,
    "gemExp": 0.4,
    "waves": [
      {
        "from": 0,
        "to": 85,
        "pool": [
          "spore",
          "willow",
          "poporing"
        ],
        "perSecond": 1.2,
        "maxAlive": 50
      },
      {
        "from": 85,
        "to": 170,
        "pool": [
          "spore",
          "willow",
          "poporing",
          "snake",
          "worm_tail"
        ],
        "perSecond": 2,
        "maxAlive": 88
      },
      {
        "from": 170,
        "to": 285,
        "pool": [
          "poporing",
          "snake",
          "worm_tail",
          "poison_spore",
          "smokie"
        ],
        "perSecond": 2.8,
        "maxAlive": 125
      },
      {
        "from": 285,
        "to": 395,
        "pool": [
          "worm_tail",
          "poison_spore",
          "smokie",
          "wolf",
          "elder_willow"
        ],
        "perSecond": 3.5,
        "maxAlive": 175
      },
      {
        "from": 395,
        "to": 565,
        "pool": [
          "smokie",
          "wolf",
          "elder_willow",
          "dragon_tail",
          "bigfoot"
        ],
        "perSecond": 4.5,
        "maxAlive": 225
      },
      {
        "from": 565,
        "to": 735,
        "pool": [
          "wolf",
          "dragon_tail",
          "bigfoot",
          "greatest_general",
          "dokebi"
        ],
        "perSecond": 5.5,
        "maxAlive": 275
      },
      {
        "from": 735,
        "to": 1020,
        "pool": [
          "dragon_tail",
          "bigfoot",
          "greatest_general",
          "dokebi",
          "nine_tail"
        ],
        "perSecond": 7,
        "maxAlive": 325
      }
    ]
  },
  {
    "id": "payon_cave",
    "name": "Cueva de Payon",
    "place": "Bajo las montañas de Payon",
    "levels": "26–30",
    "tier": 2,
    "gsMin": 165,
    "monsters": [
      "zombie",
      "skeleton",
      "poporing",
      "skel_archer",
      "skel_soldier",
      "munak",
      "bon_gun",
      "sohee",
      "horong",
      "nine_tail"
    ],
    "minis": [
      {
        "id": "skeleton_general",
        "t": 180
      },
      {
        "id": "cat_o_nine_tail",
        "t": 360
      },
      {
        "id": "hyegun",
        "t": 600
      }
    ],
    "mvp": {
      "id": "moonlight",
      "t": 840
    },
    "map": "payon_cave",
    "runLength": 1020,
    "jobCap": 49,
    "gemExp": 0.42,
    "waves": [
      {
        "from": 0,
        "to": 90,
        "pool": [
          "zombie",
          "skeleton",
          "poporing"
        ],
        "perSecond": 1.2,
        "maxAlive": 55
      },
      {
        "from": 90,
        "to": 180,
        "pool": [
          "zombie",
          "skeleton",
          "poporing",
          "skel_archer"
        ],
        "perSecond": 2,
        "maxAlive": 97
      },
      {
        "from": 180,
        "to": 330,
        "pool": [
          "skeleton",
          "skel_archer",
          "zombie",
          "skel_soldier"
        ],
        "perSecond": 2.8,
        "maxAlive": 138
      },
      {
        "from": 330,
        "to": 540,
        "pool": [
          "skel_soldier",
          "skel_archer",
          "munak",
          "bon_gun"
        ],
        "perSecond": 3.6,
        "maxAlive": 193
      },
      {
        "from": 540,
        "to": 720,
        "pool": [
          "munak",
          "bon_gun",
          "sohee",
          "horong"
        ],
        "perSecond": 4.6,
        "maxAlive": 248
      },
      {
        "from": 720,
        "to": 1020,
        "pool": [
          "sohee",
          "horong",
          "nine_tail",
          "bon_gun",
          "munak"
        ],
        "perSecond": 7.7,
        "maxAlive": 358
      }
    ]
  },
  {
    "id": "prt_castle",
    "name": "Castillo de Prontera",
    "place": "Sala del trono",
    "levels": "31–35",
    "tier": 2,
    "gsMin": 185,
    "jobLvMin": 50,
    "monsters": [
      "orc_warrior",
      "orc_lady"
    ],
    "minis": [],
    "mvp": {
      "id": "high_orc",
      "t": 90
    },
    "map": "prt_throne",
    "reward": 22847,
    "runLength": 90,
    "jobCap": 49,
    "storyOnly": true,
    "waves": [
      {
        "from": 0,
        "to": 30,
        "pool": [
          "orc_warrior"
        ],
        "perSecond": 4.4,
        "maxAlive": 100
      },
      {
        "from": 30,
        "to": 60,
        "pool": [
          "orc_warrior",
          "orc_lady"
        ],
        "perSecond": 6.8,
        "maxAlive": 150
      },
      {
        "from": 60,
        "to": 90,
        "pool": [
          "orc_warrior",
          "orc_lady"
        ],
        "perSecond": 9.6,
        "maxAlive": 200
      }
    ]
  },
  {
    "id": "geffen",
    "name": "Campos de Geffen",
    "place": "Alrededores de Geffen",
    "levels": "31–34",
    "tier": 3,
    "gsMin": 280,
    "monsters": [
      "coco",
      "petite",
      "flora",
      "petite_sky",
      "argos",
      "kobold",
      "kobold_2",
      "kobold_archer",
      "kobold_3"
    ],
    "minis": [
      {
        "id": "gef_argiope",
        "t": 180
      },
      {
        "id": "kobold_axe",
        "t": 360
      },
      {
        "id": "kobold_hammer",
        "t": 360
      },
      {
        "id": "kobold_mace",
        "t": 360
      }
    ],
    "mvp": {
      "id": "kobold_leader",
      "t": 540
    },
    "map": "gef_fild08",
    "runLength": 540,
    "jobCap": 20,
    "gemExp": 0.42,
    "waves": [
      {
        "from": 0,
        "to": 60,
        "pool": [
          "coco",
          "petite"
        ],
        "perSecond": 1.2,
        "maxAlive": 55
      },
      {
        "from": 60,
        "to": 120,
        "pool": [
          "coco",
          "petite",
          "flora",
          "petite_sky"
        ],
        "perSecond": 2,
        "maxAlive": 97
      },
      {
        "from": 120,
        "to": 210,
        "pool": [
          "petite",
          "petite_sky",
          "flora",
          "argos",
          "kobold"
        ],
        "perSecond": 2.8,
        "maxAlive": 138
      },
      {
        "from": 210,
        "to": 300,
        "pool": [
          "argos",
          "kobold",
          "kobold_2",
          "kobold_archer"
        ],
        "perSecond": 3.6,
        "maxAlive": 193
      },
      {
        "from": 300,
        "to": 390,
        "pool": [
          "kobold",
          "kobold_2",
          "kobold_3",
          "kobold_archer"
        ],
        "perSecond": 4.6,
        "maxAlive": 248
      },
      {
        "from": 390,
        "to": 540,
        "pool": [
          "kobold_2",
          "kobold_3",
          "kobold_archer",
          "argos"
        ],
        "perSecond": 5.6,
        "maxAlive": 300
      }
    ]
  },
  {
    "id": "goblin_camp",
    "name": "Campamento goblin",
    "place": "Bosque de Geffen",
    "levels": "34–37",
    "tier": 3,
    "gsMin": 310,
    "monsters": [
      "goblin_1",
      "goblin_2",
      "goblin_3",
      "goblin_4",
      "goblin_archer",
      "goblin_5",
      "goblin_steam"
    ],
    "minis": [
      {
        "id": "goblin_leader",
        "t": 180
      }
    ],
    "mvp": {
      "id": "goblin_king",
      "t": 390
    },
    "map": "gef_fild09_sur",
    "runLength": 540,
    "jobCap": 20,
    "gemExp": 0.68,
    "waves": [
      {
        "from": 0,
        "to": 60,
        "pool": [
          "goblin_1",
          "goblin_2"
        ],
        "perSecond": 1.2,
        "maxAlive": 55
      },
      {
        "from": 60,
        "to": 120,
        "pool": [
          "goblin_1",
          "goblin_2",
          "goblin_3"
        ],
        "perSecond": 2,
        "maxAlive": 97
      },
      {
        "from": 120,
        "to": 210,
        "pool": [
          "goblin_1",
          "goblin_2",
          "goblin_3",
          "goblin_4"
        ],
        "perSecond": 2.8,
        "maxAlive": 138
      },
      {
        "from": 210,
        "to": 300,
        "pool": [
          "goblin_2",
          "goblin_3",
          "goblin_4",
          "goblin_archer"
        ],
        "perSecond": 3.6,
        "maxAlive": 193
      },
      {
        "from": 300,
        "to": 390,
        "pool": [
          "goblin_2",
          "goblin_3",
          "goblin_4",
          "goblin_5",
          "goblin_archer"
        ],
        "perSecond": 4.6,
        "maxAlive": 248
      },
      {
        "from": 390,
        "to": 540,
        "pool": [
          "goblin_3",
          "goblin_4",
          "goblin_5",
          "goblin_archer",
          "goblin_1",
          "goblin_steam"
        ],
        "perSecond": 5.6,
        "maxAlive": 300
      }
    ]
  },
  {
    "id": "goblin_throne",
    "name": "Trono goblin",
    "place": "Montes de Geffen",
    "levels": "37–40",
    "tier": 3,
    "gsMin": 340,
    "monsters": [
      "coco",
      "petite",
      "goblin_1_t",
      "goblin_2_t",
      "kobold",
      "petite_sky",
      "flora",
      "argos",
      "kobold_2",
      "goblin_3_t",
      "goblin_archer_t",
      "kobold_3",
      "kobold_archer",
      "argiope",
      "goblin_4_t",
      "goblin_5_t",
      "goblin_steam"
    ],
    "minis": [],
    "mvp": {
      "id": "goblin_king_t",
      "t": 1
    },
    "map": "goblin_pit",
    "runLength": 540,
    "jobCap": 20,
    "gemExp": 1,
    "waves": [
      {
        "from": 0,
        "to": 90,
        "pool": [
          "coco",
          "petite",
          "goblin_1_t",
          "goblin_2_t",
          "kobold"
        ],
        "perSecond": 1.4,
        "maxAlive": 30
      },
      {
        "from": 90,
        "to": 240,
        "pool": [
          "petite_sky",
          "flora",
          "argos",
          "kobold_2",
          "goblin_3_t",
          "goblin_archer_t"
        ],
        "perSecond": 2.4,
        "maxAlive": 50
      },
      {
        "from": 240,
        "to": 420,
        "pool": [
          "kobold_3",
          "kobold_archer",
          "argiope",
          "goblin_4_t",
          "goblin_5_t",
          "goblin_steam"
        ],
        "perSecond": 3.2,
        "maxAlive": 70
      },
      {
        "from": 420,
        "to": 600,
        "pool": [
          "kobold_2",
          "kobold_3",
          "argiope",
          "goblin_4_t",
          "goblin_5_t",
          "goblin_archer_t",
          "goblin_steam"
        ],
        "perSecond": 4,
        "maxAlive": 85
      }
    ]
  },
  {
    "id": "pyramid",
    "name": "Pirámides de Morroc",
    "place": "Desierto de Morroc",
    "levels": "41–50",
    "tier": 3,
    "gsMin": 1200,
    "monsters": [
      "zombie",
      "orc_skeleton"
    ],
    "minis": [
      {
        "id": "ghostring"
      },
      {
        "id": "deviling"
      }
    ],
    "mvp": {
      "id": "osiris"
    }
  },
  {
    "id": "louyang",
    "name": "Festival de los Faroles",
    "place": "Louyang",
    "levels": "26–30",
    "tier": 2,
    "gsMin": 0,
    "monsters": [
      "leaf_cat",
      "the_paper",
      "kapha",
      "chung_e",
      "stone_shooter",
      "iron_fist"
    ],
    "minis": [
      {
        "id": "dancing_dragon",
        "t": 150
      },
      {
        "id": "live_peach_tree",
        "t": 300
      },
      {
        "id": "wanderer",
        "t": 450
      },
      {
        "id": "wooden_golem",
        "t": 600
      },
      {
        "id": "rice_cake_boy",
        "t": 720
      },
      {
        "id": "spring_rabbit",
        "t": 720
      }
    ],
    "mvp": {
      "id": "bacsojin",
      "t": 840
    },
    "map": "festival",
    "runLength": 1020,
    "jobCap": 49,
    "charExp": 0.02,
    "gemExp": 0.42,
    "season": true,
    "waves": [
      {
        "from": 0,
        "to": 90,
        "pool": [
          "leaf_cat",
          "the_paper"
        ],
        "perSecond": 1.2,
        "maxAlive": 55
      },
      {
        "from": 90,
        "to": 180,
        "pool": [
          "leaf_cat",
          "the_paper",
          "kapha"
        ],
        "perSecond": 2,
        "maxAlive": 97
      },
      {
        "from": 180,
        "to": 330,
        "pool": [
          "the_paper",
          "kapha",
          "chung_e",
          "stone_shooter"
        ],
        "perSecond": 2.8,
        "maxAlive": 138
      },
      {
        "from": 330,
        "to": 540,
        "pool": [
          "kapha",
          "chung_e",
          "stone_shooter",
          "iron_fist"
        ],
        "perSecond": 3.6,
        "maxAlive": 193
      },
      {
        "from": 540,
        "to": 720,
        "pool": [
          "chung_e",
          "iron_fist",
          "stone_shooter",
          "leaf_cat"
        ],
        "perSecond": 4.6,
        "maxAlive": 248
      },
      {
        "from": 720,
        "to": 1020,
        "pool": [
          "iron_fist",
          "chung_e",
          "kapha",
          "stone_shooter",
          "the_paper"
        ],
        "perSecond": 7.7,
        "maxAlive": 358
      }
    ]
  }
];

/** 額外劇情與特殊模式關卡設定（sunken_story / endless / mvp_arena，對應 bundle pt） */
export const SPECIAL_STAGES: Readonly<Record<string, SpecialStageDefinition>> = {
  "sunken_story": {
    "id": "sunken_story",
    "name": "Barco hundido (historia)",
    "monsters": [
      "kukre",
      "marina",
      "hydra",
      "whisper",
      "sword_fish",
      "pirate_skel"
    ],
    "minis": [
      {
        "id": "ghostring",
        "t": 180
      }
    ],
    "mvp": {
      "id": "drake",
      "t": 420
    },
    "map": "sunken",
    "runLength": 600,
    "waves": [
      {
        "from": 0,
        "to": 60,
        "pool": [
          "kukre",
          "marina"
        ],
        "perSecond": 1.2,
        "maxAlive": 45
      },
      {
        "from": 60,
        "to": 150,
        "pool": [
          "kukre",
          "marina",
          "hydra",
          "whisper"
        ],
        "perSecond": 1.8,
        "maxAlive": 68
      },
      {
        "from": 150,
        "to": 240,
        "pool": [
          "marina",
          "hydra",
          "whisper",
          "sword_fish"
        ],
        "perSecond": 2.4,
        "maxAlive": 90
      },
      {
        "from": 240,
        "to": 330,
        "pool": [
          "whisper",
          "sword_fish",
          "pirate_skel"
        ],
        "perSecond": 3,
        "maxAlive": 113
      },
      {
        "from": 330,
        "to": 780,
        "pool": [
          "whisper",
          "sword_fish",
          "pirate_skel",
          "hydra"
        ],
        "perSecond": 3.6,
        "maxAlive": 135
      }
    ]
  },
  "endless": {
    "id": "endless",
    "name": "Endless Tower",
    "monsters": [
      "poring"
    ],
    "minis": [],
    "mvp": null,
    "map": "endless",
    "runLength": 1000000000,
    "waves": [
      {
        "from": 0,
        "to": 1000000000,
        "pool": [
          "poring"
        ],
        "perSecond": 0,
        "maxAlive": 0
      }
    ]
  },
  "mvp_arena": {
    "id": "mvp_arena",
    "name": "Desafío de Ms008",
    "monsters": [
      "poring"
    ],
    "minis": [
      {
        "id": "eclipse",
        "t": 60
      },
      {
        "id": "toad",
        "t": 60
      },
      {
        "id": "dragon_fly",
        "t": 60
      },
      {
        "id": "vocal",
        "t": 60
      },
      {
        "id": "mastering",
        "t": 60
      },
      {
        "id": "tarou_bite",
        "t": 60
      },
      {
        "id": "tarou_plague",
        "t": 60
      },
      {
        "id": "tarou_burrow",
        "t": 60
      },
      {
        "id": "golden_thief_bug",
        "t": 60
      },
      {
        "id": "ghostring",
        "t": 60
      },
      {
        "id": "penomena",
        "t": 60
      },
      {
        "id": "drake",
        "t": 60
      },
      {
        "id": "deviace",
        "t": 60
      },
      {
        "id": "strouf",
        "t": 60
      },
      {
        "id": "king_dramoh",
        "t": 60
      },
      {
        "id": "kraken",
        "t": 60
      },
      {
        "id": "angeling",
        "t": 60
      },
      {
        "id": "deviling",
        "t": 60
      },
      {
        "id": "vagabond_wolf",
        "t": 60
      },
      {
        "id": "eddga",
        "t": 60
      },
      {
        "id": "skeleton_general",
        "t": 60
      },
      {
        "id": "cat_o_nine_tail",
        "t": 60
      },
      {
        "id": "hyegun",
        "t": 60
      },
      {
        "id": "moonlight",
        "t": 60
      },
      {
        "id": "dancing_dragon",
        "t": 60
      },
      {
        "id": "live_peach_tree",
        "t": 60
      },
      {
        "id": "wanderer",
        "t": 60
      },
      {
        "id": "wooden_golem",
        "t": 60
      },
      {
        "id": "rice_cake_boy",
        "t": 60
      },
      {
        "id": "spring_rabbit",
        "t": 60
      },
      {
        "id": "bacsojin",
        "t": 60
      },
      {
        "id": "dark_snake_lord",
        "t": 60
      },
      {
        "id": "gef_argiope",
        "t": 60
      },
      {
        "id": "kobold_axe",
        "t": 60
      },
      {
        "id": "kobold_hammer",
        "t": 60
      },
      {
        "id": "kobold_mace",
        "t": 60
      },
      {
        "id": "kobold_leader",
        "t": 60
      },
      {
        "id": "goblin_leader",
        "t": 60
      },
      {
        "id": "goblin_king",
        "t": 60
      }
    ],
    "mvp": {
      "id": "high_orc",
      "t": 60
    },
    "map": "endless",
    "runLength": 1000000000,
    "charExp": 0,
    "gemExp": 12,
    "waves": [
      {
        "from": 0,
        "to": 45,
        "pool": [
          "poring"
        ],
        "perSecond": 8,
        "maxAlive": 90
      },
      {
        "from": 45,
        "to": 1000000000,
        "pool": [
          "poring"
        ],
        "perSecond": 0,
        "maxAlive": 0
      }
    ]
  }
};
