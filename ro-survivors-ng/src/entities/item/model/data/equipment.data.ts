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
    "name": "Sword",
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
    "name": "Falchion",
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
    "name": "Falchion",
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
    "name": "Blade",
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
    "name": "Blade",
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
    "name": "Rapier",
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
    "name": "Katana",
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
    "name": "Katana",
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
    "name": "Orcish Sword",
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
        "text": "+10% de daño"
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
    ],
    "rare": true,
    "jobs": [
      "swordsman"
    ],
    "wtype": "검"
  },
  "1125": {
    "id": 1125,
    "name": "Ring Pommel Saber",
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
    "name": "Saber",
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
    "name": "Saber",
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
    "name": "Haedong Gum",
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
    "name": "Ice Falchion",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 de Celeridad"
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
    "name": "Fire Brand",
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
    "name": "Cutlus",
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
    "name": "Mysteltainn",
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
        "text": "+15% de daño"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.1
          }
        ],
        "text": "+10% de daño a jefes y no-muertos"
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
    "name": "Slayer",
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
    "name": "Claymore",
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
    "name": "Dragon Slayer",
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
    "name": "Krasnaya",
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
    "name": "Knife",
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
    "name": "Knife",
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
    "name": "Main Gauche",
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
    "name": "Main Gauche",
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
    "name": "Main Gauche",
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
    "name": "Dirk",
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
    "name": "Dagger",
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
    "name": "Dagger",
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
    "name": "Stiletto",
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
    "name": "Stiletto",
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
    "name": "Stiletto",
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
    "name": "Gladius",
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
    "name": "Gladius",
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
    "name": "Gladius",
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
    "name": "Damascus",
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
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.04
          }
        ],
        "text": "+4% de crítico"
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
    "name": "Combat Knife",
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
    "name": "Moonlight Sword",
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
    "name": "Jur",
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
        "text": "+7% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.05
          }
        ],
        "text": "+5% de crítico"
      }
    ],
    "jobs": [
      "thief"
    ],
    "wtype": "단검"
  },
  "1252": {
    "id": 1252,
    "name": "EQUIPMENT_CATALOG.1252.name\u0004Katar",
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
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.04
          }
        ],
        "text": "+4% de crítico"
      }
    ],
    "jobs": [
      "assassin"
    ],
    "wtype": "카타르"
  },
  "1253": {
    "id": 1253,
    "name": "EQUIPMENT_CATALOG.1253.name\u0004Katar",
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
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.06
          }
        ],
        "text": "+6% de crítico"
      }
    ],
    "jobs": [
      "thief"
    ],
    "wtype": "단검"
  },
  "1254": {
    "id": 1254,
    "name": "Jamadhar",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "doubleChance",
            "value": 0.03
          }
        ],
        "text": "+3% de doble casteo"
      }
    ],
    "jobs": [
      "assassin"
    ],
    "wtype": "카타르"
  },
  "1256": {
    "id": 1256,
    "name": "Katar of Cold Icicle",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 de Celeridad"
      }
    ],
    "jobs": [
      "assassin"
    ],
    "wtype": "카타르"
  },
  "1258": {
    "id": 1258,
    "name": "Katar of Raging Blaze",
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
    "name": "Infiltrator",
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
        "text": "+12% de daño"
      },
      {
        "effects": [
          {
            "stat": "doubleChance",
            "value": 0.05
          }
        ],
        "text": "+5% de doble casteo"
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
    "name": "Loki's Nail",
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
        "text": "+15% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.06
          }
        ],
        "text": "+6% de crítico"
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
    "name": "Bloody Roar",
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
        "text": "+16% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.05
          }
        ],
        "text": "+5% de crítico"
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
    "name": "Katar of Raging Blaze",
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
    "name": "Axe",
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
    "name": "Axe",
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
    "name": "Orcish Axe",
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
    "name": "Orcish Axe",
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
    "name": "Battle Axe",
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
    "name": "Battle Axe",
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
    "name": "Hammer",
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
    "name": "Doom Slayer",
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
        "text": "+16% de daño"
      },
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": -0.04
          }
        ],
        "text": "-4% de velocidad de movimiento"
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
    "name": "Hurricane Fury",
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
    "name": "Javelin",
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
    "name": "Spear",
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
    "name": "Pike",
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
    "name": "Pike",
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
    "name": "Pike",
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
    "name": "Gungnir",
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
    "name": "Guisarme",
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
    "name": "Trident",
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
    "name": "Trident",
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
    "name": "Crescent Scythe",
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
        "text": "+16% de daño"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.1
          }
        ],
        "text": "+10% de área"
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
    "name": "Spectral Spear",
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
    "name": "Spectral Spear",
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
    "name": "Club",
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
    "name": "Club",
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
    "name": "Mace",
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
        "text": "+6% de daño"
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
    ],
    "jobs": [
      "acolyte",
      "merchant"
    ],
    "wtype": "클럽"
  },
  "1505": {
    "id": 1505,
    "name": "Mace",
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
    "name": "Mace",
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
    "name": "Smasher",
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
    "name": "Flail",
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
    "name": "Morning Star",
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
    "name": "Sword Mace",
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
    "name": "Sword Mace",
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
    "name": "Chain",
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
        "text": "+7% de daño"
      },
      {
        "effects": [
          {
            "stat": "stunChance",
            "value": 0.03
          }
        ],
        "text": "+3% de aturdir al golpear"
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
    "name": "Golden Mace",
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
    "name": "Long Mace",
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
    "name": "EQUIPMENT_CATALOG.1528.name\u0004Grand Cross",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.12
          }
        ],
        "text": "+12% de daño a jefes y no-muertos"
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
    "name": "Mjolnir",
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
    "name": "Book",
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
        "text": "+6% de daño"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 de Celeridad"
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
    "name": "Book of Billows",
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
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "castHaste",
            "value": 0.05
          }
        ],
        "text": "+5 de rapidez de casteo"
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
    "name": "Book of Blazing Sun",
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
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.06
          }
        ],
        "text": "+6% de área"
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
    "name": "Book of Apocalypse",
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
        "text": "+14% de daño"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 de Celeridad"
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
    "name": "Girl's Diary",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 0.6
          }
        ],
        "text": "+0,6 HP/s"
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
    "name": "Rod",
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
    "name": "Rod",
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
    "name": "Wand",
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
    "name": "Staff",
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
    "name": "Arc Wand",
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
    "name": "Arc Wand",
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
    "name": "Mighty Staff",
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
    "name": "Staff of Bordeaux",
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
    "name": "Staff of Bordeaux",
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
    "name": "Bow",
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
    "name": "Bow",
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
    "name": "Composite Bow",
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
    "name": "Great Bow",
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
    "name": "Great Bow",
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
    "name": "Cross Bow",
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
    "name": "Cross Bow",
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
    "name": "Hunter Bow",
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
    "name": "Ballista",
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
        "text": "+14% de daño"
      },
      {
        "effects": [
          {
            "stat": "extraProjectiles",
            "value": 1
          }
        ],
        "text": "+1 proyectil"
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
    "name": "Dragon Wing",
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
    "name": "Orc Archer Bow",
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
        "text": "+12% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.04
          }
        ],
        "text": "+4% de crítico"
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
    "name": "Waghnak",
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
        "text": "+7% de daño"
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
    ],
    "jobs": [
      "taekwon"
    ]
  },
  "1803": {
    "id": 1803,
    "name": "Knuckle Dusters",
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
        "text": "+7% de daño"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.03
          }
        ],
        "text": "+3 de Celeridad"
      }
    ],
    "jobs": [
      "monk"
    ],
    "wtype": "너클"
  },
  "1805": {
    "id": 1805,
    "name": "Studded Knuckles",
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
    ],
    "jobs": [
      "monk"
    ],
    "wtype": "너클"
  },
  "1806": {
    "id": 1806,
    "name": "Studded Knuckles",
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
    "name": "Claw",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "doubleChance",
            "value": 0.03
          }
        ],
        "text": "+3% de doble casteo"
      }
    ],
    "jobs": [
      "monk"
    ],
    "wtype": "너클"
  },
  "1812": {
    "id": 1812,
    "name": "Finger",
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
        "text": "+13% de daño"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.08
          }
        ],
        "text": "+8% de daño a jefes y no-muertos"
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
    "name": "Kaiser Knuckle",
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
        "text": "+16% de daño"
      },
      {
        "effects": [
          {
            "stat": "lowHpDamage",
            "value": 0.1
          }
        ],
        "text": "+10% de daño con poca vida"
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
    "name": "Violin",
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
        "text": "+6% de daño"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 de Celeridad"
      }
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "악기"
  },
  "1905": {
    "id": 1905,
    "name": "Lute",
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
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.05
          }
        ],
        "text": "+5% de área"
      }
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "악기"
  },
  "1909": {
    "id": 1909,
    "name": "Harp",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 de Celeridad"
      }
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "악기"
  },
  "1913": {
    "id": 1913,
    "name": "Electric Guitar",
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
        "text": "+14% de daño"
      },
      {
        "effects": [
          {
            "stat": "critChance",
            "value": 0.04
          }
        ],
        "text": "+4% de crítico"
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
    "name": "Rope",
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
        "text": "+6% de daño"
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
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "채찍"
  },
  "1954": {
    "id": 1954,
    "name": "Wire Whip",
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
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "채찍"
  },
  "1958": {
    "id": 1958,
    "name": "Tail Whip",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.05
          }
        ],
        "text": "+5% de área"
      }
    ],
    "jobs": [
      "bard"
    ],
    "wtype": "채찍"
  },
  "1964": {
    "id": 1964,
    "name": "Chemeti Whip",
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
        "text": "+14% de daño"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.05
          }
        ],
        "text": "+5 de Celeridad"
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
    "name": "Guard",
    "englishName": "Guard",
    "icon": "items/2101.png",
    "slot": "shield",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true
  },
  "2102": {
    "id": 2102,
    "name": "Guard",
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
    "name": "Buckler",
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
    "name": "Buckler",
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
    "name": "Mirror Shield",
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
    "name": "Mirror Shield",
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
    "name": "Holy Guard",
    "englishName": "Holy Guard",
    "icon": "items/2110.png",
    "slot": "shield",
    "cardSlots": 0,
    "bonuses": []
  },
  "2114": {
    "id": 2114,
    "name": "Stone Buckler",
    "englishName": "Stone Buckler",
    "icon": "items/2114.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": []
  },
  "2115": {
    "id": 2115,
    "name": "Valkyrie Shield",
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
        "text": "+2 de armadura"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.04
          }
        ],
        "text": "-4% de daño recibido"
      }
    ],
    "rare": true
  },
  "2116": {
    "id": 2116,
    "name": "Angelic Guard",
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
    "name": "Thorny Buckler",
    "englishName": "Thorny Buckler",
    "icon": "items/2124.png",
    "slot": "shield",
    "cardSlots": 1,
    "bonuses": []
  },
  "2201": {
    "id": 2201,
    "name": "Sunglasses",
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
    "name": "Diver Goggles",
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
    "name": "Fancy Flower",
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
    "name": "Ribbon",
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
    "name": "Bandana",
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
    "name": "Eye Patch",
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
    "name": "Kitty Band",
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
    "name": "Bunny Band",
    "englishName": "Bunny Band",
    "icon": "items/2214.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2220": {
    "id": 2220,
    "name": "Hat",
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
    "name": "Hat",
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
    "name": "Cap",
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
    "name": "Cap",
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
    "name": "Tiara",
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
        "text": "+4 de Celeridad"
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
  "2235": {
    "id": 2235,
    "name": "Crown",
    "englishName": "Crown",
    "icon": "items/2235.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2244": {
    "id": 2244,
    "name": "Big Ribbon",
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
    "name": "Sweet Gent",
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
    "name": "Golden Gear",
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
    "name": "Romantic Gent",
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
    "name": "Western Grace",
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
    "name": "Cute Ribbon",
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
    "name": "Monk Hat",
    "englishName": "Monk Hat",
    "icon": "items/2251.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2252": {
    "id": 2252,
    "name": "Wizard Hat",
    "englishName": "Wizard Hat",
    "icon": "items/2252.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2253": {
    "id": 2253,
    "name": "Sunflower",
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
    "name": "Angel Wings",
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
    "name": "Evil Wings",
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
    "name": "Majestic Goat",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.08
          }
        ],
        "text": "+8% de daño a jefes y no-muertos"
      }
    ],
    "rare": true
  },
  "2257": {
    "id": 2257,
    "name": "Unicorn Horn",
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
    "name": "Mini Glasses",
    "englishName": "Mini Glasses",
    "icon": "items/2260.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": []
  },
  "2262": {
    "id": 2262,
    "name": "Clown Nose",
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
    "name": "Zorro Mask",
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
    "name": "Munak Hat",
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
    "name": "Pipe",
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
    "name": "Stop Post",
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
    "name": "Ghost Bandana",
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
    "name": "Red Bandana",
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
    "name": "Nurse Cap",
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
    "name": "Sakkat",
    "englishName": "Sakkat",
    "icon": "items/2280.png",
    "slot": "head_top",
    "cardSlots": 1,
    "bonuses": []
  },
  "2282": {
    "id": 2282,
    "name": "Halo",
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
    "name": "Apple of Archer",
    "englishName": "Apple of Archer",
    "icon": "items/2285.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "2286": {
    "id": 2286,
    "name": "Elven Ears",
    "englishName": "Elven Ears",
    "icon": "items/2286.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": []
  },
  "2287": {
    "id": 2287,
    "name": "Pirate Bandana",
    "englishName": "Pirate Bandana",
    "icon": "items/2287.png",
    "slot": "head_top",
    "cardSlots": 1,
    "bonuses": []
  },
  "2288": {
    "id": 2288,
    "name": "Mr. Scream",
    "englishName": "Mr. Scream",
    "icon": "items/2288.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": []
  },
  "2289": {
    "id": 2289,
    "name": "Poo Poo Hat",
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
    "name": "Butterfly Mask",
    "englishName": "Butterfly Mask",
    "icon": "items/2291.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": []
  },
  "2292": {
    "id": 2292,
    "name": "Welding Mask",
    "englishName": "Welding Mask",
    "icon": "items/2292.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": []
  },
  "2296": {
    "id": 2296,
    "name": "Binoculars",
    "englishName": "Binoculars",
    "icon": "items/2296.png",
    "slot": "head_mid",
    "cardSlots": 0,
    "bonuses": []
  },
  "2297": {
    "id": 2297,
    "name": "Goblin Mask",
    "englishName": "Goblin Mask",
    "icon": "items/2297.png",
    "slot": "head_low",
    "cardSlots": 0,
    "bonuses": []
  },
  "2298": {
    "id": 2298,
    "name": "Green Feeler",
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
    "name": "Orc Helm",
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
        "text": "+2 de armadura"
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
  "2301": {
    "id": 2301,
    "name": "Cotton Shirt",
    "englishName": "Cotton Shirt",
    "icon": "items/2301.png",
    "slot": "armor",
    "cardSlots": 0,
    "bonuses": [],
    "starter": true
  },
  "2302": {
    "id": 2302,
    "name": "Cotton Shirt",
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
    "name": "Jacket",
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
    "name": "Jacket",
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
    "name": "Adventurer's Suit",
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
    "name": "Adventurer's Suit",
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
    "name": "Mantle",
    "englishName": "Mantle",
    "icon": "items/2307.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2308": {
    "id": 2308,
    "name": "Mantle",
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
    "name": "Mink Coat",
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
        "text": "+60 HP máximo"
      },
      {
        "effects": [
          {
            "stat": "damageReduction",
            "value": 0.04
          }
        ],
        "text": "-4% de daño recibido"
      }
    ],
    "rare": true
  },
  "2314": {
    "id": 2314,
    "name": "Chain Mail",
    "englishName": "Chain Mail",
    "icon": "items/2314.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2316": {
    "id": 2316,
    "name": "Full Plate",
    "englishName": "Full Plate",
    "icon": "items/2316.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2320": {
    "id": 2320,
    "name": "Formal Suit",
    "englishName": "Formal Suit",
    "icon": "items/2320.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2321": {
    "id": 2321,
    "name": "Silk Robe",
    "englishName": "Silk Robe",
    "icon": "items/2321.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2322": {
    "id": 2322,
    "name": "Silk Robe",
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
    "name": "Scapulare",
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
    "name": "Scapulare",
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
    "name": "Wooden Mail",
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
    "name": "Wooden Mail",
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
    "name": "Tights",
    "englishName": "Tights",
    "icon": "items/2330.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2333": {
    "id": 2333,
    "name": "Silver Robe",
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
    "name": "Thief Clothes",
    "englishName": "Thief Clothes",
    "icon": "items/2335.png",
    "slot": "armor",
    "cardSlots": 1,
    "bonuses": []
  },
  "2336": {
    "id": 2336,
    "name": "Thief Clothes",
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
    "name": "Ninja Suit",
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
    "name": "Odin's Blessing",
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
        "text": "+50 HP máximo"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 0.6
          }
        ],
        "text": "+0,6 HP/s"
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
    ],
    "rare": true
  },
  "2355": {
    "id": 2355,
    "name": "Angelic Protection",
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
    "name": "Valkyrie Armor",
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
    "name": "Ninja Suit",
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
    "name": "Sniping Suit",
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
        "text": "+5% de crítico"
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
    ],
    "rare": true
  },
  "2399": {
    "id": 2399,
    "name": "Dragon Vest",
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
    "name": "Sandals",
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
    "name": "Shoes",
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
    "name": "Shoes",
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
    "name": "Boots",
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
    "name": "Boots",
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
    "name": "Sleipnir",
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
    "name": "Greaves",
    "englishName": "Greaves",
    "icon": "items/2411.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": []
  },
  "2418": {
    "id": 2418,
    "name": "Vidar's Boots",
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
        "text": "+70 HP máximo"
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
    ],
    "rare": true
  },
  "2419": {
    "id": 2419,
    "name": "Goibne's Greaves",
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
        "text": "+2 de armadura"
      },
      {
        "effects": [
          {
            "stat": "speedMult",
            "value": 0.05
          }
        ],
        "text": "+5% de velocidad de movimiento"
      }
    ],
    "rare": true
  },
  "2420": {
    "id": 2420,
    "name": "Angel's Reincarnation",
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
    "name": "Tidal Shoes",
    "englishName": "Tidal Shoes",
    "icon": "items/2424.png",
    "slot": "shoes",
    "cardSlots": 1,
    "bonuses": []
  },
  "2502": {
    "id": 2502,
    "name": "Hood",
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
    "name": "Muffler",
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
    "name": "Muffler",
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
    "name": "Manteau",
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
    "name": "Manteau",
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
    "name": "Cape of Ancient Lord",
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
        "text": "+6% de daño"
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
    ],
    "rare": true
  },
  "2509": {
    "id": 2509,
    "name": "Manteau of Survival",
    "englishName": "Manteau of Survival",
    "icon": "items/2509.png",
    "slot": "garment",
    "cardSlots": 0,
    "bonuses": []
  },
  "2511": {
    "id": 2511,
    "name": "Skeleton Manteau",
    "englishName": "Skeleton Manteau",
    "icon": "items/2511.png",
    "slot": "garment",
    "cardSlots": 0,
    "bonuses": []
  },
  "2515": {
    "id": 2515,
    "name": "Eagle Wing",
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
        "text": "+5% de velocidad de movimiento"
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
    ],
    "rare": true
  },
  "2526": {
    "id": 2526,
    "name": "Coat of Dragon Scale",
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
    "name": "Dragon Breath",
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
    "name": "Dragon Manteau",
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
    "name": "Necklace",
    "englishName": "Necklace",
    "icon": "items/2603.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2604": {
    "id": 2604,
    "name": "Glove",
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
    "name": "Brooch",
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
    "name": "Clip",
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
    "name": "Rosary",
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
    "name": "Skull Ring",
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
    "name": "Gold Ring",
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
    "name": "Eye of Dullahan",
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
        "text": "+40 HP máximo"
      },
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
            "value": 0.04
          }
        ],
        "text": "+4% de daño"
      }
    ],
    "rare": true
  },
  "2615": {
    "id": 2615,
    "name": "Safety Ring",
    "englishName": "Safety Ring",
    "icon": "items/2615.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2616": {
    "id": 2616,
    "name": "Critical Ring",
    "englishName": "Critical Ring",
    "icon": "items/2616.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2617": {
    "id": 2617,
    "name": "Celebrant's Mitten",
    "englishName": "Celebrant's Mitten",
    "icon": "items/2617.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2619": {
    "id": 2619,
    "name": "Bow Thimble",
    "englishName": "Bow Thimble",
    "icon": "items/2619.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2620": {
    "id": 2620,
    "name": "Rogue's Treasure",
    "englishName": "Rogue's Treasure",
    "icon": "items/2620.png",
    "slot": "acc",
    "cardSlots": 0,
    "bonuses": []
  },
  "2623": {
    "id": 2623,
    "name": "Necklace",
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
        "text": "+15% de daño de venenos, quemaduras y sangrados"
      }
    ]
  },
  "2625": {
    "id": 2625,
    "name": "Brooch",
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
    "name": "Rosary",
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
    "name": "Belt",
    "englishName": "Belt",
    "icon": "items/2627.png",
    "slot": "acc",
    "cardSlots": 1,
    "bonuses": []
  },
  "2629": {
    "id": 2629,
    "name": "Megingjord",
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
    "name": "Brisingamen",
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
    "name": "Lantern of Hope",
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
    "name": "Ring of Flame Lord",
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
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.05
          }
        ],
        "text": "+5% de área"
      }
    ],
    "rare": true
  },
  "2679": {
    "id": 2679,
    "name": "Ring of Resonance",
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
        "text": "+50 HP máximo"
      },
      {
        "effects": [
          {
            "stat": "haste",
            "value": 0.04
          }
        ],
        "text": "+4 de Celeridad"
      }
    ],
    "rare": true
  },
  "2700": {
    "id": 2700,
    "name": "Red Silk Seal",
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
    "name": "Chinese Handicraft",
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
    "name": "Skull Ring",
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
    "name": "Snake Ring",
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
    "name": "Puppy Love",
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
    "name": "Indian Fillet",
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
    "name": "Ph.D Hat",
    "englishName": "Ph.D Hat",
    "icon": "items/5012.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "5013": {
    "id": 5013,
    "name": "Lord Kaho's Horn",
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
        "text": "+10% de área"
      },
      {
        "effects": [
          {
            "stat": "damageMult",
            "value": 0.06
          }
        ],
        "text": "+6% de daño"
      }
    ],
    "rare": true
  },
  "5017": {
    "id": 5017,
    "name": "Bone Helm",
    "englishName": "Bone Helm",
    "icon": "items/5017.png",
    "slot": "head_top",
    "cardSlots": 1,
    "bonuses": []
  },
  "5019": {
    "id": 5019,
    "name": "Corsair",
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
    "name": "Poring Hat",
    "englishName": "Poring Hat",
    "icon": "items/5035.png",
    "slot": "head_top",
    "cardSlots": 0,
    "bonuses": []
  },
  "5038": {
    "id": 5038,
    "name": "Deviruchi Hat",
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
    ],
    "rare": true
  },
  "5046": {
    "id": 5046,
    "name": "Bongun Hat",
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
    "name": "Poker Face",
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
    "name": "Surprised Mask",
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
    "name": "Annoyed Mask",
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
    "name": "Goblin Leader Mask",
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
    "name": "Angry Snarl",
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
    "name": "Munak Hat",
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
    "name": "Dragon Killer",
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
        "text": "+10% de daño"
      },
      {
        "effects": [
          {
            "stat": "bossUndeadMult",
            "value": 0.08
          }
        ],
        "text": "+8% de daño a jefes y no-muertos"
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
    "name": "Khukri",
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
    "name": "Jitte",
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
    "name": "EQUIPMENT_CATALOG.13011.name\u0004Asura",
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
    "name": "Dragon Killer",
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
    "name": "Krieg",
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
    "name": "Six Shooter",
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
    "name": "Garrison",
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
    "name": "Branch",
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
    "name": "Cyclone",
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
    "name": "Cyclone",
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
    "name": "Gate Keeper",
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
        "text": "+12% de daño"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.08
          }
        ],
        "text": "+8% de área"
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
    "name": "Destroyer",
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
        "text": "+16% de daño"
      },
      {
        "effects": [
          {
            "stat": "extraProjectiles",
            "value": 1
          }
        ],
        "text": "+1 proyectil"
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
    "name": "Huuma Giant Wheel Shuriken",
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
        "text": "+8% de daño"
      },
      {
        "effects": [
          {
            "stat": "areaMult",
            "value": 0.06
          }
        ],
        "text": "+6% de área"
      }
    ],
    "jobs": [
      "ninja"
    ],
    "wtype": "수리검"
  },
  "13303": {
    "id": 13303,
    "name": "Huuma Blaze Shuriken",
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
        "text": "+13% de daño"
      },
      {
        "effects": [
          {
            "stat": "projSpeedMult",
            "value": 0.08
          }
        ],
        "text": "+8% de velocidad de proyectil"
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
    "name": "Red Lotus Sword",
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
    "name": "Fire Brand",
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
    "name": "Cherry Twig in Mouth",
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
    "name": "Monkey Fur Hat",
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
    "name": "Rabbit Knit Hat",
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
    "name": "Rice Dumpling Hat",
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
    "name": "Dragon Claw Helm",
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
    "name": "Manteau of Survival",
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
        "text": "+40 HP máximo"
      },
      {
        "effects": [
          {
            "stat": "regen",
            "value": 0.3
          }
        ],
        "text": "+0,3 HP/s"
      }
    ]
  },
  "22847": {
    "id": 22847,
    "name": "Prontera Patrol Badge",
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
        "text": "+8% de HP máximo"
      },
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
            "stat": "damageReduction",
            "value": 0.05
          }
        ],
        "text": "-5% de daño recibido"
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
  "28560": {
    "id": 28560,
    "name": "Yin Yang Talisman",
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
