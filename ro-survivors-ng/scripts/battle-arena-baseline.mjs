import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { createStaticModuleLoader } from './load-static-module.mjs';

const fixturePath = new URL('./battle-arena-baseline.json', import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const stepMs = 1000 / 60;
const savedAt = 1_800_000_000_000;
const stationary = { moveX: 0, moveY: 0 };

/** 只載入公開遊戲入口，讓無畫面驗證與正式場次使用相同的模式和編解碼器。 */
export function loadRuntime() {
  const load = createStaticModuleLoader(root);
  return {
    ...load('src/game/index.ts'),
    ...load('src/game/stages/index.ts'),
    ...load('src/game/inventory/index.ts'),
    ...load('src/game/characters/index.ts'),
  };
}

/** 固定樣本已提供配裝與場地。依正式入場規則檢查版本，再建立新局、續玩或重播。 */
function startSample(api, config, { story, snapshot, replay } = {}) {
  const entry = api.resolveExpeditionStart({
    stageId: config.stageId, replayRequested: !!replay, replay, wantsResume: !!snapshot,
    read: snapshot ? { state: 'ok', snapshot } : { state: 'empty', snapshot: null },
  });
  assert.ok(entry.ok, entry.reason ?? '無法進入戰場樣本');
  return api.startExpedition(config, {
    seed: config.seed, debugEvents: false, walkGrid: null, isWalkable: () => true, story, replay,
  }, entry.snapshot);
}

/** 固定物件鍵順序。陣列保留原順序，讓事件重排造成驗證失敗。 */
function canonicalJson(value) {
  return JSON.stringify(value, (_key, entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return entry;
    return Object.fromEntries(Object.entries(entry).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  });
}

/** 固定開局角色和可走區域。較高血量讓樣本能推進至預定招式。 */
export function configFor(api, stageId, seed) {
  const character = api.createCharacter({
    name: 'Arena baseline', job: 'swordsman', slot: 0,
    look: api.DEFAULT_CHARACTER_LOOK, stats: api.initialStats(),
  }, { id: 'arena-baseline', createdAt: savedAt, characters: [] });
  const sword = {
    uid: 'baseline-sword', itemId: 1104, quality: 2, refine: 4, tier: 1, ilvl: 15,
    affixes: [{ stat: 'str', value: 12 }], cards: [null],
  };
  return {
    character: {
      ...character,
      stats: { str: 55, agi: 25, vit: 2500, int: 5, dex: 25, luk: 10 },
      equipped: { weapon: sword.uid },
    },
    stash: api.normalizeAccountStash({ inventory: [sword] }),
    stageId,
    seed,
    standaloneBalanceRules: true,
    difficulty: api.DEFAULT_DIFFICULTY,
    expandedContent: false,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200 },
  };
}

/** 建立固定移動路線。每段長度以 60 Hz 的 tick 表示。 */
function movementAt(tick) {
  const segment = Math.floor(tick / 180) % 4;
  return [stationary, { moveX: 1, moveY: 0 }, stationary, { moveX: -1, moveY: 0 }][segment];
}

/** 執行劇情控制器回傳的指令，維持正式頁面的呼叫順序。 */
function applyStoryCommand(sim, command) {
  switch (command?.type) {
    case 'warp': sim.moveStoryPlayer(command.point.x, command.point.y); break;
    case 'boss': sim.spawnStoryBoss(command.id, command.point.x, command.point.y); break;
    case 'high-orc-cue': sim.playStoryHighOrcCue(command.phase, command.point.x, command.point.y); break;
    case 'complete': sim.completeStory(); break;
  }
}

/** 固定存檔時間，讓不同幀率和播放速度的結束快照可直接比對。 */
function snapshotHash(sim) {
  return createHash('sha256').update(canonicalJson(sim.toSnapshot(savedAt))).digest('hex');
}

/** 為完整事件批次與結束快照各算 SHA-256。事件指紋包含發生的 tick。 */
function fingerprint(sim, ticks, advance, story) {
  const hash = createHash('sha256');
  const eventTypes = Object.create(null);
  for (let tick = 0; tick <= ticks; tick++) {
    if (tick > 0) advance(tick - 1);
    const events = [...sim.drainEvents(), ...(story?.drainCinematicEvents() ?? [])];
    if (events.length === 0) continue;
    hash.update(canonicalJson([tick, events]) + '\n');
    for (const event of events) eventTypes[event.type] = (eventTypes[event.type] ?? 0) + 1;
  }
  const state = sim.getState();
  return {
    eventSha256: hash.digest('hex'),
    snapshotSha256: snapshotHash(sim),
    eventTypes: { ...eventTypes },
    phase: state.phase,
    elapsedMs: Math.round(state.wave.elapsedMs),
  };
}

/** 選擇第一張卡，讓一般基準持續推進。 */
function pickFirst(sim) {
  if (sim.getState().phase === 'picker') sim.choosePickerOption(0);
}

/** 依頁面步進順序推進固定種子，保留各局型的開局規則。 */
export function runMode(api, { stageId, seed, ticks }) {
  const config = configFor(api, stageId, seed);
  if (stageId === 'endless') {
    config.towerFloorsMode = true;
    config.towerStartFloor = 10;
    config.towerMaxFloor = 60;
  }
  const story = stageId === 'prt_castle'
    ? api.resolveStageStory(stageId).create({ width: 300, height: 150, start: [245, 91] }, () => true)
    : undefined;
  if (story) config.isStory = true;
  const { simulator: sim } = startSample(api, config, { story });
  while (story?.dialogue) applyStoryCommand(sim, story.advance(sim.getState().player));
  return fingerprint(sim, ticks, (tick) => {
    pickFirst(sim);
    const state = sim.step(stepMs, stageId === 'mvp_arena' ? stationary : movementAt(tick));
    if (story) applyStoryCommand(sim, story.tick(state.player, state.wave.elapsedMs, stepMs));
  }, story);
}

/** 在王座首領施放招式前保存目前版本的戰鬥。 */
function recordResume(api) {
  const seed = 40705;
  const config = {
    ...configFor(api, 'goblin_throne', seed),
    standaloneBalanceRules: false,
    gearEffectRules: false,
  };
  const { simulator: sim } = startSample(api, config);
  for (let tick = 0; tick < 270; tick++) {
    pickFirst(sim);
    sim.step(stepMs, stationary);
    sim.drainEvents();
  }
  return {
    seed,
    ticks: 480,
    snapshot: JSON.parse(api.encodeRunSnapshot(sim.toSnapshot(savedAt))),
  };
}

/** 經正式解碼流程恢復目前版本，並驗證續玩後的事件。 */
function runResume(api, specimen) {
  const snapshot = api.decodeRunSnapshot(JSON.stringify(specimen.snapshot));
  assert.ok(snapshot, '續玩樣本無法解碼');
  assert.equal(api.bossSnapshotCompatibility(snapshot), 'current');
  const { simulator: sim } = startSample(api, configFor(api, snapshot.stage, specimen.seed), { snapshot });
  return fingerprint(sim, specimen.ticks, () => {
    pickFirst(sim);
    sim.step(stepMs, stationary);
  });
}

/** 還原樣本的角色與配裝。塔樓規則和亂數由正式模式依錄製版本決定。 */
function towerConfig(api, replay) {
  const config = configFor(api, 'endless', replay.seed);
  const { build } = replay;
  return {
    ...config,
    character: {
      ...config.character, id: replay.characterId, name: replay.characterName, job: replay.job,
      level: build.level, jobLevel: build.jobLevel, stats: build.stats, talents: build.talents,
      skills: build.skills, towerUps: build.towerUps, promotion: replay.promotion,
    },
    towerFloorsMode: replay.startFloor > 1,
  };
}

/** 建立塔樓錄製樣本，逐步保存已量化移動及玩家選卡。 */
function recordTower(api, tickRate) {
  const seed = tickRate === 60 ? 40703 : 40706;
  const { character } = configFor(api, 'endless', seed);
  const replay = {
    id: `arena-baseline-${tickRate}`, characterId: character.id, characterName: character.name,
    job: character.job, promotion: 'knight', startedAt: savedAt,
    startFloor: tickRate === 60 ? 10 : 5, maxFloor: 60, floorReached: 0,
    score: 0, seed, totalTicks: tickRate * 18, runs: [], picks: [], bossTreeRules: api.BOSS_TREE_RULES,
    build: {
      level: 60, jobLevel: 50, stats: { ...character.stats, str: 99 },
      talents: {}, skills: [], towerUps: {}, equippedItemIds: { weapon: 1104 },
    },
    ...(tickRate === 60 && { tickRate, overflowRules: 1, skillPoolRules: 1, earlyExpRules: 1 }),
  };
  const { simulator: sim } = startSample(api, towerConfig(api, replay), { replay });
  const recorded = fingerprint(sim, replay.totalTicks, (tick) => {
    const picker = sim.getState().pendingPicker;
    if (picker && sim.getState().phase === 'picker') {
      const choiceIndex = Math.min(1, picker.choices.length - 1);
      replay.picks.push({ tick, choiceIndex });
      sim.choosePickerOption(choiceIndex);
    }
    const input = tick < tickRate * 12 ? stationary : movementAt(tick * 60 / tickRate);
    api.appendReplayInput(replay.runs, input.moveX, input.moveY);
    sim.step(1000 / tickRate, input);
  });
  replay.floorReached = sim.getState().endless.floor;
  replay.score = sim.getState().endless.score;
  assert.deepEqual(runTowerReplay(api, replay), recorded, '塔重播須重現錄製時的事件與快照');
  return { replay };
}

/** 從持久化資料解碼並逐 tick 重播，舊格式使用 30 Hz。 */
function runTowerReplay(api, specimen) {
  const [replay] = api.parseLocalTowerReplays(JSON.stringify([specimen]));
  assert.ok(replay, '塔重播樣本無法解碼');
  assert.equal(replay.bossTreeRules, api.BOSS_TREE_RULES);
  assert.equal(api.totalReplayTicks(replay.runs), replay.totalTicks);
  const { simulator: sim, base, state } = startSample(api, towerConfig(api, replay), { replay });
  const playback = new api.TowerPlayback(replay, sim, base, state);
  const result = fingerprint(sim, replay.totalTicks, () => playback.advance(1, replay.tickRate ?? 30));
  assert.equal(playback.tick, replay.totalTicks, '塔重播必須播放完全部錄製步');
  assert.equal(playback.consumedPicks, replay.picks.length, '塔重播必須讀取每筆已錄製的選卡');
  assert.equal(sim.getState().endless.floor, replay.floorReached);
  assert.equal(sim.getState().endless.score, replay.score);
  assert.ok(result.eventTypes.boss_cast > 0, '塔重播必須涵蓋首領招式');

  // 以正式宿主的 60 Hz 驗證每個倍率。依錄製長度限定更新次數，避免停滯時無限等待。
  let referenceEvents;
  for (const speed of api.TOWER_DEMO_SPEEDS) {
    playback.seek(0);
    const events = [...sim.drainEvents()];
    const updates = Math.ceil(replay.totalTicks * 60 / ((replay.tickRate ?? 30) * speed));
    for (let i = 0; i < updates; i++) {
      assert.ok(playback.tick < replay.totalTicks, '重播提前結束');
      playback.advance(speed, 60);
      events.push(...sim.drainEvents());
    }
    // 倍速可以合併宿主更新，但不得改變事件內容和先後順序。
    referenceEvents ??= events;
    assert.deepEqual(events, referenceEvents, replay.id + ' 在 ' + speed + ' 倍速重播後事件不符');
    assert.equal(playback.tick, replay.totalTicks);
    assert.equal(playback.consumedPicks, replay.picks.length);
    assert.equal(snapshotHash(sim), result.snapshotSha256, replay.id + ' 在 ' + speed + ' 倍速倒轉重播後快照不符');
  }
  return result;
}

/** 計算所有樣本的指紋，檢查每個樣本都經過預定的遊戲路徑。 */
function runCases(api, fixtures) {
  const results = Object.fromEntries(fixtures.modes.map((mode) => [mode.stageId, runMode(api, mode)]));
  if (fixtures.legacyResume) {
    const retired = api.decodeRunSnapshot(JSON.stringify(fixtures.legacyResume.snapshot));
    assert.ok(retired, '過期快照必須保留結算所需資料');
    assert.equal(api.bossSnapshotCompatibility(retired), 'expired');
    assert.deepEqual(api.resolveExpeditionStart({
      stageId: retired.stage, replayRequested: false, wantsResume: true, read: { state: 'ok', snapshot: retired },
    }), { ok: false, reason: 'boss-expired' });
  }
  results.resume = runResume(api, fixtures.resume);
  for (const { replay } of fixtures.towerReplays) results[replay.id] = runTowerReplay(api, replay);
  assert.ok(results.prontera.eventTypes.monster_die > 0);
  assert.equal(results.mvp_arena.eventTypes.boss_announce, 42);
  assert.ok(results.mvp_arena.eventTypes.boss_cast > 0);
  assert.ok(results.prt_castle.eventTypes.shake > 0);
  assert.ok(results.endless.eventTypes.boss_cast > 0);
  assert.ok(results.resume.eventTypes.boss_area_fx > 0);
  return results;
}

/** 回報各樣本的 SHA 差異。只有事件一致時才提示如何重產快照基準。 */
export function assertBattleArenaBaseline(results, expected) {
  assert.deepEqual(Object.keys(results), Object.keys(expected), '戰場基準的樣本清冊不符');
  const events = [];
  const snapshots = [];
  for (const [id, result] of Object.entries(results)) {
    const baseline = expected[id];
    if (result.eventSha256 !== baseline.eventSha256) {
      events.push(`[${id}] 事件 SHA-256 不符。預期 ${baseline.eventSha256}，實際 ${result.eventSha256}。`);
    }
    if (result.snapshotSha256 !== baseline.snapshotSha256) {
      snapshots.push(`[${id}] 快照 SHA-256 不符。預期 ${baseline.snapshotSha256}，實際 ${result.snapshotSha256}。`);
    }
  }
  if (events.length) {
    assert.fail([...events, ...snapshots, '請先檢查事件內容、次序與發生的 tick。'].join('\n'));
  }
  if (snapshots.length) {
    assert.fail([
      ...snapshots,
      '所有樣本的事件 SHA-256 相符。請確認快照欄位或值的變更符合預期。',
      '確認後，在 ro-survivors-ng/ 執行 node scripts/battle-arena-baseline.mjs --write 重產基準。',
    ].join('\n'));
  }
  assert.deepEqual(results, expected, '戰場基準的事件數量或結束狀態不符');
}

/** 對照已保存的事件與快照指紋。搬移批次透過此入口執行回歸。 */
export async function verifyBattleArenaBaseline() {
  const fixtures = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  const results = runCases(loadRuntime(), fixtures);
  assertBattleArenaBaseline(results, fixtures.expected);
  return results;
}

/** 重算指紋。首領版本更新時重錄續玩與塔樓，保留舊快照的相容性樣本。 */
async function writeBaseline() {
  const api = loadRuntime();
  const fixtures = fs.existsSync(fixturePath) ? JSON.parse(fs.readFileSync(fixturePath, 'utf8')) : {
    modes: [
      { stageId: 'prontera', seed: 40701, ticks: 2400 },
      { stageId: 'mvp_arena', seed: 40702, ticks: 4200 },
      { stageId: 'endless', seed: 40707, ticks: 1080 },
      { stageId: 'prt_castle', seed: 40704, ticks: 1200 },
    ],
  };
  if (fixtures.resume?.snapshot.bossTreeRules !== api.BOSS_TREE_RULES) fixtures.resume = recordResume(api);
  if (!fixtures.towerReplays?.every(({ replay }) => replay.bossTreeRules === api.BOSS_TREE_RULES)) {
    fixtures.towerReplays = [recordTower(api, 60), recordTower(api, 30)];
  }
  fixtures.expected = runCases(api, fixtures);
  fs.writeFileSync(fixturePath, JSON.stringify(fixtures, null, 2) + '\n');
  return fixtures.expected;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--write'), '用法：node scripts/battle-arena-baseline.mjs [--write]');
  const results = args.length === 0 ? await verifyBattleArenaBaseline() : await writeBaseline();
  console.table(Object.fromEntries(Object.entries(results).map(([id, { eventSha256, snapshotSha256 }]) => [
    id, { eventSha256, snapshotSha256 },
  ])));
}
