import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../src/game/characters/character.rules';
import { initialStats } from '../src/game/characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../src/game/difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../src/game/inventory/account-stash';
import { filterAndSortInventory } from '../src/game/inventory/inventory-query';
import { createBattleSimulator } from '../src/game/runtime/battle-simulator';
import { encodeRunSnapshot } from '../src/game/saves/run-session/snapshot-codec';

/** 以最接近的上界樣本表示毫秒分位數。 */
function quantiles(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return [50, 95, 99].map(p => Number(sorted[Math.ceil(p * sorted.length / 100) - 1].toFixed(3)));
}

/** 建立固定位置與生命值的怪群，分段取樣避免相鄰場景沿用上一局狀態。 */
function scene(name, seed) {
  const character = createCharacter({
    name: 'Sample', job: 'archer', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'sample', createdAt: 1, characters: [] });
  const sim = createBattleSimulator();
  sim.init({
    character: { ...character, stats: { ...character.stats, vit: 500 } },
    seed, stash: normalizeAccountStash({}), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200 },
    testInitialSkills: ['double_strafe', 'arrow_shower'],
  });
  const time = name.startsWith('dense') ? Number(name.slice(5)) : 0;
  sim.elapsedMs = time * 1000;
  // 分段載入時略過已過期的排程，避免第一幀補發十多分鐘的怪潮與首領。
  if (time) {
    const wave = sim.waveState;
    wave.nextBossIndex = wave.script.bosses.filter(boss => boss.t <= time).length;
    for (const key of ['nextHordeAtSec', 'nextEliteAtSec']) {
      const interval = wave[key];
      wave[key] = (Math.floor(time / interval) + 1) * interval;
    }
  }
  const count = name === 'opening' ? 4 : name === 'mvp' ? 1 : 180;
  for (let i = 0; i < count; i++) {
    const angle = 2 * Math.PI * i / count;
    const radius = name === 'cluster' ? 15 : 110 + i % 9 * 20;
    const id = sim.spawnTestMonster({
      defId: name === 'mvp' ? 'orc_hero' : 'poring', tier: name === 'mvp' ? 'mvp' : 'normal',
      x: (name === 'cluster' ? 1320 : 1200) + Math.cos(angle) * radius,
      y: 1200 + Math.sin(angle) * radius, hp: 50000, bornAtSec: -1,
    });
    if (id === null) throw Error('無法建立怪物樣本');
  }
  sim.drainEvents();
  return sim;
}

/** 逐幀取樣遊戲核心、背包分類查詢或存檔編碼。幀間距含瀏覽器排程，不含正式場景渲染。 */
async function measure({ name, seed, frames }) {
  const sim = scene(name, seed);
  const stash = normalizeAccountStash({ inventory: Array.from({ length: 1000 }, (_, i) => ({
    uid: 'fixture-' + i, itemId: i % 2 ? 1104 : 2357, cards: [], quality: i % 5, tier: i % 3 + 1,
  })) });
  const operations = [], intervals = [], saves = [];
  const events = {};
  let peak = 0, previous = 0;
  globalThis.candidates = 0;
  for (let i = 0; i <= frames; i++) {
    const now = await new Promise(resolve => requestAnimationFrame(resolve));
    if (i) intervals.push(now - previous);
    previous = now;
    if (i === frames) break;
    for (let step = 0; step < (name === 'double' ? 2 : 1); step++) {
      const start = performance.now();
      if (name === 'inventory') {
        const result = filterAndSortInventory(stash, 'sample', {
          category: i % 2 ? 'weapon' : 'all', sortBy: 'quality', tier: null,
        }, gear => ({ slot: gear.itemId === 1104 ? 'weapon' : 'armor', score: gear.quality, tier: gear.tier, usable: true }));
        events.rows = (events.rows || 0) + result.items.length;
      } else {
        sim.step(1000 / 60, { moveX: 0, moveY: 0 });
      }
      operations.push(performance.now() - start);
      if (name === 'save') {
        const begin = performance.now();
        const raw = encodeRunSnapshot(sim.toSnapshot(500));
        saves.push(performance.now() - begin);
        events.length = raw.length;
      }
      peak = Math.max(peak, sim.scheduled.length);
      for (const event of sim.drainEvents()) events[event.type] = (events[event.type] || 0) + 1;
    }
  }
  events.endMs = Math.round(sim.elapsedMs);
  events.monsters = sim.getState().monsters.length;
  return {
    operationMs: quantiles(operations), frameMs: quantiles(intervals), saveMs: saves.length ? quantiles(saves) : null,
    missed60Hz: intervals.reduce((sum, ms) => sum + Math.max(0, Math.round(ms * 0.06) - 1), 0),
    candidates: globalThis.candidates, queuePeak: peak, events,
  };
}
globalThis.measure = measure;
