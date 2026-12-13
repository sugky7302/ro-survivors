import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createStaticModuleLoader } from '../scripts/load-static-module.mjs';
import { loadRuntime } from '../scripts/battle-arena-baseline.mjs';

const api = loadRuntime();
// 此處另測 Angular 場次的步進和繪圖回呼。編譯器只供這個宿主使用。
await import('@angular/compiler');
const load = createStaticModuleLoader(path.resolve(import.meta.dirname, '..'));
const { BattleArenaSession } = load('src/web/adapters/battle/battle-arena-session.ts');
const { SessionEvents } = load('src/web/adapters/game-session/index.ts');
const { storyPoint, SUNKEN_CELLS, LOCK_CELLS } = api;
const map = {
  width: 510, height: 210, start: [69, 173],
  warps: Array.from({ length: 32 }, (_, i) => i === 14
    ? { from: [68.5, 22], to: [302, 172] }
    : i === 30 ? { from: [301.5, 96], to: [302, 79] } : { from: [0, 0], to: [1, 1] }),
};

/** 使用相同輸入比對同步繪製、擊殺後延遲兩步繪製及完全關閉繪製。 */
function profile(stageId, renderDelay) {
  const story = api.resolveStageStory(stageId).create(map, () => true);
  const character = api.createCharacter(
    { name: 'Story test', job: 'swordsman', slot: 0, look: api.DEFAULT_CHARACTER_LOOK, stats: api.initialStats() },
    { id: 'story-test', createdAt: 1, characters: [] },
  );
  let randomCalls = 0;
  const { simulator, state } = api.startExpedition({
    character: { ...character, stats: { ...character.stats, vit: 18000, str: 3500 } },
    stash: api.normalizeAccountStash({}), stageId, isStory: true, difficulty: api.DEFAULT_DIFFICULTY,
    rng: () => { randomCalls++; return 0.99; },
    testInitialSkills: [{ id: 'bash', level: 12 }, { id: 'magnum', level: 10 }],
  }, { story, seed: 2, debugEvents: false, walkGrid: null, isWalkable: () => true });
  const trace = [];
  let step = 0;
  let activeBoss;
  let nextPaint = 0;
  const page = BattleArenaSession.prototype;
  /** 同一步內保留呼叫順序，戰鬥時鐘在過場和對話期間會停止。 */
  function record(action, detail) {
    // 擊殺在 step 回傳新狀態前交付，須讀取當步的模擬時鐘。
    const ms = Math.round(simulator.getState().wave.elapsedMs);
    trace.push({ step, ms, action, ...(detail !== undefined && { detail }) });
  }

  /** 僅驗證一般劇情的存檔資格，不寫入瀏覽器儲存空間。 */
  function captureAllowed() {
    const allowed = api.canSaveBattle({ characterId: character.id, stage: stageId,
      state: frame.state.phase, dead: frame.state.player.dead, settled: !!frame.state.summary,
      story: true, cheated: false }, api.RunMode.Expedition);
    assert.equal(allowed, false);
    return allowed;
  }

  // 使用場次原有的步進與事件交付流程。繪圖、音效和頁面通知均不連接瀏覽器。
  const frame = {
    driver: new AbortController(), events: new SessionEvents(), step: page.step, paintScene: page.paintScene,
    simulator, state, stageId, story, lastCheckpoint: 0, options: {},
    input: { applyPointer: () => undefined, readIntent: () => ({ confirm: !!story.dialogue, move: { x: 0, y: 0 } }) },
    zone: { run: fn => fn() }, activeReplay: () => null, refreshStory: () => {},
    interpolation: { sample: (_, current) => current }, cumulativeHitPitch: { collect: () => undefined },
    preferences: () => ({}), battleSfx: { muted: renderDelay !== 0, playSfx: async () => {} },
    hooks: {
      readOverlays: () => ({}), onState: () => {}, onPaint: () => {}, waitForStoryReward: () => false,
      /** 一般劇情禁止寫入續玩存檔，這裡只驗證頁面的儲存條件。 */
      onCheckpoint() {
        record('checkpoint', captureAllowed());
      },
      /** 保留擊殺幀中戰鬥事件的完整類型順序。 */
      onBattleEvents(events) {
        if (events.some(e => e.type === 'monster_die' && e.defId === activeBoss)) {
          record('battle', events.map(e => e.type));
        }
      },
      /** 確認呈現事件在劇情接收擊殺後交付。 */
      onPresentationEvents(_, events) {
        if (events.some(e => e.type === 'monster_die' && e.defId === activeBoss)) {
          record('presentation', events.map(e => e.type));
        }
      },
    },
    advanceStory: page.advanceStory,
    /** 記錄場次套用指令的時機，保留原有指令的副作用。 */
    applyStoryCommand(command) {
      if (command) record(command.type, command.id ?? command.phase);
      if (command?.type === 'boss') activeBoss = command.id;
      page.applyStoryCommand.call(this, command);
    },
  };
  // 分開記錄劇情與呈現端，讓斷言能偵測同一次擊殺重複交付。
  const defeated = story.defeated.bind(story);
  story.defeated = (id, point) => {
    if (id === activeBoss) record('defeated', id);
    defeated(id, point);
  };

  /** 模擬一次確認鍵或戰鬥更新。加速測試時仍使用正式的固定步長。 */
  function update() {
    step++;
    if (story.dialogue) record('confirm', story.dialogue[1]);
    if (frame.state.phase === 'picker') frame.state = simulator.choosePickerOption(0);
    page.advanceFixedStep.call(frame);
  }

  /** 每次只走一步。是否繪製不能影響下一步輸入、對話或擊殺時序。 */
  function play() {
    const boss = frame.state.monsters.find(m => m.defId === activeBoss && m.hp > 0);
    if (boss) frame.state = simulator.moveStoryPlayer(boss.x + 4, boss.y);
    update();
    const killed = boss && !frame.state.monsters.some(m => m.id === boss.id && m.hp > 0);
    if (killed) {
      assert.ok(story.dialogue || story.playingCutscene);
      assert.equal(trace.at(-1).action, 'defeated');
      assert.equal(trace.at(-1).step, step);
      record('kill', activeBoss);
      trace.at(-1).captureAllowed = captureAllowed();
      if (renderDelay !== null) nextPaint = step + renderDelay;
    }
    if (renderDelay === null || step < nextPaint) return;
    frame.scene = { render: () => {} };
    page.render.call(frame, { alpha: 1, renderDeltaMs: (step === nextPaint ? renderDelay + 1 : 1) * 1000 / 60 });
    frame.scene = null;
  }

  /** 有限步數內完成指定段落，超時時顯示最後一筆劇情狀態。 */
  function until(done) {
    for (let i = 0; !done() && i < 9000; i++) play();
    assert.ok(done(), JSON.stringify([trace.at(-1), frame.state.phase, story.objective(frame.state.player)]));
  }

  /** 直接設定測試角色的位置，避開與劇情無關的地圖尋路。 */
  function visit(cell) {
    const { x, y } = storyPoint(cell);
    frame.state = simulator.moveStoryPlayer(x, y);
    play();
    until(() => !story.dialogue);
  }

  if (stageId === 'sunken_story') {
    until(() => !story.dialogue);
    visit([68.5, 22]);
    visit(SUNKEN_CELLS.prison);
    until(() => trace.some(e => e.action === 'kill') && !story.dialogue && frame.state.wave.elapsedMs >= 1000);
    visit([68.5, 22]);
    visit(SUNKEN_CELLS.barrier);
    for (const cell of LOCK_CELLS) {
      visit(cell);
      for (let i = 0; i < 92; i++) play();
    }
    until(() => !story.dialogue);
    visit(SUNKEN_CELLS.drake);
  }
  until(() => story.finished);
  assert.deepEqual(trace.filter(e => e.action === 'defeated').map(e => e.detail),
    stageId === 'sunken_story' ? ['ghostring', 'drake'] : ['high_orc']);
  assert.equal(trace.at(-1).action, 'complete');
  assert.ok(frame.state.summary, '劇情完成後須有結算');
  assert.ok(randomCalls > 0);
  return { stageId, renderDelay, trace, randomCalls, summary: frame.state.summary };
}

assert.equal(api.resolveStageStory('sunken'), undefined);
const runs = ['prt_castle', 'sunken_story'].flatMap(id => [0, 2, null].map(delay => profile(id, delay)));
// 以 T04 同步繪製的輸入和時鐘為準。延後繪製只允許改變呈現端收到事件的步數。
const baseline = JSON.parse(readFileSync(
  new URL('../../docs/battle-fsd-split/measurements/story.json', import.meta.url), 'utf8',
));
for (const { stageId, renderDelay, trace, randomCalls, summary } of runs) {
  const sync = runs.find(run => run.stageId === stageId && run.renderDelay === 0);
  assert.equal(randomCalls, sync.randomCalls);
  assert.deepEqual(summary, sync.summary);
  const original = baseline.find(run => run.stageId === stageId && run.extraSteps === 0).trace;
  /** 取出與通知順序無關的對話、機關、指令、擊殺和檢查點。 */
  const gameplay = entries => entries.filter(e => !['battle', 'defeated', 'presentation'].includes(e.action));
  assert.deepEqual(gameplay(trace), gameplay(original));
  assert.deepEqual(trace.filter(e => e.action === 'defeated'), original.filter(e => e.action === 'defeated'));
  const delivered = trace.filter(e => e.action === 'battle' || e.action === 'presentation');
  const expected = original.filter(e => e.action === 'battle' || e.action === 'presentation');
  assert.deepEqual(delivered, renderDelay === null ? [] : expected.map(e => ({ ...e, step: e.step + renderDelay })));
}
console.log(JSON.stringify(runs.map(({ stageId, renderDelay, trace }) => ({ stageId, renderDelay, trace })), null, 2));
