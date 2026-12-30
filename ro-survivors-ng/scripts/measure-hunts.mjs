import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStaticModuleLoader } from './load-static-module.mjs';

const load = createStaticModuleLoader(resolve(fileURLToPath(new URL('../', import.meta.url))));
/** 以與靜態資料驗證相同的載入器執行正式規則。 */
const game = path => load('src/game/' + path + '.ts');
const { createMulberry32 } = load('src/engine/index.ts');
const { stageRegistry } = game('stages/gameplay-registry');
const { evaluateWorldEntry } = game('stages/world-map.rules');
const { listWorldEntries, getWorldEntryForStage } = game('stages/world-map.catalog');
const { getMonster } = game('monsters/monsters.rules');
const { prepareHunt } = game('modes/expedition/hunt');
const { HUNT_LEVELS, OATH_LEVEL, applyHuntLevel, DEFAULT_DIFFICULTY, TIER3_MODIFIERS } = game('difficulty/index');
const { huntPool, huntChance, listHuntSources } = game('loot/hunt-drops');
const { gearRollChances, rollMonsterDeathDrops, rollDroppedGearInstance } = game('loot/loot-system');
const { createWaveSpawnerState, resolveStageScript, tickWaveSpawner } = game('spawning/wave-spawner');
const { CARD_DROP_RATE_BOSS, CARD_DROP_RATE_MOB, JOB_EXP_RATIO, levelDiffExpPenalty } = game('combat/battle-constants');
const { JEWEL_MIN_ITEM_TIER } = game('jewels/jewels.catalog');
const { canJobEquipItem, attemptRefine, canRefineInstance, getSafeRefineLevel, equipGearItem, computeCharacterGearScore, getEquipmentById } = game('equipment/index');

const targets = {
  prontera: 4197, sewer: 4128, sunken: 4137, byalan: 4125, payon: 4123, payon_cave: 4131,
  geffen: 4041, geffen_dungeon: 4142, goblin_camp: 5010, goblin_throne: 'b', pyramid: 4144,
  maze: 4117, glast_heim: 4168, orc_village: 4375, toy_factory: 4318, deep_tide_rift: 2108,
};
const seeds = [651, 652, 653, 654];
const entries = listWorldEntries(true).filter(e => e.mode === 'hunt').sort((a, b) => a.gate.gsMin - b.gate.gsMin);
const sources = listHuntSources(true);

/** 追加規則依介面順序逐條開啟，讓相鄰樣本只差一個開關。 */
function scenario(entry, level, count) {
  const difficulty = applyHuntLevel(DEFAULT_DIFFICULTY, level);
  for (const { key } of TIER3_MODIFIERS.slice(0, count)) difficulty[key] = 1;
  const hunt = prepareHunt(entry, difficulty);
  if (!hunt) throw Error('不合法的狩獵組合 ' + entry.stageId);
  const script = resolveStageScript(entry.stageId, true, true, true, true, false, true, hunt.selection.version);
  const clock = stageRegistry.resolve(entry.stageId)?.encounter?.deferredMvpClock;
  const end = Math.ceil(Math.max(script.bosses.at(-1).t, clock?.earliestDeadlineSec ?? 0));
  return { stageId: entry.stageId, stageTier: entry.gate.tier, difficulty, hunt, script, end,
    standaloneBalanceRules: true, bossLootRules: true, expandedContent: true, expansionGearRules: true };
}

/** 以空場跑正式波次，排除召喚物、地形及玩家清怪速度。成組首領僅最後一隻計特殊掉落。 */
function waves(run, seed, visit) {
  const { script, difficulty, end } = run;
  const state = createWaveSpawnerState(script, difficulty);
  let seq = 0;
  const host = {
    elapsedSec: 0, dtSec: 0.25, playerX: 4000, playerY: 4000, difficulty, isStory: false,
    bounds: { width: 8000, height: 8000, spawnX: 4000, spawnY: 4000 }, monsters: [],
    rng: createMulberry32(seed), nextMonsterId: () => ++seq,
    onBossAnnounce: () => {}, onBossEnrage: () => {}, onHordeAnnounce: () => {},
    onMeteorHurtPlayer: () => {}, emitFx: () => {},
    addMonster: m => {
      if (m.isT3Unit || m.defId.startsWith('t3_')) return;
      const sibling = m.def.group && script.bosses.slice(state.nextBossIndex + 1)
        .some(b => getMonster(b.id)?.group === m.def.group);
      visit(m, m.defId === script.bosses.at(-1).id ? end + 60 : host.elapsedSec, !!sibling);
    },
  };
  while (host.elapsedSec < end) {
    host.elapsedSec += host.dtSec;
    tickWaveSpawner(state, host);
  }
  if (state.nextBossIndex !== script.bosses.length) throw Error('首領未出齊 ' + run.stageId);
}

/** 只算來源表列出的卡、裝備和寶石。首領多輪裝備可累加件數，卡與區域寶石只判一次。 */
function chances(run, m, target) {
  const { selection, rewards } = run.hunt;
  const pool = huntPool(selection.entryId, m.defId, true, selection.version);
  const boss = m.tier === 'mvp' || m.tier === 'mini';
  const rolls = boss ? Math.max(1, m.def.lootRolls ?? 1) : 1;
  const card = pool.card ? huntChance(pool.card, rewards, false, boss)
    : pool.cardId ? (boss ? CARD_DROP_RATE_BOSS : CARD_DROP_RATE_MOB) * rewards.base : 0;
  const { rates, bossChance } = gearRollChances(pool.equipment, run, boss, 1, rewards.base);
  const total = rates.reduce((a, b) => a + b, 0);
  let jewel = boss && run.stageTier >= JEWEL_MIN_ITEM_TIER ? rolls : 0;
  let hit = target === pool.cardId ? card : 0;
  for (const item of pool.jewels) {
    const p = huntChance(item, rewards, false, boss);
    jewel += p;
    if (item.id === target) hit = p;
  }
  const index = pool.equipment.findIndex(item => item.id === target);
  if (index >= 0) hit = boss ? 1 - (1 - bossChance * rates[index] / total) ** rolls : rates[index];
  return { card, gear: boss ? rolls * bossChance : total, jewel, hit };
}

/** 以尚未命中的機率加權時間。失敗局耗完整週期，下一局重新抽取波次樣本。 */
export function firstDropSeconds(samples, cycle) {
  let time = 0;
  let hits = 0;
  for (const events of samples) {
    let remaining = 1;
    for (const [sec, chance] of events.sort((a, b) => a[0] - b[0])) {
      const mass = remaining * chance;
      time += mass * sec;
      remaining -= mass;
    }
    time += remaining * cycle;
    hits += 1 - remaining;
  }
  if (!(hits > 0)) throw Error('指定物品無有效來源');
  return time / hits;
}

/** 統一換算每小時的供給量，以推薦區間起點及未達 Job 上限的角色比較。 */
export function measure(entry, level, count) {
  const run = scenario(entry, level, count);
  const { stageId, hunt, script, end } = run;
  const target = targets[stageId];
  const matches = sources.filter(s => s.id === target);
  if (!matches.length || matches.some(s => s.stageId !== stageId)) throw Error('缺少獨立目標 ' + stageId);
  const base = parseInt(entry.gate.levels, 10);
  const cache = new Map();
  let kills = 0, hp = 0, exp = 0, gear = 0, cards = 0, jewels = 0;
  const samples = seeds.map(seed => {
    const events = [];
    waves(run, seed, (m, sec, sibling) => {
      kills++;
      hp += m.maxHp;
      exp += m.exp * (m.elite ? 5 : 1) * script.charExpMult * hunt.rewards.exp
        * levelDiffExpPenalty(base, script.mobLevels?.[m.defId] ?? m.def.level);
      if (sibling) return;
      if (!cache.has(m.defId)) cache.set(m.defId, chances(run, m, target));
      const p = cache.get(m.defId);
      gear += p.gear;
      cards += p.card;
      jewels += p.jewel;
      if (p.hit) events.push([sec, p.hit]);
    });
    return events;
  });
  const cycle = end + 60;
  const rate = 3600 / (cycle * seeds.length);
  const r = hunt.rewards;
  const row = { stageId, level, count, cycle, expMult: r.exp, gearMult: r.gear, cardMult: r.card, jewelMult: r.jewel,
    killsH: kills * rate, hpH: hp * rate, baseH: exp * rate, jobH: exp * JOB_EXP_RATIO * (script.jobExpMult ?? 1) * rate,
    gearH: gear * rate, cardsH: cards * rate, jewelsH: jewels * rate, target, minutes: firstDropSeconds(samples, cycle) / 60 };
  if (Object.values(row).some(v => typeof v === 'number' && !Number.isFinite(v))) throw Error(JSON.stringify(row));
  return row;
}

/** 逐區列出全部難度與有效規則數，避免輸出順序受地圖排序影響。 */
export function* profiles() {
  for (const entry of entries) for (const level of HUNT_LEVELS) {
    const max = level === OATH_LEVEL && entry.gate.tier >= 3 ? TIER3_MODIFIERS.length : 0;
    for (let count = 0; count <= max; count++) yield [entry, level, count];
  }
}


/** 用普通難度的實際掉落更新配裝，兩個飾品槽分開試穿，保留 GS 較高的合法組合。 */
function collect(run, seed, builds) {
  const rng = createMulberry32(seed + 10000);
  let uid = 0;
  const input = { ...run, rng, nextPickupId: () => ++uid, discovery: 0, extraGemChance: 0,
    playerHp: 100, playerMaxHp: 100, potionDropMult: 1, zenyMult: 1, lastMeatAtSec: 0,
    isStory: false, isSeason: false };
  waves(run, seed, (monster, elapsedSec, hasAliveGroupSibling) => {
    const { pickups } = rollMonsterDeathDrops({ ...input, monster, elapsedSec, hasAliveGroupSibling });
    for (const p of pickups) {
      if (p.kind !== 'gear') continue;
      const item = rollDroppedGearInstance({
        uid: [run.stageId, seed, ++uid].join('/'), itemId: p.itemId, quality: p.quality,
        tier: run.stageTier, itemLevel: 1, affixPoolRules: 2, affixTierRules: 1,
        gearEffectRules: 2, skillLevelAffixRules: 1, rng,
      });
      const slots = getEquipmentById(p.itemId).slot === 'acc' ? ['acc1', 'acc2'] : [undefined];
      for (const build of builds) {
        const stash = { inventory: [...build.inventory, item] };
        const before = build.character;
        for (const slot of slots) {
          const result = equipGearItem(before, stash, item.uid, slot);
          if (!result.ok) continue;
          const score = computeCharacterGearScore(result.character, stash);
          if (score <= build.score) continue;
          build.character = result.character;
          build.score = score;
          const worn = new Set(Object.values(result.character.equipped));
          build.inventory = stash.inventory.filter(i => worn.has(i.uid));
        }
      }
    }
  });
}

/** 在加入該區掉落之前記錄各職業 GS，劇情門檻另列，並檢查前置順序。 */
export function progression() {
  const builds = ['swordsman', 'archer', 'mage'].map(job => ({
    character: { id: job, job, equipped: {} }, score: 0, inventory: [],
  }));
  const cleared = new Set();
  const rows = [];
  const mvpsDefeated = [];
  const promotions = { swordsman: 'knight', mage: 'wizard', archer: 'hunter' };
  const castle = getWorldEntryForStage('prt_castle', true);
  const path = [...entries, castle]
    .sort((a, b) => a.gate.gsMin - b.gate.gsMin);
  for (const entry of path) {
    if (entry.prerequisite && !cleared.has(entry.prerequisite.id)) throw Error('缺少前置 ' + entry.stageId);
    const row = { stageId: entry.stageId, gate: entry.gate.gsMin };
    // 失事輪先完成同門檻的劇情。城堡後才使用二轉資格，不借用舊版 GS 豁免。
    if (entry.stageId === 'sunken') cleared.add('sunken_story');
    for (const { character, score, inventory } of builds) {
      if (inventory.some(item => !cleared.has(item.uid.split('/')[0]))) throw Error('借用未解鎖裝備');
      if (cleared.has(castle.stageId)) character.promotion = promotions[character.job];
      if (inventory.some(item => !canJobEquipItem(character.promotion ?? character.job, item.itemId))) {
        throw Error('轉職後無法穿戴 ' + character.job);
      }
      row[character.job] = score;
      // 同一套裝備另試安全精煉，不把精煉結果帶回下一關，也不消耗掉落亂數。
      const refined = inventory.map(item => {
        let next = item;
        while (canRefineInstance(next) && (next.refine ?? 0) < getSafeRefineLevel()) {
          const result = attemptRefine(next, () => 0.99999);
          if (!result.success || result.chance !== 100) throw Error('精煉超出安全範圍');
          next = result.instance;
        }
        return next;
      });
      row[character.job + 'Safe'] = computeCharacterGearScore(character, { inventory: refined });
      const status = evaluateWorldEntry({
        ...character, level: parseInt(entry.gate.levels, 10), jobLevel: 50,
        gearScore: row[character.job + 'Safe'], stagesCleared: [...cleared], mvpsDefeated,
      }, entry);
      if (!status.canEnter) throw Error([entry.stageId, character.job, ...status.missing].join('/'));
    }
    rows.push(row);
    cleared.add(entry.stageId);
    mvpsDefeated.push(entry.gate.mvp.id);
    if (entry.stageId !== castle.stageId) {
      const run = scenario(entry, 'normal', 0);
      for (const seed of seeds) collect(run, seed, builds);
    }
  }
  return rows;
}

/** 洛陽以完整通關為單位。同組只計末殺，另以固定種子核對自然出現和點香的稀有頭目。 */
export function festival() {
  const { FESTIVAL_RECIPES, FESTIVAL_INCENSE_COSTS, FESTIVAL_BASE_RARE_CHANCE } = game('modes/festival/festival.rules');
  const { festivalRareAtStart } = game('modes/festival/festival-rare');
  const { festivalBallForDefeat } = game('saves/run-session/snapshot-codec');
  const { bosses } = resolveStageScript('louyang', true, true, true, true);
  const amounts = [0, 0, 0];
  for (const [index, { id }] of bosses.entries()) {
    const group = getMonster(id)?.group;
    const sibling = group && bosses.slice(index + 1).some(b => getMonster(b.id)?.group === group);
    const color = festivalBallForDefeat(id, !!sibling);
    if (color !== undefined) amounts[color]++;
  }
  const rare = festivalBallForDefeat('dark_snake_lord');
  let natural = 0, incense = 0;
  const runs = 10000;
  for (let seed = 1; seed <= runs; seed++) {
    if (festivalRareAtStart(seed, false)) natural++;
    if (festivalRareAtStart(seed, true)) incense++;
  }
  return FESTIVAL_RECIPES.map(({ index, price, choices }) => ({
    index, price, choices: choices.length, guaranteed: amounts[index], incenseCost: FESTIVAL_INCENSE_COSTS[index],
    expectedRuns: index === rare ? price / FESTIVAL_BASE_RARE_CHANCE : Math.ceil(price / amounts[index]),
    natural: index === rare ? natural / runs : 1, incense: index === rare ? incense / runs : 1,
  }));
}

/** 匯出固定精度的表格供版本比對，計算過程保留原精度。 */
function printRows(rows) {
  let header = true;
  for (const row of rows) {
    if (header) console.log(Object.keys(row).join('\t'));
    header = false;
    console.log(Object.values(row).map(x => typeof x === 'number' ? +x.toFixed(4) : x).join('\t'));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--gs')) printRows(progression());
  else if (process.argv.includes('--festival')) printRows(festival());
  else printRows(Array.from(profiles(), args => measure(...args)));
}
