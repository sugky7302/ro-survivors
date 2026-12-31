import * as THREE from 'three';
import type { BattleState } from '@game/presentation';

/** 地面與牆共用核心提供的格圖。貼圖僅在換房時建立。 */
export type DungeonLayout = NonNullable<BattleState['roomCombat']>['layout'];

const PIXELS = 40;

/** 依像素座標產生固定紋理，不改動戰鬥亂數或任何遊戲狀態。 */
function noise(x: number, y: number): number {
  let h = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  h = Math.imul(h ^ h >>> 16, 0x45d9f3b);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

/** 生成原野的草地與泥徑，洞窟使用磨損石板。山壁外側保持透明，不把地板鋪到岩石以外。 */
export function roomFloor(layout: DungeonLayout): THREE.DataTexture {
  const { rows, theme } = layout;
  const cave = theme === 'cave';
  // 大房將單邊限制在 1200 像素內。材質仍用每格 40 單位的原始紋理座標。
  const density = rows.length >= 32 ? 24 : PIXELS;
  const step = PIXELS / density;
  const w = rows[0]!.length * density;
  const h = rows.length * density;
  const pixels = new Uint8Array(w * h * 4);
  /** 超出房型的格子保留透明，天井與走廊都跟隨同一輪廓。 */
  const tile = (x: number, y: number) => rows[y]?.[x] ?? ' ';
  const path: [number, number][] = [];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y]!.length; x++) {
      if (tile(x, y) === 'P') path.push([(x + .5) * PIXELS, (y + .5) * PIXELS]);
    }
  }
  // 逐格列出相鄰的岩脊，陰影用格心距離漸淡，避免直角陰影洩露碰撞格線。
  const ridges = rows.map((line, row) => [...line].map((_, col) => {
    const points: [number, number][] = [];
    for (let j = row - 1; j <= row + 1; j++) {
      for (let i = col - 1; i <= col + 1; i++) {
        if ('#ODE'.includes(tile(i, j))) points.push([(i + .5) * PIXELS, (j + .55) * PIXELS]);
      }
    }
    return points;
  }));
  const stride = 25;
  for (let py = 0; py < h; py++) {
    const y = py * step;
    const row = Math.floor(y / PIXELS);
    const nearby = path.filter(point => Math.abs(point[1] - y) < 42);
    for (let px = 0; px < w; px++) {
      const x = px * step;
      const col = Math.floor(x / PIXELS);
      const cell = tile(col, row);
      const i = 4 * ((h - 1 - py) * w + px);
      // 南口下行的石階低於地板平面，保留底下的空間以免截斷階面。
      if (cell === ' ' || cell === 'E') continue;
      // 地板只需延伸至岩壁內側的牆腳，避免方格的外角穿出不規則山脊。
      if (cell === '#' || cell === 'O') {
        const u = x % PIXELS, v = y % PIXELS;
        const margin = PIXELS * .31;
        if (!(u < margin && '.PE'.includes(tile(col - 1, row))) &&
            !(u > PIXELS - margin && '.PE'.includes(tile(col + 1, row))) &&
            !(v < margin && '.PE'.includes(tile(col, row - 1))) &&
            !(v > PIXELS - margin && '.PE'.includes(tile(col, row + 1)))) continue;
      }
      const grain = noise(x, y);
      const fleck = noise(x >> 1, y >> 1);
      const cloud = Math.sin(x / 32 + y / 21) + Math.sin(y / 45 - x / 19) + Math.cos(x / 68);
      let dist = 2000;
      for (const [px, py] of nearby) dist = Math.min(dist, (px - x) ** 2 + (py - y) ** 2);
      const footpath = Math.sqrt(dist) + 4 * fleck + 3 * Math.sin(y / 7) + 2 * Math.cos(x / 8);
      const paved = footpath < 26;
      let r = 0, g = 0, b = 0;
      const texture = (grain - 0.5) * 11 + (fleck - 0.5) * 13 + cloud * 4;
      if (cave) {
        const line = Math.floor(y / stride);
        const u = x + (line % 2 ? 14 : 0);
        const width = stride + 6;
        const variant = noise(Math.floor(u / width), line);
        const dx = u % width, dy = y % stride;
        const edge = Math.min(dx, width - 1 - dx) + Math.min(dy, stride - 1 - dy);
        const joint = !dx || !dy || edge <= 2;
        const light = joint ? -27 : (dx === 1 || dy === 1) ? 15 : dy === stride - 1 || dx === width - 1 ? -12 : 0;
        const stone = light + (variant - .5) * 22 + texture * .65;
        r = (paved ? 98 : 75) + stone;
        g = (paved ? 115 : 88) + stone;
        b = (paved ? 135 : 109) + stone;
        if (variant > .86 && grain < .3 && edge < 8) g += 12;
      } else if (paved) {
        const dirt = texture * 1.1 + 4 * cloud + (fleck > .958 ? 16 : 0);
        r = 188 + dirt;
        g = 160 + dirt;
        b = 103 + dirt;
      } else if (footpath < 34 + 3 * grain || cloud > 2.68 + .31 * fleck) {
        r = 165 + texture;
        g = 150 + texture;
        b = 88 + texture;
      } else {
        r = 104 + texture * 1.25;
        g = 148 + texture;
        b = 74 + texture * .55;
        if (grain < .065) { r -= 20; g -= 20; b -= 6; }
        if (grain > .91) { r += 27; g += 17; b += 6; }
        if (fleck > .994 && grain > .35) { r = 244; g = 224; b = 127; }
      }
      let near = PIXELS ** 2;
      for (const [px, py] of ridges[row]![col]!) near = Math.min(near, (px - x) ** 2 + (py - y) ** 2);
      const ao = 1 - Math.min(1, (1 - Math.sqrt(near) / PIXELS) * 1.65) ** 2 * .61;
      pixels[i] = Math.max(0, r * ao);
      pixels[i + 1] = Math.max(0, g * ao);
      pixels[i + 2] = Math.max(0, b * ao);
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}
