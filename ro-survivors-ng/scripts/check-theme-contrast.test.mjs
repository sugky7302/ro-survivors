/**
 * 依 WCAG 相對亮度公式，檢查按鈕與品質色票在實際底色上的對比。
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(path.join(root, 'src/web/shared/styles/tokens.css'), 'utf8');

/** 取得兩種主題的十六進位色碼，固定色在兩種主題下共用。 */
function token(name) {
  const fixed = new RegExp(`${name}:\\s*(#[a-f0-9]+);`, 'i').exec(css);
  if (fixed) return { light: fixed[1], dark: fixed[1] };
  const match = new RegExp(`${name}:\\s*light-dark\\(([^,]+),\\s*([^)]+)\\)`).exec(css);
  assert.ok(match, `找不到權杖 ${name} 的 light-dark 值`);
  return { light: match[1].trim(), dark: match[2].trim() };
}

/** 依 WCAG 2.2 計算相對亮度。 */
function luminance(color) {
  const hex = color.replace('#', '');
  const parts = hex.length === 3 ? hex.split('').map((c) => c + c) : [hex.slice(0, 2), hex.slice(2, 4), hex.slice(4, 6)];
  return 0.2126 * channel(parts[0]) + 0.7152 * channel(parts[1]) + 0.0722 * channel(parts[2]);
}

/** 單一色版的線性化。 */
function channel(pair) {
  const value = parseInt(pair, 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** 兩個顏色的對比倍率。 */
function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

const panel = token('--ro-panel').dark;
const panel2 = token('--ro-panel-2').dark;

test('一般按鈕的邊框對面板達 WCAG 非文字對比 3:1', () => {
  assert.ok(contrast(token('--ro-btn-border').dark, panel) >= 3, '邊框對面板對比不足');
  assert.ok(contrast(token('--ro-btn-border').dark, panel2) >= 3, '邊框對次面板對比不足');
});

test('一般按鈕底色比面板亮一階', () => {
  const face = token('--ro-btn-face-bottom').dark;
  assert.ok(luminance(face) > luminance(panel), '按鈕底色沒有比面板亮');
  assert.ok(contrast(face, panel) >= 1.5, '按鈕底色與面板差異過小');
});

test('一般按鈕的文字對底色達 4.5:1', () => {
  const ink = token('--ro-btn-ink').dark;
  assert.ok(contrast(ink, token('--ro-btn-face-top').dark) >= 4.5);
  assert.ok(contrast(ink, token('--ro-btn-face-bottom').dark) >= 4.5);
});

test('hover 與停用狀態在深色模式下都能與一般按鈕區分', () => {
  const face = token('--ro-btn-face-bottom').dark;
  assert.ok(luminance(token('--ro-btn-hover-bottom').dark) > luminance(face), 'hover 沒有更亮');
  assert.ok(luminance(token('--ro-btn-disabled-bottom').dark) < luminance(face), '停用沒有更暗');
  assert.ok(contrast(token('--ro-btn-disabled-ink').dark, token('--ro-btn-disabled-top').dark) >= 4.5);
});

test('局部控制項的原有強調色與白字達 4.5:1，主要按鈕邊框與面板達 3:1', () => {
  for (const name of ['--ro-btn-primary-mid', '--ro-btn-primary-bottom']) {
    assert.ok(contrast('#ffffff', token(name).dark) >= 4.5, `${name} 的白字對比不足`);
  }
  assert.ok(contrast(token('--ro-btn-primary-border').dark, panel) >= 3, '主要按鈕與面板的界線不明顯');
});

test('膠囊與頁籤在深色模式同樣可辨識', () => {
  assert.ok(contrast(token('--ro-chip-border').dark, panel) >= 3);
  assert.ok(contrast(token('--ro-chip-ink').dark, token('--ro-chip-face').dark) >= 4.5);
});

test('淺色模式的按鈕權杖維持原本外觀', () => {
  assert.equal(token('--ro-btn-face-top').light, '#ffffff');
  assert.equal(token('--ro-btn-face-bottom').light, '#e2e8f7');
  assert.equal(token('--ro-btn-ink').light, '#2a3a6a');
  assert.equal(token('--ro-btn-border').light, '#a3b2db');
  assert.equal(token('--ro-btn-primary-bottom').light, '#4d6fbf');
});

test('淺色只有優秀使用較亮的強調色，且在白底與卡片漸層上達 3:1', () => {
  const palette = readFileSync(path.join(root, 'src/web/shared/styles/quality-colors.css'), 'utf8');
  const accent = palette.match(/--quality-uncommon-accent: light-dark\((#[0-9a-f]{6}), var\(--quality-uncommon-dark\)\)/)?.[1];
  const tint = palette.match(/--quality-uncommon-bg: light-dark\((#[0-9a-f]{6}),/)?.[1];
  assert.equal(accent, '#00a32a');
  assert.ok(tint);
  assert.ok(contrast(accent, '#ffffff') >= 3, '優秀的強調色對白底不足 3:1');
  assert.ok(contrast(accent, tint) >= 3, '優秀的強調色對漸層底不足 3:1');
  for (const quality of ['poor', 'common', 'rare', 'epic', 'legendary', 'artifact']) {
    assert.match(palette, new RegExp(`--quality-${quality}-accent: var\\(--quality-${quality}-text\\);`), `${quality} 應沿用原文字色`);
  }
});

test('升級卡的大字及外圈標記階級，內文對底色至少 4.5:1', () => {
  const picker = readFileSync(path.join(root, 'src/web/ui/level-up-picker/ui/level-up-picker.component.css'), 'utf8');
  assert.match(picker, /\.pk-name\s*\{\s*color: var\(--quality-panel-ink\);/);
  assert.match(picker, /\.pk-card\s*\{[^}]*color: var\(--ro-text\);/);
  for (const mode of ['light', 'dark']) {
    assert.ok(contrast(token('--ro-text')[mode], token('--ro-field')[mode]) >= 4.5);
  }
  const palette = readFileSync(path.join(root, 'src/web/shared/styles/quality-colors.css'), 'utf8');
  for (const [, tint] of palette.matchAll(/--quality-\w+-bg: light-dark\((#[0-9a-f]{6}),/g)) {
    assert.ok(contrast(token('--ro-text').light, tint) >= 4.5);
  }
  assert.match(picker, /\.pk-art\s*\{[^}]*border: 1px solid var\(--quality-accent\);/);
});

test('戰鬥與寶箱道具等級對各品質的淺色底與深色底均達 4.5:1', () => {
  const styles = path.join(root, 'src/web/shared/styles');
  const primitives = readFileSync(path.join(styles, 'ro-primitives.css'), 'utf8');
  const rules = primitives.match(/:where\(battle-hud, level-up-picker\) \.run-slot :is\(\.lvl, \.run-refine\)\s*\{([^}]+)\}/)?.[1];
  assert.ok(rules);
  assert.match(rules, /color: var\(--ro-text\);/);
  assert.match(rules, /background-color: light-dark\(var\(--quality-bg, var\(--ro-field\)\), var\(--ro-field\)\);/);
  const palette = readFileSync(path.join(styles, 'quality-colors.css'), 'utf8');
  const tints = [...palette.matchAll(/--quality-\w+-bg: light-dark\((#[0-9a-f]{6}),/g)];
  assert.ok(tints.length >= 6);
  for (const [, tint] of tints) {
    assert.ok(contrast(token('--ro-text').light, tint) >= 4.5, tint);
  }
  for (const mode of ['light', 'dark']) {
    assert.ok(contrast(token('--ro-text')[mode], token('--ro-field')[mode]) >= 4.5, mode);
  }
});
