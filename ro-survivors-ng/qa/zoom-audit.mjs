import { launchChrome } from './cdp.mjs';
import path from 'node:path';

const url = process.argv[2] ?? 'http://127.0.0.1:4173';
const save = process.argv[3] ?? 'src/web/adapters/save-transfer/test-data/original-browser-export.json';

const cdp = await launchChrome({ width: 1280, height: 800 });
try {
  await cdp.goto(`${url}/`);
  await cdp.wait('#splash button.sp-submit:not([disabled])', { timeoutMs: 20000 });
  await cdp.click('#splash button.sp-submit');
  await cdp.wait('#charselect #slots button.slot:not(.empty)', { timeoutMs: 20000 });
  await cdp.setFileInputFiles('app-save-transfer input[type="file"]', [path.resolve(save)]);
  await cdp.wait('app-save-transfer .save-preview[open] [roWindowFooter] button:last-of-type', { timeoutMs: 10000 });
  await cdp.click('app-save-transfer .save-preview[open] [roWindowFooter] button:last-of-type');
  await cdp.wait('app-save-transfer .save-preview[open]', { hidden: true, timeoutMs: 10000 });
  await cdp.wait('#slots button.slot:not(.empty)', { timeoutMs: 10000 });
  await cdp.click('#slots button.slot:not(.empty)');
  await cdp.wait('#btn-play:not([disabled])', { timeoutMs: 10000 });
  await cdp.click('#btn-play');
  await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 20000 });
  await cdp.wait('#lobby-char', { timeoutMs: 10000 });
  await cdp.click('#lobby-char');
  await cdp.wait('dialog.town-dialog[open] ro-character-panel', { timeoutMs: 10000 });
  await cdp.wait(300);

  const report = await cdp.evaluate(() => {
    const out = [];
    const html = document.documentElement;
    out.push(`html --ui=${getComputedStyle(html).getPropertyValue('--ui').trim()} touch=${html.classList.contains('touch')}`);

    for (const d of document.querySelectorAll('dialog.town-dialog[open]')) {
      const cs = getComputedStyle(d);
      const r = d.getBoundingClientRect();
      out.push(`\nDIALOG .${d.className} zoom=${cs.zoom} rect=${r.width.toFixed(0)}x${r.height.toFixed(0)} right=${r.right.toFixed(0)} bottom=${r.bottom.toFixed(0)} maxWidth=${cs.maxWidth} maxHeight=${cs.maxHeight}`);

      const withZoom = [];
      const walk = (el, depth) => {
        if (depth > 5) return;
        for (const child of el.children) {
          const z = getComputedStyle(child).zoom;
          if (z !== '1' && z !== 'normal') {
            const cr = child.getBoundingClientRect();
            withZoom.push(`${'  '.repeat(depth)}${child.tagName}.${child.className} zoom=${z} rect=${cr.width.toFixed(0)}x${cr.height.toFixed(0)} right=${cr.right.toFixed(0)}`);
          }
          walk(child, depth + 1);
        }
      };
      walk(d, 1);
      out.push(withZoom.length ? withZoom.join('\n') : '  (no child zoom)');

      const panel = d.querySelector('ro-character-panel .panel-window');
      if (panel) {
        const pr = panel.getBoundingClientRect();
        out.push(`  .panel-window rect=${pr.width.toFixed(0)}x${pr.height.toFixed(0)} right=${pr.right.toFixed(0)} bottom=${pr.bottom.toFixed(0)}`);
      }
    }
    return out.join('\n');
  });
  console.log(report);
} finally {
  await cdp.close();
}
