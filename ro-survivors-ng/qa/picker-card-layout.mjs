import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { launchChrome } from './cdp.mjs';

const [build, output, mode = 'verify'] = process.argv.slice(2);
assert.ok(build && output, '用法：node qa/picker-card-layout.mjs <開發建置 browser 目錄> <截圖目錄> [baseline]');
const server = spawn('python3', ['qa/serve.py', resolve(build), '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
const readyPicker = '.picker-overlay:not(.pk-warmup) #picker[aria-busy="false"]';
const levelChoices = [
  { id: 'new:firebolt', kind: 'new_skill', targetId: 'firebolt', titleKey: 'skill.firebolt.name',
    icon: 'mg_firebolt', rarity: 0, badgeKey: 'skill.picker.skill', freshKey: 'skill.picker.newSkill' },
  { id: 'new:sight', kind: 'new_skill', targetId: 'sight', titleKey: 'skill.sight.name',
    icon: 'mg_sight', rarity: 0, badgeKey: 'skill.picker.skill', freshKey: 'skill.picker.newSkill' },
  { id: 'up:atk_rod:speed:4', kind: 'upgrade_skill', targetId: 'atk_rod', titleKey: 'skill.atkRod.battleName',
    icon: '1601', rarity: 4, aspect: 'speed', amount: .45, subKey: 'skill.picker.level',
    descriptionKey: 'skill.picker.level', descriptionArgs: { n: 2 } },
  { id: 'new:coldbolt', kind: 'new_skill', targetId: 'coldbolt', titleKey: 'skill.coldbolt.name',
    icon: 'mg_coldbolt', rarity: 0, badgeKey: 'skill.picker.skill' },
  { id: 'new:lightning', kind: 'new_skill', targetId: 'lightning', titleKey: 'skill.lightning.name',
    icon: 'mg_lightningbolt', rarity: 0, badgeKey: 'skill.picker.skill' },
];
const chestChoices = [
  { id: 'run_item:p_dmg:0', kind: 'run_item', targetId: 'p_dmg', titleKey: 'battle.dataLabel.damagePotionXf5a6e102',
    icon: '657', rarity: 0, descriptionKey: 'potion', descriptionArgs: { value: .18 } },
  { id: 'run_item:b_reach:3', kind: 'run_item', targetId: 'b_reach', titleKey: 'battle.dataLabel.blessingOfReachX021001f9',
    icon: '686', rarity: 3, descriptionKey: 'blessing', descriptionArgs: { value: .18 } },
  { id: 'run_item:d_dragon_stew:0', kind: 'run_item', targetId: 'd_dragon_stew', titleKey: 'equipment.catalogText.t47feec2db129',
    icon: '12204', rarity: 0, amount: .1 },
  { id: 'run_item:g_memory:4', kind: 'run_item', targetId: 'g_memory', titleKey: 'battle.dataLabel.artifactOfMemoryXead3d535',
    icon: '6600', rarity: 4, descriptionKey: 'deity', descriptionArgs: { value: 12 } },
  { id: 'run_item:d_vit:0', kind: 'run_item', targetId: 'd_vit', titleKey: 'battle.dataLabel.vitDishX026a8379',
    icon: '12207', rarity: 0, descriptionKey: 'dish', descriptionArgs: { value: 1 } },
];

/** 取得版面座標。停在選卡進場動畫結束後量測，避免把動畫縮放當成高度差。 */
async function measure(cdp, source, count, reroll, viewport) {
  if (viewport) await cdp.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1 });
  const options = source === 'chest' ? chestChoices : levelChoices;
  const cards = source === 'level' && count < 3 ? options.slice(2, 2 + count) : options.slice(0, count);
  await cdp.evaluate(({ cards, source, reroll }) => {
    const page = window.ng.getComponent(document.querySelector('app-battle'));
    const sim = page.simulator;
    const config = page.baseInitConfig;
    page.baseInitConfig = {
      ...config,
      achievementProgress: { ...config.achievementProgress, perksOff: reroll === null ? ['reroll_card'] : [] },
    };
    sim.phase = 'picker';
    sim.pendingPicker = {
      source, level: 2, choices: cards, rerollCardsLeft: reroll ?? 0, rerollsLeft: 0,
      banishesLeft: 0, banishUpsLeft: 0, focusesLeft: 0,
    };
    page.state = sim.getState();
    page.syncState();
  }, { cards, source, reroll });
  await cdp.wait(() => cdp.evaluate(({ selector, count, reroll, source }) => {
    const picker = document.querySelector(selector);
    const actions = [...(picker?.querySelectorAll('.pk-acts .pk-act small') ?? [])];
    const view = picker && window.ng.getComponent(picker.closest('level-up-picker')).picker();
    return view?.source === source && picker.querySelectorAll('.pk-card').length === count &&
      (reroll === null ? actions.length === 0 : actions.some((badge) => Number(badge.textContent) === reroll));
  }, { selector: readyPicker, count, reroll, source }), { label: source + ' ' + count + ' 張卡、重抽 ' + reroll });
  return readLayout(cdp);
}

/** 讀取動畫完成後的卡面與操作列，並記錄各卡的實際文字和高度。 */
async function readLayout(cdp) {
  return cdp.evaluate(async (selector) => {
    const picker = document.querySelector(selector);
    await Promise.allSettled(picker.getAnimations({ subtree: true })
      .filter((animation) => Number.isFinite(animation.effect?.getTiming().iterations))
      .map((animation) => animation.finished));
    await document.fonts.ready;
    const rect = (node) => node?.getBoundingClientRect().toJSON();
    const inner = picker.querySelector('.pk-inner');
    inner.scrollTop = 0;
    return {
      viewport: [innerWidth, innerHeight],
      contentBounds: rect(inner),
      cards: Array.from(picker.querySelectorAll('.pk-slot'), (slot) => {
        const card = slot.querySelector('.pk-card');
        const { inlineSize, minBlockSize } = getComputedStyle(card);
        return {
          item: slot.querySelector('.pk-name').textContent.trim(),
          card: rect(card),
          inlineSize: Number.parseFloat(inlineSize),
          minBlockSize: Number.parseFloat(minBlockSize),
          actionRow: rect(slot.querySelector('.pk-acts')),
          actions: rect(slot.querySelector('.pk-acts button')),
          badge: rect(slot.querySelector('.pk-acts small')),
        };
      }),
    };
  }, readyPicker);
}

/** 核對橫排卡面對齊與直排間距，並確認重抽鈕及徽章位於所屬卡片下方。 */
function checkLayout(result, stacked) {
  if (stacked) {
    let previousBottom = -Infinity;
    for (const { card, actionRow } of result.cards) {
      assert.ok(card.top >= previousBottom, '直向排列時卡片遮住前一組操作列');
      previousBottom = actionRow?.bottom ?? card.bottom;
    }
  } else {
    const tops = result.cards.map(({ card }) => card.top);
    const bottoms = result.cards.map(({ card }) => card.bottom);
    assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, '卡片上緣未對齊：' + tops.join(', '));
    assert.ok(Math.max(...bottoms) - Math.min(...bottoms) <= 1, '卡片下緣未對齊：' + bottoms.join(', '));
  }
  for (const { card, actions, badge } of result.cards) {
    const { left, right } = result.contentBounds;
    assert.ok(card.left >= left - 1 && card.right <= right + 1, '卡片水平超出選卡區');
    if (!actions) continue;
    assert.ok(actions.left >= left - 1 && badge.right <= right + 1, '按鈕水平超出選卡區');
    assert.ok(actions.top >= card.bottom && badge.top >= card.bottom, '重抽鈕或徽章侵入卡片');
    assert.ok(Math.abs((actions.left + actions.right) / 2 - (card.left + card.right) / 2) < 1, '重抽鈕未對準卡片');
  }
}

/** 用超長內容驗證卡面能長高，並確認選卡區能捲到卡片外的重抽鈕。 */
async function checkLongCard(cdp, viewport, source) {
  const before = await measure(cdp, source, 3, 1, viewport);
  const overflow = await cdp.evaluate((selector) => {
    const picker = document.querySelector(selector);
    const card = picker.querySelector('.pk-slot:nth-child(3) .pk-card');
    const details = card.querySelector('.pk-details');
    const inner = picker.querySelector('.pk-inner');
    const action = card.closest('.pk-slot').querySelector('.pk-acts button');
    for (let index = 0; index < 50; index++) {
      const text = document.createElement('span');
      text.textContent = '測試較長的效果說明 ' + index;
      details.append(text);
    }
    const fullText = details.lastElementChild.getBoundingClientRect().bottom <= card.getBoundingClientRect().bottom;
    details.scrollTop = details.scrollHeight;
    action.scrollIntoView({ block: 'end' });
    const actionBounds = action.getBoundingClientRect();
    const viewportBounds = inner.getBoundingClientRect();
    const target = document.elementFromPoint((actionBounds.left + actionBounds.right) / 2,
      (actionBounds.top + actionBounds.bottom) / 2);
    return {
      fullText,
      innerScroll: inner.scrollTop,
      detailsScroll: details.scrollTop,
      actionVisible: actionBounds.top >= viewportBounds.top && actionBounds.bottom <= viewportBounds.bottom + 1,
      actionReachable: action.contains(target),
    };
  }, readyPicker);
  assert.equal(overflow.fullText, true, '卡面應容納最後一列效果');
  assert.ok(overflow.innerScroll > 0, '選卡區應能捲到長卡的重抽鈕');
  assert.equal(overflow.detailsScroll, 0, '效果區不得在卡片內捲動');
  assert.equal(overflow.actionVisible, true, '重抽鈕應在選卡區內完整顯示');
  assert.equal(overflow.actionReachable, true, '重抽鈕不得被其他內容遮住');
  const after = await readLayout(cdp);
  checkLayout(after, viewport.mobile);
  assert.ok(after.cards[2].card.height > before.cards[2].card.height, '長文字應讓卡面長高');
  if (viewport.mobile) {
    assert.deepEqual(after.cards.slice(0, 2).map(({ card }) => card.height),
      before.cards.slice(0, 2).map(({ card }) => card.height), '直排短卡應維持各自的高度');
  }
  await cdp.evaluate((selector) => {
    const details = document.querySelector(selector + ' .pk-slot:nth-child(3) .pk-details');
    for (const child of [...details.children].slice(-50)) child.remove();
  }, readyPicker);
}

let cdp;
try {
  await mkdir(output, { recursive: true });
  const url = await new Promise((resolveUrl, reject) => {
    server.once('error', reject);
    server.once('exit', reject);
    createInterface({ input: server.stdout }).on('line', (line) => {
      const match = /^READY (http:\/\/127\.0\.0\.1:\d+\/)$/u.exec(line);
      if (match) resolveUrl(match[1]);
    });
  });
  cdp = await launchChrome({ width: 1440, height: 960, extraArgs: ['--use-angle=metal'] });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp.send('Page.bringToFront');
  await cdp.goto(url);
  await cdp.evaluate(() => {
    const character = {
      id: 'picker-layout', name: 'Mira', job: 'mage', slot: 0, createdAt: 1, starterGiven: true,
      look: { gender: 'f', hair: 1, hairColor: 0, cloth: 0 }, equipped: {}, talents: {}, record: {},
    };
    localStorage.setItem('ro-survivors.characters.v1', JSON.stringify([character]));
    localStorage.setItem('ro-survivors.achievements.v1', JSON.stringify({ perks: { reroll_card: 3 } }));
    localStorage.setItem('ro-survivors.account.v1', JSON.stringify({ inventory: [], cards: {} }));
    localStorage.setItem('ro-survivors:settings', JSON.stringify({ lang: 'zh-TW', master: 0, uiScale: 0 }));
  });
  await cdp.goto(new URL('battle?characterId=picker-layout&stageId=prontera', url).href);
  await cdp.wait('[data-testid="hud-name"]', { timeoutMs: 30000 });
  await cdp.wait(() => cdp.evaluate(() => {
    const page = window.ng?.getComponent(document.querySelector('app-battle'));
    return page?.simulator?.getState().phase === 'running' && Boolean(page.scene);
  }));
  await cdp.evaluate(() => {
    const sim = window.ng.getComponent(document.querySelector('app-battle')).simulator;
    sim.elapsedMs = 1000;
    sim.step = () => sim.getState();
  });
  const reproduction = await measure(cdp, 'level', 3, 1);
  await cdp.screenshot(join(output, mode === 'baseline' ? 'before.png' : 'after.png'));
  const control = await measure(cdp, 'level', 3, null);
  await writeFile(join(output, mode + '.json'), JSON.stringify({ reproduction, control }, null, 2));
  checkLayout(control, false);
  checkLayout(reproduction, false);
  assert.deepEqual(reproduction.cards.map(({ card }) => card.height), control.cards.map(({ card }) => card.height),
    '是否有重抽操作不得改變卡面高度');

  for (const remaining of [2, 0]) {
    const result = await measure(cdp, 'level', 3, remaining);
    checkLayout(result, false);
    const { card, actions, badge } = result.cards[2];
    const original = reproduction.cards[2];
    assert.equal(card.height, original.card.height);
    assert.equal(actions.top - card.bottom, original.actions.top - original.card.bottom);
    assert.equal(badge.top - actions.top, original.badge.top - original.actions.top);
    assert.equal(badge.right - actions.right, original.badge.right - original.actions.right);
  }

  const many = await measure(cdp, 'level', 5, 1);
  checkLayout(many, false);
  for (const { inlineSize, minBlockSize } of many.cards) {
    assert.ok(Math.abs(inlineSize - 190) < 1, '五張以上套用原作的較窄欄寬');
    assert.equal(minBlockSize, 250, '五張以上採原作的卡面最低高度');
  }

  const viewports = [
    { label: '1280', width: 1280, height: 800, mobile: false },
    { label: '1920', width: 1920, height: 1080, mobile: false },
    { label: '390', width: 390, height: 740, mobile: true },
    { label: 'desktop', width: 1440, height: 960, mobile: false },
    { label: 'landscape', width: 700, height: 460, mobile: false },
    { label: 'portrait', width: 390, height: 844, mobile: true },
    { label: 'short-portrait', width: 320, height: 650, mobile: true },
  ];
  const matrix = [];
  for (const { label, ...viewport } of viewports) {
    for (const source of ['level', 'chest']) {
      for (const count of [1, 2, 3, 4, 5]) {
        const geometry = await measure(cdp, source, count, 1, viewport);
        matrix.push({ label, source, count, ...geometry });
        try {
          checkLayout(geometry, viewport.mobile);
          const contentSized = viewport.mobile || (viewport.height <= 500 && count <= 4);
          const desktopMinimum = count <= 4 ? 300 : 250;
          const minimum = contentSized ? 0 : desktopMinimum;
          assert.ok(geometry.cards.every(({ minBlockSize }) => minBlockSize === minimum),
            '卡面的最低高度應依視窗和卡數調整');
        } catch (error) {
          console.error({ label, source, count, geometry });
          throw error;
        }
        if (count === 4 && source === 'chest' && label === 'desktop') {
          await cdp.screenshot(join(output, 'chest.png'));
        }
        if (count === 3 && source === 'level' && (label === 'portrait' || label === 'landscape')) {
          await cdp.screenshot(join(output, label + '.png'));
        }
        if ((count === 3 || count === 5) && ['1280', '1920', '390'].includes(label)) {
          await cdp.screenshot(join(output, `angular-${label}-${source}${count}.png`));
        }
      }
    }
  }
  const shortPortrait = viewports.find(({ label }) => label === '390');
  const stackedMany = await measure(cdp, 'level', 5, 1, shortPortrait);
  checkLayout(stackedMany, true);
  assert.ok(stackedMany.cards.every(({ card }) => card.height < 250), '直式五張卡須依內容縮排');
  assert.ok(new Set(stackedMany.cards.map(({ card }) => card.height)).size > 1, '直式卡片各依內容定高');
  for (const label of ['1280', '1920', '390', 'landscape']) {
    const viewport = viewports.find((profile) => profile.label === label);
    for (const source of ['level', 'chest']) await checkLongCard(cdp, viewport, source);
  }
  for (const locale of ['ja', 'es']) {
    await cdp.evaluate(async (locale) => {
      const page = window.ng.getComponent(document.querySelector('app-battle'));
      await page.translate.setLocale(locale);
    }, locale);
    await measure(cdp, 'chest', 5, 1, shortPortrait);
    await cdp.evaluate((selector) => {
      const card = document.querySelector(selector + ' .pk-slot:nth-child(3)');
      card.scrollIntoView({ block: 'center' });
    }, readyPicker);
    await cdp.screenshot(join(output, `dragon-stew-${locale}.png`));
  }
  await writeFile(join(output, 'matrix.json'), JSON.stringify(matrix, null, 2));
  console.log('通過版面矩陣 ' + matrix.length + ' 組。');
  assert.deepEqual(cdp.blockedRequests, []);
} catch (error) {
  console.error(cdp?.consoleErrors.slice(-6));
  throw error;
} finally {
  try { await cdp?.close(); } finally { server.kill('SIGTERM'); }
}
