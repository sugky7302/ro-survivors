export const BIOLAB_ID = "biolab_b1";
export const BIOLAB_STORY_ID = "biolab_story";
export const BIOLAB_NAME = "Laboratorio de pruebas biológicas B1";
export const BIOLAB_PREREQUISITE = "timeholder";

const firstJobs = [
  { id: "ygnizem", name: "Dark Swordsman", level: 64, hp: 4370, speed: 110, damage: 42, exp: 21, radius: 18 },
  { id: "whikebain", name: "Dark Thief", level: 64, hp: 2480, speed: 154, damage: 35, exp: 17, radius: 15 },
  { id: "kavac", name: "Dark Archer", level: 65, hp: 2690, speed: 117, damage: 35, exp: 19, radius: 16,
    ranged: { range: 330, cd: 4.3, warn: 0, windup: .3, radius: 0, fx: "fx_arrow", arrow: 560 } },
  { id: "armaia", name: "Dark Merchant", level: 66, hp: 3940, speed: 107, damage: 41, exp: 20, radius: 18 },
  { id: "erend", name: "Dark Acolyte", level: 66, hp: 3480, speed: 116, damage: 37, exp: 20, radius: 16 },
  { id: "rawrel", name: "Dark Mage", level: 67, hp: 2810, speed: 103, damage: 39, exp: 21, radius: 16,
    ranged: { range: 315, cd: 4, warn: 1.4, windup: .35, radius: 48, fx: "fx_firepillar" } },
];

// Match Doppelganger's basic attack. Both lab sprites strike on frame 3 of 8.
const labMelee = Object.freeze({ reach: 40, interval: 1.4, multiplier: .30, impact: 3/8 });
const bosses = [
  { id: "lab_blacksmith", name: "Dark Blacksmith", level: 66, hp: 2500000, speed: 106, damage: 119, exp: 1400, radius: 28, scale: 1.45, boss: "mvp", lootRolls: 2, bossMelee: labMelee },
  { id: "lab_assassin", name: "Dark Assassin", level: 67, hp: 2850000, speed: 155, damage: 133, exp: 1700, radius: 25, scale: 1.45, boss: "mvp", lootRolls: 2, bossMelee: labMelee },
  // The Hunter uses the same single arrow at point-blank range and at a distance.
  { id: "lab_hunter", name: "Dark Hunter", level: 68, hp: 5020000, speed: 128, damage: 156, exp: 4200, radius: 26, scale: 1.45, boss: "mvp", lootRolls: 2,
    ranged: { minRange: 0, range: 450, cd: 2.6, warn: 0, windup: .3, radius: 0, fx: "fx_arrow", arrow: 620 } },
];

export const BIOLAB_MONSTERS = [...firstJobs, ...bosses];
export const BIOLAB_TRAITS = {
  ygnizem: ["demihuman", "fire", "medium"], whikebain: ["demihuman", "poison", "medium"],
  kavac: ["demihuman", "wind", "medium"], armaia: ["demihuman", "earth", "medium"],
  erend: ["demihuman", "holy", "medium"], rawrel: ["demihuman", "ghost", "medium"],
  lab_blacksmith: ["demihuman", "earth", "medium"], lab_assassin: ["demihuman", "poison", "medium"],
  lab_hunter: ["demihuman", "wind", "medium"],
};

const pool = firstJobs.map(({ id }) => id);
export const BIOLAB_STAGE = {
  map: "lhz_dun01_arena", bgm: BIOLAB_ID, runLength: 720, mvpTime: 180, jobCap: 100, jobExp: 4, mobExp: 2.9,
  start: [64, 68],
  waves: [
    { from: 0, to: 90, pool, perSecond: 1.4, maxAlive: 65 },
    { from: 90, to: 270, pool, perSecond: 2.1, maxAlive: 100 },
    { from: 270, to: 450, pool, perSecond: 3, maxAlive: 155 },
    { from: 450, to: 720, pool, perSecond: 3.8, maxAlive: 210 },
  ],
  bosses: bosses.map(({ id }, i) => ({ id, t: (i + 1) * 180 })),
  mobCurve: { like: "payon_cave", mult: 1.3 * 1.15 * 1.1 * 1.12 ** 7, hpMult: 1.1 },
  ramp: { hp: .104, damage: .3, gems: .25, full: 450, early: { hp: .24, until: 60 } },
  climb: 2.059, hpClimb: 2.091, mobHp: .791, mobAtk: .857, mobDmg: .75, gemExp: 1.38,
};

// The director releases the Blacksmith only after the first two fights and the gate.
export const BIOLAB_STORY = {
  ...BIOLAB_STAGE, map: "lhz_dun01", story: "biolab", start: [92, 147],
  bosses: [{ id: "lab_assassin" }, { id: "lab_hunter" }, { id: "lab_blacksmith" }],
  bossHp: Object.fromEntries(bosses.map(({ id, hp }) => [id, Math.round(hp * .1)])),
  bossDmg: Object.fromEntries(bosses.map(({ id }) => [id, .45])),
  waves: [
    { from: 0, to: 35, pool, perSecond: 2.4, maxAlive: 55 },
    { from: 35, to: 720, pool, perSecond: 3.2, maxAlive: 85 },
  ],
};

// The six-boss preview scheduled two encounters per 3-minute milestone.
// Keep the surviving boss at each shared milestone and the time already played.
export function resumeBiolab(snapshot) {
  // Old saves use the full laboratory. Recenter the encounter once, keeping
  // nearby drops and bosses in formation and distant ones inside the clear floor.
  if (snapshot.biolabMap !== BIOLAB_STAGE.map && snapshot.player) {
    const [x, y] = BIOLAB_STAGE.start.map(cell => (cell + .5) * 32);
    const relocate = item => {
      const dx = item.x - snapshot.player.x, dy = item.y - snapshot.player.y;
      const scale = Math.max(1, Math.hypot(dx, dy) / (18 * 32));
      return { ...item, x: x + dx / scale, y: y + dy / scale };
    };
    snapshot = { ...snapshot, biolabMap: BIOLAB_STAGE.map, player: { x, y },
      bosses: snapshot.bosses.map(relocate), pickups: snapshot.pickups.map(relocate) };
  }
  if (!snapshot.nextBoss || snapshot.biolabBossCount === bosses.length) return snapshot;
  const previous = ["kavac", "erend", "ygnizem"];
  return {
    ...snapshot,
    biolabBossCount: bosses.length,
    nextBoss: Math.floor(snapshot.nextBoss / 2),
    bosses: snapshot.bosses.flatMap(boss => {
      const index = previous.indexOf(boss.id);
      return index < 0 ? [] : [{ ...boss, id: bosses[index].id }];
    }),
    mvpsKilled: (snapshot.mvpsKilled ?? []).map(id => id === "ygnizem" ? "lab_hunter" : id),
  };
}

// Gear follows the defeated experiment's job, regardless of the player's job.
export const BIOLAB_GEAR = {
  ygnizem: [{ id: 1163, rate: 20 }, { id: 2328, rate: 10 }],
  whikebain: [{ id: 1222, rate: 20 }, { id: 2336, rate: 10 }],
  kavac: [{ id: 1711, rate: 20 }, { id: 2406, rate: 10 }],
  armaia: [{ id: 1355, rate: 20 }, { id: 2329, rate: 10 }],
  erend: [{ id: 1524, rate: 20 }, { id: 2324, rate: 10 }],
  rawrel: [{ id: 1612, rate: 20 }, { id: 2333, rate: 10 }],
  lab_blacksmith: [{ id: 1377, rate: 250 }, { id: 1370, rate: 200 }, { id: 1530, rate: 150 }, { id: 2329, rate: 100 }],
  lab_assassin: [{ id: 1254, rate: 250 }, { id: 1256, rate: 200 }, { id: 1258, rate: 150 }, { id: 1262, rate: 100 }],
  lab_hunter: [{ id: 1718, rate: 250 }, { id: 1722, rate: 200 }, { id: 1734, rate: 150 }, { id: 1724, rate: 100 }],
};

const labels = {
  [BIOLAB_NAME]: ["Biolabs B1", "活體實驗研究所 地下1樓"],
  "Un viejo conocido": ["An Old Acquaintance", "故人"],
  "Dark Thief": ["Dark Thief", "闇●盜賊"], "Dark Archer": ["Dark Archer", "闇●弓箭手"],
  "Dark Merchant": ["Dark Merchant", "闇●商人"], "Dark Acolyte": ["Dark Acolyte", "闇●服事"],
  "Dark Mage": ["Dark Mage", "闇●魔法師"], "Dark Swordsman": ["Dark Swordsman", "闇●劍士"],
  "Dark Blacksmith": ["Dark Blacksmith", "闇●鐵匠"], "Dark Assassin": ["Dark Assassin", "闇●刺客"],
  "Dark Hunter": ["Dark Hunter", "闇●獵人"],
  "Shadow Step": ["Shadow Step", "暗影步"], "Venom Slash": ["Venom Slash", "毒刃"],
  "Double Strafe": ["Double Strafe", "二連矢"], "Arrow Shower": ["Arrow Shower", "箭雨"],
  "Cart Charge": ["Cart Charge", "手推車衝撞"], "Hammer Fall": ["Hammer Fall", "大地之擊"],
  "Axe Tornado": ["Axe Tornado", "旋風斧"], "Katar Rush": ["Katar Rush", "拳刃連擊"],
  "Hunter's Volley": ["Hunter's Volley", "獵人齊射"],
};

export function biolabText(lang, key) {
  if (!Object.hasOwn(labels, key)) return;
  if (lang === "zh-TW") return labels[key][1];
  return lang === "es" ? key : labels[key][0];
}
