import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROSTER = 'ro-survivors.characters.v1';
const ACCOUNT = 'ro-survivors.account.v1';
const SETTINGS = 'ro-survivors:settings';
const STAGE_DIALOG = 'ro-stage-select-dialog';
const DEPART = STAGE_DIALOG + ' [data-action="depart"]';
const ROSTER_SLOT = '#charselect #slots button.slot:not(.empty)';
const STORY_CONTINUE = 'app-battle battle-story-dialogue dialog[open] button';
const PICKER = 'level-up-picker .pk-card';
const SAVE_CONFIRM = 'app-save-transfer .save-preview[open] [roWindowFooter] button.primary';
const SAVE_FILE = 'app-save-transfer input[type="file"]';
const MOCHI = 'd_mugwort_mochi';
const LEAD_INS = ['moonlight', 'goblin_king_t', 'osiris', 'baphomet', 'orc_hero'];
const ORIGINAL_STAGES = [
  'prontera', 'sewer', 'sunken', 'byalan', 'payon', 'payon_cave', 'prt_castle',
  'geffen', 'goblin_camp', 'goblin_throne', 'pyramid', 'louyang',
];
const EXPEDITIONS = [
  { id: 'pyramid', map: 'pyramid', mvp: 'osiris', minis: 2, mvpTime: 540, mobs: ['mummy', 'skeleton', 'familiar'] },
  { id: 'maze', map: 'prt_maze02', mvp: 'baphomet', minis: 2, mobs: ['argos', 'argiope', 'side_winder'] },
  { id: 'orc_village', map: 'gef_fild10', mvp: 'orc_hero', minis: 1, mobs: ['orc_skeleton', 'orc_warrior', 'orc_lady'] },
  { id: 'toy_factory', map: 'xmas', mvp: 'stormy_knight', minis: 2, mobs: ['cookie', 'christmas_goblin', 'myst_case'] },
];
const EQUIPMENT = {
  head_top: 2256, head_mid: 2296, head_low: 2265, armor: 2311, weapon: 1104,
  shield: 2115, garment: 2507, shoes: 2418, acc1: 22847, acc2: 22847,
};
const originalSave = fileURLToPath(new URL(
  '../src/web/adapters/save-transfer/test-data/original-browser-export.json', import.meta.url,
));
const load = { timeoutMs: 30_000 };

// 選擇與操作使用正式介面。開發建置提供渲染狀態及可重複的驗收資料。
async function prepareCharacter(cdp, characterId) {
  await cdp.evaluate(({ characterId, equipment, leadIns, rosterKey, accountKey, settingsKey }) => {
    const roster = JSON.parse(localStorage.getItem(rosterKey));
    const character = roster.find(({ id }) => id === characterId);
    const account = JSON.parse(localStorage.getItem(accountKey));
    const equipped = Object.fromEntries(Object.keys(equipment).map((slot) => [slot, 'play-through-' + slot]));
    const gear = Object.entries(equipment).map(([slot, itemId]) => ({
      uid: equipped[slot], itemId, quality: 5, tier: 3, refine: 20, cards: [4001],
      jewels: ['g.str.4', 'g.str.4', 'g.str.4'],
      affixes: [{ stat: 'armor', value: 30 }, { stat: 'hp', value: 40 }, { stat: 'regen', value: 3 }],
    }));
    Object.assign(character, {
      level: 99, jobLevel: 50, equipped,
      mvpsDefeated: [...new Set([...(character.mvpsDefeated ?? []), ...leadIns])],
      stats: { str: 50, agi: 60, vit: 99, int: 10, dex: 60, luk: 10 },
    });
    localStorage.setItem(rosterKey, JSON.stringify(roster));
    localStorage.setItem(accountKey, JSON.stringify({ ...account, inventory: [...account.inventory, ...gear] }));
    const settings = JSON.parse(localStorage.getItem(settingsKey) ?? '{}');
    localStorage.setItem(settingsKey, JSON.stringify({
      ...settings, lang: 'zh-TW', expandedContent: false, autoPause: false, screenShake: true, fxOpacity: 1,
    }));
  }, { characterId, equipment: EQUIPMENT, leadIns: LEAD_INS, rosterKey: ROSTER, accountKey: ACCOUNT, settingsKey: SETTINGS });
}

async function openStages(cdp, baseUrl, characterId) {
  const url = new URL('/town', baseUrl);
  url.searchParams.set('characterId', characterId);
  await cdp.goto(url.href);
  await cdp.wait('plaza-hud button[data-npc="captain"]', load);
  await cdp.click('plaza-hud button[data-npc="captain"]');
  await cdp.wait(STAGE_DIALOG + ' [data-stage="prontera"]', load);
}

async function readStages(cdp) {
  return cdp.evaluate((root) => [...document.querySelectorAll(root + ' [data-stage]')]
    .map((card) => ({ id: card.dataset.stage, expanded: card.querySelector('.stg-expanded')?.textContent?.trim() })),
  STAGE_DIALOG);
}

async function selectStage(cdp, id) {
  const card = STAGE_DIALOG + ' [data-stage="' + id + '"]';
  await cdp.click(card);
  await cdp.wait(card + '[aria-current="true"]', { ...load, label: '選關詳情已更新為 ' + id });
}

async function continueUntil(cdp, test, label, timeoutMs = 30_000) {
  const result = await cdp.wait(async () => {
    if (await test()) return true;
    const defeat = await cdp.evaluate(() => {
      const root = document.querySelector('app-battle');
      const page = root && window.ng?.getComponent(root);
      const state = page?.state;
      return state?.player.dead ? { elapsedMs: state.wave.elapsedMs, maxHp: state.player.maxHp } : null;
    });
    if (defeat) return defeat;
    if (await cdp.visible(STORY_CONTINUE)) await cdp.click(STORY_CONTINUE);
    else if (await cdp.visible(PICKER)) await cdp.click(PICKER, { index: 0 });
    else if (await cdp.visible('dialog.drop-reveal[open] .dr-get')) await cdp.click('dialog.drop-reveal[open] .dr-get');
    return false;
  }, { timeoutMs, intervalMs: 80, label });
  assert.equal(result, true, '城堡驗收角色已陣亡：' + JSON.stringify(result));
}

async function castle(cdp, shot) {
  await selectStage(cdp, 'prt_castle');
  const storyButton = STAGE_DIALOG + ' .expedition-footer button:not([data-action]):not(:first-child):not([disabled])';
  await cdp.wait(storyButton, { ...load, label: '城堡故事入口已解鎖' });
  await cdp.click(storyButton);
  await cdp.wait(STORY_CONTINUE, { ...load, label: '城堡婚禮對話' });
  // 對話期間戰鬥暫停。若 Esc 單獨關閉視窗，玩家會失去推進劇情的入口。
  await cdp.pressKey('Escape');
  assert.ok(await cdp.visible(STORY_CONTINUE), 'Esc 應保留劇情對話');
  const dialogue = await cdp.evaluate((selector) => {
    const { top, bottom } = document.querySelector(selector).getBoundingClientRect();
    return { center: (top + bottom) / 2 / innerHeight, gap: innerHeight - bottom };
  }, STORY_CONTINUE);
  assert.ok(dialogue.center > 0.5 && dialogue.center < 0.8 && dialogue.gap > 0,
    '對話框應位於畫面中下方，並保留底部空間');
  assert.equal(await cdp.evaluate(() => new URL(location.href).searchParams.get('stageId')), 'prt_castle');
  const defense = await cdp.evaluate(() => {
    const page = window.ng.getComponent(document.querySelector('app-battle'));
    return { baseLevel: page.character?.level, maxHp: page.state.player.maxHp };
  });
  assert.equal(defense.baseLevel, 99, '城堡應載入存檔中的 Base 99 驗收角色');
  assert.ok(defense.maxHp >= 2000, '城堡應載入驗收角色的防禦裝備');
  console.log('[INFO] 城堡防守角色 ' + JSON.stringify(defense));

  const speakerIs = (name) => cdp.evaluate((name) => {
    const page = window.ng?.getComponent(document.querySelector('app-battle'));
    return page?.story?.eliteFight?.dialogue?.[0] === name && !!page?.dialogue?.();
  }, name);
  await continueUntil(cdp, () => speakerIs('Nadia'), '完成 90 秒防守並遇見精銳', 180_000);
  await cdp.click(STORY_CONTINUE);
  await continueUntil(cdp, () => speakerIs('Padre Matthias'), '精銳擊退兩側獸人護衛');
  await cdp.click(STORY_CONTINUE);
  const pose = (magnitude) => cdp.evaluate((magnitude) => {
    const page = window.ng?.getComponent(document.querySelector('app-battle'));
    const frame = page?.story?.frame;
    const view = page?.scene?.stageView;
    if (!frame?.camera || !view || page.scene.shakeMagnitude !== magnitude) return null;
    const cam = page.scene.world.cameraRef;
    const actorIds = frame.actors.filter((actor) => {
      const mesh = view.billboards.get(actor.id)?.[0]?.object3d;
      if (!mesh?.visible) return false;
      const p = mesh.position.clone().project(cam);
      return Math.abs(p.x) < 0.99 && Math.abs(p.y) < 0.99 && p.z > -1 && p.z < 1;
    }).map(({ id }) => id);
    const gate = frame.actors.find(({ id }) => id === 'high_orc');
    const fx = view.effects.some(({ event, sprites }) => event.strKey === 'str_cross'
      && event.radius >= 128 && sprites.some((sprite) => sprite.visible));
    const areaFx = page.scene.effects.size;
    if (!actorIds.includes('paladin') || !actorIds.includes('high_orc') || gate?.action === 'die') return null;
    if (magnitude === 4 && !areaFx) return null;
    if (magnitude === 8 && !fx) return null;
    const eye = [frame.camera.eye.x, frame.camera.eye.y];
    if (Math.abs(cam.position.x - eye[0]) > magnitude || Math.abs(cam.position.z - eye[1]) > 0.01) return null;
    if (page.state.monsters.some((monster) => monster.defId === 'high_orc')) return null;
    return {
      magnitude, eye, actorIds, areaFx, signumStr: fx, highOrcAction: gate.action,
      elapsed: page.story.eliteFight.elapsedMs,
    };
  }, magnitude);
  const middle = await cdp.wait(() => pose(4), { timeoutMs: 10_000, intervalMs: 25, label: '初段震動與精銳近戰入鏡' });
  assert.ok(middle.actorIds.some((id) => id.startsWith('guard-')), '近戰鏡頭應包含獸人護衛');
  await shot(21, 'castle-elite-melee', middle);

  await continueUntil(cdp, () => speakerIs('Sir Aldric'), '合擊前 Paladin 發令');
  await cdp.click(STORY_CONTINUE);
  const finale = await cdp.wait(() => pose(8), { timeoutMs: 10_000, intervalMs: 25, label: 'Signum 十字特效及末段震動入鏡' });
  assert.notDeepEqual(finale.eye, middle.eye, '合擊使用另一個鏡頭');
  await shot(22, 'castle-elite-signum', finale);

  const live = await cdp.wait(() => cdp.evaluate(() => {
    const page = window.ng?.getComponent(document.querySelector('app-battle'));
    const boss = page?.state?.monsters.find(({ defId, hp }) => defId === 'high_orc' && hp > 0);
    const bar = boss && document.querySelector('[data-testid="hud-boss-bar"] [data-boss="' + boss.id + '"]');
    return boss && bar && !page.story.playingCutscene
      ? { hp: boss.hp, maxHp: boss.maxHp, phase: page.state.phase } : null;
  }), { ...load, label: '過場結束，實戰 High Orc 出現及顯示血條' });
  assert.equal(live.phase, 'running');
  await shot(23, 'castle-high-orc-battle', live);
}

async function waitForMap(cdp, stage) {
  return cdp.wait(() => cdp.evaluate(({ id, map, mobs }) => {
    const root = document.querySelector('app-battle');
    const page = root && window.ng?.getComponent(root);
    if (!page?.scene || page.state?.wave?.stageId !== id || page.state.wave.mapId !== map) return null;
    const { scene, state } = page;
    const terrain = scene.terrain;
    const walkGrid = scene.walkGrid();
    const camera = scene.world.cameraRef;
    const canvas = root.querySelector('canvas.battle-canvas');
    const hud = root.querySelector('battle-hud');
    const minimap = document.querySelector('#minimap-name')?.textContent.trim();
    const visibleMobs = state.monsters.flatMap((monster) => {
      if (!mobs.includes(monster.defId)) return [];
      const sprite = scene.monsterBillboards.get(monster.id)?.object3d;
      if (!sprite?.visible || !scene.monsterAssets.has(monster.sprite)) return [];
      const p = sprite.position.clone().project(camera);
      return Math.abs(p.x) < 0.93 && Math.abs(p.y) < 0.93 && p.z > -1 && p.z < 1 ? [monster.defId] : [];
    });
    return terrain?.metadata?.name === map && terrain.minimap && terrain.owned.length > 0
      && scene.isWalkable(state.player.x, state.player.y) && walkGrid?.width > 0
      && canvas?.width > 0 && hud?.querySelector('[data-testid="hud-hp"]')
      && hud.querySelector('[data-testid="hud-timer"]') && minimap && visibleMobs.length
      ? { map, visibleMobs, minimap, grid: [walkGrid.width, walkGrid.height] } : null;
  }, stage), { timeoutMs: 50_000, label: stage.id + ' 地形、小地圖、HUD 與畫面內怪物' });
}

async function resumePatched(cdp, baseUrl, characterId, stageId, snapshot) {
  // 先離開戰鬥。pagehide 與 ngOnDestroy 可能寫入目前場次。
  await cdp.goto(new URL('/characters', baseUrl).href);
  await cdp.wait(ROSTER_SLOT, load);
  await cdp.evaluate((key, saved) => localStorage.setItem(key, JSON.stringify(saved)),
    'ro-survivors.run.v1.' + characterId, snapshot);
  await openStages(cdp, baseUrl, characterId);
  await selectStage(cdp, stageId);
  await cdp.click(DEPART + ':not([disabled])');
  await cdp.click('dialog.town-dialog[open] .resume-actions button:first-of-type:not([disabled])');
  await cdp.wait(() => cdp.evaluate((id) => {
    const query = new URL(location.href).searchParams;
    return query.get('stageId') === id && query.get('resume') === '1';
  }, stageId), { ...load, label: '透過選關的續玩確認返回 ' + stageId });
}

async function bossWarning(cdp, expected) {
  return cdp.wait(() => cdp.evaluate((expected) => {
    const root = document.querySelector('app-battle');
    const page = root && window.ng?.getComponent(root);
    const scene = page?.scene;
    const boss = page?.state?.monsters.find(({ defId, tier }) => defId === expected && tier === 'mvp');
    if (!scene || !boss) return null;
    const camera = scene.world.cameraRef;
    const visible = (obj) => {
      if (!obj?.visible) return false;
      const p = obj.position.clone().project(camera);
      return Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.94 && p.z > -1 && p.z < 1;
    };
    if (!visible(scene.monsterBillboards.get(boss.id)?.object3d)) return null;
    const warnings = (boss.bossTelegraphs ?? []).filter((warning) => warning.remainingMs > 250
      && visible(scene.telegraphMeshes.get('boss:' + warning.id)));
    const bar = root.querySelector('[data-testid="hud-boss-bar"] [data-boss="' + boss.id + '"]');
    return warnings.length && bar
      ? { mvp: boss.defId, hp: boss.hp, elapsed: page.state.wave.elapsedMs, shapes: warnings.map(({ kind }) => kind) }
      : null;
  }, expected), { timeoutMs: 45_000, intervalMs: 45, label: expected + ' 入鏡並顯示招式預警和 MVP 血條' });
}

async function captureExpeditions(cdp, baseUrl, characterId, shot) {
  let initialSnapshot;
  for (const [index, stage] of EXPEDITIONS.entries()) {
    await selectStage(cdp, stage.id);
    await cdp.click(DEPART + ':not([disabled])');
    await shot(24 + index * 2, stage.id + '-battle', await waitForMap(cdp, stage));
    const snap = await cdp.evaluate(() =>
      window.ng.getComponent(document.querySelector('app-battle')).simulator.toSnapshot(0));
    assert.equal(snap.expandedContent, true);
    if (index === 0) initialSnapshot = snap;
    await resumePatched(cdp, baseUrl, characterId, stage.id, {
      ...snap, time: (stage.mvpTime ?? 600) - 0.1, nextBoss: stage.minis, expNext: 1e12, bosses: [], pickups: [],
    });
    await shot(25 + index * 2, stage.id + '-mvp-warning', await bossWarning(cdp, stage.mvp));
    if (index < EXPEDITIONS.length - 1) {
      await cdp.goto(new URL('/characters', baseUrl).href);
      await cdp.wait(ROSTER_SLOT, load);
      await cdp.evaluate((id) => localStorage.removeItem('ro-survivors.run.v1.' + id), characterId);
      await openStages(cdp, baseUrl, characterId);
    }
  }
  return initialSnapshot;
}

async function foodAndFreeze(cdp, baseUrl, characterId, snap, shot) {
  await resumePatched(cdp, baseUrl, characterId, snap.stage, {
    ...snap, zeny: 1000, expNext: 1e12, hand: null, pickups: [], pendingLevelUps: 0,
  });
  await cdp.wait(() => cdp.evaluate((mochi) => {
    const root = document.querySelector('app-battle');
    const page = root && window.ng?.getComponent(root);
    if (!page?.state || page.state.phase !== 'running' || !page.scene?.terrain?.minimap) return false;
    const sim = page.simulator;
    const previous = sim.rng;
    const rngFor = (seed) => () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    try {
      for (let seed = 1; seed <= 512; seed++) {
        const test = rngFor(seed);
        test(); // 實際開箱先抽免付費判定。
        sim.rng = test;
        if (!sim.rollCurrentChestChoices().some(({ targetId }) => targetId === mochi)) continue;
        sim.rng = rngFor(seed);
        if (!sim.tryOpenChest()) throw new Error('有足夠 Zeny 的寶箱無法開啟');
        page.state = sim.getState();
        page.syncState();
        return true;
      }
      throw new Error('料理未出現在啟用擴充內容的寶箱牌池');
    } finally {
      sim.rng = previous;
    }
  }, MOCHI), { ...load, label: '實際開箱並從料理牌池取得艾草麻糬' });
  await cdp.wait(PICKER, load);
  const foodCard = await cdp.evaluate((mochi) => {
    const page = window.ng.getComponent(document.querySelector('app-battle'));
    const picker = page.state.pendingPicker;
    const index = picker?.choices.findIndex(({ targetId }) => targetId === mochi);
    const card = document.querySelector('level-up-picker .pk-card[data-index="' + index + '"]');
    return { source: picker?.source, index, name: card?.querySelector('.pk-name')?.textContent?.trim() };
  }, MOCHI);
  assert.equal(foodCard.source, 'chest');
  assert.equal(foodCard.name, '艾草麻糬');
  await shot(32, 'expanded-chest-mochi', foodCard);
  await cdp.click(PICKER + '[data-index="' + foodCard.index + '"]');
  const dish = '[data-testid="hud-runitems"] [data-slot="dish"][data-item="dish"]';
  await cdp.wait(dish + ' img', load);
  const title = await cdp.evaluate((dish) => document.querySelector(dish)?.title, dish);
  assert.match(title, /艾草麻糬/);
  await shot(33, 'expanded-mochi-hud', { title });

  const targetId = await cdp.evaluate(() => {
    const page = window.ng.getComponent(document.querySelector('app-battle'));
    const player = page.state.player;
    const x = player.x + 60;
    const point = page.scene.isWalkable(x, player.y) ? { x, y: player.y } : { x: player.x, y: player.y + 50 };
    return page.simulator.spawnTestMonster({ ...point, defId: 'verit', hp: 99_999, statuses: { freezeMs: 8000 } });
  });
  assert.ok(targetId, '建立渲染驗收用冰凍魔物');
  const badge = await cdp.wait(() => cdp.evaluate((id) => {
    const page = window.ng.getComponent(document.querySelector('app-battle'));
    const badge = page.scene.monsterStatusSprites.get(id);
    const monster = page.state.monsters.find((monster) => monster.id === id);
    if (badge?.id !== 'freeze' || !badge.sprite.visible || !badge.sprite.material.map || !monster?.statuses.freezeMs) return null;
    const p = badge.sprite.position.clone().project(page.scene.world.cameraRef);
    return Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9 && p.z > -1 && p.z < 1
      ? { status: badge.id, monster: monster.defId, remainingMs: monster.statuses.freezeMs } : null;
  }, targetId), { ...load, label: '冰凍魔物頭頂的雪花圖示入鏡' });
  await shot(34, 'expanded-monster-freeze', badge);
}

async function confirmSaveDownload(cdp, label) {
  const before = await cdp.wait(() => cdp.evaluate(async (selector, label) => {
    const hit = () => {
      const button = document.querySelector(selector);
      if (!button || button.disabled || button.textContent.trim() !== label) return null;
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      if (rect.width <= 0 || rect.height <= 0 || !button.contains(document.elementFromPoint(x, y))) return null;
      return { x, y, label, disabled: button.disabled };
    };
    const first = hit();
    if (!first) return null;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const second = hit();
    return second && first.x === second.x && first.y === second.y ? second : null;
  }, SAVE_CONFIRM, label), { ...load, label: label + ' 按鈕可用、位於最上層且位置穩定' });
  console.log('[SAVE] 點擊前 ' + JSON.stringify(before));

  const downloads = [];
  const listeners = ['Page.downloadWillBegin', 'Browser.downloadWillBegin', 'Browser.downloadProgress'].map((event) =>
    cdp.conn.on(event, (params) => {
      if (event.endsWith('downloadProgress') && params.state === 'inProgress') return;
      downloads.push({ event, filename: params.suggestedFilename, state: params.state });
    }));
  await cdp.evaluate((selector) => {
    const clicks = [];
    const listen = (event) => {
      const button = event.target.closest?.('button');
      const download = event.target.closest?.('a[download]');
      if (button || download) {
        clicks.push({
          label: button?.textContent.trim(),
          confirm: Boolean(button?.matches(selector)),
          download: download?.download,
          trusted: event.isTrusted,
        });
      }
    };
    document.addEventListener('click', listen, true);
    window.__playThroughSaveTrace = { clicks, listen };
  }, SAVE_CONFIRM);
  try {
    return await cdp.download(() => cdp.click(SAVE_CONFIRM));
  } finally {
    for (const remove of listeners) remove();
    const after = await cdp.evaluate((selector) => {
      const trace = window.__playThroughSaveTrace;
      document.removeEventListener('click', trace.listen, true);
      delete window.__playThroughSaveTrace;
      return {
        clicks: trace.clicks,
        previewOpen: Boolean(document.querySelector('app-save-transfer .save-preview[open]')),
        primary: document.querySelector(selector)?.textContent.trim(),
        status: document.querySelector('app-save-transfer .save-preview[open] [role="status"]')?.textContent.trim(),
      };
    }, SAVE_CONFIRM).catch((error) => ({ evidenceError: error.message }));
    console.log('[SAVE] 點擊後 ' + JSON.stringify({ label, ...after, downloads }));
  }
}

async function importArchive(cdp, filename, expectedRoster) {
  await cdp.setFileInputFiles(SAVE_FILE, [filename]);
  await confirmSaveDownload(cdp, '備份並匯入');
  await cdp.wait('app-save-transfer .save-preview[open] [role="status"]', load);
  const restored = await cdp.evaluate((key) => JSON.parse(localStorage.getItem(key)), ROSTER);
  assert.deepEqual(restored, expectedRoster, '匯入後應恢復原本的角色資料');
}

async function saveRoundTrip(cdp, baseUrl, characterId, outDir, shot) {
  await cdp.goto(new URL('/characters', baseUrl).href);
  await cdp.wait(ROSTER_SLOT, load);
  const live = await cdp.evaluate((roster, settings, id) => {
    const seenKey = 'ro-survivors.stages-seen.v1.' + id;
    const characters = JSON.parse(localStorage.getItem(roster));
    return {
      hero: characters.find((c) => c.id === id), seenKey, seen: JSON.parse(localStorage.getItem(seenKey)),
      settings: localStorage.getItem(settings),
    };
  }, ROSTER, SETTINGS, characterId);
  assert.ok(JSON.parse(live.settings).expandedContent);
  assert.ok(LEAD_INS.every((id) => live.hero.mvpsDefeated.includes(id)), '存檔前應有擴充前置擊敗進度');
  assert.ok(EXPEDITIONS.every(({ id }) => live.seen.includes(id)), '出發後應留下四個擴充關卡的已見進度');

  await cdp.click('#open-save-manager');
  await cdp.click('[data-export-compatible]');
  const download = await confirmSaveDownload(cdp, '下載 JSON');
  await cdp.wait('app-save-transfer .save-preview[open]', { ...load, hidden: true });
  const archive = JSON.parse(download.content);
  assert.equal(archive.format, 'ro-survivors-save');
  assert.equal(archive.version, 1);
  assert.deepEqual(archive.data[ROSTER].find(({ id }) => id === characterId), live.hero);
  assert.deepEqual(archive.data[live.seenKey], live.seen);
  const currentSave = path.resolve(outDir, 'play-through-export.json');
  fs.writeFileSync(currentSave, download.buffer);

  // 先匯入原作檔案，藉由另一份角色清單確認後續匯入確實還原資料。
  const legacy = JSON.parse(fs.readFileSync(originalSave, 'utf8'));
  assert.equal(legacy.format, 'ro-survivors-save');
  assert.equal(legacy.version, 1);
  assert.ok(legacy.data[ROSTER].every(({ id }) => id !== characterId));
  await importArchive(cdp, originalSave, legacy.data[ROSTER]);
  assert.equal(await cdp.evaluate((key) => localStorage.getItem(key), SETTINGS), live.settings);
  await shot(35, 'save-import-original-v1', { characters: legacy.data[ROSTER].length });
  await cdp.click('app-save-transfer .save-preview[open] [roWindowFooter] button');
  await cdp.wait('app-save-transfer .save-preview[open]', { ...load, hidden: true });

  await importArchive(cdp, currentSave, archive.data[ROSTER]);
  const restored = await cdp.evaluate((seenKey, settings) => ({
    seen: JSON.parse(localStorage.getItem(seenKey)), settings: localStorage.getItem(settings),
  }), live.seenKey, SETTINGS);
  assert.deepEqual(restored, { seen: live.seen, settings: live.settings });
  await shot(36, 'save-import-roundtrip', { seen: restored.seen, localSettingsPreserved: true });
}

export async function verifyExpandedPlayThrough(cdp, { baseUrl, outDir, characterId, shot, setStep }) {
  setStep('20-expansion-off');
  assert.equal(await cdp.evaluate(() => typeof window.ng?.getComponent), 'function', '本段需要 Angular 開發建置');
  await prepareCharacter(cdp, characterId);
  await openStages(cdp, baseUrl, characterId);
  const original = await readStages(cdp);
  assert.deepEqual(original.map(({ id }) => id), ORIGINAL_STAGES);
  assert.ok(original.every(({ expanded }) => !expanded));
  await selectStage(cdp, 'pyramid');
  const closed = await cdp.wait(() => cdp.evaluate((selector) => {
    const heading = document.querySelector('ro-stage-select-dialog .banner-overlay h3');
    if (heading?.textContent.trim() !== '夢羅克金字塔') return null;
    const button = document.querySelector(selector);
    return { text: button?.textContent.trim(), disabled: button?.disabled };
  }, DEPART), { ...load, label: '金字塔詳情已重繪' });
  assert.deepEqual(closed, { text: '出發', disabled: false });
  await shot(20, 'expansion-off-stage-list', { stages: ORIGINAL_STAGES, ...closed });

  setStep('21-23-castle-elite');
  await castle(cdp, shot);
  await cdp.goto(new URL('/characters', baseUrl).href);
  await cdp.wait(ROSTER_SLOT, load);
  await cdp.evaluate((key) => {
    const settings = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...settings, expandedContent: true }));
  }, SETTINGS);
  await openStages(cdp, baseUrl, characterId);
  const expanded = await readStages(cdp);
  assert.deepEqual(expanded.map(({ id }) => id), [
    ...ORIGINAL_STAGES, ...EXPEDITIONS.slice(1).map(({ id }) => id),
  ]);
  assert.ok(expanded.slice(-3).every(({ expanded }) => expanded));

  setStep('24-31-expanded-expeditions');
  const snap = await captureExpeditions(cdp, baseUrl, characterId, shot);
  setStep('32-34-food-and-freeze');
  await foodAndFreeze(cdp, baseUrl, characterId, snap, shot);
  setStep('35-36-save-import');
  await saveRoundTrip(cdp, baseUrl, characterId, outDir, shot);
}
