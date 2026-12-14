export const BIOLAB_ID = "biolab_b1";
export const BIOLAB_STORY_ID = "biolab_story";
export const BIOLAB_NAME = "Laboratorio de pruebas biológicas B1";
export const BIOLAB_PREREQUISITE = "timeholder";

// The six first-job experiments in the client's lhz_dun01 roster, in encounter order.
const experiments = [
  { id: "whikebain", name: "Dark Thief", level: 65, hp: 1210000, speed: 157, damage: 103, exp: 940, radius: 21, scale: 1.25, boss: "mini" },
  { id: "kavac", name: "Dark Archer", level: 65, hp: 1390000, speed: 118, damage: 108, exp: 1000, radius: 21, scale: 1.25, boss: "mini" },
  { id: "armaia", name: "Dark Merchant", level: 66, hp: 1750000, speed: 106, damage: 123, exp: 1150, radius: 23, scale: 1.25, boss: "mini" },
  { id: "erend", name: "Dark Acolyte", level: 67, hp: 1840000, speed: 117, damage: 119, exp: 1200, radius: 22, scale: 1.25, boss: "mini" },
  { id: "rawrel", name: "Dark Mage", level: 68, hp: 1920000, speed: 110, damage: 128, exp: 1400, radius: 22, scale: 1.25, boss: "mini" },
  { id: "ygnizem", name: "Dark Swordsman", level: 68, hp: 5020000, speed: 130, damage: 156, exp: 4200, radius: 27, scale: 1.45, boss: "mvp", lootRolls: 2 },
];

export const BIOLAB_MONSTERS = [
  { id: "metaling", name: "Metaling", level: 64, hp: 2450, speed: 140, damage: 34, exp: 17, radius: 15 },
  { id: "removal", name: "Remover", level: 66, hp: 3600, speed: 111, damage: 38, exp: 20, radius: 20, undead: true },
  { id: "gemini", name: "Gemini-S58", level: 67, hp: 4050, speed: 108, damage: 41, exp: 22, radius: 23 },
  ...experiments,
];

export const BIOLAB_TRAITS = {
  metaling: ["formless", "neutral", "small"], removal: ["undead", "undead", "medium"],
  gemini: ["formless", "water", "medium"], whikebain: ["demihuman", "poison", "medium"],
  kavac: ["demihuman", "wind", "medium"], armaia: ["demihuman", "earth", "medium"],
  erend: ["demihuman", "holy", "medium"], rawrel: ["demihuman", "ghost", "medium"],
  ygnizem: ["demihuman", "fire", "medium"],
};

export const BIOLAB_STAGE = {
  map: "lhz_dun01", bgm: BIOLAB_ID, runLength: 720, mvpTime: 180, jobCap: 100, jobExp: 4, mobExp: 2.9,
  start: [192, 229],
  waves: [
    { from: 0, to: 90, pool: ["metaling", "removal"], perSecond: 1.4, maxAlive: 65 },
    { from: 90, to: 270, pool: ["metaling", "removal", "gemini"], perSecond: 2.1, maxAlive: 100 },
    { from: 270, to: 450, pool: ["removal", "gemini", "metaling"], perSecond: 3, maxAlive: 155 },
    { from: 450, to: 720, pool: ["removal", "gemini", "metaling"], perSecond: 3.8, maxAlive: 210 },
  ],
  bosses: experiments.map(({ id }, i) => ({ id, t: (i + 1) * 90 })),
  mobCurve: { like: "payon_cave", mult: 1.3 * 1.15 * 1.1 * 1.12 ** 7, hpMult: 1.1 },
  ramp: { hp: .104, damage: .3, gems: .25, full: 450, early: { hp: .24, until: 60 } },
  climb: 2.059, hpClimb: 2.091, mobHp: .791, mobAtk: .857, mobDmg: .75, gemExp: 1.38,
};

// Story encounters advance by kills and the guard scene. The ordinary expedition uses the clock.
export const BIOLAB_STORY = {
  ...BIOLAB_STAGE, story: "biolab", start: [192, 247],
  bosses: experiments.map(({ id }) => ({ id })),
  bossHp: Object.fromEntries(experiments.map(({ id, hp }) => [id, Math.round(hp * .1)])),
  bossDmg: Object.fromEntries(experiments.map(({ id }) => [id, .45])),
  waves: [
    { from: 0, to: 35, pool: ["metaling", "removal"], perSecond: 2.4, maxAlive: 55 },
    { from: 35, to: 720, pool: ["metaling", "removal", "gemini"], perSecond: 3.2, maxAlive: 85 },
  ],
};

export const BIOLAB_GEAR = {
  metaling: [{ id: 2504, rate: 24 }, { id: 2253, rate: 5 }],
  removal: [{ id: 2329, rate: 30 }, { id: 2246, rate: 5 }],
  gemini: [{ id: 2411, rate: 18 }, { id: 2607, rate: 20 }],
  whikebain: [{ id: 2246, rate: 150 }, { id: 2411, rate: 100 }],
  kavac: [{ id: 2607, rate: 150 }, { id: 2504, rate: 100 }],
  armaia: [{ id: 2114, rate: 150 }, { id: 2329, rate: 100 }],
  erend: [{ id: 2108, rate: 150 }, { id: 2615, rate: 100 }],
  rawrel: [{ id: 1612, rate: 150 }, { id: 2252, rate: 100 }],
  ygnizem: [{ id: 2235, rate: 250 }, { id: 1648, rate: 200 }, { id: 2509, rate: 150 }, { id: 2616, rate: 100 }],
};

const labels = {
  [BIOLAB_NAME]: ["Biolabs B1", "活體實驗研究所 地下1樓"],
  "Un viejo conocido": ["An Old Acquaintance", "故人"],
  Metaling: ["Metaling", "金屬波利"], Remover: ["Remover", "消防魔"], "Gemini-S58": ["Gemini-S58", "雙子星-S58"],
  "Dark Thief": ["Dark Thief", "闇●盜賊"], "Dark Archer": ["Dark Archer", "闇●弓箭手"],
  "Dark Merchant": ["Dark Merchant", "闇●商人"], "Dark Acolyte": ["Dark Acolyte", "闇●服事"],
  "Dark Mage": ["Dark Mage", "闇●魔法師"], "Dark Swordsman": ["Dark Swordsman", "闇●劍士"],
  "Shadow Step": ["Shadow Step", "暗影步"], "Venom Slash": ["Venom Slash", "毒刃"],
  "Double Strafe": ["Double Strafe", "二連矢"], "Arrow Shower": ["Arrow Shower", "箭雨"],
  "Cart Charge": ["Cart Charge", "手推車衝撞"], "Hammer Fall": ["Hammer Fall", "大地之擊"],
  "Holy Light": ["Holy Light", "神聖之光"], "Sanctuary Pulse": ["Sanctuary Pulse", "聖域衝擊"],
  "Fire Pillar": ["Fire Pillar", "火柱"], "Lightning Storm": ["Lightning Storm", "雷暴術"],
  "Flame Charge": ["Flame Charge", "烈焰突進"], "Crimson Cross": ["Crimson Cross", "赤焰十字斬"],
};

export function biolabText(lang, key) {
  if (!Object.hasOwn(labels, key)) return;
  if (lang === "zh-TW") return labels[key][1];
  return lang === "es" ? key : labels[key][0];
}
