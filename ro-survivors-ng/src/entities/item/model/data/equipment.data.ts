/**
 * 完整裝備目錄與稀有隱性加成靜態資料（共 306 件裝備、221 筆隱性加成對應）。
 * 來源：ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js 及 assets/manifest.json
 * 識別名稱：Lo (bg), dm (br), YO, XO, YX (bm), manifest.items
 */

import type { EquipmentDefinition, RareImplicitDefinition } from '../types';

/** 稀有裝備階級隱性加成定義表（對應 bundle YO，共 27 種） */
export const RARE_IMPLICIT_DEFINITIONS: Readonly<Record<string, RareImplicitDefinition>> = {
  "str": {
    "key": "str",
    "stat": "str",
    "baseValue": 1
  },
  "agi": {
    "key": "agi",
    "stat": "agi",
    "baseValue": 1
  },
  "vit": {
    "key": "vit",
    "stat": "vit",
    "baseValue": 1
  },
  "int": {
    "key": "int",
    "stat": "int",
    "baseValue": 1
  },
  "dex": {
    "key": "dex",
    "stat": "dex",
    "baseValue": 1
  },
  "luk": {
    "key": "luk",
    "stat": "luk",
    "baseValue": 1
  },
  "crit": {
    "key": "crit",
    "stat": "critChance",
    "baseValue": 0.01
  },
  "flee": {
    "key": "flee",
    "stat": "flee",
    "baseValue": 0.01
  },
  "cd": {
    "key": "cd",
    "stat": "haste",
    "baseValue": 0.01
  },
  "spd": {
    "key": "spd",
    "stat": "speedMult",
    "baseValue": 0.01
  },
  "area": {
    "key": "area",
    "stat": "areaMult",
    "baseValue": 0.01
  },
  "cast": {
    "key": "cast",
    "stat": "castHaste",
    "baseValue": 0.01
  },
  "hp": {
    "key": "hp",
    "stat": "maxHp",
    "baseValue": 5
  },
  "armor": {
    "key": "armor",
    "stat": "armor",
    "baseValue": 0.4
  },
  "dr": {
    "key": "dr",
    "stat": "damageReduction",
    "baseValue": 0.01
  },
  "regen": {
    "key": "regen",
    "stat": "regen",
    "baseValue": 0.1
  },
  "critDmg": {
    "key": "critDmg",
    "stat": "critMult",
    "baseValue": 0.03
  },
  "stun": {
    "key": "stun",
    "stat": "stunChance",
    "baseValue": 0.01
  },
  "boss": {
    "key": "boss",
    "stat": "bossUndeadMult",
    "baseValue": 0.03
  },
  "dot": {
    "key": "dot",
    "stat": "dotDmg",
    "baseValue": 0.03
  },
  "reach": {
    "key": "reach",
    "stat": "reachMult",
    "baseValue": 0.02
  },
  "proj": {
    "key": "proj",
    "stat": "projSpeedMult",
    "baseValue": 0.03
  },
  "zeny": {
    "key": "zeny",
    "stat": "zenyMult",
    "baseValue": 0.03
  },
  "pickup": {
    "key": "pickup",
    "stat": "pickupRadius",
    "baseValue": 3.9
  },
  "potion": {
    "key": "potion",
    "stat": "potionMult",
    "baseValue": 0.05
  },
  "lowHp": {
    "key": "lowHp",
    "stat": "lowHpDamage",
    "baseValue": 0.03
  },
  "discovery": {
    "key": "discovery",
    "stat": "discovery",
    "baseValue": 0.03
  }
};

/** 裝備 ID -> 稀有階級隱性加成鍵值清單（對應 bundle XO，共 221 件） */
export const RARE_IMPLICIT_MAP: Readonly<Record<number, readonly string[]>> = {
  "1104": [
    "area"
  ],
  "1105": [
    "area"
  ],
  "1108": [
    "armor"
  ],
  "1110": [
    "crit"
  ],
  "1117": [
    "crit"
  ],
  "1118": [
    "boss"
  ],
  "1125": [
    "cd"
  ],
  "1126": [
    "cd"
  ],
  "1127": [
    "spd"
  ],
  "1128": [
    "int"
  ],
  "1133": [
    "dot"
  ],
  "1135": [
    "str",
    "armor"
  ],
  "1158": [
    "area"
  ],
  "1163": [
    "area"
  ],
  "1166": [
    "boss"
  ],
  "1189": [
    "str"
  ],
  "1202": [
    "cd"
  ],
  "1207": [
    "flee"
  ],
  "1208": [
    "flee"
  ],
  "1209": [
    "cd"
  ],
  "1210": [
    "crit"
  ],
  "1213": [
    "spd"
  ],
  "1214": [
    "crit"
  ],
  "1216": [
    "crit"
  ],
  "1217": [
    "crit"
  ],
  "1218": [
    "agi"
  ],
  "1219": [
    "critDmg"
  ],
  "1220": [
    "critDmg"
  ],
  "1221": [
    "str"
  ],
  "1234": [
    "cd"
  ],
  "1258": [
    "dot"
  ],
  "1277": [
    "crit"
  ],
  "1302": [
    "str"
  ],
  "1351": [
    "area"
  ],
  "1352": [
    "str"
  ],
  "1355": [
    "stun"
  ],
  "1402": [
    "proj"
  ],
  "1405": [
    "reach"
  ],
  "1407": [
    "reach"
  ],
  "1408": [
    "reach"
  ],
  "1409": [
    "proj"
  ],
  "1416": [
    "regen"
  ],
  "1452": [
    "stun"
  ],
  "1460": [
    "area"
  ],
  "1461": [
    "regen"
  ],
  "1477": [
    "boss"
  ],
  "1479": [
    "lowHp"
  ],
  "1502": [
    "stun"
  ],
  "1504": [
    "boss"
  ],
  "1505": [
    "critDmg"
  ],
  "1506": [
    "stun"
  ],
  "1508": [
    "stun"
  ],
  "1511": [
    "stun"
  ],
  "1513": [
    "crit"
  ],
  "1517": [
    "str"
  ],
  "1518": [
    "crit"
  ],
  "1524": [
    "boss"
  ],
  "1525": [
    "reach"
  ],
  "1602": [
    "cast"
  ],
  "1604": [
    "int"
  ],
  "1607": [
    "cast"
  ],
  "1610": [
    "int"
  ],
  "1612": [
    "cd"
  ],
  "1613": [
    "str"
  ],
  "1648": [
    "int",
    "dex"
  ],
  "1663": [
    "cast"
  ],
  "1702": [
    "proj"
  ],
  "1704": [
    "cd"
  ],
  "1707": [
    "proj"
  ],
  "1708": [
    "critDmg"
  ],
  "1710": [
    "spd"
  ],
  "1711": [
    "dex"
  ],
  "1718": [
    "proj"
  ],
  "1724": [
    "critDmg"
  ],
  "2102": [
    "armor"
  ],
  "2103": [
    "hp"
  ],
  "2104": [
    "hp"
  ],
  "2107": [
    "dr"
  ],
  "2108": [
    "regen"
  ],
  "2110": [
    "dr"
  ],
  "2114": [
    "armor"
  ],
  "2116": [
    "regen"
  ],
  "2124": [
    "hp"
  ],
  "2201": [
    "flee"
  ],
  "2205": [
    "armor"
  ],
  "2207": [
    "dr"
  ],
  "2209": [
    "dr"
  ],
  "2211": [
    "hp"
  ],
  "2212": [
    "crit"
  ],
  "2213": [
    "spd"
  ],
  "2214": [
    "discovery"
  ],
  "2220": [
    "hp"
  ],
  "2221": [
    "hp"
  ],
  "2226": [
    "armor"
  ],
  "2227": [
    "hp"
  ],
  "2235": [
    "int"
  ],
  "2244": [
    "dr"
  ],
  "2245": [
    "luk"
  ],
  "2246": [
    "armor",
    "zeny"
  ],
  "2247": [
    "luk"
  ],
  "2248": [
    "dex"
  ],
  "2250": [
    "cd"
  ],
  "2251": [
    "regen"
  ],
  "2252": [
    "int"
  ],
  "2253": [
    "luk"
  ],
  "2254": [
    "agi",
    "luk"
  ],
  "2255": [
    "str"
  ],
  "2257": [
    "regen"
  ],
  "2260": [
    "int"
  ],
  "2262": [
    "luk"
  ],
  "2263": [
    "flee"
  ],
  "2264": [
    "dr"
  ],
  "2265": [
    "dr"
  ],
  "2268": [
    "dr"
  ],
  "2272": [
    "stun"
  ],
  "2274": [
    "agi"
  ],
  "2275": [
    "crit"
  ],
  "2276": [
    "crit"
  ],
  "2277": [
    "potion"
  ],
  "2280": [
    "agi"
  ],
  "2282": [
    "dr"
  ],
  "2285": [
    "dex"
  ],
  "2286": [
    "dex"
  ],
  "2287": [
    "str"
  ],
  "2288": [
    "stun"
  ],
  "2289": [
    "dr"
  ],
  "2291": [
    "flee"
  ],
  "2292": [
    "dr"
  ],
  "2296": [
    "discovery"
  ],
  "2297": [
    "lowHp"
  ],
  "2298": [
    "pickup"
  ],
  "2302": [
    "hp"
  ],
  "2303": [
    "armor"
  ],
  "2304": [
    "armor"
  ],
  "2305": [
    "spd"
  ],
  "2306": [
    "spd"
  ],
  "2307": [
    "dr"
  ],
  "2308": [
    "flee"
  ],
  "2314": [
    "armor"
  ],
  "2316": [
    "str",
    "armor"
  ],
  "2320": [
    "discovery"
  ],
  "2321": [
    "dr"
  ],
  "2322": [
    "cast"
  ],
  "2323": [
    "cast"
  ],
  "2324": [
    "regen"
  ],
  "2328": [
    "regen"
  ],
  "2329": [
    "armor"
  ],
  "2330": [
    "dex"
  ],
  "2333": [
    "cast"
  ],
  "2335": [
    "agi"
  ],
  "2336": [
    "agi"
  ],
  "2337": [
    "agi"
  ],
  "2355": [
    "dr"
  ],
  "2359": [
    "flee"
  ],
  "2399": [
    "agi"
  ],
  "2402": [
    "spd"
  ],
  "2403": [
    "flee"
  ],
  "2404": [
    "spd"
  ],
  "2405": [
    "armor"
  ],
  "2406": [
    "armor"
  ],
  "2411": [
    "hp"
  ],
  "2420": [
    "hp"
  ],
  "2424": [
    "regen"
  ],
  "2502": [
    "armor"
  ],
  "2503": [
    "regen"
  ],
  "2504": [
    "regen"
  ],
  "2505": [
    "dr"
  ],
  "2506": [
    "hp"
  ],
  "2509": [
    "vit"
  ],
  "2511": [
    "flee"
  ],
  "2526": [
    "armor"
  ],
  "2527": [
    "dr"
  ],
  "2553": [
    "flee"
  ],
  "2603": [
    "vit"
  ],
  "2604": [
    "dex"
  ],
  "2605": [
    "agi"
  ],
  "2607": [
    "cd"
  ],
  "2608": [
    "luk"
  ],
  "2609": [
    "lowHp"
  ],
  "2610": [
    "zeny"
  ],
  "2615": [
    "armor"
  ],
  "2616": [
    "crit"
  ],
  "2617": [
    "luk"
  ],
  "2620": [
    "flee"
  ],
  "2623": [
    "hp"
  ],
  "2625": [
    "spd"
  ],
  "2626": [
    "crit"
  ],
  "2627": [
    "hp"
  ],
  "2666": [
    "str"
  ],
  "2700": [
    "lowHp"
  ],
  "2708": [
    "dot"
  ],
  "2715": [
    "dot"
  ],
  "2986": [
    "dex"
  ],
  "5008": [
    "regen"
  ],
  "5010": [
    "str"
  ],
  "5012": [
    "discovery"
  ],
  "5017": [
    "dr"
  ],
  "5019": [
    "vit"
  ],
  "5035": [
    "luk"
  ],
  "5046": [
    "vit"
  ],
  "5087": [
    "crit"
  ],
  "5088": [
    "flee"
  ],
  "5089": [
    "critDmg"
  ],
  "5090": [
    "boss"
  ],
  "5113": [
    "dot"
  ],
  "5167": [
    "lowHp"
  ],
  "13011": [
    "int"
  ],
  "13030": [
    "boss"
  ],
  "13046": [
    "dot"
  ],
  "13104": [
    "critDmg"
  ],
  "13151": [
    "crit"
  ],
  "13152": [
    "critDmg"
  ],
  "13420": [
    "str",
    "area"
  ],
  "13435": [
    "area"
  ],
  "18677": [
    "regen"
  ],
  "18713": [
    "flee"
  ],
  "18725": [
    "potion"
  ],
  "18753": [
    "luk"
  ],
  "18893": [
    "dr"
  ],
  "20813": [
    "regen"
  ],
  "28560": [
    "cd"
  ]
};

/** 全部靜態裝備定義表（對應 bundle Lo / bg，共 306 件） */
export const EQUIPMENT_CATALOG: Readonly<Record<number, EquipmentDefinition>> = {
  "1101": {
    "id": 1101,
    "name": "長劍",
    "englishName": "Sword",
    "icon": "items/1101.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true,
    "jobs": [
      "swordsman"
    ],
    "wtype": "검"
  },
  "1104": {
    "id": 1104,
    "name": "圓月刀",
    "englishName": "Falchion",
    "icon": "items/1104.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 39,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 2
    },
    "jobs": [
      "merchant",
      "swordsman",
      "thief"
    ],
    "wtype": "검"
  },
  "1105": {
    "id": 1105,
    "name": "圓月刀",
    "englishName": "Falchion",
    "icon": "items/1105.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 39,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 2
    },
    "jobs": [
      "merchant",
      "swordsman",
      "thief"
    ],
    "wtype": "검"
  },
  "1107": {
    "id": 1107,
    "name": "厚刃劍",
    "englishName": "Blade",
    "icon": "items/1107.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "jobs": [
      "swordsman"
    ],
    "wtype": "검"
  },
  "1108": {
    "id": 1108,
    "name": "厚刃劍",
    "englishName": "Blade",
    "icon": "items/1108.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 53,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 2
    },
    "jobs": [
      "merchant",
      "swordsman",
      "thief"
    ],
    "wtype": "검"
  },
  "1110": {
    "id": 1110,
    "name": "擊刺長劍",
    "englishName": "Rapier",
    "icon": "items/1110.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 70,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 14
    },
    "jobs": [
      "swordsman",
      "thief"
    ],
    "wtype": "검"
  },
  "1117": {
    "id": 1117,
    "name": "武士刀",
    "englishName": "Katana",
    "icon": "items/1117.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 60,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 4
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손검"
  },
  "1118": {
    "id": 1118,
    "name": "武士刀",
    "englishName": "Katana",
    "icon": "items/1118.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 60,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 4
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손검"
  },
  "1124": {
    "id": 1124,
    "name": "獸人刀",
    "englishName": "Orcish Sword",
    "icon": "items/1124.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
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
    ],
    "rare": true,
    "jobs": [
      "swordsman"
    ],
    "wtype": "검"
  },
  "1125": {
    "id": 1125,
    "name": "圓柄馬刀",
    "englishName": "Ring Pommel Saber",
    "icon": "items/1125.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 100,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 14
    },
    "jobs": [
      "merchant",
      "swordsman",
      "thief"
    ],
    "wtype": "검"
  },
  "1126": {
    "id": 1126,
    "name": "騎兵之劍",
    "englishName": "Saber",
    "icon": "items/1126.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "jobs": [
      "swordsman"
    ],
    "wtype": "검"
  },
  "1127": {
    "id": 1127,
    "name": "騎兵之劍",
    "englishName": "Saber",
    "icon": "items/1127.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 115,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 27
    },
    "jobs": [
      "merchant",
      "swordsman",
      "thief"
    ],
    "wtype": "검"
  },
  "1128": {
    "id": 1128,
    "name": "海東劍",
    "englishName": "Haedong Gum",
    "icon": "items/1128.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 120,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 27
    },
    "jobs": [
      "merchant",
      "swordsman",
      "thief"
    ],
    "wtype": "검"
  },
  "1131": {
    "id": 1131,
    "name": "水靈之刀",
    "englishName": "Ice Falchion",
    "icon": "items/1131.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 冷卻縮減"
      }
    ],
    "rare": true,
    "jobs": [
      "swordsman"
    ],
    "wtype": "검"
  },
  "1133": {
    "id": 1133,
    "name": "火靈之劍",
    "englishName": "Fire Brand",
    "icon": "items/1133.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 100,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 40
    },
    "rare": true,
    "jobs": [
      "swordsman"
    ],
    "wtype": "검"
  },
  "1135": {
    "id": 1135,
    "name": "狂擊之劍",
    "englishName": "Cutlus",
    "icon": "items/1135.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 150,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 40
    },
    "jobs": [
      "merchant",
      "swordsman",
      "thief"
    ],
    "wtype": "검"
  },
  "1138": {
    "id": 1138,
    "name": "妖劍 弒光",
    "englishName": "Mysteltainn",
    "icon": "items/1138.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.15
          }
        ],
        "text": "+15% 傷害"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.1
          }
        ],
        "text": "+10% 對頭目與不死族傷害"
      }
    ],
    "rare": true,
    "jobs": [
      "swordsman"
    ],
    "wtype": "검"
  },
  "1152": {
    "id": 1152,
    "name": "雙手劍",
    "englishName": "Slayer",
    "icon": "items/1152.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 90,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 18
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손검"
  },
  "1158": {
    "id": 1158,
    "name": "Two-Handed Sword",
    "englishName": "Two-Handed Sword",
    "icon": "items/1158.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 160,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 33
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손검"
  },
  "1163": {
    "id": 1163,
    "name": "十字巨劍",
    "englishName": "Claymore",
    "icon": "items/1163.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손검"
  },
  "1166": {
    "id": 1166,
    "name": "龍牙劍",
    "englishName": "Dragon Slayer",
    "icon": "items/1166.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 150,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 48
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손검"
  },
  "1189": {
    "id": 1189,
    "name": "克拉斯拿雅劍",
    "englishName": "Krasnaya",
    "icon": "items/1189.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 200,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 50
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손검"
  },
  "1201": {
    "id": 1201,
    "name": "短劍",
    "englishName": "Knife",
    "icon": "items/1201.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true,
    "jobs": [
      "thief",
      "ninja"
    ],
    "wtype": "단검"
  },
  "1202": {
    "id": 1202,
    "name": "短劍",
    "englishName": "Knife",
    "icon": "items/1202.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 17,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 1
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1207": {
    "id": 1207,
    "name": "笨拙短劍",
    "englishName": "Main Gauche",
    "icon": "items/1207.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 43,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 1
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1208": {
    "id": 1208,
    "name": "笨拙短劍",
    "englishName": "Main Gauche",
    "icon": "items/1208.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 43,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 1
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1209": {
    "id": 1209,
    "name": "笨拙短劍",
    "englishName": "Main Gauche",
    "icon": "items/1209.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 43,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 1
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1210": {
    "id": 1210,
    "name": "德克短劍",
    "englishName": "Dirk",
    "icon": "items/1210.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 59,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 12
    },
    "jobs": [
      "thief"
    ],
    "wtype": "단검"
  },
  "1213": {
    "id": 1213,
    "name": "大駒短劍",
    "englishName": "Dagger",
    "icon": "items/1213.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 73,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 12
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1214": {
    "id": 1214,
    "name": "大駒短劍",
    "englishName": "Dagger",
    "icon": "items/1214.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 73,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 12
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1216": {
    "id": 1216,
    "name": "雙刃短劍",
    "englishName": "Stiletto",
    "icon": "items/1216.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 87,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 12
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1217": {
    "id": 1217,
    "name": "雙刃短劍",
    "englishName": "Stiletto",
    "icon": "items/1217.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 87,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 12
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1218": {
    "id": 1218,
    "name": "雙刃短劍",
    "englishName": "Stiletto",
    "icon": "items/1218.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 87,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 12
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1219": {
    "id": 1219,
    "name": "長柄短劍",
    "englishName": "Gladius",
    "icon": "items/1219.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 105,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 24
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1220": {
    "id": 1220,
    "name": "長柄短劍",
    "englishName": "Gladius",
    "icon": "items/1220.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 105,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 24
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1221": {
    "id": 1221,
    "name": "長柄短劍",
    "englishName": "Gladius",
    "icon": "items/1221.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 105,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 24
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "1222": {
    "id": 1222,
    "name": "大馬士革短劍",
    "englishName": "Damascus",
    "icon": "items/1222.png",
    "slot": "weapon",
    "cardSlots": 1,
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
            "value": 0.04
          }
        ],
        "text": "+4% 爆擊"
      }
    ],
    "rare": true,
    "jobs": [
      "thief",
      "ninja"
    ],
    "wtype": "단검"
  },
  "1228": {
    "id": 1228,
    "name": "戰鬥短劍",
    "englishName": "Combat Knife",
    "icon": "items/1228.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "jobs": [
      "thief",
      "ninja"
    ],
    "wtype": "단검"
  },
  "1234": {
    "id": 1234,
    "name": "月靈短劍",
    "englishName": "Moonlight Sword",
    "icon": "items/1234.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 50,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 36
    },
    "jobs": [
      "thief",
      "ninja"
    ],
    "wtype": "단검"
  },
  "1250": {
    "id": 1250,
    "name": "拳刃",
    "englishName": "Jur",
    "icon": "items/1250.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.07
          }
        ],
        "text": "+7% 傷害"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.05
          }
        ],
        "text": "+5% 爆擊"
      }
    ],
    "jobs": [
      "thief"
    ],
    "wtype": "단검"
  },
  "1252": {
    "id": 1252,
    "name": "卡塔勒拳刃",
    "englishName": "Katar",
    "icon": "items/1252.png",
    "slot": "weapon",
    "cardSlots": 3,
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
            "value": 0.04
          }
        ],
        "text": "+4% 爆擊"
      }
    ],
    "jobs": [
      "assassin"
    ],
    "wtype": "카타르"
  },
  "1253": {
    "id": 1253,
    "name": "卡塔勒拳刃",
    "englishName": "Katar",
    "icon": "items/1253.png",
    "slot": "weapon",
    "cardSlots": 2,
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
            "value": 0.06
          }
        ],
        "text": "+6% 爆擊"
      }
    ],
    "jobs": [
      "thief"
    ],
    "wtype": "단검"
  },
  "1254": {
    "id": 1254,
    "name": "秘刃 闇嘯",
    "englishName": "Jamadhar",
    "icon": "items/1254.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "doubleChance",
            "value": 0.03
          }
        ],
        "text": "+3% 雙重詠唱"
      }
    ],
    "jobs": [
      "assassin"
    ],
    "wtype": "카타르"
  },
  "1256": {
    "id": 1256,
    "name": "冰靈拳刃",
    "englishName": "Katar of Cold Icicle",
    "icon": "items/1256.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 冷卻縮減"
      }
    ],
    "jobs": [
      "assassin"
    ],
    "wtype": "카타르"
  },
  "1258": {
    "id": 1258,
    "name": "火靈拳刃",
    "englishName": "Katar of Raging Blaze",
    "icon": "items/1258.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 105,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 55
    },
    "jobs": [
      "assassin"
    ],
    "wtype": "카타르"
  },
  "1261": {
    "id": 1261,
    "name": "刺殺拳刃",
    "englishName": "Infiltrator",
    "icon": "items/1261.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.12
          }
        ],
        "text": "+12% 傷害"
      },
      {
        "effects": [
          {
            "stat": "doubleChance",
            "value": 0.05
          }
        ],
        "text": "+5% 雙重詠唱"
      }
    ],
    "rare": true,
    "jobs": [
      "thief"
    ],
    "wtype": "단검"
  },
  "1262": {
    "id": 1262,
    "name": "洛奇的指甲",
    "englishName": "Loki's Nail",
    "icon": "items/1262.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.15
          }
        ],
        "text": "+15% 傷害"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.06
          }
        ],
        "text": "+6% 爆擊"
      }
    ],
    "rare": true,
    "jobs": [
      "assassin"
    ],
    "wtype": "카타르"
  },
  "1265": {
    "id": 1265,
    "name": "血拳刃",
    "englishName": "Bloody Roar",
    "icon": "items/1265.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.16
          }
        ],
        "text": "+16% 傷害"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.05
          }
        ],
        "text": "+5% 爆擊"
      }
    ],
    "rare": true,
    "jobs": [
      "thief"
    ],
    "wtype": "단검"
  },
  "1277": {
    "id": 1277,
    "name": "火靈拳刃",
    "englishName": "Katar of Raging Blaze",
    "icon": "items/1277.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 105,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 55
    },
    "jobs": [
      "assassin"
    ],
    "wtype": "카타르"
  },
  "1301": {
    "id": 1301,
    "name": "斧",
    "englishName": "Axe",
    "icon": "items/1301.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true,
    "jobs": [
      "merchant"
    ],
    "wtype": "도끼"
  },
  "1302": {
    "id": 1302,
    "name": "斧",
    "englishName": "Axe",
    "icon": "items/1302.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 38,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 3
    },
    "jobs": [
      "merchant",
      "swordsman"
    ],
    "wtype": "도끼"
  },
  "1304": {
    "id": 1304,
    "name": "獸人斧",
    "englishName": "Orcish Axe",
    "icon": "items/1304.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 75,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 24
    },
    "rare": true,
    "jobs": [
      "merchant"
    ],
    "wtype": "도끼"
  },
  "1309": {
    "id": 1309,
    "name": "獸人斧",
    "englishName": "Orcish Axe",
    "icon": "items/1309.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 75,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 3
    },
    "jobs": [
      "merchant",
      "swordsman"
    ],
    "wtype": "도끼"
  },
  "1351": {
    "id": 1351,
    "name": "巨斧",
    "englishName": "Battle Axe",
    "icon": "items/1351.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 80,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 14
    },
    "jobs": [
      "merchant"
    ],
    "wtype": "양손도끼"
  },
  "1352": {
    "id": 1352,
    "name": "巨斧",
    "englishName": "Battle Axe",
    "icon": "items/1352.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 80,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 14
    },
    "jobs": [
      "merchant"
    ],
    "wtype": "양손도끼"
  },
  "1355": {
    "id": 1355,
    "name": "鋼斧",
    "englishName": "Hammer",
    "icon": "items/1355.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 120,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 16
    },
    "jobs": [
      "merchant"
    ],
    "wtype": "양손도끼"
  },
  "1370": {
    "id": 1370,
    "name": "超重雙手斧",
    "englishName": "Doom Slayer",
    "icon": "items/1370.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.16
          }
        ],
        "text": "+16% 傷害"
      },
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": -0.04
          }
        ],
        "text": "-4% 移動速度"
      }
    ],
    "rare": true,
    "jobs": [
      "merchant"
    ],
    "wtype": "양손도끼"
  },
  "1377": {
    "id": 1377,
    "name": "狂暴颶風斧",
    "englishName": "Hurricane Fury",
    "icon": "items/1377.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "jobs": [
      "merchant"
    ],
    "wtype": "양손도끼"
  },
  "1402": {
    "id": 1402,
    "name": "長戟",
    "englishName": "Javelin",
    "icon": "items/1402.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 28,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 4
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "창"
  },
  "1405": {
    "id": 1405,
    "name": "長矛",
    "englishName": "Spear",
    "icon": "items/1405.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 44,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 4
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "창"
  },
  "1407": {
    "id": 1407,
    "name": "步兵長矛",
    "englishName": "Pike",
    "icon": "items/1407.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 60,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 4
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "창"
  },
  "1408": {
    "id": 1408,
    "name": "步兵長矛",
    "englishName": "Pike",
    "icon": "items/1408.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 60,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 4
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "창"
  },
  "1409": {
    "id": 1409,
    "name": "步兵長矛",
    "englishName": "Pike",
    "icon": "items/1409.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 60,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 4
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "창"
  },
  "1413": {
    "id": 1413,
    "name": "剛尼爾長矛",
    "englishName": "Gungnir",
    "icon": "items/1413.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 200,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 1
    },
    "rare": true,
    "relic": true,
    "jobs": [
      "swordsman"
    ],
    "wtype": "창"
  },
  "1416": {
    "id": 1416,
    "name": "Tjungkuletti",
    "englishName": "Tjungkuletti",
    "icon": "items/1416.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 100,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 48
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "창"
  },
  "1452": {
    "id": 1452,
    "name": "彎刃長矛",
    "englishName": "Guisarme",
    "icon": "items/1452.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 84,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 18
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손창"
  },
  "1460": {
    "id": 1460,
    "name": "德瑞尹長戟",
    "englishName": "Trident",
    "icon": "items/1460.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 150,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 33
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손창"
  },
  "1461": {
    "id": 1461,
    "name": "德瑞尹長戟",
    "englishName": "Trident",
    "icon": "items/1461.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 150,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 33
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손창"
  },
  "1466": {
    "id": 1466,
    "name": "死神之鐮",
    "englishName": "Crescent Scythe",
    "icon": "items/1466.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.16
          }
        ],
        "text": "+16% 傷害"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.1
          }
        ],
        "text": "+10% 範圍"
      }
    ],
    "rare": true,
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손창"
  },
  "1477": {
    "id": 1477,
    "name": "妖怪的槍",
    "englishName": "Spectral Spear",
    "icon": "items/1477.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 170,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 75
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손창"
  },
  "1479": {
    "id": 1479,
    "name": "妖怪的槍",
    "englishName": "Spectral Spear",
    "icon": "items/1479.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 170,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 75
    },
    "jobs": [
      "swordsman"
    ],
    "wtype": "양손창"
  },
  "1501": {
    "id": 1501,
    "name": "木錘",
    "englishName": "Club",
    "icon": "items/1501.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true,
    "jobs": [
      "acolyte",
      "merchant"
    ],
    "wtype": "클럽"
  },
  "1502": {
    "id": 1502,
    "name": "木錘",
    "englishName": "Club",
    "icon": "items/1502.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 23,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 2
    },
    "jobs": [
      "acolyte",
      "merchant",
      "swordsman"
    ],
    "wtype": "클럽"
  },
  "1504": {
    "id": 1504,
    "name": "鐵錘",
    "englishName": "Mace",
    "icon": "items/1504.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.06
          }
        ],
        "text": "+6% 傷害"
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
    ],
    "jobs": [
      "acolyte",
      "merchant"
    ],
    "wtype": "클럽"
  },
  "1505": {
    "id": 1505,
    "name": "鐵錘",
    "englishName": "Mace",
    "icon": "items/1505.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 37,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 2
    },
    "jobs": [
      "acolyte",
      "merchant",
      "swordsman"
    ],
    "wtype": "클럽"
  },
  "1506": {
    "id": 1506,
    "name": "鐵錘",
    "englishName": "Mace",
    "icon": "items/1506.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 37,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 2
    },
    "jobs": [
      "acolyte",
      "merchant",
      "swordsman"
    ],
    "wtype": "클럽"
  },
  "1508": {
    "id": 1508,
    "name": "粉碎錘",
    "englishName": "Smasher",
    "icon": "items/1508.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 54,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 14
    },
    "jobs": [
      "acolyte",
      "merchant",
      "swordsman"
    ],
    "wtype": "클럽"
  },
  "1511": {
    "id": 1511,
    "name": "流星錘",
    "englishName": "Flail",
    "icon": "items/1511.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 69,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 14
    },
    "jobs": [
      "acolyte",
      "merchant"
    ],
    "wtype": "클럽"
  },
  "1513": {
    "id": 1513,
    "name": "日星錘",
    "englishName": "Morning Star",
    "icon": "items/1513.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 110,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 27
    },
    "jobs": [
      "acolyte",
      "merchant"
    ],
    "wtype": "클럽"
  },
  "1517": {
    "id": 1517,
    "name": "尖刃鐵錘",
    "englishName": "Sword Mace",
    "icon": "items/1517.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 130,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 27
    },
    "jobs": [
      "acolyte",
      "merchant"
    ],
    "wtype": "클럽"
  },
  "1518": {
    "id": 1518,
    "name": "尖刃鐵錘",
    "englishName": "Sword Mace",
    "icon": "items/1518.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 130,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 27
    },
    "jobs": [
      "acolyte",
      "merchant"
    ],
    "wtype": "클럽"
  },
  "1519": {
    "id": 1519,
    "name": "鏈錘",
    "englishName": "Chain",
    "icon": "items/1519.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.07
          }
        ],
        "text": "+7% 傷害"
      },
      {
        "effects": [
          {
            "stat": "stunChance",
            "value": 0.03
          }
        ],
        "text": "命中時 +3% 暈眩"
      }
    ],
    "jobs": [
      "acolyte",
      "merchant"
    ],
    "wtype": "클럽"
  },
  "1524": {
    "id": 1524,
    "name": "黃金之錘",
    "englishName": "Golden Mace",
    "icon": "items/1524.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 110,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 40
    },
    "jobs": [
      "acolyte"
    ],
    "wtype": "클럽"
  },
  "1525": {
    "id": 1525,
    "name": "秘銀長錘",
    "englishName": "Long Mace",
    "icon": "items/1525.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 135,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 40
    },
    "jobs": [
      "acolyte"
    ],
    "wtype": "클럽"
  },
  "1528": {
    "id": 1528,
    "name": "聖錘 十字星",
    "englishName": "Grand Cross",
    "icon": "items/1528.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.12
          }
        ],
        "text": "+12% 對頭目與不死族傷害"
      }
    ],
    "rare": true,
    "jobs": [
      "acolyte",
      "merchant"
    ],
    "wtype": "클럽"
  },
  "1530": {
    "id": 1530,
    "name": "雷神之錘",
    "englishName": "Mjolnir",
    "icon": "items/1530.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 250,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 1
    },
    "rare": true,
    "relic": true,
    "jobs": [
      "acolyte",
      "merchant",
      "swordsman"
    ],
    "wtype": "클럽"
  },
  "1550": {
    "id": 1550,
    "name": "書",
    "englishName": "Book",
    "icon": "items/1550.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.06
          }
        ],
        "text": "+6% 傷害"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 冷卻縮減"
      }
    ],
    "jobs": [
      "sage",
      "priest"
    ],
    "wtype": "책"
  },
  "1553": {
    "id": 1553,
    "name": "水靈之書",
    "englishName": "Book of Billows",
    "icon": "items/1553.png",
    "slot": "weapon",
    "cardSlots": 2,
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
            "stat": "castHaste",
            "value": 0.05
          }
        ],
        "text": "+5 詠唱速度"
      }
    ],
    "jobs": [
      "sage",
      "priest"
    ],
    "wtype": "책"
  },
  "1555": {
    "id": 1555,
    "name": "火靈之書",
    "englishName": "Book of Blazing Sun",
    "icon": "items/1555.png",
    "slot": "weapon",
    "cardSlots": 2,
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
            "stat": "areaMult",
            "value": 0.06
          }
        ],
        "text": "+6% 範圍"
      }
    ],
    "jobs": [
      "sage",
      "priest"
    ],
    "wtype": "책"
  },
  "1557": {
    "id": 1557,
    "name": "預言錄",
    "englishName": "Book of Apocalypse",
    "icon": "items/1557.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.14
          }
        ],
        "text": "+14% 傷害"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 冷卻縮減"
      }
    ],
    "rare": true,
    "jobs": [
      "sage",
      "priest"
    ],
    "wtype": "책"
  },
  "1558": {
    "id": 1558,
    "name": "日記本",
    "englishName": "Girl's Diary",
    "icon": "items/1558.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 0.6
          }
        ],
        "text": "+0.6 HP/秒"
      }
    ],
    "rare": true,
    "jobs": [
      "sage",
      "priest"
    ],
    "wtype": "책"
  },
  "1601": {
    "id": 1601,
    "name": "手杖",
    "englishName": "Rod",
    "icon": "items/1601.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true,
    "jobs": [
      "mage",
      "acolyte"
    ],
    "wtype": "롯드"
  },
  "1602": {
    "id": 1602,
    "name": "手杖",
    "englishName": "Rod",
    "icon": "items/1602.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 15,
      "matk": 30,
      "def": 0,
      "wlv": 1,
      "elv": 1
    },
    "jobs": [
      "acolyte",
      "mage"
    ],
    "wtype": "롯드"
  },
  "1604": {
    "id": 1604,
    "name": "橡木魔杖",
    "englishName": "Wand",
    "icon": "items/1604.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 25,
      "matk": 15,
      "def": 0,
      "wlv": 1,
      "elv": 1
    },
    "jobs": [
      "mage",
      "acolyte"
    ],
    "wtype": "롯드"
  },
  "1607": {
    "id": 1607,
    "name": "智慧魔杖",
    "englishName": "Staff",
    "icon": "items/1607.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 40,
      "matk": 70,
      "def": 0,
      "wlv": 2,
      "elv": 12
    },
    "jobs": [
      "mage",
      "acolyte"
    ],
    "wtype": "롯드"
  },
  "1610": {
    "id": 1610,
    "name": "言靈魔杖",
    "englishName": "Arc Wand",
    "icon": "items/1610.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 35,
      "matk": 45,
      "def": 0,
      "wlv": 3,
      "elv": 24
    },
    "jobs": [
      "mage",
      "acolyte"
    ],
    "wtype": "롯드"
  },
  "1612": {
    "id": 1612,
    "name": "言靈魔杖",
    "englishName": "Arc Wand",
    "icon": "items/1612.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 35,
      "matk": 45,
      "def": 0,
      "wlv": 3,
      "elv": 24
    },
    "jobs": [
      "mage",
      "acolyte"
    ],
    "wtype": "롯드"
  },
  "1613": {
    "id": 1613,
    "name": "巫杖 魂咬",
    "englishName": "Mighty Staff",
    "icon": "items/1613.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 130,
      "matk": 100,
      "def": 0,
      "wlv": 3,
      "elv": 24
    },
    "rare": true,
    "jobs": [
      "mage",
      "acolyte"
    ],
    "wtype": "롯드"
  },
  "1648": {
    "id": 1648,
    "name": "波爾多之杖",
    "englishName": "Staff of Bordeaux",
    "icon": "items/1648.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 30,
      "matk": 170,
      "def": 0,
      "wlv": 4,
      "elv": 50
    },
    "jobs": [
      "mage"
    ],
    "wtype": "롯드"
  },
  "1663": {
    "id": 1663,
    "name": "波爾多之杖",
    "englishName": "Staff of Bordeaux",
    "icon": "items/1663.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 30,
      "matk": 170,
      "def": 0,
      "wlv": 4,
      "elv": 50
    },
    "jobs": [
      "mage"
    ],
    "wtype": "롯드"
  },
  "1701": {
    "id": 1701,
    "name": "弓",
    "englishName": "Bow",
    "icon": "items/1701.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true,
    "jobs": [
      "archer"
    ],
    "wtype": "활"
  },
  "1702": {
    "id": 1702,
    "name": "弓",
    "englishName": "Bow",
    "icon": "items/1702.png",
    "slot": "weapon",
    "cardSlots": 4,
    "bonuses": [],
    "base": {
      "atk": 15,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 4
    },
    "jobs": [
      "archer",
      "thief"
    ],
    "wtype": "활"
  },
  "1704": {
    "id": 1704,
    "name": "坎普茲弓",
    "englishName": "Composite Bow",
    "icon": "items/1704.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [],
    "base": {
      "atk": 29,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 4
    },
    "jobs": [
      "archer"
    ],
    "wtype": "활"
  },
  "1707": {
    "id": 1707,
    "name": "克羅伊特弓",
    "englishName": "Great Bow",
    "icon": "items/1707.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 50,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 18
    },
    "jobs": [
      "archer",
      "thief"
    ],
    "wtype": "활"
  },
  "1708": {
    "id": 1708,
    "name": "克羅伊特弓",
    "englishName": "Great Bow",
    "icon": "items/1708.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 50,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 18
    },
    "jobs": [
      "archer",
      "thief"
    ],
    "wtype": "활"
  },
  "1710": {
    "id": 1710,
    "name": "十字弓",
    "englishName": "Cross Bow",
    "icon": "items/1710.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 65,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 18
    },
    "jobs": [
      "archer"
    ],
    "wtype": "활"
  },
  "1711": {
    "id": 1711,
    "name": "十字弓",
    "englishName": "Cross Bow",
    "icon": "items/1711.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 65,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 18
    },
    "jobs": [
      "archer"
    ],
    "wtype": "활"
  },
  "1718": {
    "id": 1718,
    "name": "獵人之弓",
    "englishName": "Hunter Bow",
    "icon": "items/1718.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "jobs": [
      "archer"
    ],
    "wtype": "활"
  },
  "1722": {
    "id": 1722,
    "name": "貝利斯塔強弩",
    "englishName": "Ballista",
    "icon": "items/1722.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.14
          }
        ],
        "text": "+14% 傷害"
      },
      {
        "effects": [
          {
            "stat": "extraProjectiles",
            "value": 1
          }
        ],
        "text": "+1 投射物"
      }
    ],
    "rare": true,
    "jobs": [
      "archer"
    ],
    "wtype": "활"
  },
  "1724": {
    "id": 1724,
    "name": "天龍之翼",
    "englishName": "Dragon Wing",
    "icon": "items/1724.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 100,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 60
    },
    "jobs": [
      "archer",
      "thief"
    ],
    "wtype": "활"
  },
  "1734": {
    "id": 1734,
    "name": "獸人弓箭手之弓",
    "englishName": "Orc Archer Bow",
    "icon": "items/1734.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.12
          }
        ],
        "text": "+12% 傷害"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.04
          }
        ],
        "text": "+4% 爆擊"
      }
    ],
    "rare": true,
    "jobs": [
      "archer"
    ],
    "wtype": "활"
  },
  "1801": {
    "id": 1801,
    "name": "虎爪拳套",
    "englishName": "Waghnak",
    "icon": "items/1801.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.07
          }
        ],
        "text": "+7% 傷害"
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
    ],
    "jobs": [
      "taekwon"
    ]
  },
  "1803": {
    "id": 1803,
    "name": "鋼鐵拳套",
    "englishName": "Knuckle Dusters",
    "icon": "items/1803.png",
    "slot": "weapon",
    "cardSlots": 2,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.07
          }
        ],
        "text": "+7% 傷害"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.03
          }
        ],
        "text": "+3 冷卻縮減"
      }
    ],
    "jobs": [
      "monk"
    ],
    "wtype": "너클"
  },
  "1805": {
    "id": 1805,
    "name": "賀勒拳套",
    "englishName": "Studded Knuckles",
    "icon": "items/1805.png",
    "slot": "weapon",
    "cardSlots": 2,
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
    ],
    "jobs": [
      "monk"
    ],
    "wtype": "너클"
  },
  "1806": {
    "id": 1806,
    "name": "賀勒拳套",
    "englishName": "Studded Knuckles",
    "icon": "items/1806.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 65,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 12
    },
    "jobs": [
      "taekwon"
    ]
  },
  "1809": {
    "id": 1809,
    "name": "龍爪拳套",
    "englishName": "Claw",
    "icon": "items/1809.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "doubleChance",
            "value": 0.03
          }
        ],
        "text": "+3% 雙重詠唱"
      }
    ],
    "jobs": [
      "monk"
    ],
    "wtype": "너클"
  },
  "1812": {
    "id": 1812,
    "name": "鷹爪拳套",
    "englishName": "Finger",
    "icon": "items/1812.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.13
          }
        ],
        "text": "+13% 傷害"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.08
          }
        ],
        "text": "+8% 對頭目與不死族傷害"
      }
    ],
    "rare": true,
    "jobs": [
      "monk"
    ],
    "wtype": "너클"
  },
  "1813": {
    "id": 1813,
    "name": "風靈拳套",
    "englishName": "Kaiser Knuckle",
    "icon": "items/1813.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.16
          }
        ],
        "text": "+16% 傷害"
      },
      {
        "effects": [
          {
            "stat": "lowHpDamage",
            "value": 0.1
          }
        ],
        "text": "+10% 低 HP 時傷害"
      }
    ],
    "rare": true,
    "jobs": [
      "monk"
    ],
    "wtype": "너클"
  },
  "1901": {
    "id": 1901,
    "name": "小提琴",
    "englishName": "Violin",
    "icon": "items/1901.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.06
          }
        ],
        "text": "+6% 傷害"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 冷卻縮減"
      }
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "악기"
  },
  "1905": {
    "id": 1905,
    "name": "魯特琴",
    "englishName": "Lute",
    "icon": "items/1905.png",
    "slot": "weapon",
    "cardSlots": 2,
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
            "stat": "areaMult",
            "value": 0.05
          }
        ],
        "text": "+5% 範圍"
      }
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "악기"
  },
  "1909": {
    "id": 1909,
    "name": "豎琴",
    "englishName": "Harp",
    "icon": "items/1909.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 冷卻縮減"
      }
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "악기"
  },
  "1913": {
    "id": 1913,
    "name": "電子吉他",
    "englishName": "Electric Guitar",
    "icon": "items/1913.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.14
          }
        ],
        "text": "+14% 傷害"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.04
          }
        ],
        "text": "+4% 爆擊"
      }
    ],
    "rare": true,
    "jobs": [
      "bard"
    ],
    "wtype": "악기"
  },
  "1950": {
    "id": 1950,
    "name": "鞭子",
    "englishName": "Rope",
    "icon": "items/1950.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.06
          }
        ],
        "text": "+6% 傷害"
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
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "채찍"
  },
  "1954": {
    "id": 1954,
    "name": "鋼鐵鞭子",
    "englishName": "Wire Whip",
    "icon": "items/1954.png",
    "slot": "weapon",
    "cardSlots": 2,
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
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "채찍"
  },
  "1958": {
    "id": 1958,
    "name": "幸運鞭子",
    "englishName": "Tail Whip",
    "icon": "items/1958.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.05
          }
        ],
        "text": "+5% 範圍"
      }
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "채찍"
  },
  "1964": {
    "id": 1964,
    "name": "秘鞭 眷戀",
    "englishName": "Chemeti Whip",
    "icon": "items/1964.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.14
          }
        ],
        "text": "+14% 傷害"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 冷卻縮減"
      }
    ],
    "rare": true,
    "jobs": [
      "bard"
    ],
    "wtype": "채찍"
  },
  "2101": {
    "id": 2101,
    "name": "鐵盾",
    "englishName": "Guard",
    "icon": "items/2101.png",
    "slot": "shield",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true
  },
  "2102": {
    "id": 2102,
    "name": "鐵盾",
    "englishName": "Guard",
    "icon": "items/2102.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2103": {
    "id": 2103,
    "name": "圓盾",
    "englishName": "Buckler",
    "icon": "items/2103.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2104": {
    "id": 2104,
    "name": "圓盾",
    "englishName": "Buckler",
    "icon": "items/2104.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "2107": {
    "id": 2107,
    "name": "鏡盾",
    "englishName": "Mirror Shield",
    "icon": "items/2107.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    },
    "rare": true
  },
  "2108": {
    "id": 2108,
    "name": "鏡盾",
    "englishName": "Mirror Shield",
    "icon": "items/2108.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    },
    "rare": true
  },
  "2110": {
    "id": 2110,
    "name": "聖耀之盾",
    "englishName": "Holy Guard",
    "icon": "items/2110.png",
    "slot": "shield",
    "cardSlots": 0,
    "bonuses": []
  },
  "2114": {
    "id": 2114,
    "name": "石製圓盾",
    "englishName": "Stone Buckler",
    "icon": "items/2114.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": []
  },
  "2115": {
    "id": 2115,
    "name": "巴基力亞鋼盾",
    "englishName": "Valkyrie Shield",
    "icon": "items/2115.png",
    "slot": "shield",
    "cardSlots": 1,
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
            "stat": "damageReduction",
            "value": 0.04
          }
        ],
        "text": "-4% 受到傷害"
      }
    ],
    "rare": true
  },
  "2116": {
    "id": 2116,
    "name": "天使之保護",
    "englishName": "Angelic Guard",
    "icon": "items/2116.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3,
      "elv": 20
    }
  },
  "2124": {
    "id": 2124,
    "name": "刺針盾牌",
    "englishName": "Thorny Buckler",
    "icon": "items/2124.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": []
  },
  "2201": {
    "id": 2201,
    "name": "太陽眼鏡",
    "englishName": "Sunglasses",
    "icon": "items/2201.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2205": {
    "id": 2205,
    "name": "泳鏡",
    "englishName": "Diver Goggles",
    "icon": "items/2205.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2207": {
    "id": 2207,
    "name": "花朵頭飾",
    "englishName": "Fancy Flower",
    "icon": "items/2207.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2209": {
    "id": 2209,
    "name": "紫蝶髮帶",
    "englishName": "Ribbon",
    "icon": "items/2209.png",
    "slot": "head_top",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2211": {
    "id": 2211,
    "name": "方頭巾",
    "englishName": "Bandana",
    "icon": "items/2211.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2212": {
    "id": 2212,
    "name": "獨眼龍眼罩",
    "englishName": "Eye Patch",
    "icon": "items/2212.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2213": {
    "id": 2213,
    "name": "貓耳髮圈",
    "englishName": "Kitty Band",
    "icon": "items/2213.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2214": {
    "id": 2214,
    "name": "兔耳髮圈",
    "englishName": "Bunny Band",
    "icon": "items/2214.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2220": {
    "id": 2220,
    "name": "漁夫帽",
    "englishName": "Hat",
    "icon": "items/2220.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2221": {
    "id": 2221,
    "name": "漁夫帽",
    "englishName": "Hat",
    "icon": "items/2221.png",
    "slot": "head_top",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2226": {
    "id": 2226,
    "name": "無邊帽",
    "englishName": "Cap",
    "icon": "items/2226.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "2227": {
    "id": 2227,
    "name": "無邊帽",
    "englishName": "Cap",
    "icon": "items/2227.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "2234": {
    "id": 2234,
    "name": "后冠",
    "englishName": "Tiara",
    "icon": "items/2234.png",
    "slot": "head_top",
    "cardSlots": 0,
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
            "stat": "critChance",
            "value": 0.02
          }
        ],
        "text": "+2% 爆擊"
      }
    ]
  },
  "2235": {
    "id": 2235,
    "name": "王冠",
    "englishName": "Crown",
    "icon": "items/2235.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2244": {
    "id": 2244,
    "name": "紅蝶髮帶",
    "englishName": "Big Ribbon",
    "icon": "items/2244.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2245": {
    "id": 2245,
    "name": "紳士帽",
    "englishName": "Sweet Gent",
    "icon": "items/2245.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2246": {
    "id": 2246,
    "name": "黃金帽",
    "englishName": "Golden Gear",
    "icon": "items/2246.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 5,
      "elv": 40
    }
  },
  "2247": {
    "id": 2247,
    "name": "回憶帽",
    "englishName": "Romantic Gent",
    "icon": "items/2247.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2248": {
    "id": 2248,
    "name": "牛仔帽",
    "englishName": "Western Grace",
    "icon": "items/2248.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2250": {
    "id": 2250,
    "name": "粉紗髮圈",
    "englishName": "Cute Ribbon",
    "icon": "items/2250.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2251": {
    "id": 2251,
    "name": "神聖之帽",
    "englishName": "Monk Hat",
    "icon": "items/2251.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2252": {
    "id": 2252,
    "name": "魔法帽",
    "englishName": "Wizard Hat",
    "icon": "items/2252.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2253": {
    "id": 2253,
    "name": "向日葵",
    "englishName": "Sunflower",
    "icon": "items/2253.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2254": {
    "id": 2254,
    "name": "天使髮圈",
    "englishName": "Angel Wings",
    "icon": "items/2254.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    },
    "rare": true
  },
  "2255": {
    "id": 2255,
    "name": "惡魔髮圈",
    "englishName": "Evil Wings",
    "icon": "items/2255.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    },
    "rare": true
  },
  "2256": {
    "id": 2256,
    "name": "山羊頭盔",
    "englishName": "Majestic Goat",
    "icon": "items/2256.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.08
          }
        ],
        "text": "+8% 對頭目與不死族傷害"
      }
    ],
    "rare": true
  },
  "2257": {
    "id": 2257,
    "name": "獸角頭飾",
    "englishName": "Unicorn Horn",
    "icon": "items/2257.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2260": {
    "id": 2260,
    "name": "迷你眼鏡",
    "englishName": "Mini Glasses",
    "icon": "items/2260.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": []
  },
  "2262": {
    "id": 2262,
    "name": "小丑鼻子",
    "englishName": "Clown Nose",
    "icon": "items/2262.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2263": {
    "id": 2263,
    "name": "蘇洛面具",
    "englishName": "Zorro Mask",
    "icon": "items/2263.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2264": {
    "id": 2264,
    "name": "殭屍帽",
    "englishName": "Munak Hat",
    "icon": "items/2264.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 5
    }
  },
  "2265": {
    "id": 2265,
    "name": "Gangster Mask",
    "englishName": "Gangster Mask",
    "icon": "items/2265.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2268": {
    "id": 2268,
    "name": "煙斗",
    "englishName": "Pipe",
    "icon": "items/2268.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2272": {
    "id": 2272,
    "name": "停止標誌頭飾",
    "englishName": "Stop Post",
    "icon": "items/2272.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2274": {
    "id": 2274,
    "name": "亡者髮箍",
    "englishName": "Ghost Bandana",
    "icon": "items/2274.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2275": {
    "id": 2275,
    "name": "紅色頭巾",
    "englishName": "Red Bandana",
    "icon": "items/2275.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2276": {
    "id": 2276,
    "name": "Eagle Eyes",
    "englishName": "Eagle Eyes",
    "icon": "items/2276.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2277": {
    "id": 2277,
    "name": "護士帽",
    "englishName": "Nurse Cap",
    "icon": "items/2277.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    },
    "jobs": [
      "acolyte"
    ]
  },
  "2280": {
    "id": 2280,
    "name": "草帽",
    "englishName": "Sakkat",
    "icon": "items/2280.png",
    "slot": "head_top",
    "cardSlots": 1,
    "bonuses": []
  },
  "2282": {
    "id": 2282,
    "name": "光環",
    "englishName": "Halo",
    "icon": "items/2282.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    },
    "rare": true
  },
  "2285": {
    "id": 2285,
    "name": "蘋果頭飾",
    "englishName": "Apple of Archer",
    "icon": "items/2285.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2286": {
    "id": 2286,
    "name": "妖精長耳朵飾",
    "englishName": "Elven Ears",
    "icon": "items/2286.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": []
  },
  "2287": {
    "id": 2287,
    "name": "海盜頭巾",
    "englishName": "Pirate Bandana",
    "icon": "items/2287.png",
    "slot": "head_top",
    "cardSlots": 1,
    "bonuses": []
  },
  "2288": {
    "id": 2288,
    "name": "整人面具",
    "englishName": "Mr. Scream",
    "icon": "items/2288.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": []
  },
  "2289": {
    "id": 2289,
    "name": "糞便帽",
    "englishName": "Poo Poo Hat",
    "icon": "items/2289.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2291": {
    "id": 2291,
    "name": "蝴蝶假面",
    "englishName": "Butterfly Mask",
    "icon": "items/2291.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": []
  },
  "2292": {
    "id": 2292,
    "name": "鋼鐵面具",
    "englishName": "Welding Mask",
    "icon": "items/2292.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": []
  },
  "2296": {
    "id": 2296,
    "name": "望遠鏡",
    "englishName": "Binoculars",
    "icon": "items/2296.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": []
  },
  "2297": {
    "id": 2297,
    "name": "哥布靈面具",
    "englishName": "Goblin Mask",
    "icon": "items/2297.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": []
  },
  "2298": {
    "id": 2298,
    "name": "觸角頭飾",
    "englishName": "Green Feeler",
    "icon": "items/2298.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2299": {
    "id": 2299,
    "name": "獸人頭盔",
    "englishName": "Orc Helm",
    "icon": "items/2299.png",
    "slot": "head_top",
    "cardSlots": 0,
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
            "stat": "maxHp",
            "value": 30
          }
        ],
        "text": "+30 最大 HP"
      }
    ]
  },
  "2301": {
    "id": 2301,
    "name": "棉襯衫",
    "englishName": "Cotton Shirt",
    "icon": "items/2301.png",
    "slot": "armor",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true
  },
  "2302": {
    "id": 2302,
    "name": "棉襯衫",
    "englishName": "Cotton Shirt",
    "icon": "items/2302.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2303": {
    "id": 2303,
    "name": "皮製外套",
    "englishName": "Jacket",
    "icon": "items/2303.png",
    "slot": "armor",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2304": {
    "id": 2304,
    "name": "皮製外套",
    "englishName": "Jacket",
    "icon": "items/2304.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2305": {
    "id": 2305,
    "name": "冒險衣",
    "englishName": "Adventurer's Suit",
    "icon": "items/2305.png",
    "slot": "armor",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2306": {
    "id": 2306,
    "name": "冒險衣",
    "englishName": "Adventurer's Suit",
    "icon": "items/2306.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2307": {
    "id": 2307,
    "name": "大衣",
    "englishName": "Mantle",
    "icon": "items/2307.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2308": {
    "id": 2308,
    "name": "大衣",
    "englishName": "Mantle",
    "icon": "items/2308.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "2311": {
    "id": 2311,
    "name": "毛皮大衣",
    "englishName": "Mink Coat",
    "icon": "items/2311.png",
    "slot": "armor",
    "cardSlots": 1,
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
            "stat": "damageReduction",
            "value": 0.04
          }
        ],
        "text": "-4% 受到傷害"
      }
    ],
    "rare": true
  },
  "2314": {
    "id": 2314,
    "name": "鋼鐵鎖子甲",
    "englishName": "Chain Mail",
    "icon": "items/2314.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2316": {
    "id": 2316,
    "name": "鋼鐵鎧甲",
    "englishName": "Full Plate",
    "icon": "items/2316.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2320": {
    "id": 2320,
    "name": "西裝外套",
    "englishName": "Formal Suit",
    "icon": "items/2320.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2321": {
    "id": 2321,
    "name": "絲質外袍",
    "englishName": "Silk Robe",
    "icon": "items/2321.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2322": {
    "id": 2322,
    "name": "絲質外袍",
    "englishName": "Silk Robe",
    "icon": "items/2322.png",
    "slot": "armor",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2323": {
    "id": 2323,
    "name": "聖職之袍",
    "englishName": "Scapulare",
    "icon": "items/2323.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    },
    "jobs": [
      "acolyte"
    ]
  },
  "2324": {
    "id": 2324,
    "name": "聖職之袍",
    "englishName": "Scapulare",
    "icon": "items/2324.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    },
    "jobs": [
      "acolyte"
    ]
  },
  "2328": {
    "id": 2328,
    "name": "木製鎧甲",
    "englishName": "Wooden Mail",
    "icon": "items/2328.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    },
    "jobs": [
      "swordsman",
      "merchant"
    ]
  },
  "2329": {
    "id": 2329,
    "name": "木製鎧甲",
    "englishName": "Wooden Mail",
    "icon": "items/2329.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    },
    "jobs": [
      "swordsman",
      "merchant"
    ]
  },
  "2330": {
    "id": 2330,
    "name": "緊身便衣",
    "englishName": "Tights",
    "icon": "items/2330.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2333": {
    "id": 2333,
    "name": "秘銀之衣",
    "englishName": "Silver Robe",
    "icon": "items/2333.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    },
    "jobs": [
      "mage"
    ]
  },
  "2335": {
    "id": 2335,
    "name": "盜賊之衣",
    "englishName": "Thief Clothes",
    "icon": "items/2335.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2336": {
    "id": 2336,
    "name": "盜賊之衣",
    "englishName": "Thief Clothes",
    "icon": "items/2336.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 6
    },
    "jobs": [
      "thief",
      "ninja"
    ]
  },
  "2337": {
    "id": 2337,
    "name": "忍服 血櫻",
    "englishName": "Ninja Suit",
    "icon": "items/2337.png",
    "slot": "armor",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 7,
      "elv": 50
    },
    "jobs": [
      "thief",
      "ninja"
    ]
  },
  "2353": {
    "id": 2353,
    "name": "奧丁的祝福",
    "englishName": "Odin's Blessing",
    "icon": "items/2353.png",
    "slot": "armor",
    "cardSlots": 1,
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
            "value": 0.6
          }
        ],
        "text": "+0.6 HP/秒"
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
    ],
    "rare": true
  },
  "2355": {
    "id": 2355,
    "name": "天使之守護",
    "englishName": "Angelic Protection",
    "icon": "items/2355.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4,
      "elv": 40
    }
  },
  "2357": {
    "id": 2357,
    "name": "巴基力的鎧甲",
    "englishName": "Valkyrie Armor",
    "icon": "items/2357.png",
    "slot": "armor",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 9,
      "elv": 1
    },
    "rare": true,
    "relic": true
  },
  "2359": {
    "id": 2359,
    "name": "忍服 血櫻",
    "englishName": "Ninja Suit",
    "icon": "items/2359.png",
    "slot": "armor",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 7,
      "elv": 50
    },
    "jobs": [
      "thief",
      "ninja"
    ]
  },
  "2367": {
    "id": 2367,
    "name": "剪裁服裝",
    "englishName": "Sniping Suit",
    "icon": "items/2367.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.05
          }
        ],
        "text": "+5% 爆擊"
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
    ],
    "rare": true
  },
  "2399": {
    "id": 2399,
    "name": "暴躁龍內衣",
    "englishName": "Dragon Vest",
    "icon": "items/2399.png",
    "slot": "armor",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "2402": {
    "id": 2402,
    "name": "輕便鞋",
    "englishName": "Sandals",
    "icon": "items/2402.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2403": {
    "id": 2403,
    "name": "長靴",
    "englishName": "Shoes",
    "icon": "items/2403.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2404": {
    "id": 2404,
    "name": "長靴",
    "englishName": "Shoes",
    "icon": "items/2404.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2405": {
    "id": 2405,
    "name": "戰士長靴",
    "englishName": "Boots",
    "icon": "items/2405.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "2406": {
    "id": 2406,
    "name": "戰士長靴",
    "englishName": "Boots",
    "icon": "items/2406.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    },
    "jobs": [
      "swordsman",
      "archer",
      "thief",
      "merchant",
      "taekwon",
      "gunslinger"
    ]
  },
  "2410": {
    "id": 2410,
    "name": "史雷普尼爾之靴",
    "englishName": "Sleipnir",
    "icon": "items/2410.png",
    "slot": "shoes",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4,
      "elv": 1
    },
    "rare": true,
    "relic": true
  },
  "2411": {
    "id": 2411,
    "name": "重靴",
    "englishName": "Greaves",
    "icon": "items/2411.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": []
  },
  "2418": {
    "id": 2418,
    "name": "迪塔樂長靴",
    "englishName": "Vidar's Boots",
    "icon": "items/2418.png",
    "slot": "shoes",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 70
          }
        ],
        "text": "+70 最大 HP"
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
    ],
    "rare": true
  },
  "2419": {
    "id": 2419,
    "name": "哥夫內軍靴",
    "englishName": "Goibne's Greaves",
    "icon": "items/2419.png",
    "slot": "shoes",
    "cardSlots": 0,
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
            "stat": "speedMult",
            "value": 0.05
          }
        ],
        "text": "+5% 移動速度"
      }
    ],
    "rare": true
  },
  "2420": {
    "id": 2420,
    "name": "天使之降臨",
    "englishName": "Angel's Reincarnation",
    "icon": "items/2420.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2,
      "elv": 25
    }
  },
  "2424": {
    "id": 2424,
    "name": "防水長靴",
    "englishName": "Tidal Shoes",
    "icon": "items/2424.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": []
  },
  "2502": {
    "id": 2502,
    "name": "連帽披肩",
    "englishName": "Hood",
    "icon": "items/2502.png",
    "slot": "garment",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2503": {
    "id": 2503,
    "name": "披肩",
    "englishName": "Muffler",
    "icon": "items/2503.png",
    "slot": "garment",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "2504": {
    "id": 2504,
    "name": "披肩",
    "englishName": "Muffler",
    "icon": "items/2504.png",
    "slot": "garment",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "2505": {
    "id": 2505,
    "name": "斗篷",
    "englishName": "Manteau",
    "icon": "items/2505.png",
    "slot": "garment",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "2506": {
    "id": 2506,
    "name": "斗篷",
    "englishName": "Manteau",
    "icon": "items/2506.png",
    "slot": "garment",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "2507": {
    "id": 2507,
    "name": "伯爵斗篷",
    "englishName": "Cape of Ancient Lord",
    "icon": "items/2507.png",
    "slot": "garment",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.06
          }
        ],
        "text": "+6% 傷害"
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
    ],
    "rare": true
  },
  "2509": {
    "id": 2509,
    "name": "生存斗篷",
    "englishName": "Manteau of Survival",
    "icon": "items/2509.png",
    "slot": "garment",
    "cardSlots": 0,
    "bonuses": []
  },
  "2511": {
    "id": 2511,
    "name": "邪骸戰士的斗篷",
    "englishName": "Skeleton Manteau",
    "icon": "items/2511.png",
    "slot": "garment",
    "cardSlots": 0,
    "bonuses": []
  },
  "2515": {
    "id": 2515,
    "name": "老鷹之翅膀",
    "englishName": "Eagle Wing",
    "icon": "items/2515.png",
    "slot": "garment",
    "cardSlots": 1,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.05
          }
        ],
        "text": "+5% 移動速度"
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
    ],
    "rare": true
  },
  "2526": {
    "id": 2526,
    "name": "龍鱗外套",
    "englishName": "Coat of Dragon Scale",
    "icon": "items/2526.png",
    "slot": "garment",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2527": {
    "id": 2527,
    "name": "龍的呼吸",
    "englishName": "Dragon Breath",
    "icon": "items/2527.png",
    "slot": "garment",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2553": {
    "id": 2553,
    "name": "暴躁龍斗篷",
    "englishName": "Dragon Manteau",
    "icon": "items/2553.png",
    "slot": "garment",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "2603": {
    "id": 2603,
    "name": "體力項鏈",
    "englishName": "Necklace",
    "icon": "items/2603.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2604": {
    "id": 2604,
    "name": "防禦手套",
    "englishName": "Glove",
    "icon": "items/2604.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2605": {
    "id": 2605,
    "name": "敏捷別針",
    "englishName": "Brooch",
    "icon": "items/2605.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2607": {
    "id": 2607,
    "name": "髮夾",
    "englishName": "Clip",
    "icon": "items/2607.png",
    "slot": "acc",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2608": {
    "id": 2608,
    "name": "幸運珠鏈",
    "englishName": "Rosary",
    "icon": "items/2608.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2609": {
    "id": 2609,
    "name": "骷髏戒指",
    "englishName": "Skull Ring",
    "icon": "items/2609.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2610": {
    "id": 2610,
    "name": "金戒指",
    "englishName": "Gold Ring",
    "icon": "items/2610.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2614": {
    "id": 2614,
    "name": "永恆戒指",
    "englishName": "Eye of Dullahan",
    "icon": "items/2614.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 40
          }
        ],
        "text": "+40 最大 HP"
      },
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
            "value": 0.04
          }
        ],
        "text": "+4% 傷害"
      }
    ],
    "rare": true
  },
  "2615": {
    "id": 2615,
    "name": "防禦戒指",
    "englishName": "Safety Ring",
    "icon": "items/2615.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2616": {
    "id": 2616,
    "name": "潛能戒指",
    "englishName": "Critical Ring",
    "icon": "items/2616.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2617": {
    "id": 2617,
    "name": "智慧手套",
    "englishName": "Celebrant's Mitten",
    "icon": "items/2617.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2619": {
    "id": 2619,
    "name": "神射手套",
    "englishName": "Bow Thimble",
    "icon": "items/2619.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2620": {
    "id": 2620,
    "name": "怪盜戒指",
    "englishName": "Rogue's Treasure",
    "icon": "items/2620.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2623": {
    "id": 2623,
    "name": "體力項鏈",
    "englishName": "Necklace",
    "icon": "items/2623.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "dotDmg",
            "value": 0.15
          }
        ],
        "text": "+15% 毒、燃燒與流血傷害"
      }
    ]
  },
  "2625": {
    "id": 2625,
    "name": "敏捷別針",
    "englishName": "Brooch",
    "icon": "items/2625.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2626": {
    "id": 2626,
    "name": "幸運珠鏈",
    "englishName": "Rosary",
    "icon": "items/2626.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2627": {
    "id": 2627,
    "name": "皮帶",
    "englishName": "Belt",
    "icon": "items/2627.png",
    "slot": "acc",
    "cardSlots": 1,
    "bonuses": []
  },
  "2629": {
    "id": 2629,
    "name": "雷神腰帶",
    "englishName": "Megingjord",
    "icon": "items/2629.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0,
      "elv": 1
    },
    "rare": true,
    "relic": true
  },
  "2630": {
    "id": 2630,
    "name": "女神頸鍊",
    "englishName": "Brisingamen",
    "icon": "items/2630.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0,
      "elv": 1
    },
    "rare": true,
    "relic": true
  },
  "2666": {
    "id": 2666,
    "name": "希望之燈",
    "englishName": "Lantern of Hope",
    "icon": "items/2666.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2678": {
    "id": 2678,
    "name": "火焰國王戒指",
    "englishName": "Ring of Flame Lord",
    "icon": "items/2678.png",
    "slot": "acc",
    "cardSlots": 0,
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
            "stat": "areaMult",
            "value": 0.05
          }
        ],
        "text": "+5% 範圍"
      }
    ],
    "rare": true
  },
  "2679": {
    "id": 2679,
    "name": "共鳴戒指",
    "englishName": "Ring of Resonance",
    "icon": "items/2679.png",
    "slot": "acc",
    "cardSlots": 0,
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
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 冷卻縮減"
      }
    ],
    "rare": true
  },
  "2700": {
    "id": 2700,
    "name": "封印的紅色綢緞",
    "englishName": "Red Silk Seal",
    "icon": "items/2700.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2708": {
    "id": 2708,
    "name": "中華手工藝品",
    "englishName": "Chinese Handicraft",
    "icon": "items/2708.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2715": {
    "id": 2715,
    "name": "骷髏戒指",
    "englishName": "Skull Ring",
    "icon": "items/2715.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "2986": {
    "id": 2986,
    "name": "蛇戒",
    "englishName": "Snake Ring",
    "icon": "items/2986.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "5008": {
    "id": 5008,
    "name": "花冠",
    "englishName": "Puppy Love",
    "icon": "items/5008.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "5010": {
    "id": 5010,
    "name": "印地安髮帶",
    "englishName": "Indian Fillet",
    "icon": "items/5010.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 3
    }
  },
  "5012": {
    "id": 5012,
    "name": "學士帽",
    "englishName": "Ph.D Hat",
    "icon": "items/5012.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "5013": {
    "id": 5013,
    "name": "卡浩之角",
    "englishName": "Lord Kaho's Horn",
    "icon": "items/5013.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.1
          }
        ],
        "text": "+10% 範圍"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.06
          }
        ],
        "text": "+6% 傷害"
      }
    ],
    "rare": true
  },
  "5017": {
    "id": 5017,
    "name": "骨製頭盔",
    "englishName": "Bone Helm",
    "icon": "items/5017.png",
    "slot": "head_top",
    "cardSlots": 1,
    "bonuses": []
  },
  "5019": {
    "id": 5019,
    "name": "海盜船長帽",
    "englishName": "Corsair",
    "icon": "items/5019.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 5
    }
  },
  "5035": {
    "id": 5035,
    "name": "波利帽",
    "englishName": "Poring Hat",
    "icon": "items/5035.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "5038": {
    "id": 5038,
    "name": "小惡魔帽",
    "englishName": "Deviruchi Hat",
    "icon": "items/5038.png",
    "slot": "head_top",
    "cardSlots": 0,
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
    ],
    "rare": true
  },
  "5046": {
    "id": 5046,
    "name": "妖道帽",
    "englishName": "Bongun Hat",
    "icon": "items/5046.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 5
    }
  },
  "5087": {
    "id": 5087,
    "name": "撲克臉面具",
    "englishName": "Poker Face",
    "icon": "items/5087.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "5088": {
    "id": 5088,
    "name": "驚訝面具",
    "englishName": "Surprised Mask",
    "icon": "items/5088.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "5089": {
    "id": 5089,
    "name": "生氣面具",
    "englishName": "Annoyed Mask",
    "icon": "items/5089.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 1
    }
  },
  "5090": {
    "id": 5090,
    "name": "哥布靈首領面具",
    "englishName": "Goblin Leader Mask",
    "icon": "items/5090.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 2
    }
  },
  "5113": {
    "id": 5113,
    "name": "憤怒之嘴",
    "englishName": "Angry Snarl",
    "icon": "items/5113.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "5167": {
    "id": 5167,
    "name": "殭屍帽",
    "englishName": "Munak Hat",
    "icon": "items/5167.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 5
    }
  },
  "13001": {
    "id": 13001,
    "name": "天龍短劍",
    "englishName": "Dragon Killer",
    "icon": "items/13001.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.1
          }
        ],
        "text": "+10% 傷害"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.08
          }
        ],
        "text": "+8% 對頭目與不死族傷害"
      }
    ],
    "rare": true,
    "jobs": [
      "ninja"
    ],
    "wtype": "단검"
  },
  "13006": {
    "id": 13006,
    "name": "庫克力彎刀",
    "englishName": "Khukri",
    "icon": "items/13006.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 150,
      "matk": 0,
      "def": 0,
      "wlv": 3,
      "elv": 65
    },
    "jobs": [
      "ninja"
    ],
    "wtype": "단검"
  },
  "13007": {
    "id": 13007,
    "name": "破刃劍",
    "englishName": "Jitte",
    "icon": "items/13007.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 70,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 35
    },
    "jobs": [
      "ninja"
    ],
    "wtype": "단검"
  },
  "13011": {
    "id": 13011,
    "name": "匕首",
    "englishName": "Asura",
    "icon": "items/13011.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 50,
      "matk": 50,
      "def": 0,
      "wlv": 1,
      "elv": 12
    },
    "jobs": [
      "ninja"
    ],
    "wtype": "단검"
  },
  "13030": {
    "id": 13030,
    "name": "天龍短劍",
    "englishName": "Dragon Killer",
    "icon": "items/13030.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 110,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 60
    },
    "jobs": [
      "archer",
      "mage",
      "merchant",
      "ninja",
      "swordsman",
      "thief"
    ],
    "wtype": "단검"
  },
  "13046": {
    "id": 13046,
    "name": "刺針短劍",
    "englishName": "Krieg",
    "icon": "items/13046.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 110,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 50
    },
    "jobs": [
      "thief"
    ],
    "wtype": "단검"
  },
  "13101": {
    "id": 13101,
    "name": "六輪發手槍",
    "englishName": "Six Shooter",
    "icon": "items/13101.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true,
    "jobs": [
      "gunslinger"
    ],
    "wtype": "권총"
  },
  "13104": {
    "id": 13104,
    "name": "加立遜手槍",
    "englishName": "Garrison",
    "icon": "items/13104.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 50,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 1
    },
    "jobs": [
      "gunslinger"
    ],
    "wtype": "권총"
  },
  "13150": {
    "id": 13150,
    "name": "布林其來福槍",
    "englishName": "Branch",
    "icon": "items/13150.png",
    "slot": "weapon",
    "cardSlots": 3,
    "bonuses": [],
    "base": {
      "atk": 50,
      "matk": 0,
      "def": 0,
      "wlv": 1,
      "elv": 1
    },
    "jobs": [
      "gunslinger"
    ],
    "wtype": "라이플"
  },
  "13151": {
    "id": 13151,
    "name": "風暴來福槍",
    "englishName": "Cyclone",
    "icon": "items/13151.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 40,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 1
    },
    "jobs": [
      "gunslinger"
    ],
    "wtype": "라이플"
  },
  "13152": {
    "id": 13152,
    "name": "風暴來福槍",
    "englishName": "Cyclone",
    "icon": "items/13152.png",
    "slot": "weapon",
    "cardSlots": 1,
    "bonuses": [],
    "base": {
      "atk": 40,
      "matk": 0,
      "def": 0,
      "wlv": 2,
      "elv": 1
    },
    "jobs": [
      "gunslinger"
    ],
    "wtype": "라이플"
  },
  "13156": {
    "id": 13156,
    "name": "守門霰彈槍",
    "englishName": "Gate Keeper",
    "icon": "items/13156.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.12
          }
        ],
        "text": "+12% 傷害"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.08
          }
        ],
        "text": "+8% 範圍"
      }
    ],
    "rare": true,
    "jobs": [
      "gunslinger"
    ],
    "wtype": "샷건"
  },
  "13160": {
    "id": 13160,
    "name": "破壞者榴彈槍",
    "englishName": "Destroyer",
    "icon": "items/13160.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.16
          }
        ],
        "text": "+16% 傷害"
      },
      {
        "effects": [
          {
            "stat": "extraProjectiles",
            "value": 1
          }
        ],
        "text": "+1 投射物"
      }
    ],
    "rare": true,
    "jobs": [
      "gunslinger"
    ],
    "wtype": "샷건"
  },
  "13301": {
    "id": 13301,
    "name": "風魔輪飛鏢",
    "englishName": "Huuma Giant Wheel Shuriken",
    "icon": "items/13301.png",
    "slot": "weapon",
    "cardSlots": 2,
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
            "stat": "areaMult",
            "value": 0.06
          }
        ],
        "text": "+6% 範圍"
      }
    ],
    "jobs": [
      "ninja"
    ],
    "wtype": "수리검"
  },
  "13303": {
    "id": 13303,
    "name": "風魔熱火飛鏢",
    "englishName": "Huuma Blaze Shuriken",
    "icon": "items/13303.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.13
          }
        ],
        "text": "+13% 傷害"
      },
      {
        "effects": [
          {
            "stat": "projSpeedMult",
            "value": 0.08
          }
        ],
        "text": "+8% 投射物速度"
      }
    ],
    "rare": true,
    "jobs": [
      "ninja"
    ],
    "wtype": "수리검"
  },
  "13420": {
    "id": 13420,
    "name": "紅蓮劍",
    "englishName": "Red Lotus Sword",
    "icon": "items/13420.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 160,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 70
    },
    "jobs": [
      "merchant",
      "swordsman",
      "thief"
    ],
    "wtype": "검"
  },
  "13435": {
    "id": 13435,
    "name": "火靈之劍",
    "englishName": "Fire Brand",
    "icon": "items/13435.png",
    "slot": "weapon",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 100,
      "matk": 0,
      "def": 0,
      "wlv": 4,
      "elv": 40
    },
    "rare": true,
    "jobs": [
      "swordsman"
    ],
    "wtype": "검"
  },
  "18677": {
    "id": 18677,
    "name": "嘴刁櫻花樹枝",
    "englishName": "Cherry Twig in Mouth",
    "icon": "items/18677.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  },
  "18713": {
    "id": 18713,
    "name": "猴子毛帽",
    "englishName": "Monkey Fur Hat",
    "icon": "items/18713.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "18725": {
    "id": 18725,
    "name": "兔耳針織帽",
    "englishName": "Rabbit Knit Hat",
    "icon": "items/18725.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 5
    }
  },
  "18753": {
    "id": 18753,
    "name": "肉粽帽子",
    "englishName": "Rice Dumpling Hat",
    "icon": "items/18753.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "18893": {
    "id": 18893,
    "name": "龍之爪頭盔",
    "englishName": "Dragon Claw Helm",
    "icon": "items/18893.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 4
    }
  },
  "20813": {
    "id": 20813,
    "name": "生存斗篷",
    "englishName": "Manteau of Survival",
    "icon": "items/20813.png",
    "slot": "garment",
    "cardSlots": 0,
    "bonuses": [
      {
        "effects": [
          {
            "stat": "maxHp",
            "value": 40
          }
        ],
        "text": "+40 最大 HP"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 0.3
          }
        ],
        "text": "+0.3 HP/秒"
      }
    ]
  },
  "22847": {
    "id": 22847,
    "name": "普隆德拉卷軸",
    "englishName": "Prontera Patrol Badge",
    "icon": "items/22847.png",
    "slot": "acc",
    "cardSlots": 0,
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
            "stat": "armor",
            "value": 3
          }
        ],
        "text": "+3 護甲"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.05
          }
        ],
        "text": "-5% 受到傷害"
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
  "28560": {
    "id": 28560,
    "name": "太極護符",
    "englishName": "Yin Yang Talisman",
    "icon": "items/28560.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": [],
    "base": {
      "atk": 0,
      "matk": 0,
      "def": 0
    }
  }
};
