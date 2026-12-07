#!/usr/bin/env node
/**
 * 百科版面量測：在原作與新版的百科開啟後，讀取同一批元素的 getBoundingClientRect / getComputedStyle，
 * 印出可直接比對的數值。用法：
 *   node qa/wiki-audit.mjs <origUrl> <ngUrl> [--profile desktop-zh|mobile-zh]
 */

import { launchChrome } from './cdp.mjs';

const PROFILE = { 'desktop-zh': { width: 1280, height: 800, mobile: false }, 'mobile-zh': { width: 390, height: 844, mobile: true } };

const TARGETS = [
  { id: 'navCard', orig: '#wk-nav .wk-nav-card', ng: 'ro-wiki-dialog .wk-nav-card' },
  { id: 'navFace', orig: '#wk-nav .wk-face', ng: 'ro-wiki-dialog .wk-nav-icon' },
  { id: 'search', orig: '#wk-search', ng: 'ro-wiki-dialog .wk-search' },
  { id: 'banner', orig: '#wk-detail .wk-banner', ng: 'ro-wiki-dialog .wk-banner' },
  { id: 'detailCard', orig: '#wk-detail .wk-box', ng: 'ro-wiki-dialog .wk-detail .wk-box' },
  { id: 'paragraph', orig: '#wk-detail .wk-p', ng: 'ro-wiki-dialog .wk-detail .wk-p' },
  { id: 'table', orig: '#wk-detail .wk-table', ng: 'ro-wiki-dialog .wk-table' },
];

function parseArgs() {
  const [origUrl, ngUrl, ...rest] = process.argv.slice(2);
  let profile = 'desktop-zh';
  for (let i = 0; i < rest.length; i++) if (rest[i] === '--profile') profile = rest[++i];
  return { origUrl, ngUrl, profile };
}

async function measure(cdp, selectors) {
  return cdp.evaluate((sel) => {
    const out = {};
    for (const [id, selector] of Object.entries(sel)) {
      const el = document.querySelector(selector);
      if (!el) { out[id] = null; continue; }
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      out[id] = {
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        fontSize: cs.fontSize,
        lineHeight: cs.lineHeight,
        padding: cs.padding,
        gap: cs.gap,
        borderRadius: cs.borderRadius,
        minHeight: cs.minHeight,
        gridTemplateColumns: cs.gridTemplateColumns,
      };
    }
    const wk = document.querySelector('#wiki, dialog.wiki-window');
    const win = (document.querySelector('#wiki .wiki-window') ?? document.querySelector('dialog.wiki-window .ro-window') ?? wk);
    const wr = win ? win.getBoundingClientRect() : null;
    out.window = wr ? { w: Math.round(wr.width), h: Math.round(wr.height) } : null;
    out.paragraphCount = document.querySelectorAll('#wk-detail .wk-p, ro-wiki-dialog .wk-detail .wk-p').length;
    return out;
  }, selectors);
}

async function main() {
  const { origUrl, ngUrl, profile } = parseArgs();
  if (!origUrl || !ngUrl) {
    console.error('用法：node qa/wiki-audit.mjs <origUrl> <ngUrl> [--profile desktop-zh|mobile-zh]');
    process.exit(1);
  }
  const dims = PROFILE[profile] ?? PROFILE['desktop-zh'];
  const result = {};

  for (const [side, url] of [['orig', origUrl], ['ng', ngUrl]]) {
    const cdp = await launchChrome({ width: dims.width, height: dims.height, mobile: dims.mobile });
    try {
      await cdp.goto(`${url}/`);
      await cdp.wait('#wiki-btn', { timeoutMs: 20000 });
      await cdp.click('#wiki-btn');
      await cdp.wait(side === 'orig' ? '#wiki:not(.hidden)' : 'dialog.wiki-window[open] ro-wiki-dialog', { timeoutMs: 15000 });
      await cdp.wait(600);
      // 切到「裝備與精煉」章，兩邊用同一章比對
      if (side === 'orig') {
        await cdp.click('#wk-nav .wk-nav-card[data-sec="gear"]').catch(async () => {
          await cdp.evaluate(() => {
            const cards = [...document.querySelectorAll('#wk-nav .wk-nav-card')];
            const target = cards.find((c) => (c.textContent ?? '').includes('Equipo y refine'));
            target?.click();
          });
        });
      } else {
        await cdp.evaluate(() => {
          const cards = [...document.querySelectorAll('ro-wiki-dialog .wk-nav-card')];
          const target = cards.find((c) => (c.textContent ?? '').includes('Equipo y refine'));
          target?.click();
        });
      }
      await cdp.wait(500);
      const sel = {};
      for (const t of TARGETS) sel[t.id] = side === 'orig' ? t.orig : t.ng;
      result[side] = await measure(cdp, sel);
    } finally {
      await cdp.close();
    }
  }

  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('[FAIL]', err instanceof Error ? err.stack ?? err.message : err);
  process.exitCode = 1;
});
