#!/usr/bin/env node
/**
 * 比對本機原作與 Angular 百科。各章以初次開啟時的子頁計量。
 * node qa/wiki-audit.mjs <原作網址> <新版網址> [--profile desktop-zh|mobile-zh] [--out <目錄>]
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { launchChrome } from './cdp.mjs';

const PROFILES = {
  'desktop-zh': { width: 1280, height: 800, mobile: false },
  'mobile-zh': { width: 390, height: 844, mobile: true },
};
const SHOTS = {
  start: '22-wiki-start', stats: '23-wiki-stats', gear: '24-wiki-gear', stages: '25-wiki-stages',
};
const SIDES = {
  orig: {
    window: '#wiki:not(.hidden)', nav: '#wk-nav .wk-nav-card[data-sec]',
    active: '#wk-nav .wk-nav-card.sel', sectionAttr: 'data-sec', detail: '#wk-detail',
  },
  ng: {
    window: 'dialog.wiki-window[open] ro-wiki-dialog', nav: 'ro-wiki-dialog .wk-nav-card[data-section]',
    active: 'ro-wiki-dialog .wk-nav-card[aria-current="true"]', sectionAttr: 'data-section',
    detail: 'ro-wiki-dialog .wk-detail',
  },
};
const CARD_SELECTORS = {
  steps: '.wk-step, .wk-step-card',
  mini: '.wk-mini',
  stats: '.wk-stat',
  quality: '.wk-qcard',
  items: '.wk-item',
  deity: '.wk-deity-sk',
  jobs: '.wk-job',
  gear: '.wk-gear, .wk-card',
  skills: '.wk-skill',
  stages: '.wk-stage',
  npcs: '.wk-npc',
  pets: '.wk-pet',
};

function localUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') {
    throw new Error('百科驗收網址須使用本機 127.0.0.1');
  }
  return url.href;
}

async function activate(cdp, selectors, id) {
  const target = selectors.nav + '[' + selectors.sectionAttr + '="' + id + '"]';
  await cdp.click(target);
  await cdp.wait(() => cdp.evaluate((active, attr, id) =>
    document.querySelector(active)?.getAttribute(attr) === id,
  selectors.active, selectors.sectionAttr, id), { label: '百科切換到 ' + id });
  await cdp.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function measure(cdp, selectors, id) {
  return cdp.evaluate(({ detail, nav, window }, cardSelectors, includeGearText) => {
    const root = document.querySelector(detail);
    const visible = (element) =>
      element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
    const contents = (selector) => [...root.querySelectorAll(selector)].filter(visible);
    const text = (element) => element.textContent.replace(/\s+/gu, ' ').trim();
    const metric = (element) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        w: Math.round(rect.width * 10) / 10, h: Math.round(rect.height * 10) / 10,
        fontSize: style.fontSize, lineHeight: style.lineHeight, padding: style.padding,
        gap: style.gap, borderRadius: style.borderRadius, minHeight: style.minHeight,
        gridTemplateColumns: style.gridTemplateColumns,
      };
    };
    const cardSelector = Object.values(cardSelectors).join(', ');
    const bannerSelector = '.wk-banner';
    const inBanner = (element) => Boolean(element.closest(bannerSelector));
    const inCard = (element) => Boolean(element.closest(cardSelector));
    const allParagraphs = contents('p');
    const paragraphs = allParagraphs.filter((element) => !inBanner(element) && !inCard(element));
    const headings = contents('.box-title, h1, h2, h3, h4, h5, h6')
      .filter((element) => !inBanner(element) && !inCard(element));
    const tables = contents('table').map((table) => {
      const rows = [...table.tBodies].flatMap((body) => [...body.rows]).filter(visible);
      const geometry = metric(table);
      return {
        header: table.tHead ? [...table.tHead.rows].map((row) => [...row.cells].map(text)) : [],
        rows: rows.length,
        width: geometry.w,
        height: geometry.h,
        ...(includeGearText ? {
          cells: rows.map((row) => [...row.cells].map(text)),
          rowHeights: rows.map((row) => metric(row).h),
        } : {}),
      };
    });
    const cards = Object.fromEntries(Object.entries(cardSelectors)
      .map(([kind, selector]) => [kind, contents(selector).length])
      .filter(([, count]) => count > 0));
    const navCard = document.querySelector(nav);
    const dialog = document.querySelector(window);
    const data = {
      paragraphCount: paragraphs.length,
      styledParagraphCount: paragraphs.filter((element) => element.classList.contains('wk-p')).length,
      bannerParagraphCount: allParagraphs.filter(inBanner).length,
      cardParagraphCount: allParagraphs.filter(inCard).length,
      headingCount: headings.length,
      cardCount: contents(cardSelector).length,
      shortcutCount: contents('.wk-jump').length,
      cards, tables,
      layout: {
        window: metric(dialog?.querySelector('.wiki-window, .ro-window') ?? dialog),
        navCard: metric(navCard),
        navFace: metric(navCard?.querySelector('.wk-face, .wk-nav-icon')),
        search: metric(dialog?.querySelector('#wk-search, .wk-search')),
        banner: metric(root.querySelector('.wk-banner')),
        detailCard: metric(root.querySelector('.wk-box')),
        paragraph: metric(paragraphs[0]),
        table: metric(root.querySelector('table')),
      },
    };
    if (includeGearText) {
      data.paragraphs = paragraphs.map(text);
      data.order = contents('.box-title, p, table, .wk-tip, .wk-grid4')
        .filter((element) => !inBanner(element) && !inCard(element))
        .map((element) => {
          if (element.matches('table')) return { kind: 'table', text: element.tHead ? text(element.tHead) : '' };
          if (element.matches('.wk-grid4')) return { kind: 'grid', cards: element.children.length };
          return { kind: element.matches('.box-title') ? 'heading' : element.matches('p') ? 'paragraph' : 'tip', text: text(element) };
        });
    }
    return data;
  }, selectors, CARD_SELECTORS, id === 'gear');
}

async function auditSide(side, url, profile, out) {
  const selectors = SIDES[side];
  const cdp = await launchChrome(PROFILES[profile]);
  try {
    if (side === 'ng') {
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
        source: "localStorage.setItem('ro-survivors:settings', JSON.stringify({ lang: 'zh-TW', expandedContent: false }));",
      });
    }
    await cdp.goto(url);
    await cdp.wait('#sp-lang .sp-lang-btn', { timeoutMs: 30_000 });
    await cdp.click('#sp-lang .sp-lang-btn');
    await cdp.click('#sp-lang [data-lang="zh-TW"]');
    await cdp.wait('#wiki-btn', { timeoutMs: 30_000 });
    await cdp.click('#wiki-btn');
    await cdp.wait(selectors.window);
    await cdp.wait(() => cdp.evaluate((selector) =>
      [...document.querySelectorAll(selector)].some((card) => /裝備與精煉/u.test(card.textContent)),
    selectors.nav), { label: '百科使用正體中文' });

    const ids = await cdp.evaluate(({ nav, sectionAttr }) => [...document.querySelectorAll(nav)]
      .map((link) => link.getAttribute(sectionAttr)), selectors);
    const directory = out && path.join(out, profile, side);
    if (directory) await mkdir(directory, { recursive: true });
    const sections = {};
    for (const id of ids) {
      await activate(cdp, selectors, id);
      sections[id] = await measure(cdp, selectors, id);
      if (directory && Object.hasOwn(SHOTS, id)) {
        await cdp.screenshot(path.join(directory, SHOTS[id] + '.png'));
      }
    }
    return { sections, blockedRequests: cdp.blockedRequests, consoleErrors: cdp.consoleErrors };
  } finally {
    await cdp.close();
  }
}

function differenceRows(orig, ng) {
  const ids = new Set([...Object.keys(orig), ...Object.keys(ng)]);
  return [...ids].map((id) => {
    const original = orig[id];
    const updated = ng[id];
    const format = (data) => !data ? '—' : [
      data.paragraphCount, data.cardCount,
      data.tables.length ? data.tables.map(({ rows }) => rows).join('/') : '—',
    ].join(' · ');
    const before = format(original);
    const after = format(updated);
    return '| ' + [id, before, after, before === after ? '一致' : id === 'online' ? '僅線上' : '有差異'].join(' | ') + ' |';
  });
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { profile: { type: 'string', multiple: true }, out: { type: 'string' } },
  });
  if (positionals.length !== 2) {
    throw new Error('用法：node qa/wiki-audit.mjs <原作網址> <新版網址> [--profile desktop-zh|mobile-zh] [--out <目錄>]');
  }
  const [origUrl, ngUrl] = positionals.map(localUrl);
  const profiles = values.profile ?? ['desktop-zh'];
  const out = values.out ? path.resolve(values.out) : undefined;
  const output = {};
  for (const profile of profiles) {
    if (!Object.hasOwn(PROFILES, profile)) throw new Error('未支援的 profile ' + profile);
    const orig = await auditSide('orig', origUrl, profile, out);
    const ng = await auditSide('ng', ngUrl, profile, out);
    const table = [
      '## ' + profile, '',
      '| 章節 | 原作（內文段落 · 卡片 · 各表資料列） | 新版（內文段落 · 卡片 · 各表資料列） | 結果 |',
      '|---|---|---|---|', ...differenceRows(orig.sections, ng.sections),
    ].join('\n');
    output[profile] = { orig, ng };
    console.log(table);
    if (out) await writeFile(path.join(out, profile, 'diff.md'), table + '\n');
  }
  if (out) await writeFile(path.join(out, 'metrics.json'), JSON.stringify(output, null, 2) + '\n');
  else console.log(JSON.stringify(output, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
