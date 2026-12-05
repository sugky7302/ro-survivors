/**
 * 塔的主題資料。來源：先前實作的 `work/tower-functional-catalog.json`。
 * 已用目前 build（`main-B5fPZH1M.js`）驗證：
 * `Ps=We.filter(a=>a.map&&pt[a.id]&&!a.storyOnly&&!a.season&&a.tier<3)` 對 `@entities/stage` 的 STAGES 求值，
 * 得到 prontera、sewer、sunken、byalan、payon、payon_cave 六個主題；
 * 每個主題的 MVP、`hA` 怪物池與 `pA` 小首領都與本檔一致（2026-12-06 由 t24 比對）。
 * 目前 build 的程式碼沒有使用塔的詛咒（只剩語系字串），所以本專案不實作詛咒。
 */
export const TOWER_SOURCE_DATA = {
    "blocks": [
        {
            "id": "prontera",
            "mapId": "prt_fild08",
            "mvpId": "mastering",
            "waves": [
                [
                    "poring",
                    "lunatic",
                    "fabre"
                ],
                [
                    "poring",
                    "lunatic",
                    "drops",
                    "picky",
                    "roda_frog"
                ],
                [
                    "drops",
                    "picky",
                    "roda_frog",
                    "condor",
                    "savage_babe"
                ],
                [
                    "condor",
                    "savage_babe",
                    "creamy",
                    "hornet",
                    "mandragora"
                ],
                [
                    "creamy",
                    "hornet",
                    "mandragora",
                    "baby_desert_wolf",
                    "rocker"
                ],
                [
                    "hornet",
                    "creamy",
                    "baby_desert_wolf",
                    "rocker"
                ],
                [
                    "creamy",
                    "baby_desert_wolf",
                    "rocker",
                    "hornet",
                    "mandragora"
                ]
            ],
            "minis": [
                "eclipse",
                "toad",
                "dragon_fly",
                "vocal"
            ],
            "summonId": "poring"
        },
        {
            "id": "sewer",
            "mapId": "prt_sewer",
            "mvpId": "golden_thief_bug",
            "waves": [
                [
                    "thief_bug",
                    "familiar",
                    "tarou"
                ],
                [
                    "thief_bug",
                    "familiar",
                    "tarou",
                    "thief_bug_egg"
                ],
                [
                    "tarou",
                    "plankton",
                    "drainliar",
                    "thief_bug"
                ],
                [
                    "drainliar",
                    "thief_bug_female",
                    "plankton",
                    "tarou"
                ],
                [
                    "thief_bug_female",
                    "cramp",
                    "drainliar",
                    "plankton"
                ]
            ],
            "minis": [
                "tarou_bite",
                "tarou_plague",
                "tarou_burrow"
            ],
            "summonId": "thief_bug"
        },
        {
            "id": "sunken",
            "mapId": "sunken_deck",
            "mvpId": "drake",
            "waves": [
                [
                    "kukre",
                    "marina"
                ],
                [
                    "kukre",
                    "marina",
                    "hydra",
                    "whisper"
                ],
                [
                    "marina",
                    "hydra",
                    "whisper",
                    "sword_fish"
                ],
                [
                    "whisper",
                    "sword_fish",
                    "pirate_skel"
                ],
                [
                    "whisper",
                    "sword_fish",
                    "pirate_skel",
                    "hydra"
                ]
            ],
            "minis": [
                "ghostring",
                "penomena"
            ],
            "summonId": "pirate_skel"
        },
        {
            "id": "byalan",
            "mapId": "byalan",
            "mvpId": "kraken",
            "waves": [
                [
                    "vadon",
                    "cornutus"
                ],
                [
                    "vadon",
                    "cornutus",
                    "marse"
                ],
                [
                    "cornutus",
                    "marse",
                    "obeaune",
                    "marine_sphere"
                ],
                [
                    "marse",
                    "obeaune",
                    "phen",
                    "marine_sphere"
                ],
                [
                    "obeaune",
                    "phen",
                    "merman",
                    "marine_sphere"
                ],
                [
                    "phen",
                    "merman",
                    "obeaune",
                    "marse"
                ]
            ],
            "minis": [
                "deviace",
                "strouf",
                "king_dramoh"
            ],
            "summonId": "kraken_leg"
        },
        {
            "id": "payon",
            "mapId": "pay_fild08",
            "mvpId": "eddga",
            "waves": [
                [
                    "spore",
                    "willow",
                    "poporing"
                ],
                [
                    "spore",
                    "willow",
                    "poporing",
                    "snake",
                    "worm_tail"
                ],
                [
                    "poporing",
                    "snake",
                    "worm_tail",
                    "poison_spore",
                    "smokie"
                ],
                [
                    "worm_tail",
                    "poison_spore",
                    "smokie",
                    "wolf",
                    "elder_willow"
                ],
                [
                    "smokie",
                    "wolf",
                    "elder_willow",
                    "dragon_tail",
                    "bigfoot"
                ],
                [
                    "wolf",
                    "dragon_tail",
                    "bigfoot",
                    "greatest_general",
                    "dokebi"
                ],
                [
                    "dragon_tail",
                    "bigfoot",
                    "greatest_general",
                    "dokebi",
                    "nine_tail"
                ]
            ],
            "minis": [
                "angeling",
                "deviling",
                "vagabond_wolf"
            ],
            "summonId": "bigfoot"
        },
        {
            "id": "payon_cave",
            "mapId": "payon_cave",
            "mvpId": "moonlight",
            "waves": [
                [
                    "zombie",
                    "skeleton",
                    "poporing"
                ],
                [
                    "zombie",
                    "skeleton",
                    "poporing",
                    "skel_archer"
                ],
                [
                    "skeleton",
                    "skel_archer",
                    "zombie",
                    "skel_soldier"
                ],
                [
                    "skel_soldier",
                    "skel_archer",
                    "munak",
                    "bon_gun"
                ],
                [
                    "munak",
                    "bon_gun",
                    "sohee",
                    "horong"
                ],
                [
                    "sohee",
                    "horong",
                    "nine_tail",
                    "bon_gun",
                    "munak"
                ]
            ],
            "minis": [
                "skeleton_general",
                "cat_o_nine_tail",
                "hyegun"
            ],
            "summonId": "nine_tail"
        }
    ],
    "upgrades": [
        {
            "id": "damage",
            "group": "dmg",
            "nameKey": "tower.upgrades.damage.name",
            "detailKey": "tower.upgrades.damage.detail",
            "icon": "/assets/runitems/e_dmg.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "damageMult",
                "type": "multiply",
                "perRank": 0.15
            }
        },
        {
            "id": "crit",
            "group": "dmg",
            "nameKey": "tower.upgrades.crit.name",
            "detailKey": "tower.upgrades.crit.detail",
            "icon": "/assets/runitems/e_crit.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "critChance",
                "type": "add",
                "perRank": 0.01
            }
        },
        {
            "id": "critDmg",
            "group": "dmg",
            "nameKey": "tower.upgrades.critDmg.name",
            "detailKey": "tower.upgrades.critDmg.detail",
            "icon": "/assets/runitems/e_critdmg.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "critMult",
                "type": "add",
                "perRank": 0.25
            }
        },
        {
            "id": "boss",
            "group": "dmg",
            "nameKey": "tower.upgrades.boss.name",
            "detailKey": "tower.upgrades.boss.detail",
            "icon": "/assets/runitems/p_dmg.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "bossEliteMult",
                "type": "add",
                "perRank": 0.1
            }
        },
        {
            "id": "dot",
            "group": "dmg",
            "nameKey": "tower.upgrades.dot.name",
            "detailKey": "tower.upgrades.dot.detail",
            "icon": "/assets/runitems/e_dot.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "dotDmg",
                "type": "add",
                "perRank": 0.3
            }
        },
        {
            "id": "haste",
            "group": "pace",
            "nameKey": "tower.upgrades.haste.name",
            "detailKey": "tower.upgrades.haste.detail",
            "icon": "/assets/runitems/p_cd.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "haste",
                "type": "add",
                "perRank": 0.02
            }
        },
        {
            "id": "cast",
            "group": "pace",
            "nameKey": "tower.upgrades.cast.name",
            "detailKey": "tower.upgrades.cast.detail",
            "icon": "/assets/runitems/e_cast.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "castHaste",
                "type": "add",
                "perRank": 0.02
            }
        },
        {
            "id": "double",
            "group": "pace",
            "nameKey": "tower.upgrades.double.name",
            "detailKey": "tower.upgrades.double.detail",
            "icon": "/assets/runitems/b_cast.png",
            "maximum": 50,
            "costBase": 1,
            "effect": {
                "field": "doubleChance",
                "type": "add",
                "perRank": 0.02
            }
        },
        {
            "id": "area",
            "group": "reach",
            "nameKey": "tower.upgrades.area.name",
            "detailKey": "tower.upgrades.area.detail",
            "icon": "/assets/runitems/e_area.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "areaMult",
                "type": "multiply",
                "perRank": 0.15
            }
        },
        {
            "id": "reach",
            "group": "reach",
            "nameKey": "tower.upgrades.reach.name",
            "detailKey": "tower.upgrades.reach.detail",
            "icon": "/assets/runitems/p_reach.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "reachMult",
                "type": "add",
                "perRank": 0.1
            }
        },
        {
            "id": "targets",
            "group": "reach",
            "nameKey": "tower.upgrades.targets.name",
            "detailKey": "tower.upgrades.targets.detail",
            "icon": "/assets/runitems/b_plenty.png",
            "maximum": 5,
            "costBase": 10,
            "effect": {
                "field": "ext.towerTargets",
                "type": "set",
                "perRank": 1
            }
        },
        {
            "id": "proj",
            "group": "reach",
            "nameKey": "tower.upgrades.proj.name",
            "detailKey": "tower.upgrades.proj.detail",
            "icon": "/assets/runitems/b_double.png",
            "maximum": 5,
            "costBase": 10,
            "effect": {
                "field": "ext.towerProj",
                "type": "set",
                "perRank": 1
            }
        },
        {
            "id": "repeat",
            "group": "reach",
            "nameKey": "tower.upgrades.repeat.name",
            "detailKey": "tower.upgrades.repeat.detail",
            "icon": "/assets/runitems/e_dmg.png",
            "maximum": 5,
            "costBase": 10,
            "effect": {
                "field": "ext.towerRepeat",
                "type": "set",
                "perRank": 1
            }
        },
        {
            "id": "pierce",
            "group": "reach",
            "nameKey": "tower.upgrades.pierce.name",
            "detailKey": "tower.upgrades.pierce.detail",
            "icon": "/assets/runitems/b_dmg.png",
            "maximum": 5,
            "costBase": 10,
            "effect": {
                "field": "ext.towerPierce",
                "type": "set",
                "perRank": 0.1
            }
        },
        {
            "id": "hp",
            "group": "survive",
            "nameKey": "tower.upgrades.hp.name",
            "detailKey": "tower.upgrades.hp.detail",
            "icon": "/assets/runitems/e_hp.png",
            "maximum": 999,
            "costBase": 1,
            "effect": {
                "field": "maxHp",
                "type": "multiply",
                "perRank": 0.1
            }
        },
        {
            "id": "guard",
            "group": "survive",
            "nameKey": "tower.upgrades.guard.name",
            "detailKey": "tower.upgrades.guard.detail",
            "icon": "/assets/runitems/e_armor.png",
            "maximum": 40,
            "costBase": 1,
            "effect": {
                "field": "damageReduction",
                "type": "add",
                "perRank": 0.015
            }
        },
        {
            "id": "flee",
            "group": "survive",
            "nameKey": "tower.upgrades.flee.name",
            "detailKey": "tower.upgrades.flee.detail",
            "icon": "/assets/runitems/e_dodge.png",
            "maximum": 50,
            "costBase": 1,
            "effect": {
                "field": "flee",
                "type": "add",
                "perRank": 0.01
            }
        },
        {
            "id": "regen",
            "group": "survive",
            "nameKey": "tower.upgrades.regen.name",
            "detailKey": "tower.upgrades.regen.detail",
            "icon": "/assets/runitems/p_regen.png",
            "maximum": 12,
            "costBase": 3,
            "effect": {
                "field": "regen",
                "type": "add",
                "perRank": 0.5
            }
        },
        {
            "id": "lifesteal",
            "group": "survive",
            "nameKey": "tower.upgrades.lifesteal.name",
            "detailKey": "tower.upgrades.lifesteal.detail",
            "icon": "/assets/runitems/b_lifesteal.png",
            "maximum": 10,
            "costBase": 3,
            "effect": {
                "field": "lifesteal",
                "type": "add",
                "perRank": 0.0001
            }
        },
        {
            "id": "speed",
            "group": "survive",
            "nameKey": "tower.upgrades.speed.name",
            "detailKey": "tower.upgrades.speed.detail",
            "icon": "/assets/runitems/p_speed.png",
            "maximum": 12,
            "costBase": 3,
            "effect": {
                "field": "speedMult",
                "type": "multiply",
                "perRank": 0.04
            }
        }
    ],
    "monsters": [
        {
            "id": "poring",
            "hp": 30,
            "damage": 3
        },
        {
            "id": "lunatic",
            "hp": 25,
            "damage": 3
        },
        {
            "id": "fabre",
            "hp": 35,
            "damage": 4
        },
        {
            "id": "pupa",
            "hp": 60,
            "damage": 0
        },
        {
            "id": "drops",
            "hp": 45,
            "damage": 5
        },
        {
            "id": "picky",
            "hp": 40,
            "damage": 4
        },
        {
            "id": "roda_frog",
            "hp": 55,
            "damage": 5
        },
        {
            "id": "peco_egg",
            "hp": 90,
            "damage": 0
        },
        {
            "id": "condor",
            "hp": 65,
            "damage": 6
        },
        {
            "id": "savage_babe",
            "hp": 75,
            "damage": 7
        },
        {
            "id": "creamy",
            "hp": 80,
            "damage": 7
        },
        {
            "id": "hornet",
            "hp": 70,
            "damage": 7
        },
        {
            "id": "mandragora",
            "hp": 160,
            "damage": 10
        },
        {
            "id": "baby_desert_wolf",
            "hp": 150,
            "damage": 11
        },
        {
            "id": "rocker",
            "hp": 200,
            "damage": 13
        },
        {
            "id": "eclipse",
            "hp": 3400,
            "damage": 18
        },
        {
            "id": "toad",
            "hp": 4600,
            "damage": 20
        },
        {
            "id": "dragon_fly",
            "hp": 5600,
            "damage": 22
        },
        {
            "id": "vocal",
            "hp": 7500,
            "damage": 25
        },
        {
            "id": "mastering",
            "hp": 52000,
            "damage": 44
        },
        {
            "id": "thief_bug_egg",
            "hp": 195,
            "damage": 0
        },
        {
            "id": "familiar",
            "hp": 225,
            "damage": 9
        },
        {
            "id": "thief_bug",
            "hp": 255,
            "damage": 10
        },
        {
            "id": "tarou",
            "hp": 285,
            "damage": 10
        },
        {
            "id": "plankton",
            "hp": 330,
            "damage": 11
        },
        {
            "id": "drainliar",
            "hp": 300,
            "damage": 11
        },
        {
            "id": "thief_bug_female",
            "hp": 345,
            "damage": 12
        },
        {
            "id": "cramp",
            "hp": 390,
            "damage": 13
        },
        {
            "id": "tarou_bite",
            "hp": 5500,
            "damage": 23
        },
        {
            "id": "tarou_plague",
            "hp": 5500,
            "damage": 21
        },
        {
            "id": "tarou_burrow",
            "hp": 5500,
            "damage": 23
        },
        {
            "id": "golden_thief_bug",
            "hp": 58000,
            "damage": 47
        },
        {
            "id": "chonchon",
            "hp": 30,
            "damage": 4
        },
        {
            "id": "goblin",
            "hp": 160,
            "damage": 11
        },
        {
            "id": "kobold",
            "hp": 180,
            "damage": 12
        },
        {
            "id": "orc_skeleton",
            "hp": 300,
            "damage": 18
        },
        {
            "id": "ghostring",
            "hp": 28000,
            "damage": 24
        },
        {
            "id": "orc_hero",
            "hp": 22500,
            "damage": 50
        },
        {
            "id": "osiris",
            "hp": 33000,
            "damage": 60
        },
        {
            "id": "baphomet",
            "hp": 60000,
            "damage": 80
        },
        {
            "id": "kukre",
            "hp": 560,
            "damage": 9
        },
        {
            "id": "marina",
            "hp": 620,
            "damage": 10
        },
        {
            "id": "hydra",
            "hp": 680,
            "damage": 12
        },
        {
            "id": "whisper",
            "hp": 590,
            "damage": 13
        },
        {
            "id": "penomena",
            "hp": 28000,
            "damage": 29
        },
        {
            "id": "sword_fish",
            "hp": 740,
            "damage": 18
        },
        {
            "id": "pirate_skel",
            "hp": 800,
            "damage": 20
        },
        {
            "id": "drake",
            "hp": 180000,
            "damage": 49
        },
        {
            "id": "vadon",
            "hp": 820,
            "damage": 12
        },
        {
            "id": "cornutus",
            "hp": 900,
            "damage": 12
        },
        {
            "id": "marse",
            "hp": 860,
            "damage": 13
        },
        {
            "id": "phen",
            "hp": 1100,
            "damage": 15
        },
        {
            "id": "obeaune",
            "hp": 1200,
            "damage": 15
        },
        {
            "id": "marine_sphere",
            "hp": 950,
            "damage": 16
        },
        {
            "id": "merman",
            "hp": 1400,
            "damage": 18
        },
        {
            "id": "kraken_leg",
            "hp": 9000,
            "damage": 22
        },
        {
            "id": "deviace",
            "hp": 30000,
            "damage": 30
        },
        {
            "id": "strouf",
            "hp": 50000,
            "damage": 35
        },
        {
            "id": "king_dramoh",
            "hp": 80000,
            "damage": 40
        },
        {
            "id": "kraken",
            "hp": 280000,
            "damage": 62
        },
        {
            "id": "spore",
            "hp": 830,
            "damage": 12
        },
        {
            "id": "willow",
            "hp": 860,
            "damage": 12
        },
        {
            "id": "poporing",
            "hp": 840,
            "damage": 13
        },
        {
            "id": "snake",
            "hp": 1200,
            "damage": 15
        },
        {
            "id": "worm_tail",
            "hp": 1250,
            "damage": 15
        },
        {
            "id": "poison_spore",
            "hp": 1300,
            "damage": 16
        },
        {
            "id": "smokie",
            "hp": 1350,
            "damage": 17
        },
        {
            "id": "wolf",
            "hp": 1400,
            "damage": 18
        },
        {
            "id": "elder_willow",
            "hp": 1650,
            "damage": 20
        },
        {
            "id": "dragon_tail",
            "hp": 1450,
            "damage": 21
        },
        {
            "id": "bigfoot",
            "hp": 2000,
            "damage": 24
        },
        {
            "id": "greatest_general",
            "hp": 2200,
            "damage": 22
        },
        {
            "id": "dokebi",
            "hp": 1900,
            "damage": 25
        },
        {
            "id": "nine_tail",
            "hp": 2100,
            "damage": 27
        },
        {
            "id": "angeling",
            "hp": 35100,
            "damage": 30
        },
        {
            "id": "deviling",
            "hp": 58500,
            "damage": 36
        },
        {
            "id": "vagabond_wolf",
            "hp": 93600,
            "damage": 42
        },
        {
            "id": "eddga",
            "hp": 338000,
            "damage": 72
        },
        {
            "id": "zombie",
            "hp": 2875,
            "damage": 28
        },
        {
            "id": "skeleton",
            "hp": 2760,
            "damage": 28
        },
        {
            "id": "skel_archer",
            "hp": 2640,
            "damage": 26
        },
        {
            "id": "skel_soldier",
            "hp": 3385,
            "damage": 31
        },
        {
            "id": "munak",
            "hp": 3540,
            "damage": 32
        },
        {
            "id": "bon_gun",
            "hp": 3265,
            "damage": 33
        },
        {
            "id": "sohee",
            "hp": 3775,
            "damage": 34
        },
        {
            "id": "horong",
            "hp": 1890,
            "damage": 30
        },
        {
            "id": "skeleton_general",
            "hp": 71250,
            "damage": 46
        },
        {
            "id": "cat_o_nine_tail",
            "hp": 112500,
            "damage": 52
        },
        {
            "id": "hyegun",
            "hp": 150000,
            "damage": 58
        },
        {
            "id": "moonlight",
            "hp": 1000000,
            "damage": 80
        },
        {
            "id": "orc_warrior",
            "hp": 3900,
            "damage": 36
        },
        {
            "id": "orc_lady",
            "hp": 3500,
            "damage": 34
        },
        {
            "id": "high_orc",
            "hp": 190000,
            "damage": 62
        }
    ]
} as const;
