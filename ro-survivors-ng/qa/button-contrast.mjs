/** 用隔離的 Chrome 檢查共用按鈕在滑鼠及鍵盤操作時的實際底色。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launchChrome } from './cdp.mjs';

const css = ['tokens', 'base', 'ro-primitives'].map((name) =>
  readFileSync(new URL(`../src/web/shared/styles/${name}.css`, import.meta.url), 'utf8'),
).join('\n');

/** 計算 sRGB 色彩的相對亮度，忽略已合成像素的 Alpha 色版。 */
function luminance(rgb) {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 比較兩個已轉換為相對亮度的顏色。 */
function contrastRatio(first, second) {
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** 擷取文字所在高度的整列漸層色，避免把上緣高光當成文字背景。 */
async function sample(page, state) {
  const style = await page.evaluate((state) => {
    const button = document.querySelector('button');
    if (state && !button.matches('button' + state)) throw new Error(`未進入 ${state}`);
    const { color, backgroundImage, boxShadow, outlineStyle, textShadow } = getComputedStyle(button);
    const { x, y, width, height } = button.firstElementChild.getBoundingClientRect();
    return { color, backgroundImage, boxShadow, outlineStyle, textShadow, x: Math.floor(x + width / 2),
      y: Math.floor(y), height: Math.ceil(height) };
  }, state);
  const { data } = await page.send('Page.captureScreenshot', {
    clip: { x: style.x, y: style.y, width: 1, height: style.height, scale: 1 },
  });
  const pixels = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const ctx = new OffscreenCanvas(1, img.height).getContext('2d');
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(0, 0, 1, img.height).data);
  }, data);
  const ink = luminance(style.color.match(/\d+/g).map(Number));
  let minimum = Infinity;
  for (let i = 0; i < pixels.length; i += 4) {
    const face = luminance(pixels.slice(i, i + 3));
    minimum = Math.min(minimum, contrastRatio(ink, face));
  }
  return { ...style, minimum, face: pixels.slice(0, 3) };
}

/** 以同一顆小按鈕驗證最窄的內距，並比對停用前後的外觀。 */
async function checkButton(page, scheme, variant) {
  const label = `${scheme} ${variant || 'default'}`;
  await page.evaluate((scheme, variant) => {
    document.documentElement.style.colorScheme = scheme;
    document.body.innerHTML = `<button class="ro-btn small ${variant}"><span>開始</span></button>`;
  }, scheme, variant);
  const normal = await sample(page);
  await page.pressKey('Tab');
  const focus = await sample(page, ':focus-visible');
  assert.notEqual(focus.outlineStyle, 'none', label);
  const point = { x: normal.x, y: normal.y + 5 };
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
  const hover = await sample(page, ':hover');
  if (variant === 'active') assert.equal(hover.backgroundImage, normal.backgroundImage, label);
  else assert.notEqual(hover.backgroundImage, normal.backgroundImage, label);
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
  const active = await sample(page, ':active');
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
  const ratios = { hover, normal, focus, active };
  if (variant === 'primary') {
    const [red, green, blue] = hover.face;
    assert.ok(blue > red && blue > green, `${label} hover 應維持藍底，實際為 ${hover.face}`);
    assert.ok(luminance(hover.face) > luminance(normal.face), `${label} hover 應比平常亮`);
    assert.ok(luminance(active.face) < luminance(normal.face), `${label} 按下應比平常略深`);
  }
  for (const [state, result] of Object.entries(ratios)) {
    if (variant === 'primary') {
      // 回報白字與底色的實測對比，另驗證白字與四向不透明描邊的對比。
      const shadows = [...result.textShadow.matchAll(/rgb\((\d+), (\d+), (\d+)\) (-?\d+)px (-?\d+)px 0px/g)];
      assert.deepEqual(shadows.map((shadow) => shadow.slice(4).join(',')).sort(),
        ['-1,0', '0,-1', '0,1', '1,0'], `${label} ${state} 缺少文字描邊`);
      for (const shadow of shadows) {
        assert.ok(contrastRatio(1, luminance(shadow.slice(1, 4).map(Number))) >= 4.5,
          `${label} ${state} 白字與描邊對比不足`);
      }
    } else {
      assert.ok(result.minimum >= 4.5, `${label} ${state} 對比不足 ${result.minimum}`);
    }
    if (variant === 'primary' || variant === 'danger') assert.equal(result.color, 'rgb(255, 255, 255)', label);
  }
  await page.evaluate(() => { document.querySelector('button').setAttribute('aria-disabled', 'true'); });
  const ariaDisabled = await sample(page, ':hover');
  assert.equal(ariaDisabled.backgroundImage, normal.backgroundImage, label);
  await page.evaluate(() => {
    const button = document.querySelector('button');
    button.removeAttribute('aria-disabled');
    button.disabled = true;
  });
  const disabledHover = await sample(page, ':disabled:hover');
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
  const disabled = await sample(page, ':disabled');
  assert.equal(disabled.backgroundImage, disabledHover.backgroundImage, label);
  assert.notEqual(disabled.backgroundImage, normal.backgroundImage, label);
  assert.equal(disabled.boxShadow, 'none', label);
  console.log(label, Object.entries(ratios).map(([name, value]) => `${name}=${value.minimum.toFixed(2)}`).join(' '));
}

const page = await launchChrome({ width: 400, height: 200 });
try {
  await page.send('Page.setDocumentContent', {
    frameId: (await page.send('Page.getFrameTree')).frameTree.frame.id,
    html: '<!doctype html><html><head></head><body></body></html>',
  });
  await page.evaluate((css) => {
    // 隱藏文字墨色與陰影，保留排版和計算後的 color，以取樣文字正下方的漸層。
    const style = document.createElement('style');
    style.textContent = css + '\n.ro-btn { transition: none; } span { -webkit-text-fill-color: transparent; text-shadow: none; }';
    document.head.append(style);
  }, css);
  for (const scheme of ['light', 'dark']) {
    for (const variant of ['primary', '', 'danger', 'active']) await checkButton(page, scheme, variant);
    await page.evaluate(() => {
      document.body.innerHTML = '<button class="ro-btn primary" aria-pressed="true"><span>出發</span></button>';
    });
    const selected = await sample(page);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: selected.x, y: selected.y + 5 });
    assert.equal((await sample(page, ':hover')).backgroundImage, selected.backgroundImage, scheme);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
  }
} finally {
  await page.close();
  // 部分 Chrome 子行程會繼承輸出串流。關閉瀏覽器後不再等待這些串流。
  page.proc.stdout.destroy();
  page.proc.stderr.destroy();
}
