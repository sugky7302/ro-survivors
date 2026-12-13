import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createStaticModuleLoader } from './load-static-module.mjs';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const jobs = {
  swordsman: { weapon: 1104, stats: { str: 30, agi: 15, vit: 15, int: 5, dex: 13, luk: 12 }, skills: ['bash', 'magnum_break'] },
  archer: { weapon: 1702, stats: { str: 8, agi: 20, vit: 15, int: 5, dex: 30, luk: 12 }, skills: ['double_strafe', 'arrow_shower'] },
  mage: { weapon: 1602, stats: { str: 5, agi: 15, vit: 15, int: 30, dex: 13, luk: 12 }, skills: ['frost_diver', 'fire_bolt'] },
};
const stages = ['prontera', 'sewer'];
const defaultSeeds = 10;
const defaultSeconds = 120;
const stepMs = 1000 / 60;
const idle = { moveX: 0, moveY: 0 };
const movements = [{ moveX: 1, moveY: 0 }, { moveX: 0, moveY: 1 }, { moveX: -1, moveY: 0 }, { moveX: 0, moveY: -1 }];
const primaryMetrics = {
  vigil: 'effectiveHp', gale_afterimage: 'effectiveHp', hunter_instinct: 'rareCollected',
  coin_magnet: 'zeny', blood_debt: 'dps', stigmata: 'effectiveHp', resolve: 'effectiveHp', spark: 'dps',
  skyrend: 'dps', frost_coffin: 'dps', artisan_strike: 'dps', hoard: 'runExp',
  afterimage_step: 'dps', silent_watch: 'effectiveHp',
};
const metrics = [
  'dps', 'activeDps', 'effectiveHp', 'hpLost', 'shieldAbsorbed', 'healing', 'pressure',
  'survivalSec', 'runExp', 'baseExp', 'zeny', 'rareCollected', 'kills', 'triggers',
];

/** 使用專案既有的 Node 入口載入正式模擬與效果清冊。 */
export async function loadBattleRules() {
  await import('@angular/compiler');
  const load = createStaticModuleLoader(root);
  return {
    ...load('src/game/inventory/index.ts'),
    ...load('src/game/characters/index.ts'),
    ...load('src/game/difficulty/index.ts'),
    ...load('src/game/items/index.ts'),
    ...load('src/game/equipment/index.ts'),
    createMulberry32: load('src/engine/index.ts').createMulberry32,
    ...load('src/game/runtime/battle-simulator.ts'),
  };
}

/** 建立同一角色與武器。效果由實際穿戴的裝備載入。 */
function battleConfig(api, { job, stage, seed, effectIds, rules = 2 }) {
  const preset = jobs[job];
  const character = api.createCharacter({
    name: '裝備效果量測', job, slot: 0, look: api.DEFAULT_CHARACTER_LOOK, stats: api.initialStats(),
  }, { id: 'measure-gear-effect', createdAt: 1, characters: [] });
  const weapon = {
    uid: 'measurement-weapon', itemId: preset.weapon, quality: api.RarityIndex.Relic,
    refine: 3, tier: 1, ilvl: 15, affixes: [], cards: [],
    ...(effectIds.length > 0 && { gearEffects: effectIds }),
  };
  return {
    character: { ...character, level: 25, stats: preset.stats, equipped: { weapon: weapon.uid } },
    stash: api.normalizeAccountStash({ inventory: [weapon] }),
    stageId: stage, seed, difficulty: api.DEFAULT_DIFFICULTY, activePerks: [],
    standaloneBalanceRules: true, gearEffectRules: rules,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200 },
    testInitialSkills: preset.skills.map((id) => ({ id, level: 3 })),
  };
}

/** 按場內時間重播同一個走位循環。靜止時保留普攻及自動技能。 */
function movementAt(tick) {
  const segment = Math.floor(tick / 720);
  return tick % 720 < 480 ? idle : movements[segment % movements.length];
}

/** 在模擬器的正式傷害與治療入口擷取實際生命收支。 */
function observeBattle(sim) {
  const observed = { pressure: 0, hpLost: 0, shieldAbsorbed: 0, healing: 0, runExp: 0, lowHpSkillHits: 0 };
  const { hurtPlayer, healPlayer, gainRunExp, damageMonsterWithPipeline } = sim;
  sim.hurtPlayer = function (...args) {
    if (this.dead || this.invulnMs > 0 || this.pyramidLootProtected()) return hurtPlayer.apply(this, args);
    const { hp, shield } = this;
    observed.pressure += args[0];
    hurtPlayer.apply(this, args);
    observed.hpLost += Math.max(0, hp - Math.max(0, this.hp));
    observed.shieldAbsorbed += Math.max(0, shield - this.shield);
  };
  sim.healPlayer = function (...args) {
    const { hp } = this;
    healPlayer.apply(this, args);
    observed.healing += Math.max(0, this.hp - hp);
  };
  sim.gainRunExp = function (amount) {
    if (!this.dead && amount > 0) observed.runExp += amount * this.stats.expMult;
    gainRunExp.call(this, amount);
  };
  sim.damageMonsterWithPipeline = function (hit) {
    if (!hit.isBasic && this.hp / this.stats.maxHp < 0.35) observed.lowHpSkillHits += 1;
    return damageMonsterWithPipeline.call(this, hit);
  };
  return observed;
}

/** 量測固定窗口內的正式戰鬥。死亡後的剩餘時間在固定窗口 DPS 按零傷害計算。 */
export function playBattle(api, scenario) {
  const sim = api.createBattleSimulator();
  const start = sim.init(battleConfig(api, scenario));
  if (JSON.stringify(start.gearEffectIds ?? []) !== JSON.stringify(scenario.effectIds)) {
    throw new Error(`穿戴效果不符 ${scenario.job}/${scenario.stage}/${scenario.effectIds.join(',')}`);
  }
  // 固定技能與裝備，避免提前升級的選卡改變比較條件。仍累計實際獲得的經驗。
  sim.expNext = Number.MAX_SAFE_INTEGER;
  if (scenario.speedBuff) sim.addOrRefreshBuff('speed', scenario.speedBuff, (scenario.seconds + 1) * 1000);
  const observed = observeBattle(sim);
  const readFrame = sim.getState.bind(sim);
  // 步進只將畫面狀態回傳給呼叫端。量測讀取結束畫面，省下每步格式化及複製。
  if (!scenario.publishFrames) sim.getState = () => undefined;
  const maxTicks = Math.round(scenario.seconds * 60);
  for (let tick = 0; tick < maxTicks; tick++) {
    if (scenario.frozenPack && tick % 600 === 120) spawnFrozenPack(sim, scenario.stage);
    sim.step(stepMs, movementAt(tick));
    sim.drainEvents();
    if (sim.dead || sim.summary) break;
    if (sim.phase === 'picker') sim.choosePickerOption(0);
  }
  const output = readFrame();
  const damage = [...sim.damageLogMap.values()].reduce((sum, entry) => sum + entry.totalDamage, 0);
  const survivalSec = Math.min(scenario.seconds, output.wave.elapsedMs / 1000);
  const hpBudget = start.player.maxHp + observed.healing;
  return {
    ...observed,
    dps: damage / scenario.seconds,
    activeDps: survivalSec > 0 ? damage / survivalSec : 0,
    effectiveHp: observed.hpLost > 0 ? hpBudget * observed.pressure / observed.hpLost : null,
    survivalSec,
    survivedWindow: !output.player.dead,
    baseExp: sim.charBaseExpGained,
    zeny: output.loot.zeny,
    rareCollected: output.loot.gear.length + output.loot.cards.length + output.loot.eggs.length + output.loot.jewels.length,
    kills: output.wave.kills,
    triggers: scenario.effectIds.includes('blood_debt') ? observed.lowHpSkillHits
      : output.gearEffectState?.totals[scenario.effectIds.at(-1)] ?? 0,
  };
}

/** 在同一時點向角色附近放入已冰凍的前排與兩個相鄰敵人。 */
function spawnFrozenPack(sim, stage) {
  const { playerX, playerY } = sim;
  const defId = stage === 'prontera' ? 'poring' : 'tarou';
  sim.spawnTestMonster({ defId, x: playerX + 55, y: playerY, hp: 32, statuses: { freezeMs: 5000 } });
  for (const dy of [-37, 37]) {
    sim.spawnTestMonster({ defId, x: playerX + 75, y: playerY + dy, hp: 90 });
  }
}

/** 產出每種指標的配對統計與原始樣本。 */
function summarizePairs(api, id, primary, pairs, seed) {
  const random = api.createMulberry32(seed);
  return {
    id, primary, pairs,
    summary: Object.fromEntries(metrics.map((key) => [key, summarizeMetric(pairs, key, random)])),
  };
}

/** 讓真實傷害或指定亂數經過正式受傷入口，核對閃避及冷卻。 */
export function probeGearTriggers(api, rules = 2) {
  /** 建立固定小場景。每個探針僅更動它所測的事件條件。 */
  function prepare(effectIds) {
    const sim = api.createBattleSimulator();
    sim.init(battleConfig(api, { job: 'swordsman', stage: 'prontera', seed: 41501, effectIds, rules }));
    return sim;
  }

  /** 檢查一次已知的閃避或傷害是否扣血，並讀取剩餘冷卻。 */
  function takeHit(effectIds, { speed = 0, ordinaryDodge = false } = {}) {
    const sim = prepare(effectIds);
    sim.rng = () => 0;
    sim.addOrRefreshBuff('speed', speed, 10000);
    if (ordinaryDodge) sim.addOrRefreshBuff('flee', 0.5, 10000);
    sim.skills[0].cooldownMs = 1000;
    const before = sim.hp;
    sim.hurtPlayer(20, undefined, !ordinaryDodge);
    return {
      hpLost: before - sim.hp,
      avoid: sim.drainEvents().some(({ type }) => type === 'player_avoid'),
      cooldownMs: sim.skills[0].cooldownMs,
      totals: sim.gearEffectState.totals,
    };
  }

  const resolve = prepare(['resolve']);
  for (let i = 0; i < 330; i++) resolve.step(stepMs, idle);
  const resolveBefore = resolve.hp;
  resolve.hurtPlayer(20, undefined, true);

  const healing = [[], ['stigmata']].map((effectIds) => {
    const sim = prepare(effectIds);
    sim.hurtPlayer(40, undefined, true);
    const before = sim.hp;
    sim.healPlayer(0.1, false, 'natural');
    const natural = sim.hp - before;
    const beforeEvent = sim.hp;
    sim.healPlayer(0.1, false);
    return { maxHp: sim.stats.maxHp, realized: sim.hp - beforeEvent, natural };
  });

  const spark = [[], ['spark']].map((effectIds) => {
    const sim = prepare(effectIds);
    sim.addOrRefreshBuff('crit', 1, 10000);
    sim.skills[0].cooldownMs = 1000;
    const id = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 55, y: sim.playerY, hp: 3000 });
    sim.damageMonsterWithPipeline({
      monster: sim.monstersById.get(id), rawDamage: 25, skillId: sim.skills[0].id, isBasic: true,
      fromX: sim.playerX, fromY: sim.playerY,
    });
    return {
      cooldownMs: sim.skills[0].cooldownMs, timerMs: sim.gearEffectState.timers.spark ?? 0,
      attackRate: sim.getBuffSnapshot().basicAttackRate ?? 1, triggered: sim.gearEffectState.totals.spark ?? 0,
    };
  });

  const bloodDebt = [[], ['blood_debt']].map((effectIds) => {
    const sim = prepare(effectIds);
    sim.rng = () => 0.99;
    sim.hp = sim.stats.maxHp * 0.30;
    const id = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 55, y: sim.playerY, hp: 3000 });
    sim.damageMonsterWithPipeline({
      monster: sim.monstersById.get(id), rawDamage: 100, skillId: 'bash', isBasic: false,
      fromX: sim.playerX, fromY: sim.playerY,
    });
    return sim.damageLogMap.get('bash')?.totalDamage ?? 0;
  });

  return {
    gale: { off: takeHit([], { speed: 0.10 }), on: takeHit(['gale_afterimage'], { speed: 0.10 }) },
    afterimage: {
      normalDodge: takeHit(['afterimage_step'], { ordinaryDodge: true }),
      gearDodge: takeHit(['gale_afterimage', 'afterimage_step'], { speed: 0.10 }),
    },
    resolve: { hpLost: resolveBefore - resolve.hp, triggers: resolve.gearEffectState.totals.resolve ?? 0 },
    stigmata: { off: healing[0], on: healing[1] },
    spark: { off: spark[0], on: spark[1] },
    bloodDebt: { off: bloodDebt[0], on: bloodDebt[1] },
  };
}

/** 使用接受完整配對的樣本。基準平均為零時，回傳空值供報告標出。 */
function ratio(base, active) {
  return base > 0 ? (active / base - 1) * 100 : null;
}

/** 計算已排序抽樣分布的百分位數。 */
function percentile(sorted, fraction) {
  const position = (sorted.length - 1) * fraction;
  const before = Math.floor(position);
  return sorted[before] + (sorted[Math.ceil(position)] - sorted[before]) * (position - before);
}

/** 同一種子為一個重抽單位。每次保留該種子全部職業、關卡及有／無配對。 */
export function summarizeMetric(pairs, key, random, draws = 4000) {
  const groups = new Map();
  for (const { seed, off, on } of pairs) {
    if (!Number.isFinite(off[key]) || !Number.isFinite(on[key])) continue;
    const group = groups.get(seed) ?? { off: 0, on: 0, n: 0 };
    group.off += off[key];
    group.on += on[key];
    group.n++;
    groups.set(seed, group);
  }
  const rows = [...groups.values()];
  const n = rows.reduce((sum, row) => sum + row.n, 0);
  if (!n) return { n, base: null, active: null, lift: null, ci: null };
  const base = rows.reduce((sum, row) => sum + row.off, 0) / n;
  const active = rows.reduce((sum, row) => sum + row.on, 0) / n;
  const lift = ratio(base, active);
  const samples = [];
  if (lift !== null && rows.length >= 2) {
    for (let draw = 0; draw < draws; draw++) {
      let off = 0;
      let on = 0;
      for (let i = 0; i < rows.length; i++) {
        const pick = rows[Math.floor(random() * rows.length)];
        off += pick.off;
        on += pick.on;
      }
      const estimate = ratio(off, on);
      if (estimate !== null) samples.push(estimate);
    }
    samples.sort((a, b) => a - b);
  }
  // 基準事件過少時，保留估計值與有效重抽次數，避免提供失真的窄區間。
  const ci = samples.length >= draws * 0.95 ? [percentile(samples, 0.025), percentile(samples, 0.975)] : null;
  return { n, base, active, lift, ci, validDraws: samples.length };
}

/** 以完整同種子矩陣量測全部資料登記的效果。 */
export function measureEffects(api, seedCount, seconds, rules = 2) {
  const seeds = Array.from({ length: seedCount }, (_, i) => 41501 + i);
  const scenarios = Object.keys(jobs).flatMap((job) => stages.flatMap((stage) => seeds.map((seed) => ({
    job, stage, seed, seconds, rules,
  }))));
  const controls = scenarios.map((scenario) => playBattle(api, { ...scenario, effectIds: [] }));
  const effects = api.listGearEffects();
  if (effects.length !== Object.keys(primaryMetrics).length || effects.some(({ id }) => !primaryMetrics[id])) {
    throw new Error('裝備效果清冊已變更，需要為新增項目指定主要指標。');
  }
  const results = effects.map(({ id, kind }, effectIndex) => {
    const pairs = scenarios.map((scenario, i) => ({
      ...scenario, off: controls[i], on: playBattle(api, { ...scenario, effectIds: [id] }),
    }));
    return { ...summarizePairs(api, id, primaryMetrics[id], pairs, 941500 + effectIndex), kind };
  });
  const speedPairs = scenarios.map((scenario) => {
    const input = { ...scenario, speedBuff: 0.10 };
    return {
      ...input, off: playBattle(api, { ...input, effectIds: [] }),
      on: playBattle(api, { ...input, effectIds: ['gale_afterimage'] }),
    };
  });
  const afterimagePairs = speedPairs.map(({ on, ...input }) => ({
    ...input, off: on, on: playBattle(api, { ...input, effectIds: ['gale_afterimage', 'afterimage_step'] }),
  }));
  const frozenPairs = scenarios.filter(({ job }) => job === 'mage').map((scenario) => {
    const input = { ...scenario, frozenPack: true };
    return {
      ...input, off: playBattle(api, { ...input, effectIds: [] }),
      on: playBattle(api, { ...input, effectIds: ['frost_coffin'] }),
    };
  });
  const diagnostic = [
    summarizePairs(api, 'gale_afterimage_with_speed', 'effectiveHp', speedPairs, 942501),
    summarizePairs(api, 'afterimage_step_with_gale', 'dps', afterimagePairs, 942502),
    summarizePairs(api, 'frost_coffin_with_frozen_packs', 'dps', frozenPairs, 942503),
  ];
  return {
    jobs, stages, seeds, seconds, stepMs, rules,
    runs: scenarios.length * (1 + results.length) + speedPairs.length * 3 + frozenPairs.length * 2,
    results, diagnostic, probes: probeGearTriggers(api, rules),
  };
}

/** 讀取命令列的整數樣本量與固定窗口。 */
async function main() {
  const { values } = parseArgs({ options: { seeds: { type: 'string' }, seconds: { type: 'string' }, rules: { type: 'string' } } });
  const seedCount = Number(values.seeds ?? defaultSeeds);
  const seconds = Number(values.seconds ?? defaultSeconds);
  if (!Number.isInteger(seedCount) || seedCount < 5 || !Number.isInteger(seconds) || seconds <= 0) {
    throw new Error('使用 --seeds 指定至少 5 個種子，並用 --seconds 指定正整數秒數。');
  }
  const rules = Number(values.rules ?? 2);
  if (rules !== 1 && rules !== 2) throw new Error('使用 --rules 指定裝備效果版本 1 或 2。');
  const result = measureEffects(await loadBattleRules(), seedCount, seconds, rules);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
