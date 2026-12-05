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
      "name": "武器",
      "desc": "狂擊、怒爆與劍術精通。",
      "icon": "sm_bash"
    },
    {
      "index": 1,
      "name": "狂怒",
      "desc": "快速普通攻擊、爆擊，HP 越低越危險。",
      "icon": "sm_autoberserk"
    },
    {
      "index": 2,
      "name": "守護",
      "desc": "HP、護甲與恢復。挑釁與霸體。",
      "icon": "sm_endure"
    }
  ],
  "mage": [
    {
      "index": 0,
      "name": "火",
      "desc": "火箭術、火焰之壁與環繞火焰。",
      "icon": "mg_firebolt"
    },
    {
      "index": 1,
      "name": "冰",
      "desc": "冰凍並控制怪物群。",
      "icon": "mg_frostdiver"
    },
    {
      "index": 2,
      "name": "奧術",
      "desc": "靈魂、雷擊與風暴。冷卻與詠唱。",
      "icon": "mg_soulstrike"
    }
  ],
  "archer": [
    {
      "index": 0,
      "name": "神射手",
      "desc": "普通攻擊、爆擊、二連矢與撤退。",
      "icon": "ac_double"
    },
    {
      "index": 1,
      "name": "奧術",
      "desc": "冷卻縮減、範圍、奧術射擊與火焰箭。",
      "icon": "ac_arcaneshot"
    },
    {
      "index": 2,
      "name": "圍攻",
      "desc": "箭雨、箭矢暴雨與衝鋒箭：堅守陣地，讓箭矢覆蓋戰場。",
      "icon": "ac_shower"
    }
  ],
  "acolyte": [
    {
      "index": 0,
      "name": "神聖",
      "desc": "治癒術、天使之淚與天使之賜福：在怪物群中自我治療撐下去。",
      "icon": "al_heal"
    },
    {
      "index": 1,
      "name": "驅魔",
      "desc": "神聖之光、天使之光與緩速術：淨化、標記並緩速的光。",
      "icon": "al_holylight"
    },
    {
      "index": 2,
      "name": "懲戒",
      "desc": "神聖重擊、鈍器／拳套／書本攻擊與光獵：通往武僧的路線。",
      "icon": "pr_macemastery"
    }
  ],
  "thief": [
    {
      "index": 0,
      "name": "暗殺",
      "desc": "施毒、毒藥瓶與腐蝕怪物群的毒素。",
      "icon": "tf_poison"
    },
    {
      "index": 1,
      "name": "戰鬥",
      "desc": "雙重攻擊、飛刀、撒沙、投石與掠奪。",
      "icon": "tf_double"
    },
    {
      "index": 2,
      "name": "暗影",
      "desc": "隱匿、影步與撒菱：脫逃且永不倒下。",
      "icon": "tf_hiding"
    }
  ],
  "merchant": [
    {
      "index": 0,
      "name": "交易",
      "desc": "金幣雨、露天商店與金幣：以金錢為武器。",
      "icon": "mc_overcharge"
    },
    {
      "index": 1,
      "name": "手推車",
      "desc": "手推車攻擊與手推車衝撞：手推車既是武器也是盾牌。",
      "icon": "mc_cartrevolution"
    },
    {
      "index": 2,
      "name": "鍛造",
      "desc": "金錢攻擊、吶喊與武器打擊。",
      "icon": "mc_mammonite"
    }
  ],
  "taekwon": [
    {
      "index": 0,
      "name": "暴風雨",
      "desc": "迴旋踢與轉身踢：橫掃一切的踢擊。",
      "icon": "tk_stormkick"
    },
    {
      "index": 1,
      "name": "戰鬥",
      "desc": "砸踢與還擊踢：致暈的打擊。",
      "icon": "tk_downkick"
    },
    {
      "index": 2,
      "name": "修行",
      "desc": "跑步、冥想與耐力。",
      "icon": "tk_hptime"
    }
  ],
  "ninja": [
    {
      "index": 0,
      "name": "投擲",
      "desc": "手裡劍與風魔：鋼鐵之雨。",
      "icon": "nj_syuriken"
    },
    {
      "index": 1,
      "name": "忍術",
      "desc": "火炎花與雷擊碎：忍者的火與雷。",
      "icon": "nj_kouenka"
    },
    {
      "index": 2,
      "name": "潛行",
      "desc": "苦無、迴避與爆擊。",
      "icon": "nj_utsusemi"
    }
  ],
  "gunslinger": [
    {
      "index": 0,
      "name": "槍手",
      "desc": "三連攻擊與五連擊：左輪連射。",
      "icon": "gs_tripleaction"
    },
    {
      "index": 1,
      "name": "霰彈槍",
      "desc": "火力全開與亡命之徒：近距離毀滅。",
      "icon": "gs_spreadattack"
    },
    {
      "index": 2,
      "name": "狙擊手",
      "desc": "百步穿楊與四面埋伏：精準射擊與榴彈。",
      "icon": "gs_tracking"
    }
  ],
  "knight": [
    {
      "index": 0,
      "name": "騎兵",
      "desc": "騎乘術讓你騎上大嘴鳥：踐踏、奔馳、騎乘攻擊與衝鋒攻擊。",
      "icon": "kn_riding"
    },
    {
      "index": 1,
      "name": "長矛",
      "desc": "連刺攻擊與投擲長矛攻擊：突刺與迴返的長矛。",
      "icon": "kn_spearmastery"
    },
    {
      "index": 2,
      "name": "雙手劍",
      "desc": "反擊與怪物互擊：用雙手劍承受攻擊再加以回敬。",
      "icon": "kn_twohandquicken"
    }
  ],
  "crusader": [
    {
      "index": 0,
      "name": "神聖騎兵",
      "desc": "神聖大嘴鳥讓你騎上大嘴鳥：神聖踐踏、長矛加速術與盾擊。",
      "icon": "sl_crusader"
    },
    {
      "index": 1,
      "name": "信仰",
      "desc": "聖十字攻擊與聖十字審判：以 HP 為代價，以光為武器。",
      "icon": "cr_holycross"
    },
    {
      "index": 2,
      "name": "盾牌",
      "desc": "迴旋盾擊與自動防禦：用盾牌打擊，也用盾牌屹立不倒。",
      "icon": "cr_shieldboomerang"
    }
  ],
  "wizard": [
    {
      "index": 0,
      "name": "火",
      "desc": "隕石術與火柱攻擊：天空與大地都在燃燒。",
      "icon": "so_summon_agni"
    },
    {
      "index": 1,
      "name": "冰",
      "desc": "霜凍之術與暴風雪：冰凍整群怪物。",
      "icon": "wl_jackfrost"
    },
    {
      "index": 2,
      "name": "暴風雨",
      "desc": "雷鳴術與怒雷強擊：永不停歇的雷電。",
      "icon": "wz_yupitel"
    }
  ],
  "sage": [
    {
      "index": 0,
      "name": "領域",
      "desc": "火元素領域與水元素領域：站在其中就能強化你的地面領域。",
      "icon": "so_warmer"
    },
    {
      "index": 1,
      "name": "地",
      "desc": "地震術與崩裂術：大地起身對抗怪物群。",
      "icon": "sa_seismicweapon"
    },
    {
      "index": 2,
      "name": "學者",
      "desc": "自動念咒與隨機技能：自己施放的法術與異想天開的魔法。",
      "icon": "sa_autospell"
    }
  ],
  "hunter": [
    {
      "index": 0,
      "name": "獵鷹",
      "desc": "閃電衝擊與獵鷹尋敵：你的獵鷹與你一同狩獵並標記獵物。",
      "icon": "ht_falcon"
    },
    {
      "index": 1,
      "name": "陷阱",
      "desc": "爆散陷阱與睡魔陷阱：牠們踏過的地面是你的。",
      "icon": "ht_claymoretrap"
    },
    {
      "index": 2,
      "name": "大型獵物",
      "desc": "動物猛擊與幻影箭：為大型獵物準備的箭。",
      "icon": "ra_wugmastery"
    }
  ],
  "bard": [
    {
      "index": 0,
      "name": "演奏",
      "desc": "奧義箭亂舞與不諧和音：用箭與音符對抗怪物群。",
      "icon": "tr_rhythmshooting"
    },
    {
      "index": 1,
      "name": "合奏",
      "desc": "搖籃曲與洛奇的悲鳴：讓怪物群沉睡或失手。",
      "icon": "bd_adaptation"
    },
    {
      "index": 2,
      "name": "聖歌",
      "desc": "戰鼓震天與不死神齊格弗里德：讓你更強的歌曲。",
      "icon": "ba_poembragi"
    }
  ],
  "priest": [
    {
      "index": 0,
      "name": "聖域",
      "desc": "光耀之堂與暗之障壁：神聖之地與屏障，讓你屹立不倒。",
      "icon": "pr_sanctuary"
    },
    {
      "index": 1,
      "name": "驅魔",
      "desc": "聖母之祈福與十字驅魔攻擊：淨化怪物群的光。",
      "icon": "pr_magnus"
    },
    {
      "index": 2,
      "name": "禮拜",
      "desc": "神威祈福與聖母之頌歌：讓你更強更快的祝福。",
      "icon": "pr_impositio"
    }
  ],
  "monk": [
    {
      "index": 0,
      "name": "氣彈",
      "desc": "蓄氣與彈指神通：你的氣化為環繞與射出的氣彈。",
      "icon": "mo_callspirits"
    },
    {
      "index": 1,
      "name": "連擊",
      "desc": "連環全身掌與猛龍誇強：以終結技收尾的連續攻擊。",
      "icon": "ch_chaincrush"
    },
    {
      "index": 2,
      "name": "阿修羅",
      "desc": "爆氣與阿修羅霸凰拳：所有的氣集中於一擊。",
      "icon": "mo_extremityfist"
    }
  ],
  "assassin": [
    {
      "index": 0,
      "name": "拳刃",
      "desc": "音速投擲與無影之牙：沒人看得見的斬擊。",
      "icon": "as_katar"
    },
    {
      "index": 1,
      "name": "毒",
      "desc": "塗毒與病毒散撥：你碰到的一切都會中毒。",
      "icon": "as_venomdust"
    },
    {
      "index": 2,
      "name": "暗影",
      "desc": "偽裝與毒刃：消失後從看不見的地方出手。",
      "icon": "as_cloaking"
    }
  ],
  "rogue": [
    {
      "index": 0,
      "name": "突擊",
      "desc": "背刺與潛擊：永遠從背後。",
      "icon": "rg_backstap"
    },
    {
      "index": 1,
      "name": "掠奪",
      "desc": "卸除武器與脅持：讓怪物群失去武器與鬥志。",
      "icon": "rg_stripweapon"
    },
    {
      "index": 2,
      "name": "詭計",
      "desc": "偷錢與塗鴉：別人的金幣與骯髒手段。",
      "icon": "rg_stealcoin"
    }
  ],
  "blacksmith": [
    {
      "index": 0,
      "name": "狂怒",
      "desc": "旋風斧與回力斧：旋轉飛舞的斧頭。",
      "icon": "nc_axetornado"
    },
    {
      "index": 1,
      "name": "鍛造",
      "desc": "無視體型攻擊與衝擊震地：完美的武器與震撼大地的錘擊。",
      "icon": "bs_weaponperfect"
    },
    {
      "index": 2,
      "name": "礦石",
      "desc": "貪婪與尋找礦石：戰利品、金幣與礦石雨。",
      "icon": "bs_findingore"
    }
  ],
  "alchemist": [
    {
      "index": 0,
      "name": "化學",
      "desc": "強酸攻擊與火煙瓶投擲：腐蝕強酸與燃燒瓶。",
      "icon": "am_acidterror"
    },
    {
      "index": 1,
      "name": "生命倫理",
      "desc": "生命體召喚與生物調撥：與你並肩作戰的生物。",
      "icon": "am_bioethics"
    },
    {
      "index": 2,
      "name": "製藥",
      "desc": "藥水投擲與化學保護：讓你屹立不倒的藥水與防護。",
      "icon": "am_potionpitcher"
    }
  ],
  "star_gladiator": [
    {
      "index": 0,
      "name": "太陽",
      "desc": "太陽的溫暖與太陽爆發：焚燒怪物群的太陽。",
      "icon": "sj_sunstance"
    },
    {
      "index": 1,
      "name": "月亮",
      "desc": "滿月踢與新月踢：橫掃與從天而降的踢擊。",
      "icon": "sj_lunarstance"
    },
    {
      "index": 2,
      "name": "星星",
      "desc": "流星墜落與太陽和月亮和星星的融合：墜落的星星與三大天體之力。",
      "icon": "sj_starstance"
    }
  ],
  "soul_linker": [
    {
      "index": 0,
      "name": "咒術",
      "desc": "艾斯麻與艾斯提：以靈魂為武器。",
      "icon": "sl_sma"
    },
    {
      "index": 1,
      "name": "靈魂",
      "desc": "艾斯敦、凱易哲與各職業之魂：什麼都會一點。",
      "icon": "sl_soullinker"
    },
    {
      "index": 2,
      "name": "凱",
      "desc": "凱阿希與凱誣僕：每次受擊都回血，並閃過關鍵的攻擊。",
      "icon": "sl_kaahi"
    }
  ]
};
