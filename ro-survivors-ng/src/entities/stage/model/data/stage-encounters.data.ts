/** 選關預覽資料。來源為原作 qi／dg／jr，保留實際在關卡出現的怪物與顯示所需欄位。 */
interface StageEncounterDetails {
  readonly race?: string;
  readonly element?: string;
  readonly size?: string;
  readonly gear: readonly number[];
  readonly card?: number;
  readonly monsterAlias?: string;
  /** 原作魔物資料中有此魔物，但共用魔物目錄尚未收錄。 */
  readonly monster?: {
    readonly name: string;
    readonly level: number;
    readonly hp: number;
    readonly damage: number;
    readonly exp: number;
    readonly sprite?: string;
  };
}

export const STAGE_ENCOUNTERS: Readonly<Partial<Record<string, StageEncounterDetails>>> = {
  "angeling": {"race":"angel","element":"holy","size":"medium","gear":[2254,2324,2282],"card":4054},
  "argiope": {"race":"insect","element":"poison","size":"large","gear":[2406,2321],"card":4114},
  "argos": {"race":"insect","element":"poison","size":"large","gear":[2329,2406,2321],"card":4075},
  "baby_desert_wolf": {"race":"brute","element":"fire","size":"small","gear":[2306,13011],"card":4023},
  "bacsojin": {"race":"demihuman","element":"water","size":"large","gear":[2553,1663],"card":4372},
  "bigfoot": {"race":"brute","element":"earth","size":"large","gear":[2289],"card":4074},
  "bon_gun": {"race":"undead","element":"undead","size":"medium","gear":[5046],"card":4212},
  "cat_o_nine_tail": {"race":"demon","element":"fire","size":"small","gear":[1234,2603,5008],"card":4290},
  "chung_e": {"race":"demihuman","element":"neutral","size":"medium","gear":[2708,1221]},
  "coco": {"race":"brute","element":"earth","size":"small","gear":[2402,2502,2296],"card":4041},
  "condor": {"race":"brute","element":"wind","size":"medium","gear":[1702],"card":4015},
  "cornutus": {"race":"fish","element":"water","size":"small","gear":[2102],"card":4061},
  "cramp": {"race":"brute","element":"poison","size":"small","gear":[2616],"card":4296},
  "creamy": {"race":"insect","element":"wind","size":"small","gear":[2321,2207],"card":4040},
  "dancing_dragon": {"race":"dragon","element":"wind","size":"medium","gear":[2526,18893,13030,1724]},
  "deviace": {"race":"fish","element":"water","size":"medium","gear":[2205,2424,2505],"card":4125},
  "deviling": {"race":"demon","element":"shadow","size":"medium","gear":[2255],"card":4174},
  "dokebi": {"race":"demon","element":"shadow","size":"small","gear":[1517,1613],"card":4098},
  "dragon_fly": {"race":"insect","element":"wind","size":"small","gear":[2607,2245],"card":4179},
  "dragon_tail": {"race":"insect","element":"wind","size":"medium","gear":[2207,2226],"card":4178},
  "drainliar": {"race":"brute","element":"shadow","size":"small","gear":[2286],"card":4069},
  "drake": {"race":"undead","element":"undead","size":"medium","gear":[1125,1127,1128,5019,1135,1189],"card":4137},
  "drops": {"race":"plant","element":"fire","size":"medium","gear":[1602],"card":4004},
  "eclipse": {"race":"brute","element":"neutral","size":"medium","gear":[2355,2250],"card":4266},
  "eddga": {"race":"brute","element":"fire","size":"large","gear":[1258,2268,1133,13046],"card":4123},
  "elder_willow": {"race":"plant","element":"fire","size":"medium","gear":[2329],"card":4052},
  "fabre": {"race":"insect","element":"earth","size":"small","gear":[1502],"card":4002},
  "familiar": {"race":"brute","element":"shadow","size":"small","gear":[1105,2209],"card":4020},
  "flora": {"race":"plant","element":"earth","size":"large","gear":[2253,2291],"card":4080},
  "gef_argiope": {"race":"insect","element":"poison","size":"large","gear":[2607,2252],"card":4114},
  "ghostring": {"race":"demon","element":"ghost","size":"medium","gear":[2274,2336],"card":4047},
  "goblin_1": {"race":"demihuman","element":"wind","size":"medium","gear":[1158,2335,2297],"card":95061},
  "goblin_1_t": {"monsterAlias":"goblin_1","gear":[1126,2305],"card":95061},
  "goblin_2": {"race":"demihuman","element":"fire","size":"medium","gear":[1158,5010,2297,2314],"card":95062},
  "goblin_2_t": {"monsterAlias":"goblin_2","gear":[1407,1302],"card":95062},
  "goblin_3": {"race":"demihuman","element":"poison","size":"medium","gear":[5088,2275,2505,2280],"card":95063},
  "goblin_3_t": {"monsterAlias":"goblin_3","gear":[1163,2605],"card":95063},
  "goblin_4": {"race":"demihuman","element":"earth","size":"medium","gear":[5087,1508,2263,2314,2251],"card":95064},
  "goblin_4_t": {"monsterAlias":"goblin_4","gear":[2124],"card":95064},
  "goblin_5": {"race":"demihuman","element":"water","size":"medium","gear":[1607,5089,2505,2320],"card":95065},
  "goblin_5_t": {"monsterAlias":"goblin_5","gear":[2511],"card":95065},
  "goblin_archer": {"race":"demihuman","element":"poison","size":"small","gear":[1704,2411,2297,2214],"card":4157},
  "goblin_archer_t": {"monsterAlias":"goblin_archer","gear":[2268],"card":4157},
  "goblin_king": {"race":"demihuman","element":"wind","size":"medium","gear":[2235,1460],"card":300297},
  "goblin_king_t": {"monster":{"name":"Goblin King","level":40,"hp":10000000,"damage":100,"exp":2000,"sprite":"goblin_king"},"race":"demihuman","element":"wind","size":"medium","gear":[2235,1107,1207,2265,1228,1377,2619,1460],"card":300297},
  "goblin_leader": {"race":"demihuman","element":"wind","size":"medium","gear":[5090,2617,5113],"card":4155},
  "goblin_steam": {"monster":{"name":"Goblin Steamrider","level":35,"hp":5080,"damage":44.4,"exp":25.2,"sprite":"steam_goblin"},"race":"demihuman","element":"wind","size":"medium","gear":[1508,2205,2307],"card":4156},
  "golden_thief_bug": {"race":"insect","element":"fire","size":"large","gear":[2610,2246,1524],"card":4128},
  "greatest_general": {"race":"formless","element":"fire","size":"medium","gear":[2272],"card":4283},
  "high_orc": {"race":"demihuman","element":"fire","size":"large","gear":[]},
  "hornet": {"race":"insect","element":"wind","size":"small","gear":[1208],"card":4019},
  "horong": {"race":"formless","element":"fire","size":"small","gear":[1351,13151,2107],"card":4103},
  "hydra": {"race":"plant","element":"water","size":"small","gear":[1704,13104,2201],"card":4035},
  "hyegun": {"race":"undead","element":"undead","size":"medium","gear":[2406],"card":4328},
  "iron_fist": {"race":"insect","element":"neutral","size":"medium","gear":[13152,2359,1277],"card":4239},
  "kapha": {"race":"fish","element":"water","size":"medium","gear":[2323,2108,1518],"card":4287},
  "king_dramoh": {"race":"fish","element":"water","size":"large","gear":[2104,2235,2603],"card":4524},
  "kobold": {"race":"demihuman","element":"wind","size":"medium","gear":[2104,1416],"card":4091},
  "kobold_2": {"race":"demihuman","element":"poison","size":"medium","gear":[2114,1452],"card":95092},
  "kobold_3": {"race":"demihuman","element":"fire","size":"medium","gear":[1355,2316],"card":95093},
  "kobold_archer": {"race":"demihuman","element":"fire","size":"small","gear":[1718,2604],"card":4292},
  "kobold_axe": {"race":"demihuman","element":"wind","size":"medium","gear":[5017,1452],"card":4091},
  "kobold_hammer": {"race":"demihuman","element":"poison","size":"medium","gear":[2260,1355],"card":95093},
  "kobold_leader": {"race":"demihuman","element":"wind","size":"medium","gear":[1416,1613],"card":4291},
  "kobold_mace": {"race":"demihuman","element":"fire","size":"medium","gear":[2110,1513],"card":95092},
  "kraken": {"monster":{"name":"Kraken","level":20,"hp":280000,"damage":62,"exp":1000},"race":"fish","element":"water","size":"large","gear":[2205,2509,1460,2235],"card":4525},
  "kukre": {"race":"fish","element":"water","size":"small","gear":[2503,2405],"card":4027},
  "leaf_cat": {"race":"brute","element":"earth","size":"small","gear":[18677,2403,1218],"card":4195},
  "live_peach_tree": {"race":"plant","element":"earth","size":"medium","gear":[2666,18713],"card":4217},
  "lunatic": {"race":"brute","element":"neutral","size":"small","gear":[2262],"card":4006},
  "mandragora": {"race":"plant","element":"earth","size":"medium","gear":[1405],"card":4030},
  "marina": {"race":"plant","element":"water","size":"small","gear":[1604,2607],"card":4055},
  "marine_sphere": {"race":"plant","element":"water","size":"small","gear":[2605],"card":4084},
  "marse": {"race":"fish","element":"water","size":"small","gear":[2205],"card":4095},
  "mastering": {"race":"plant","element":"water","size":"medium","gear":[2116,5035,2257],"card":4197},
  "merman": {"race":"demihuman","element":"water","size":"medium","gear":[1460,2205],"card":4199},
  "moonlight": {"race":"demon","element":"fire","size":"medium","gear":[1525,1234,1648,1477],"card":4131},
  "munak": {"race":"undead","element":"undead","size":"medium","gear":[2305,2404,2264,2337],"card":4090},
  "nine_tail": {"race":"brute","element":"fire","size":"medium","gear":[2505,1711,2605],"card":4159},
  "obeaune": {"race":"fish","element":"water","size":"medium","gear":[2607],"card":4093},
  "orc_lady": {"race":"demihuman","element":"earth","size":"medium","gear":[]},
  "orc_skeleton": {"race":"undead","element":"undead","size":"medium","gear":[],"card":4085},
  "orc_warrior": {"race":"demihuman","element":"earth","size":"medium","gear":[],"card":4066},
  "osiris": {"race":"undead","element":"undead","size":"medium","gear":[],"card":4144},
  "penomena": {"race":"fish","element":"poison","size":"medium","gear":[2308,2505,2406],"card":4314},
  "petite": {"race":"dragon","element":"earth","size":"medium","gear":[1416,2330],"card":4118},
  "petite_sky": {"race":"dragon","element":"wind","size":"medium","gear":[2276,5012],"card":4120},
  "phen": {"race":"fish","element":"water","size":"medium","gear":[2424],"card":4077},
  "picky": {"race":"brute","element":"fire","size":"small","gear":[2302],"card":4008},
  "pirate_skel": {"race":"undead","element":"undead","size":"medium","gear":[2211,1104,2287],"card":4073},
  "plankton": {"race":"plant","element":"water","size":"small","gear":[2615],"card":4024},
  "poison_spore": {"race":"plant","element":"poison","size":"medium","gear":[2221],"card":4048},
  "poporing": {"race":"plant","element":"poison","size":"medium","gear":[],"card":4033},
  "poring": {"race":"plant","element":"water","size":"medium","gear":[1202,2102],"card":4001},
  "rice_cake_boy": {"race":"formless","element":"neutral","size":"small","gear":[18753]},
  "rocker": {"race":"insect","element":"earth","size":"medium","gear":[1402,2298],"card":4021},
  "roda_frog": {"race":"fish","element":"water","size":"medium","gear":[2424],"card":4014},
  "savage_babe": {"race":"brute","element":"earth","size":"small","gear":[1302],"card":4017},
  "skel_archer": {"race":"undead","element":"undead","size":"medium","gear":[1708,2285],"card":4094},
  "skel_soldier": {"race":"undead","element":"undead","size":"medium","gear":[1216,1214],"card":4086},
  "skeleton": {"race":"undead","element":"undead","size":"medium","gear":[1505,2609],"card":4025},
  "skeleton_general": {"race":"undead","element":"undead","size":"medium","gear":[1219,1220,2274],"card":4221},
  "smokie": {"race":"brute","element":"earth","size":"small","gear":[2213],"card":4044},
  "snake": {"race":"brute","element":"earth","size":"medium","gear":[1117],"card":4037},
  "sohee": {"race":"demon","element":"water","size":"medium","gear":[2504,2277],"card":4100},
  "spore": {"race":"plant","element":"water","size":"medium","gear":[2220],"card":4022},
  "spring_rabbit": {"race":"brute","element":"earth","size":"medium","gear":[18725],"card":4227},
  "stone_shooter": {"race":"plant","element":"fire","size":"medium","gear":[2328,1707,1710],"card":4225},
  "strouf": {"race":"fish","element":"water","size":"large","gear":[1460,2424,2603],"card":4111},
  "sword_fish": {"race":"fish","element":"water","size":"large","gear":[1117,2257],"card":4089},
  "tarou": {"race":"brute","element":"shadow","size":"small","gear":[2288],"card":4028},
  "tarou_bite": {"race":"brute","element":"shadow","size":"small","gear":[2292,2627,2620]},
  "tarou_burrow": {"race":"brute","element":"shadow","size":"small","gear":[2292,2627,2620]},
  "tarou_plague": {"race":"brute","element":"shadow","size":"small","gear":[2292,2627,2620]},
  "the_paper": {"race":"formless","element":"neutral","size":"medium","gear":[28560,2700,1612],"card":4172},
  "thief_bug": {"race":"insect","element":"neutral","size":"small","gear":[2303,2304],"card":4016},
  "thief_bug_egg": {"race":"insect","element":"shadow","size":"small","gear":[2102],"card":4012},
  "thief_bug_female": {"race":"insect","element":"shadow","size":"medium","gear":[1108],"card":4026},
  "toad": {"race":"fish","element":"water","size":"medium","gear":[2244,2424],"card":4306},
  "vadon": {"race":"fish","element":"water","size":"small","gear":[2104],"card":4049},
  "vagabond_wolf": {"race":"brute","element":"earth","size":"medium","gear":[2248],"card":4183},
  "vocal": {"race":"insect","element":"earth","size":"medium","gear":[2420,2247],"card":4211},
  "wanderer": {"race":"demon","element":"wind","size":"medium","gear":[20813,1166,13420],"card":4210},
  "whisper": {"race":"demon","element":"ghost","size":"small","gear":[2333],"card":4102},
  "willow": {"race":"plant","element":"earth","size":"medium","gear":[2103,1610],"card":4010},
  "wolf": {"race":"brute","element":"earth","size":"medium","gear":[2308],"card":4029},
  "wooden_golem": {"race":"plant","element":"neutral","size":"large","gear":[2399,1479],"card":4259},
  "worm_tail": {"race":"plant","element":"earth","size":"medium","gear":[1408],"card":4034},
  "zombie": {"race":"undead","element":"undead","size":"medium","gear":[2212,2608],"card":4038},
};

/** 季節活動（花燈節）轉蛋球卡片掉落表（來源：main-B5fPZH1M.js `Xl` / `Xs` / `Fc` / `oR`）。 */
export interface FestivalBallCardSource {
  readonly ballIndex: 0 | 1 | 2;
  readonly itemId: number;
  readonly nameKey: string;
  readonly cardIds: readonly number[];
}

export const FESTIVAL_BALL_CARD_SOURCES: readonly FestivalBallCardSource[] = [
  { ballIndex: 0, itemId: 25761, nameKey: 'Bola del Festival', cardIds: [4210, 4259, 4227, 4217] },
  { ballIndex: 1, itemId: 25764, nameKey: 'Bola de White Lady', cardIds: [4372] },
  { ballIndex: 2, itemId: 25759, nameKey: 'Bola de Evil Snake Lord', cardIds: [4330] },
] as const;
