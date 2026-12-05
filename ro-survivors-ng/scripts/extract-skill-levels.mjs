#!/usr/bin/env node
// 由原作 bundle 產生 src/entities/skill/model/data/skill-levels.data.ts。
// 用法：node scripts/extract-skill-levels.mjs <soul_linker-*.js> <輸出檔>
// 在 node 中載入原作模組（瀏覽器 API 以最小的 stub 取代、網路一律拒絕），
// 對每個技能呼叫 create()，設定 level = 1..maxLevel，讀取 cfg 的數值與 cooldown()/pulseRoom()。
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [bundle, output] = process.argv.slice(2);
if (!bundle || !output) {
  console.error('用法：node scripts/extract-skill-levels.mjs <soul_linker-*.js> <輸出檔>');
  process.exit(2);
}
const noop = () => {};
const el = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : el()), apply: () => el(), construct: () => el() });
const store = new Map();
globalThis.window = globalThis;
globalThis.document = el();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: () => null, length: 0 };
globalThis.sessionStorage = globalThis.localStorage;
Object.defineProperty(globalThis, 'navigator', { value: { language: 'es', userAgent: 'node', languages: ['es'] }, configurable: true });
globalThis.location = { href: 'http://127.0.0.1/', search: '', hash: '', origin: 'http://127.0.0.1', pathname: '/' };
globalThis.addEventListener = noop; globalThis.removeEventListener = noop;
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.requestAnimationFrame = noop; globalThis.Image = class {}; globalThis.Audio = class {};
globalThis.fetch = () => Promise.reject(new Error('blocked'));
const { g: registry } = await import(pathToFileURL(resolve(bundle)).href);
const round = (v) => Math.round(v * 1e6) / 1e6;
const METHODS = { cooldown: 'cooldown', pulseRoom: 'pulseRoom' };
const table = {};
for (const id of Object.keys(registry).sort()) {
  const def = registry[id];
  if (typeof def.create !== 'function') continue;
  const columns = {};
  for (let level = 1; level <= (def.maxLevel ?? 1); level++) {
    const skill = def.create();
    skill.level = level;
    const row = {};
    for (const [key, value] of Object.entries(skill.cfg ?? {})) {
      if (typeof value === 'number') row[key] = value;
      else if (typeof value === 'function' && value.length <= 1) {
        try { const v = value(level); if (typeof v === 'number' && Number.isFinite(v)) row[key] = v; } catch { /* 需要戰鬥狀態的函式不列入 */ }
      }
    }
    for (const [name, method] of Object.entries(METHODS)) {
      if (typeof skill[method] !== 'function' || skill[method].length !== 0) continue;
      try { const v = skill[method](); if (typeof v === 'number' && Number.isFinite(v)) row[name] = v; } catch { /* 同上 */ }
    }
    for (const [key, value] of Object.entries(row)) (columns[key] ??= []).push(round(value));
  }
  const levels = def.maxLevel ?? 1;
  const varying = Object.entries(columns)
    .filter(([, values]) => values.length === levels && new Set(values).size > 1)
    .sort(([a], [b]) => a.localeCompare(b));
  if (varying.length) table[id] = Object.fromEntries(varying);
}
const lines = [
  '/**',
  ' * 技能每一級的數值（只列出會隨等級改變的欄位）。',
  ' * 由 scripts/extract-skill-levels.mjs 從原作 soul_linker 產生；不要手動修改。',
  ' */',
  'export const SKILL_LEVEL_TABLE: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> = {',
  ...Object.entries(table).map(([id, cols]) =>
    `  ${id}: { ${Object.entries(cols).map(([k, v]) => `${k}: [${v.join(', ')}]`).join(', ')} },`),
  '};',
  '',
];
writeFileSync(output, lines.join('\n'));
console.log(`寫入 ${Object.keys(table).length} 個技能 → ${output}`);
