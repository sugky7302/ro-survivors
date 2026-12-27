import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { configFor, loadRuntime } from '../scripts/battle-arena-baseline.mjs';
import { findChromeBinary } from './cdp.mjs';

const root = resolve(process.argv[2] ?? 'dist/ro-survivors-ng/browser');
const { chromium } = createRequire(new URL('../../package.json', import.meta.url))('playwright');
const { character, stash } = configFor(loadRuntime(), 'prontera', 174);
const second = { ...character, id: 'loot-qa-second', name: 'Loot switch' };
const origin = 'http://loot-test.local';
const browser = await chromium.launch({
  executablePath: findChromeBinary(),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});

/** 從開發版產物啟動隔離頁面。透過請求攔截載入檔案，不啟動伺服器。 */
async function open() {
  const tab = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1024, height: 700 } });
  tab.on('pageerror', error => console.error('Browser error', error.message));
  await tab.route('**/*', route => {
    const url = new URL(route.request().url());
    const pathname = ['/battle', '/town', '/characters'].includes(url.pathname) ? '/index.html' : decodeURIComponent(url.pathname);
    const path = resolve(root, '.' + pathname);
    if (url.origin !== origin || !path.startsWith(root + '/') || !existsSync(path)) return route.abort();
    return route.fulfill({ path });
  });
  await tab.addInitScript(({ character, stash }) => {
    localStorage.setItem('ro-survivors.characters.v1', JSON.stringify([character]));
    localStorage.setItem('ro-survivors.selected-character.v1', character.id);
    localStorage.setItem('ro-survivors.account.v1', JSON.stringify(stash));
  }, { character, stash });
  await tab.goto(origin + '/battle?characterId=' + encodeURIComponent(character.id) + '&stageId=prontera');
  try {
    await tab.waitForFunction(() => {
      const element = document.querySelector('app-battle');
      return !!(element && window.ng?.getComponent(element)?.arena()?.driver.loop);
    }, undefined, { timeout: 30000 });
  } catch (error) {
    const status = await tab.evaluate(() => {
      const element = document.querySelector('app-battle');
      const page = element && window.ng?.getComponent(element);
      const session = page?.arena();
      return { path: location.pathname, text: document.body.innerText.slice(-800),
        arena: !!session, manifest: !!session?.manifest, scene: !!session?.scene, sim: !!session?.simulator };
    });
    await tab.close();
    throw new Error(error.message + ' ' + JSON.stringify(status));
  }
  return tab;
}

/** 控制真實場次的影格。僅設定起始怪物、時間與亂數，讓正式戰鬥、介面及儲存執行其餘流程。 */
async function prepare(tab, scenario) {
  await tab.evaluate(async scenario => {
    const page = window.ng.getComponent(document.querySelector('app-battle'));
    const arena = page.arena();
    const sim = arena.simulator;
    arena.driver.loop.stop();
    arena.resetInterpolation();
    sim.monsters.length = 0;
    sim.monstersById.clear();
    sim.pickups.length = 0;
    sim.exp = 0;
    sim.expNext = scenario === 'level' || scenario === 'multi-level' ? 1 : 1000;
    sim.phase = 'running';
    sim.pendingPicker = null;
    const seededRng = sim.rng;
    const terminal = ['death', 'timeout', 'victory'].includes(scenario);
    const retainingLoot = terminal || scenario === 'leave' || scenario === 'change-run';
    if (scenario === 'double-speed') arena.state = sim.setBattleSpeed(2);
    if (scenario === 'chest') page.compactDrops = () => false;
    if (retainingLoot) page.compactDrops = () => true;
    const x = sim.playerX;
    const y = sim.playerY - 12;
    const defId = scenario === 'victory' ? 'mastering' : 'poring';
    const id = sim.spawnTestMonster({ defId, hp: 1, x: x + 12, y,
      ...(scenario === 'victory' && { tier: 'mvp' }), statuses: { stunMs: 5000 } });
    if (!id) throw new Error('Unable to spawn the fixture monster');
    arena.state = sim.getState();
    sim.drainEvents();
    await arena.scene.monsterVisuals.prepareMonsters(arena.state);
    await arena.scene.pickups.ready;
    let now = performance.now();
    Object.defineProperty(performance, 'now', { value: () => now, configurable: true });
    const settlement = [];
    const errors = [];
    const save = page.runs.settle.bind(page.runs);
    page.runs.settle = (...args) => {
      settlement.push(args[1]);
      try { return save(...args); } catch (error) { errors.push(String(error)); throw error; }
    };
    const suspend = page.runs.suspend.bind(page.runs);
    page.runs.suspend = (...args) => {
      try { return suspend(...args); } catch (error) { errors.push(String(error)); throw error; }
    };
    const show = page.toSummaryView.bind(page);
    page.toSummaryView = (...args) => {
      try { return show(...args); } catch (error) { errors.push(String(error)); throw error; }
    };
    const presented = [];
    const notify = arena.hooks.onPresentationEvents;
    arena.hooks.onPresentationEvents = (state, events) => {
      presented.push(...events);
      notify(state, events);
    };
    /** 量測實際頁面與遊戲模擬同一格所見的資料。 */
    function sample() {
      return {
        rawLevel: arena.state.player.level,
        displayLevel: page.hudView().level,
        rawExp: arena.state.player.exp,
        hudExp: page.hudView().exp,
        zeny: arena.state.loot.zeny,
        phase: arena.state.phase,
        rawPicker: arena.state.pendingPicker?.source ?? null,
        picker: page.picker()?.source ?? null,
        reveal: page.hasActiveDropReveal(),
        summary: !!page.summary(),
        outcome: arena.state.summary?.outcome ?? null,
        settlement: settlement.length,
        pickups: presented.filter(event => event.type === 'pickup' && event.kind === 'gem').length,
        reveals: presented.filter(event => event.type === 'drop_reveal').length,
        speed: arena.state.difficulty.pace ?? 1,
        failedSettlement: page.failedSettlement(),
        canSave: page.captureAllowed(),
        stage: arena.state.wave.stageId,
        errors,
      };
    }
    /** 推進與正式執行相同的固定步和繪製回呼。 */
    function tick(step = true) {
      now += 1000 / 60;
      if (step) arena.advanceFixedStep();
      arena.render({ alpha: 1, deltaMs: 1000 / 60, renderDeltaMs: 1000 / 60, fixedSteps: 1, running: true, elapsedMs: now });
      window.ng.applyChanges(page);
      return sample();
    }
    tick(false);
    const monster = sim.monstersById.get(id);
    sim.rng = () => scenario === 'chest' || retainingLoot ? 0.0001 : 0.4;
    monster.hp = 0;
    if (scenario === 'victory') sim.waveState.nextBossIndex = sim.waveState.script.bosses.length;
    sim.killMonster(monster);
    if (scenario === 'multi-level') sim.pickups.find(pickup => pickup.kind === 'gem').value = 180;
    if (scenario === 'chest') {
      sim.zeny = 1000;
      const chest = sim.pickups.find(pickup => pickup.kind === 'chest');
      if (!chest) throw new Error('Chest fixture was not generated');
      chest.cursed = false;
      for (const pickup of sim.pickups.filter(p => ['card', 'gear', 'egg'].includes(p.kind))) {
        sim.collectPickup(pickup);
        pickup.dead = true;
      }
      if (!sim.tryOpenChest(chest)) throw new Error('Fixture chest failed to open');
      chest.dead = true;
      sim.pickups = sim.pickups.filter(pickup => !pickup.dead);
      arena.state = sim.getState();
      arena.hooks.onState();
      tick(false);
    } else if (retainingLoot) {
      for (const pickup of sim.pickups.filter(p => ['card', 'gear', 'zeny', 'gem'].includes(p.kind))) {
        sim.collectPickup(pickup);
        pickup.dead = true;
      }
      sim.pickups = sim.pickups.filter(pickup => !pickup.dead);
    }
    sim.rng = seededRng;
    if (scenario !== 'chest') tick();
    window.edge = { page, arena, sim, sample, tick, settlement };
  }, scenario);
}

/** 等待有明確上限的畫面條件，同時讓正式呈現流程繼續執行。 */
async function until(tab, field, expected) {
  const last = await tab.evaluate(({ field, expected }) => {
    let state = window.edge.sample();
    for (let i = 0; i < 90 && state[field] !== expected; i++) state = window.edge.tick();
    return state;
  }, { field, expected });
  assert.equal(last[field], expected, field + ' did not reach requested state');
  return last;
}

const cases = {
  /** 驗證一次或連續升級要等最後一顆結晶吸取完成，而且選完保留完整進度。 */
  level: async (tab, multi = false) => {
    const raw = await until(tab, 'rawPicker', 'level');
    assert.equal(raw.picker, null);
    assert.equal(raw.displayLevel, 1);
    assert.ok(multi ? raw.rawLevel > 2 : raw.rawLevel === 2);
    const shown = await until(tab, 'picker', 'level');
    assert.equal(shown.pickups, 1);
    assert.equal(shown.displayLevel, raw.rawLevel);
    const chosen = await tab.evaluate(() => {
      const { page, sample, tick } = window.edge;
      let count = 0;
      while (page.picker() && count < 30) {
        page.choosePicker(0);
        tick(false);
        count++;
      }
      return { count, ...sample() };
    });
    assert.equal(chosen.count, raw.rawLevel - 1);
    assert.equal(chosen.rawExp, raw.rawExp);
    assert.equal(chosen.rawLevel, raw.rawLevel);
    assert.equal(chosen.pickups, 1);
  },
  /** 驗證暫停與設定操作都不會提前公開經驗。送出分頁隱藏和回到前景的通知。 */
  pause: async tab => {
    const raw = await until(tab, 'rawExp', 1);
    assert.equal(raw.hudExp, 0);
    const paused = await tab.evaluate(() => {
      const { page, tick, sample } = window.edge;
      page.togglePause();
      page.openOptions();
      let hidden = true;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
      hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
      page.closeOptions();
      for (let i = 0; i < 30; i++) tick();
      const result = sample();
      page.resume();
      return result;
    });
    assert.equal(paused.phase, 'paused');
    assert.equal(paused.hudExp, 0);
    assert.equal(paused.pickups, 0);
    const resumed = await until(tab, 'hudExp', 1);
    assert.equal(resumed.pickups, 1);
  },
  /** 驗證三個結束入口都會保存已取得的獎勵一次，並等待顯示。 */
  terminal: async (tab, mode) => {
    const beforeEnd = await tab.evaluate(() => window.edge.sample());
    assert.ok(beforeEnd.rawExp > 0);
    assert.ok(beforeEnd.zeny > 0);
    assert.equal(beforeEnd.pickups, 0);
    await tab.evaluate(mode => {
      const { sim, tick } = window.edge;
      if (mode === 'death') {
        sim.hp = 0;
        sim.dead = true;
        sim.deathTimerMs = 1;
      } else if (mode === 'timeout') {
        sim.waveState.fieldRoute ??= {};
        sim.elapsedMs = 899999;
      } else {
        if (sim.victoryGraceMs === null) throw Error('Final boss did not start its loot grace period');
        sim.victoryGraceMs = 1;
      }
      tick();
    }, mode);
    const end = await tab.evaluate(() => {
      const { page, tick, sample } = window.edge;
      for (let i = 0; i < 90 && !page.summary(); i++) {
        tick();
        const item = page.dropRevealView().queue?.[0];
        if (item) page.onDropRevealDismissed(item.id);
      }
      return sample();
    });
    assert.equal(end.summary, true);
    assert.equal(end.settlement, 1);
    assert.equal(end.outcome, mode);
    const saved = await tab.evaluate(() => {
      const { page, arena, settlement, tick } = window.edge;
      for (let i = 0; i < 10; i++) tick();
      const account = JSON.parse(localStorage.getItem('ro-survivors.account.v1'));
      return { reward: settlement[0], count: settlement.length, summary: arena.state.summary,
        inventory: account.inventory, character: page.characters.read().find(saved => saved.id === page.characterId) };
    });
    assert.equal(saved.count, 1);
    assert.equal(saved.reward.zeny, saved.summary.zenyEarned);
    assert.ok(saved.reward.zeny > 0);
    assert.equal(saved.reward.baseExp, saved.summary.baseExpGained);
    assert.deepEqual(saved.reward.gear, saved.summary.lootGear);
    assert.ok(saved.reward.gear.length > 0);
    assert.ok(saved.inventory.length > stash.inventory.length);
    assert.ok(saved.character.exp > character.exp || saved.character.level > character.level);
  },
  /** 驗證寶箱選卡與全畫面取得通知依序開啟。 */
  chest: async tab => {
    const revealing = await until(tab, 'reveal', true);
    assert.equal(revealing.rawPicker, 'chest');
    assert.equal(revealing.picker, null);
    assert.ok(revealing.reveals >= 1);
    await tab.evaluate(() => {
      const { page } = window.edge;
      for (let i = 0; page.hasActiveDropReveal() && i < 20; i++) {
        const view = page.dropRevealView();
        page.onDropRevealDismissed(view.queue[0].id);
      }
    });
    const chest = await until(tab, 'picker', 'chest');
    assert.equal(chest.reveal, false);
  },
  /** 存檔離開和換角換局都保留原局已獲得的經驗。 */
  leave: async (tab, swap) => {
    const original = await until(tab, 'rawExp', 1);
    assert.equal(original.pickups, 0);
    assert.ok(original.zeny > 0);
    await tab.evaluate(({ swap, second }) => {
      const { page } = window.edge;
      if (swap) {
        const key = 'ro-survivors.characters.v1';
        const roster = JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key, JSON.stringify([...roster, { ...second, slot: 1 }]));
        void page.router.navigate(['/battle'], { queryParams: { characterId: second.id, stageId: 'prontera' } });
      }
      else page.suspendRun();
    }, { swap, second });
    await tab.waitForFunction(({ swap, second }) => {
      if (!swap) return location.pathname === '/town';
      const element = document.querySelector('app-battle');
      const session = element && window.ng.getComponent(element)?.arena();
      return !!session?.visible() && session.options.config.character.id === second;
    }, { swap, second: second.id }, { timeout: 15000 });
    const data = await tab.evaluate(({ id, swap }) => {
      const old = JSON.parse(localStorage.getItem('ro-survivors.run.v1.' + id));
      const current = swap ? window.ng.getComponent(document.querySelector('app-battle')).state : undefined;
      return { oldExp: old?.exp, oldZeny: old?.zeny, oldGear: old?.runLoot?.length, oldPickups: old?.pickups,
        newExp: current?.player.exp, newZeny: current?.loot.zeny, newCount: current?.pickups.length };
    }, { id: character.id, swap });
    assert.equal(data.oldExp, 1);
    assert.equal(data.oldZeny, original.zeny);
    assert.ok(data.oldGear > 0);
    assert.ok(!data.oldPickups?.some(pickup => pickup.kind === 'gem_blue'));
    if (swap) assert.deepEqual([data.newExp, data.newZeny, data.newCount], [0, 0, 0]);
  },
  /** 驗證兩倍速仍會等死亡姿勢及吸取，並發放一次。 */
  'double-speed': async tab => {
    const raw = await until(tab, 'rawExp', 1);
    assert.equal(raw.speed, 2);
    assert.equal(raw.pickups, 0);
    const shown = await until(tab, 'hudExp', 1);
    assert.equal(shown.pickups, 1);
  },
};

const tasks = [
  ['level', cases.level], ['multi-level', tab => cases.level(tab, true)], ['pause', cases.pause],
  ...['death', 'timeout', 'victory'].map(mode => [mode, tab => cases.terminal(tab, mode)]),
  ['leave', tab => cases.leave(tab, false)], ['change-run', tab => cases.leave(tab, true)],
  ['chest', cases.chest], ['double-speed', cases['double-speed']],
];
try {
  const selected = tasks.filter(([name]) => !process.argv[3] || process.argv[3].split(',').includes(name));
  assert.ok(selected.length, 'Select at least one scenario');
  /** 在同一隔離瀏覽器內執行情境，保留成功和失敗的畫面資料。 */
  async function run([name, test]) {
    let tab;
    try {
      tab = await open();
      await prepare(tab, name);
      await test(tab);
      console.log('PASS', name);
    } catch (error) {
      const observed = await tab?.evaluate(() => {
        const state = window.edge?.sample();
        if (!state) return document.body.innerText.slice(-750);
        return state;
      }).catch(() => null);
      console.error('FAIL', name, error.message, JSON.stringify(observed));
      throw error;
    } finally {
      await tab?.close();
    }
  }
  for (let index = 0; index < selected.length; index += 3) {
    const results = await Promise.allSettled(selected.slice(index, index + 3).map(run));
    if (results.some(result => result.status === 'rejected')) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
