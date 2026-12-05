/**
 * 戰鬥掉落表、怪物屬性表與局內道具效果表。
 * 來源：
 * - 裝備掉落表：build/soul_linker-JI7_ZzFw.js `mod.c7`（`qi`）
 * - 卡片掉落表：build/soul_linker-JI7_ZzFw.js `mod.f$`（`dg`）
 * - 局內道具規格：build/soul_linker-JI7_ZzFw.js `mod.dj`（`xs`）
 * - 怪物種族／屬性／體型表：build/main-B5fPZH1M.js `jr`
 */

export interface MonsterGearDropEntry {
  readonly id: number;
  readonly rate: number;
}

export interface MonsterElementInfo {
  readonly race: string;
  readonly element: string;
  readonly size: string;
}

export interface RunItemStatRatio {
  readonly key: string;
  readonly ratio: number;
}

export interface RunItemSpec {
  readonly id: string;
  readonly slot: 'potion' | 'elixir' | 'blessing' | 'dish' | 'deity';
  readonly name: string;
  readonly icon: number;
  readonly range: readonly [number, number];
  readonly unit: boolean;
  readonly curve?: string;
  readonly late?: boolean;
  readonly effects: readonly RunItemStatRatio[];
}

export const MONSTER_GEAR_DROPS: Readonly<Record<string, readonly MonsterGearDropEntry[]>> = {
  "poring": [
    {
      "id": 1202,
      "rate": 100
    },
    {
      "id": 2102,
      "rate": 2
    }
  ],
  "lunatic": [
    {
      "id": 2262,
      "rate": 4
    }
  ],
  "fabre": [
    {
      "id": 1502,
      "rate": 80
    }
  ],
  "pupa": [
    {
      "id": 2102,
      "rate": 2
    }
  ],
  "drops": [
    {
      "id": 1602,
      "rate": 80
    }
  ],
  "picky": [
    {
      "id": 2302,
      "rate": 150
    }
  ],
  "peco_egg": [
    {
      "id": 2102,
      "rate": 2
    }
  ],
  "condor": [
    {
      "id": 1702,
      "rate": 150
    }
  ],
  "savage_babe": [
    {
      "id": 1302,
      "rate": 100
    }
  ],
  "hornet": [
    {
      "id": 1208,
      "rate": 15
    }
  ],
  "thief_bug_egg": [
    {
      "id": 2102,
      "rate": 2
    }
  ],
  "baby_desert_wolf": [
    {
      "id": 2306,
      "rate": 80
    },
    {
      "id": 13011,
      "rate": 5
    }
  ],
  "rocker": [
    {
      "id": 2298,
      "rate": 4
    },
    {
      "id": 1402,
      "rate": 80
    }
  ],
  "familiar": [
    {
      "id": 1105,
      "rate": 20
    },
    {
      "id": 2209,
      "rate": 15
    }
  ],
  "eclipse": [
    {
      "id": 2250,
      "rate": 200
    },
    {
      "id": 2355,
      "rate": 1000
    }
  ],
  "vocal": [
    {
      "id": 2247,
      "rate": 50
    },
    {
      "id": 2420,
      "rate": 1000
    }
  ],
  "mastering": [
    {
      "id": 5035,
      "rate": 500
    },
    {
      "id": 2257,
      "rate": 200
    },
    {
      "id": 2116,
      "rate": 1000
    }
  ],
  "creamy": [
    {
      "id": 2321,
      "rate": 10
    },
    {
      "id": 2207,
      "rate": 2
    }
  ],
  "mandragora": [
    {
      "id": 1405,
      "rate": 30
    }
  ],
  "roda_frog": [
    {
      "id": 2424,
      "rate": 15
    }
  ],
  "toad": [
    {
      "id": 2244,
      "rate": 50
    },
    {
      "id": 2424,
      "rate": 30
    }
  ],
  "dragon_fly": [
    {
      "id": 2245,
      "rate": 200
    },
    {
      "id": 2607,
      "rate": 3000
    }
  ],
  "tarou": [
    {
      "id": 2288,
      "rate": 20
    }
  ],
  "drainliar": [
    {
      "id": 2286,
      "rate": 15
    }
  ],
  "cramp": [
    {
      "id": 2616,
      "rate": 10
    }
  ],
  "plankton": [
    {
      "id": 2615,
      "rate": 10
    }
  ],
  "tarou_bite": [
    {
      "id": 2292,
      "rate": 150
    },
    {
      "id": 2627,
      "rate": 100
    },
    {
      "id": 2620,
      "rate": 50
    }
  ],
  "tarou_plague": [
    {
      "id": 2292,
      "rate": 150
    },
    {
      "id": 2627,
      "rate": 100
    },
    {
      "id": 2620,
      "rate": 50
    }
  ],
  "tarou_burrow": [
    {
      "id": 2292,
      "rate": 150
    },
    {
      "id": 2627,
      "rate": 100
    },
    {
      "id": 2620,
      "rate": 50
    }
  ],
  "thief_bug": [
    {
      "id": 2303,
      "rate": 120
    },
    {
      "id": 2304,
      "rate": 80
    }
  ],
  "thief_bug_female": [
    {
      "id": 1108,
      "rate": 15
    }
  ],
  "golden_thief_bug": [
    {
      "id": 1524,
      "rate": 150
    },
    {
      "id": 2246,
      "rate": 250
    },
    {
      "id": 2610,
      "rate": 2000
    }
  ],
  "kukre": [
    {
      "id": 2503,
      "rate": 80
    },
    {
      "id": 2405,
      "rate": 40
    }
  ],
  "marina": [
    {
      "id": 1604,
      "rate": 60
    },
    {
      "id": 2607,
      "rate": 30
    }
  ],
  "hydra": [
    {
      "id": 1704,
      "rate": 50
    },
    {
      "id": 13104,
      "rate": 30
    },
    {
      "id": 2201,
      "rate": 30
    }
  ],
  "whisper": [
    {
      "id": 2333,
      "rate": 10
    }
  ],
  "penomena": [
    {
      "id": 2308,
      "rate": 150
    },
    {
      "id": 2505,
      "rate": 150
    },
    {
      "id": 2406,
      "rate": 100
    }
  ],
  "sword_fish": [
    {
      "id": 1117,
      "rate": 25
    },
    {
      "id": 2257,
      "rate": 2
    }
  ],
  "pirate_skel": [
    {
      "id": 2211,
      "rate": 250
    },
    {
      "id": 1104,
      "rate": 250
    },
    {
      "id": 2287,
      "rate": 15
    }
  ],
  "ghostring": [
    {
      "id": 2274,
      "rate": 100
    },
    {
      "id": 2336,
      "rate": 50
    }
  ],
  "drake": [
    {
      "id": 1125,
      "rate": 950
    },
    {
      "id": 1127,
      "rate": 600
    },
    {
      "id": 1128,
      "rate": 400
    },
    {
      "id": 5019,
      "rate": 350
    },
    {
      "id": 1135,
      "rate": 150
    },
    {
      "id": 1189,
      "rate": 100
    }
  ],
  "vadon": [
    {
      "id": 2104,
      "rate": 10
    }
  ],
  "cornutus": [
    {
      "id": 2102,
      "rate": 15
    }
  ],
  "marse": [
    {
      "id": 2205,
      "rate": 20
    }
  ],
  "obeaune": [
    {
      "id": 2607,
      "rate": 20
    }
  ],
  "phen": [
    {
      "id": 2424,
      "rate": 15
    }
  ],
  "marine_sphere": [
    {
      "id": 2605,
      "rate": 5
    }
  ],
  "merman": [
    {
      "id": 1460,
      "rate": 20
    },
    {
      "id": 2205,
      "rate": 10
    }
  ],
  "deviace": [
    {
      "id": 2205,
      "rate": 300
    },
    {
      "id": 2424,
      "rate": 150
    },
    {
      "id": 2505,
      "rate": 100
    }
  ],
  "strouf": [
    {
      "id": 1460,
      "rate": 200
    },
    {
      "id": 2424,
      "rate": 150
    },
    {
      "id": 2603,
      "rate": 100
    }
  ],
  "king_dramoh": [
    {
      "id": 2235,
      "rate": 150
    },
    {
      "id": 2104,
      "rate": 300
    },
    {
      "id": 2603,
      "rate": 100
    }
  ],
  "kraken": [
    {
      "id": 2205,
      "rate": 500
    },
    {
      "id": 2509,
      "rate": 250
    },
    {
      "id": 1460,
      "rate": 200
    },
    {
      "id": 2235,
      "rate": 100
    }
  ],
  "willow": [
    {
      "id": 1610,
      "rate": 50
    },
    {
      "id": 2103,
      "rate": 60
    }
  ],
  "nine_tail": [
    {
      "id": 2505,
      "rate": 50
    },
    {
      "id": 2605,
      "rate": 30
    },
    {
      "id": 1711,
      "rate": 40
    }
  ],
  "spore": [
    {
      "id": 2220,
      "rate": 40
    }
  ],
  "poporing": [],
  "snake": [
    {
      "id": 1117,
      "rate": 15
    }
  ],
  "worm_tail": [
    {
      "id": 1408,
      "rate": 30
    }
  ],
  "poison_spore": [
    {
      "id": 2221,
      "rate": 20
    }
  ],
  "wolf": [
    {
      "id": 2308,
      "rate": 10
    }
  ],
  "smokie": [
    {
      "id": 2213,
      "rate": 1
    }
  ],
  "elder_willow": [
    {
      "id": 2329,
      "rate": 30
    }
  ],
  "bigfoot": [
    {
      "id": 2289,
      "rate": 5
    }
  ],
  "greatest_general": [
    {
      "id": 2272,
      "rate": 1
    }
  ],
  "dokebi": [
    {
      "id": 1517,
      "rate": 2
    },
    {
      "id": 1613,
      "rate": 1
    }
  ],
  "dragon_tail": [
    {
      "id": 2207,
      "rate": 8
    },
    {
      "id": 2226,
      "rate": 2
    }
  ],
  "angeling": [
    {
      "id": 2254,
      "rate": 100
    },
    {
      "id": 2324,
      "rate": 60
    },
    {
      "id": 2282,
      "rate": 1
    }
  ],
  "deviling": [
    {
      "id": 2255,
      "rate": 100
    }
  ],
  "vagabond_wolf": [
    {
      "id": 2248,
      "rate": 200
    }
  ],
  "moonlight": [
    {
      "id": 1525,
      "rate": 150
    },
    {
      "id": 1234,
      "rate": 100
    },
    {
      "id": 1648,
      "rate": 100
    },
    {
      "id": 1477,
      "rate": 50
    }
  ],
  "eddga": [
    {
      "id": 2268,
      "rate": 250
    },
    {
      "id": 1258,
      "rate": 500
    },
    {
      "id": 1133,
      "rate": 150
    },
    {
      "id": 13046,
      "rate": 100
    }
  ],
  "zombie": [
    {
      "id": 2212,
      "rate": 30
    },
    {
      "id": 2608,
      "rate": 30
    }
  ],
  "horong": [
    {
      "id": 1351,
      "rate": 40
    },
    {
      "id": 13151,
      "rate": 30
    },
    {
      "id": 2107,
      "rate": 20
    }
  ],
  "skeleton": [
    {
      "id": 1505,
      "rate": 80
    },
    {
      "id": 2609,
      "rate": 30
    }
  ],
  "skel_archer": [
    {
      "id": 1708,
      "rate": 35
    },
    {
      "id": 2285,
      "rate": 3
    }
  ],
  "skel_soldier": [
    {
      "id": 1216,
      "rate": 50
    },
    {
      "id": 1214,
      "rate": 12
    }
  ],
  "munak": [
    {
      "id": 2305,
      "rate": 100
    },
    {
      "id": 2404,
      "rate": 15
    },
    {
      "id": 2264,
      "rate": 2
    },
    {
      "id": 2337,
      "rate": 1
    }
  ],
  "bon_gun": [
    {
      "id": 5046,
      "rate": 1
    }
  ],
  "sohee": [
    {
      "id": 2504,
      "rate": 5
    },
    {
      "id": 2277,
      "rate": 1
    }
  ],
  "skeleton_general": [
    {
      "id": 1219,
      "rate": 80
    },
    {
      "id": 1220,
      "rate": 35
    },
    {
      "id": 2274,
      "rate": 1
    }
  ],
  "cat_o_nine_tail": [
    {
      "id": 1234,
      "rate": 150
    },
    {
      "id": 5008,
      "rate": 1
    },
    {
      "id": 2603,
      "rate": 100
    }
  ],
  "hyegun": [
    {
      "id": 2406,
      "rate": 1
    }
  ],
  "coco": [
    {
      "id": 2402,
      "rate": 25
    },
    {
      "id": 2502,
      "rate": 20
    },
    {
      "id": 2296,
      "rate": 10
    }
  ],
  "petite": [
    {
      "id": 1416,
      "rate": 150
    },
    {
      "id": 2330,
      "rate": 20
    }
  ],
  "petite_sky": [
    {
      "id": 2276,
      "rate": 5
    },
    {
      "id": 5012,
      "rate": 3
    }
  ],
  "argos": [
    {
      "id": 2329,
      "rate": 15
    },
    {
      "id": 2406,
      "rate": 5
    },
    {
      "id": 2321,
      "rate": 5
    }
  ],
  "flora": [
    {
      "id": 2253,
      "rate": 3
    },
    {
      "id": 2291,
      "rate": 3
    }
  ],
  "argiope": [
    {
      "id": 2406,
      "rate": 5
    },
    {
      "id": 2321,
      "rate": 5
    }
  ],
  "kobold": [
    {
      "id": 2104,
      "rate": 5
    },
    {
      "id": 1416,
      "rate": 2
    }
  ],
  "kobold_2": [
    {
      "id": 2114,
      "rate": 3
    },
    {
      "id": 1452,
      "rate": 3
    }
  ],
  "kobold_3": [
    {
      "id": 1355,
      "rate": 5
    },
    {
      "id": 2316,
      "rate": 3
    }
  ],
  "kobold_archer": [
    {
      "id": 1718,
      "rate": 5
    },
    {
      "id": 2604,
      "rate": 3
    }
  ],
  "gef_dragon_fly": [
    {
      "id": 2252,
      "rate": 200
    },
    {
      "id": 2607,
      "rate": 3000
    }
  ],
  "gef_argiope": [
    {
      "id": 2252,
      "rate": 200
    },
    {
      "id": 2607,
      "rate": 3000
    }
  ],
  "kobold_axe": [
    {
      "id": 5017,
      "rate": 100
    },
    {
      "id": 1452,
      "rate": 50
    }
  ],
  "kobold_hammer": [
    {
      "id": 2260,
      "rate": 100
    },
    {
      "id": 1355,
      "rate": 50
    }
  ],
  "kobold_mace": [
    {
      "id": 2110,
      "rate": 100
    },
    {
      "id": 1513,
      "rate": 50
    }
  ],
  "kobold_leader": [
    {
      "id": 1416,
      "rate": 6
    },
    {
      "id": 1613,
      "rate": 2
    }
  ],
  "goblin_1": [
    {
      "id": 2297,
      "rate": 3
    },
    {
      "id": 1158,
      "rate": 10
    },
    {
      "id": 2335,
      "rate": 5
    }
  ],
  "goblin_2": [
    {
      "id": 5010,
      "rate": 3
    },
    {
      "id": 1158,
      "rate": 10
    },
    {
      "id": 2297,
      "rate": 3
    },
    {
      "id": 2314,
      "rate": 3
    }
  ],
  "goblin_3": [
    {
      "id": 2275,
      "rate": 3
    },
    {
      "id": 5088,
      "rate": 15
    },
    {
      "id": 2505,
      "rate": 3
    },
    {
      "id": 2280,
      "rate": 3
    }
  ],
  "goblin_4": [
    {
      "id": 5087,
      "rate": 15
    },
    {
      "id": 2263,
      "rate": 3
    },
    {
      "id": 1508,
      "rate": 10
    },
    {
      "id": 2314,
      "rate": 3
    },
    {
      "id": 2251,
      "rate": 3
    }
  ],
  "goblin_5": [
    {
      "id": 1607,
      "rate": 15
    },
    {
      "id": 5089,
      "rate": 15
    },
    {
      "id": 2505,
      "rate": 3
    },
    {
      "id": 2320,
      "rate": 3
    }
  ],
  "goblin_archer": [
    {
      "id": 1704,
      "rate": 25
    },
    {
      "id": 2297,
      "rate": 3
    },
    {
      "id": 2411,
      "rate": 5
    },
    {
      "id": 2214,
      "rate": 3
    }
  ],
  "goblin_steamrider": [
    {
      "id": 2205,
      "rate": 150
    },
    {
      "id": 1508,
      "rate": 100
    }
  ],
  "goblin_steam": [
    {
      "id": 2205,
      "rate": 5
    },
    {
      "id": 1508,
      "rate": 10
    },
    {
      "id": 2307,
      "rate": 3
    }
  ],
  "goblin_leader": [
    {
      "id": 5090,
      "rate": 300
    },
    {
      "id": 5113,
      "rate": 100
    },
    {
      "id": 2617,
      "rate": 150
    }
  ],
  "goblin_king": [
    {
      "id": 2235,
      "rate": 6
    },
    {
      "id": 1460,
      "rate": 2
    }
  ],
  "goblin_king_t": [
    {
      "id": 2235,
      "rate": 6
    },
    {
      "id": 1460,
      "rate": 2
    },
    {
      "id": 1107,
      "rate": 4
    },
    {
      "id": 1207,
      "rate": 4
    },
    {
      "id": 2265,
      "rate": 4
    },
    {
      "id": 1228,
      "rate": 4
    },
    {
      "id": 1377,
      "rate": 4
    },
    {
      "id": 2619,
      "rate": 4
    }
  ],
  "goblin_1_t": [
    {
      "id": 1126,
      "rate": 10
    },
    {
      "id": 2305,
      "rate": 5
    }
  ],
  "goblin_2_t": [
    {
      "id": 1407,
      "rate": 10
    },
    {
      "id": 1302,
      "rate": 10
    }
  ],
  "goblin_3_t": [
    {
      "id": 1163,
      "rate": 10
    },
    {
      "id": 2605,
      "rate": 3
    }
  ],
  "goblin_4_t": [
    {
      "id": 2124,
      "rate": 5
    }
  ],
  "goblin_5_t": [
    {
      "id": 2511,
      "rate": 3
    }
  ],
  "goblin_archer_t": [
    {
      "id": 2268,
      "rate": 3
    }
  ],
  "leaf_cat": [
    {
      "id": 18677,
      "rate": 300
    },
    {
      "id": 2403,
      "rate": 200
    },
    {
      "id": 1218,
      "rate": 80
    }
  ],
  "the_paper": [
    {
      "id": 28560,
      "rate": 150
    },
    {
      "id": 2700,
      "rate": 100
    },
    {
      "id": 1612,
      "rate": 40
    }
  ],
  "kapha": [
    {
      "id": 2323,
      "rate": 80
    },
    {
      "id": 2108,
      "rate": 60
    },
    {
      "id": 1518,
      "rate": 40
    }
  ],
  "chung_e": [
    {
      "id": 2708,
      "rate": 150
    },
    {
      "id": 1221,
      "rate": 50
    }
  ],
  "stone_shooter": [
    {
      "id": 2328,
      "rate": 100
    },
    {
      "id": 1707,
      "rate": 60
    },
    {
      "id": 1710,
      "rate": 40
    }
  ],
  "iron_fist": [
    {
      "id": 13152,
      "rate": 40
    },
    {
      "id": 2359,
      "rate": 30
    },
    {
      "id": 1277,
      "rate": 20
    }
  ],
  "dancing_dragon": [
    {
      "id": 2526,
      "rate": 300
    },
    {
      "id": 18893,
      "rate": 200
    },
    {
      "id": 13030,
      "rate": 50
    },
    {
      "id": 1724,
      "rate": 50
    }
  ],
  "live_peach_tree": [
    {
      "id": 2666,
      "rate": 200
    },
    {
      "id": 18713,
      "rate": 200
    }
  ],
  "wanderer": [
    {
      "id": 20813,
      "rate": 200
    },
    {
      "id": 1166,
      "rate": 50
    },
    {
      "id": 13420,
      "rate": 30
    }
  ],
  "wooden_golem": [
    {
      "id": 2399,
      "rate": 200
    },
    {
      "id": 1479,
      "rate": 40
    }
  ],
  "rice_cake_boy": [
    {
      "id": 18753,
      "rate": 300
    }
  ],
  "spring_rabbit": [
    {
      "id": 18725,
      "rate": 300
    }
  ],
  "bacsojin": [
    {
      "id": 2553,
      "rate": 300
    },
    {
      "id": 1663,
      "rate": 50
    }
  ],
  "dark_snake_lord": [
    {
      "id": 2986,
      "rate": 300
    }
  ]
};

export const MONSTER_CARD_DROPS: Readonly<Record<string, number>> = {
  "poring": 4001,
  "fabre": 4002,
  "pupa": 4003,
  "drops": 4004,
  "lunatic": 4006,
  "peco_egg": 4007,
  "picky": 4008,
  "chonchon": 4009,
  "willow": 4010,
  "thief_bug_egg": 4012,
  "roda_frog": 4014,
  "condor": 4015,
  "thief_bug": 4016,
  "savage_babe": 4017,
  "hornet": 4019,
  "familiar": 4020,
  "rocker": 4021,
  "spore": 4022,
  "baby_desert_wolf": 4023,
  "plankton": 4024,
  "skeleton": 4025,
  "thief_bug_female": 4026,
  "kukre": 4027,
  "tarou": 4028,
  "wolf": 4029,
  "mandragora": 4030,
  "poporing": 4033,
  "worm_tail": 4034,
  "hydra": 4035,
  "snake": 4037,
  "zombie": 4038,
  "creamy": 4040,
  "coco": 4041,
  "smokie": 4044,
  "ghostring": 4047,
  "poison_spore": 4048,
  "vadon": 4049,
  "elder_willow": 4052,
  "angeling": 4054,
  "marina": 4055,
  "goblin": 4060,
  "cornutus": 4061,
  "orc_warrior": 4066,
  "drainliar": 4069,
  "pirate_skel": 4073,
  "bigfoot": 4074,
  "argos": 4075,
  "phen": 4077,
  "flora": 4080,
  "marine_sphere": 4084,
  "orc_skeleton": 4085,
  "skel_soldier": 4086,
  "sword_fish": 4089,
  "munak": 4090,
  "kobold": 4091,
  "obeaune": 4093,
  "skel_archer": 4094,
  "marse": 4095,
  "dokebi": 4098,
  "sohee": 4100,
  "whisper": 4102,
  "horong": 4103,
  "strouf": 4111,
  "argiope": 4114,
  "petite": 4118,
  "petite_sky": 4120,
  "eddga": 4123,
  "deviace": 4125,
  "golden_thief_bug": 4128,
  "moonlight": 4131,
  "drake": 4137,
  "orc_hero": 4143,
  "osiris": 4144,
  "baphomet": 4147,
  "goblin_leader": 4155,
  "goblin_steam": 4156,
  "goblin_archer": 4157,
  "nine_tail": 4159,
  "the_paper": 4172,
  "deviling": 4174,
  "dragon_tail": 4178,
  "dragon_fly": 4179,
  "vagabond_wolf": 4183,
  "leaf_cat": 4195,
  "mastering": 4197,
  "merman": 4199,
  "wanderer": 4210,
  "vocal": 4211,
  "bon_gun": 4212,
  "live_peach_tree": 4217,
  "skeleton_general": 4221,
  "stone_shooter": 4225,
  "spring_rabbit": 4227,
  "iron_fist": 4239,
  "wooden_golem": 4259,
  "eclipse": 4266,
  "greatest_general": 4283,
  "kapha": 4287,
  "cat_o_nine_tail": 4290,
  "kobold_leader": 4291,
  "kobold_archer": 4292,
  "cramp": 4296,
  "toad": 4306,
  "penomena": 4314,
  "hyegun": 4328,
  "dark_snake_lord": 4330,
  "bacsojin": 4372,
  "king_dramoh": 4524,
  "kraken": 4525,
  "goblin_1": 95061,
  "goblin_2": 95062,
  "goblin_3": 95063,
  "goblin_4": 95064,
  "goblin_5": 95065,
  "kobold_2": 95092,
  "kobold_3": 95093,
  "goblin_king": 300297,
  "kobold_axe": 4091,
  "kobold_mace": 95092,
  "kobold_hammer": 95093,
  "gef_dragon_fly": 4179,
  "gef_argiope": 4114,
  "goblin_king_t": 300297,
  "goblin_1_t": 95061,
  "goblin_2_t": 95062,
  "goblin_3_t": 95063,
  "goblin_4_t": 95064,
  "goblin_5_t": 95065,
  "goblin_archer_t": 4157
};

export const MONSTER_ELEMENTS: Readonly<Record<string, MonsterElementInfo>> = {
  "poring": {
    "race": "plant",
    "element": "water",
    "size": "medium"
  },
  "lunatic": {
    "race": "brute",
    "element": "neutral",
    "size": "small"
  },
  "fabre": {
    "race": "insect",
    "element": "earth",
    "size": "small"
  },
  "pupa": {
    "race": "insect",
    "element": "earth",
    "size": "small"
  },
  "drops": {
    "race": "plant",
    "element": "fire",
    "size": "medium"
  },
  "picky": {
    "race": "brute",
    "element": "fire",
    "size": "small"
  },
  "peco_egg": {
    "race": "formless",
    "element": "neutral",
    "size": "small"
  },
  "condor": {
    "race": "brute",
    "element": "wind",
    "size": "medium"
  },
  "savage_babe": {
    "race": "brute",
    "element": "earth",
    "size": "small"
  },
  "hornet": {
    "race": "insect",
    "element": "wind",
    "size": "small"
  },
  "thief_bug_egg": {
    "race": "insect",
    "element": "shadow",
    "size": "small"
  },
  "baby_desert_wolf": {
    "race": "brute",
    "element": "fire",
    "size": "small"
  },
  "rocker": {
    "race": "insect",
    "element": "earth",
    "size": "medium"
  },
  "familiar": {
    "race": "brute",
    "element": "shadow",
    "size": "small"
  },
  "thief_bug": {
    "race": "insect",
    "element": "neutral",
    "size": "small"
  },
  "thief_bug_female": {
    "race": "insect",
    "element": "shadow",
    "size": "medium"
  },
  "roda_frog": {
    "race": "fish",
    "element": "water",
    "size": "medium"
  },
  "creamy": {
    "race": "insect",
    "element": "wind",
    "size": "small"
  },
  "mandragora": {
    "race": "plant",
    "element": "earth",
    "size": "medium"
  },
  "toad": {
    "race": "fish",
    "element": "water",
    "size": "medium"
  },
  "dragon_fly": {
    "race": "insect",
    "element": "wind",
    "size": "small"
  },
  "tarou": {
    "race": "brute",
    "element": "shadow",
    "size": "small"
  },
  "tarou_bite": {
    "race": "brute",
    "element": "shadow",
    "size": "small"
  },
  "tarou_plague": {
    "race": "brute",
    "element": "shadow",
    "size": "small"
  },
  "tarou_burrow": {
    "race": "brute",
    "element": "shadow",
    "size": "small"
  },
  "drainliar": {
    "race": "brute",
    "element": "shadow",
    "size": "small"
  },
  "cramp": {
    "race": "brute",
    "element": "poison",
    "size": "small"
  },
  "plankton": {
    "race": "plant",
    "element": "water",
    "size": "small"
  },
  "eclipse": {
    "race": "brute",
    "element": "neutral",
    "size": "medium"
  },
  "vocal": {
    "race": "insect",
    "element": "earth",
    "size": "medium"
  },
  "mastering": {
    "race": "plant",
    "element": "water",
    "size": "medium"
  },
  "golden_thief_bug": {
    "race": "insect",
    "element": "fire",
    "size": "large"
  },
  "chonchon": {
    "race": "insect",
    "element": "wind",
    "size": "small"
  },
  "goblin": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "kobold": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "orc_skeleton": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "ghostring": {
    "race": "demon",
    "element": "ghost",
    "size": "medium"
  },
  "orc_hero": {
    "race": "demihuman",
    "element": "earth",
    "size": "large"
  },
  "osiris": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "baphomet": {
    "race": "demon",
    "element": "shadow",
    "size": "large"
  },
  "kukre": {
    "race": "fish",
    "element": "water",
    "size": "small"
  },
  "marina": {
    "race": "plant",
    "element": "water",
    "size": "small"
  },
  "hydra": {
    "race": "plant",
    "element": "water",
    "size": "small"
  },
  "whisper": {
    "race": "demon",
    "element": "ghost",
    "size": "small"
  },
  "penomena": {
    "race": "fish",
    "element": "poison",
    "size": "medium"
  },
  "sword_fish": {
    "race": "fish",
    "element": "water",
    "size": "large"
  },
  "pirate_skel": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "drake": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "vadon": {
    "race": "fish",
    "element": "water",
    "size": "small"
  },
  "cornutus": {
    "race": "fish",
    "element": "water",
    "size": "small"
  },
  "marse": {
    "race": "fish",
    "element": "water",
    "size": "small"
  },
  "phen": {
    "race": "fish",
    "element": "water",
    "size": "medium"
  },
  "obeaune": {
    "race": "fish",
    "element": "water",
    "size": "medium"
  },
  "marine_sphere": {
    "race": "plant",
    "element": "water",
    "size": "small"
  },
  "merman": {
    "race": "demihuman",
    "element": "water",
    "size": "medium"
  },
  "kraken_leg": {
    "race": "fish",
    "element": "water",
    "size": "large"
  },
  "deviace": {
    "race": "fish",
    "element": "water",
    "size": "medium"
  },
  "strouf": {
    "race": "fish",
    "element": "water",
    "size": "large"
  },
  "king_dramoh": {
    "race": "fish",
    "element": "water",
    "size": "large"
  },
  "kraken": {
    "race": "fish",
    "element": "water",
    "size": "large"
  },
  "spore": {
    "race": "plant",
    "element": "water",
    "size": "medium"
  },
  "willow": {
    "race": "plant",
    "element": "earth",
    "size": "medium"
  },
  "poporing": {
    "race": "plant",
    "element": "poison",
    "size": "medium"
  },
  "snake": {
    "race": "brute",
    "element": "earth",
    "size": "medium"
  },
  "worm_tail": {
    "race": "plant",
    "element": "earth",
    "size": "medium"
  },
  "poison_spore": {
    "race": "plant",
    "element": "poison",
    "size": "medium"
  },
  "smokie": {
    "race": "brute",
    "element": "earth",
    "size": "small"
  },
  "wolf": {
    "race": "brute",
    "element": "earth",
    "size": "medium"
  },
  "elder_willow": {
    "race": "plant",
    "element": "fire",
    "size": "medium"
  },
  "dragon_tail": {
    "race": "insect",
    "element": "wind",
    "size": "medium"
  },
  "bigfoot": {
    "race": "brute",
    "element": "earth",
    "size": "large"
  },
  "greatest_general": {
    "race": "formless",
    "element": "fire",
    "size": "medium"
  },
  "dokebi": {
    "race": "demon",
    "element": "shadow",
    "size": "small"
  },
  "nine_tail": {
    "race": "brute",
    "element": "fire",
    "size": "medium"
  },
  "angeling": {
    "race": "angel",
    "element": "holy",
    "size": "medium"
  },
  "deviling": {
    "race": "demon",
    "element": "shadow",
    "size": "medium"
  },
  "vagabond_wolf": {
    "race": "brute",
    "element": "earth",
    "size": "medium"
  },
  "eddga": {
    "race": "brute",
    "element": "fire",
    "size": "large"
  },
  "zombie": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "skeleton": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "skel_archer": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "skel_soldier": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "munak": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "bon_gun": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "sohee": {
    "race": "demon",
    "element": "water",
    "size": "medium"
  },
  "horong": {
    "race": "formless",
    "element": "fire",
    "size": "small"
  },
  "skeleton_general": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "cat_o_nine_tail": {
    "race": "demon",
    "element": "fire",
    "size": "small"
  },
  "hyegun": {
    "race": "undead",
    "element": "undead",
    "size": "medium"
  },
  "moonlight": {
    "race": "demon",
    "element": "fire",
    "size": "medium"
  },
  "leaf_cat": {
    "race": "brute",
    "element": "earth",
    "size": "small"
  },
  "the_paper": {
    "race": "formless",
    "element": "neutral",
    "size": "medium"
  },
  "kapha": {
    "race": "fish",
    "element": "water",
    "size": "medium"
  },
  "chung_e": {
    "race": "demihuman",
    "element": "neutral",
    "size": "medium"
  },
  "stone_shooter": {
    "race": "plant",
    "element": "fire",
    "size": "medium"
  },
  "iron_fist": {
    "race": "insect",
    "element": "neutral",
    "size": "medium"
  },
  "dancing_dragon": {
    "race": "dragon",
    "element": "wind",
    "size": "medium"
  },
  "live_peach_tree": {
    "race": "plant",
    "element": "earth",
    "size": "medium"
  },
  "wanderer": {
    "race": "demon",
    "element": "wind",
    "size": "medium"
  },
  "wooden_golem": {
    "race": "plant",
    "element": "neutral",
    "size": "large"
  },
  "rice_cake_boy": {
    "race": "formless",
    "element": "neutral",
    "size": "small"
  },
  "spring_rabbit": {
    "race": "brute",
    "element": "earth",
    "size": "medium"
  },
  "bacsojin": {
    "race": "demihuman",
    "element": "water",
    "size": "large"
  },
  "dark_snake_lord": {
    "race": "brute",
    "element": "ghost",
    "size": "large"
  },
  "orc_warrior": {
    "race": "demihuman",
    "element": "earth",
    "size": "medium"
  },
  "orc_lady": {
    "race": "demihuman",
    "element": "earth",
    "size": "medium"
  },
  "high_orc": {
    "race": "demihuman",
    "element": "fire",
    "size": "large"
  },
  "coco": {
    "race": "brute",
    "element": "earth",
    "size": "small"
  },
  "petite": {
    "race": "dragon",
    "element": "earth",
    "size": "medium"
  },
  "petite_sky": {
    "race": "dragon",
    "element": "wind",
    "size": "medium"
  },
  "flora": {
    "race": "plant",
    "element": "earth",
    "size": "large"
  },
  "argos": {
    "race": "insect",
    "element": "poison",
    "size": "large"
  },
  "argiope": {
    "race": "insect",
    "element": "poison",
    "size": "large"
  },
  "kobold_2": {
    "race": "demihuman",
    "element": "poison",
    "size": "medium"
  },
  "kobold_3": {
    "race": "demihuman",
    "element": "fire",
    "size": "medium"
  },
  "kobold_archer": {
    "race": "demihuman",
    "element": "fire",
    "size": "small"
  },
  "gef_dragon_fly": {
    "race": "insect",
    "element": "wind",
    "size": "small"
  },
  "gef_argiope": {
    "race": "insect",
    "element": "poison",
    "size": "large"
  },
  "argiope_egg": {
    "race": "insect",
    "element": "poison",
    "size": "small"
  },
  "argiope_spawn": {
    "race": "insect",
    "element": "poison",
    "size": "large"
  },
  "kobold_axe": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "kobold_hammer": {
    "race": "demihuman",
    "element": "poison",
    "size": "medium"
  },
  "kobold_mace": {
    "race": "demihuman",
    "element": "fire",
    "size": "medium"
  },
  "kobold_leader": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "kobold_banner": {
    "race": "formless",
    "element": "neutral",
    "size": "medium"
  },
  "kobold_runner": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "t3_totem": {
    "race": "formless",
    "element": "earth",
    "size": "medium"
  },
  "t3_caster": {
    "race": "demihuman",
    "element": "shadow",
    "size": "medium"
  },
  "goblin_1": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "goblin_2": {
    "race": "demihuman",
    "element": "fire",
    "size": "medium"
  },
  "goblin_3": {
    "race": "demihuman",
    "element": "poison",
    "size": "medium"
  },
  "goblin_4": {
    "race": "demihuman",
    "element": "earth",
    "size": "medium"
  },
  "goblin_5": {
    "race": "demihuman",
    "element": "water",
    "size": "medium"
  },
  "goblin_archer": {
    "race": "demihuman",
    "element": "poison",
    "size": "small"
  },
  "goblin_steamrider": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "goblin_steam": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "goblin_leader": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "goblin_king": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  },
  "goblin_king_t": {
    "race": "demihuman",
    "element": "wind",
    "size": "medium"
  }
};

export const RUN_ITEM_SPECS: Readonly<Record<string, RunItemSpec>> = {
  "p_regen": {
    "id": "p_regen",
    "slot": "potion",
    "name": "Poción de regeneración",
    "icon": 501,
    "range": [
      1,
      5
    ],
    "unit": true,
    "effects": [
      {
        "key": "regen5",
        "ratio": 1
      }
    ]
  },
  "p_cd": {
    "id": "p_cd",
    "slot": "potion",
    "name": "Poción de enfriamiento",
    "icon": 656,
    "range": [
      0.06,
      0.15
    ],
    "unit": false,
    "curve": "haste",
    "effects": [
      {
        "key": "haste",
        "ratio": 1
      }
    ]
  },
  "p_hp": {
    "id": "p_hp",
    "slot": "potion",
    "name": "Poción de vida",
    "icon": 504,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "curve": "maxHp",
    "late": true,
    "effects": [
      {
        "key": "maxHpPct",
        "ratio": 1
      }
    ]
  },
  "p_armor": {
    "id": "p_armor",
    "slot": "potion",
    "name": "Poción de armadura",
    "icon": 502,
    "range": [
      1,
      5
    ],
    "unit": true,
    "effects": [
      {
        "key": "armor",
        "ratio": 1
      }
    ]
  },
  "p_area": {
    "id": "p_area",
    "slot": "potion",
    "name": "Poción de área",
    "icon": 505,
    "range": [
      0.18,
      0.4
    ],
    "unit": false,
    "effects": [
      {
        "key": "areaMult",
        "ratio": 1
      }
    ]
  },
  "p_pickup": {
    "id": "p_pickup",
    "slot": "potion",
    "name": "Poción de recolección",
    "icon": 545,
    "range": [
      1,
      5
    ],
    "unit": true,
    "effects": [
      {
        "key": "pickupRadius",
        "ratio": 32
      }
    ]
  },
  "p_greed": {
    "id": "p_greed",
    "slot": "potion",
    "name": "Poción de la avaricia",
    "icon": 546,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "zenyMult",
        "ratio": 1
      }
    ]
  },
  "p_discovery": {
    "id": "p_discovery",
    "slot": "potion",
    "name": "Poción de descubrimiento",
    "icon": 501,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "discovery",
        "ratio": 1
      }
    ]
  },
  "p_speed": {
    "id": "p_speed",
    "slot": "potion",
    "name": "Poción de velocidad",
    "icon": 12016,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "speedMult",
        "ratio": 1
      }
    ]
  },
  "p_cast": {
    "id": "p_cast",
    "slot": "potion",
    "name": "Poción de casteo",
    "icon": 547,
    "range": [
      0.06,
      0.15
    ],
    "unit": false,
    "effects": [
      {
        "key": "castHaste",
        "ratio": 1
      }
    ]
  },
  "p_reach": {
    "id": "p_reach",
    "slot": "potion",
    "name": "Poción de alcance",
    "icon": 503,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "reachMult",
        "ratio": 1
      }
    ]
  },
  "p_dmg": {
    "id": "p_dmg",
    "slot": "potion",
    "name": "Poción de daño",
    "icon": 657,
    "range": [
      0.18,
      0.4
    ],
    "unit": false,
    "curve": "damageMult",
    "effects": [
      {
        "key": "damageMult",
        "ratio": 1
      }
    ]
  },
  "e_crit": {
    "id": "e_crit",
    "slot": "elixir",
    "name": "Elixir de crítico",
    "icon": 645,
    "range": [
      0.01,
      0.05
    ],
    "unit": false,
    "effects": [
      {
        "key": "critChance",
        "ratio": 1
      }
    ]
  },
  "e_dmg": {
    "id": "e_dmg",
    "slot": "elixir",
    "name": "Elixir de daño",
    "icon": 7308,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "curve": "damageMult",
    "effects": [
      {
        "key": "damageMult",
        "ratio": 1
      }
    ]
  },
  "e_hp": {
    "id": "e_hp",
    "slot": "elixir",
    "name": "Elixir de vida",
    "icon": 607,
    "range": [
      15,
      30
    ],
    "unit": true,
    "effects": [
      {
        "key": "maxHpPct",
        "ratio": 0.01
      }
    ]
  },
  "e_critdmg": {
    "id": "e_critdmg",
    "slot": "elixir",
    "name": "Elixir de daño crítico",
    "icon": 522,
    "range": [
      0.18,
      0.4
    ],
    "unit": false,
    "curve": "critMult",
    "effects": [
      {
        "key": "critMult",
        "ratio": 1
      }
    ]
  },
  "e_surprise": {
    "id": "e_surprise",
    "slot": "elixir",
    "name": "Elixir de sorpresa",
    "icon": 12259,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "discovery",
        "ratio": 1
      }
    ]
  },
  "e_dot": {
    "id": "e_dot",
    "slot": "elixir",
    "name": "Elixir de daño en el tiempo",
    "icon": 506,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "dotDmg",
        "ratio": 1
      }
    ]
  },
  "e_dodge": {
    "id": "e_dodge",
    "slot": "elixir",
    "name": "Elixir de Flee",
    "icon": 525,
    "range": [
      0.01,
      0.05
    ],
    "unit": false,
    "effects": [
      {
        "key": "flee",
        "ratio": 1
      }
    ]
  },
  "e_cast": {
    "id": "e_cast",
    "slot": "elixir",
    "name": "Elixir de casteo",
    "icon": 12299,
    "range": [
      0.06,
      0.15
    ],
    "unit": false,
    "effects": [
      {
        "key": "castHaste",
        "ratio": 1
      }
    ]
  },
  "e_area": {
    "id": "e_area",
    "slot": "elixir",
    "name": "Elixir de área",
    "icon": 12114,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "areaMult",
        "ratio": 1
      }
    ]
  },
  "e_armor": {
    "id": "e_armor",
    "slot": "elixir",
    "name": "Elixir de armadura",
    "icon": 526,
    "range": [
      0.01,
      0.05
    ],
    "unit": false,
    "effects": [
      {
        "key": "damageReduction",
        "ratio": 1
      }
    ]
  },
  "b_dmg": {
    "id": "b_dmg",
    "slot": "blessing",
    "name": "Bendición de daño",
    "icon": 12215,
    "range": [
      0.18,
      0.4
    ],
    "unit": false,
    "curve": "damageMult",
    "effects": [
      {
        "key": "damageMult",
        "ratio": 1
      }
    ]
  },
  "b_regen": {
    "id": "b_regen",
    "slot": "blessing",
    "name": "Bendición de regeneración",
    "icon": 12303,
    "range": [
      0.01,
      0.05
    ],
    "unit": false,
    "effects": [
      {
        "key": "regenPct5",
        "ratio": 1
      }
    ]
  },
  "b_cd": {
    "id": "b_cd",
    "slot": "blessing",
    "name": "Bendición de enfriamiento",
    "icon": 12220,
    "range": [
      0.04,
      0.1
    ],
    "unit": false,
    "curve": "haste",
    "effects": [
      {
        "key": "haste",
        "ratio": 1
      }
    ]
  },
  "b_lifesteal": {
    "id": "b_lifesteal",
    "slot": "blessing",
    "name": "Bendición vampírica",
    "icon": 12279,
    "range": [
      0.001,
      0.005
    ],
    "unit": false,
    "effects": [
      {
        "key": "lifesteal",
        "ratio": 1
      }
    ]
  },
  "b_double": {
    "id": "b_double",
    "slot": "blessing",
    "name": "Bendición de doble casteo",
    "icon": 12219,
    "range": [
      0.01,
      0.05
    ],
    "unit": false,
    "effects": [
      {
        "key": "doubleChance",
        "ratio": 1
      }
    ]
  },
  "b_plenty": {
    "id": "b_plenty",
    "slot": "blessing",
    "name": "Bendición de la abundancia",
    "icon": 12315,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "zenyMult",
        "ratio": 1
      },
      {
        "key": "discovery",
        "ratio": 1
      }
    ]
  },
  "b_cast": {
    "id": "b_cast",
    "slot": "blessing",
    "name": "Bendición de casteo",
    "icon": 717,
    "range": [
      0.04,
      0.1
    ],
    "unit": false,
    "effects": [
      {
        "key": "castHaste",
        "ratio": 1
      }
    ]
  },
  "b_area": {
    "id": "b_area",
    "slot": "blessing",
    "name": "Bendición de área",
    "icon": 715,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "areaMult",
        "ratio": 1
      }
    ]
  },
  "b_reach": {
    "id": "b_reach",
    "slot": "blessing",
    "name": "Bendición de alcance",
    "icon": 686,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "effects": [
      {
        "key": "reachMult",
        "ratio": 1
      }
    ]
  },
  "b_wisdom": {
    "id": "b_wisdom",
    "slot": "blessing",
    "name": "Bendición de la sabiduría",
    "icon": 7433,
    "range": [
      0.1,
      0.2
    ],
    "unit": false,
    "curve": "expMult",
    "effects": [
      {
        "key": "expMult",
        "ratio": 1
      }
    ]
  },
  "d_str": {
    "id": "d_str",
    "slot": "dish",
    "name": "Plato de STR",
    "icon": 12202,
    "range": [
      1,
      5
    ],
    "unit": true,
    "effects": [
      {
        "key": "str",
        "ratio": 1
      }
    ]
  },
  "d_agi": {
    "id": "d_agi",
    "slot": "dish",
    "name": "Plato de AGI",
    "icon": 12203,
    "range": [
      1,
      5
    ],
    "unit": true,
    "effects": [
      {
        "key": "agi",
        "ratio": 1
      }
    ]
  },
  "d_vit": {
    "id": "d_vit",
    "slot": "dish",
    "name": "Plato de VIT",
    "icon": 12207,
    "range": [
      1,
      5
    ],
    "unit": true,
    "effects": [
      {
        "key": "vit",
        "ratio": 1
      }
    ]
  },
  "d_int": {
    "id": "d_int",
    "slot": "dish",
    "name": "Plato de INT",
    "icon": 12204,
    "range": [
      1,
      5
    ],
    "unit": true,
    "effects": [
      {
        "key": "int",
        "ratio": 1
      }
    ]
  },
  "d_dex": {
    "id": "d_dex",
    "slot": "dish",
    "name": "Plato de DEX",
    "icon": 12205,
    "range": [
      1,
      5
    ],
    "unit": true,
    "effects": [
      {
        "key": "dex",
        "ratio": 1
      }
    ]
  },
  "d_luk": {
    "id": "d_luk",
    "slot": "dish",
    "name": "Plato de LUK",
    "icon": 12206,
    "range": [
      1,
      5
    ],
    "unit": true,
    "effects": [
      {
        "key": "luk",
        "ratio": 1
      }
    ]
  },
  "g_avarice": {
    "id": "g_avarice",
    "slot": "deity",
    "name": "Artefacto de la avaricia",
    "icon": 2630,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "zenyMult",
        "ratio": 0.01
      },
      {
        "key": "discovery",
        "ratio": 0.004
      }
    ]
  },
  "g_war": {
    "id": "g_war",
    "slot": "deity",
    "name": "Artefacto de la guerra",
    "icon": 1530,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "damageMult",
        "ratio": 0.01
      },
      {
        "key": "critChance",
        "ratio": 0.001
      }
    ]
  },
  "g_executioner": {
    "id": "g_executioner",
    "slot": "deity",
    "name": "Artefacto del verdugo",
    "icon": 1413,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "critChance",
        "ratio": 0.001
      },
      {
        "key": "critMult",
        "ratio": 0.01
      }
    ]
  },
  "g_might": {
    "id": "g_might",
    "slot": "deity",
    "name": "Artefacto de la fuerza",
    "icon": 2629,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "str",
        "ratio": 0.1
      },
      {
        "key": "doubleChance",
        "ratio": 0.002
      }
    ]
  },
  "g_thought": {
    "id": "g_thought",
    "slot": "deity",
    "name": "Artefacto del pensamiento",
    "icon": 6599,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "int",
        "ratio": 0.1
      },
      {
        "key": "castHaste",
        "ratio": 0.002
      }
    ]
  },
  "g_memory": {
    "id": "g_memory",
    "slot": "deity",
    "name": "Artefacto de la memoria",
    "icon": 6600,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "dex",
        "ratio": 0.1
      },
      {
        "key": "pierceChance",
        "ratio": 0.001
      },
      {
        "key": "ext.pierceNext",
        "ratio": 0.0025
      }
    ]
  },
  "g_bulwark": {
    "id": "g_bulwark",
    "slot": "deity",
    "name": "Artefacto del baluarte",
    "icon": 2357,
    "range": [
      10,
      20
    ],
    "unit": true,
    "late": true,
    "effects": [
      {
        "key": "armor",
        "ratio": 0.06
      },
      {
        "key": "maxHpPct",
        "ratio": 0.005
      }
    ]
  },
  "g_wind": {
    "id": "g_wind",
    "slot": "deity",
    "name": "Artefacto del viento",
    "icon": 2410,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "speedMult",
        "ratio": 0.005
      },
      {
        "key": "flee",
        "ratio": 0.003
      }
    ]
  },
  "g_life": {
    "id": "g_life",
    "slot": "deity",
    "name": "Artefacto de la vida",
    "icon": 2353,
    "range": [
      10,
      20
    ],
    "unit": true,
    "late": true,
    "effects": [
      {
        "key": "regen5",
        "ratio": 0.2
      },
      {
        "key": "maxHpPct",
        "ratio": 0.005
      }
    ]
  },
  "g_wisdom": {
    "id": "g_wisdom",
    "slot": "deity",
    "name": "Artefacto de la sabiduría",
    "icon": 7019,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "expMult",
        "ratio": 0.005
      },
      {
        "key": "discovery",
        "ratio": 0.004
      }
    ]
  },
  "g_binding": {
    "id": "g_binding",
    "slot": "deity",
    "name": "Artefacto de la atadura",
    "icon": 7058,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "areaMult",
        "ratio": 0.01
      },
      {
        "key": "damageMult",
        "ratio": 0.01
      }
    ]
  },
  "g_trickery": {
    "id": "g_trickery",
    "slot": "deity",
    "name": "Artefacto del engaño",
    "icon": 1262,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "flee",
        "ratio": 0.003
      },
      {
        "key": "ext.dodgeDmg",
        "ratio": 0.015
      }
    ]
  },
  "g_torment": {
    "id": "g_torment",
    "slot": "deity",
    "name": "Artefacto del tormento",
    "icon": 2678,
    "range": [
      10,
      20
    ],
    "unit": true,
    "effects": [
      {
        "key": "dotDmg",
        "ratio": 0.01
      },
      {
        "key": "damageMult",
        "ratio": 0.01
      }
    ]
  }
};
