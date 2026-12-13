import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '../random/deterministic-rng';
import { separateDiscs, type Disc } from './separate-discs';

/** 用搬移前的逐對運算作為比較基準，保留每次推擠的寫入順序。 */
function reference(discs: Disc[], dt: number): void {
  for (let i = 0; i < discs.length; i++) {
    const a = discs[i]!;
    for (let j = i + 1; j < discs.length; j++) {
      const b = discs[j]!;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const minSep = (a.radius + b.radius) * 0.72;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0 && dSq < minSep * minSep) {
        const d = Math.sqrt(dSq);
        const push = ((minSep - d) / minSep) * 40 * dt;
        a.x += dx / d * push;
        a.y += dy / d * push;
        b.x -= dx / d * push;
        b.y -= dy / d * push;
      }
    }
  }
}

describe('空間分區推擠', () => {
  it('空陣列、單體、圓心重合與剛好相切時維持位置', () => {
    const discs = [0, 0, 36].map(x => ({ x, y: 0, radius: 25 }));
    for (const count of [0, 1, 2, 3]) {
      const sample = discs.slice(0, count).map(d => ({ ...d }));
      separateDiscs(sample, 0.72, 40, 1 / 60);
      expect(sample).toEqual(discs.slice(0, count));
    }
  });

  it('中心跨格後仍能找到原鄰域之外的下一對', () => {
    const discs = [35.99, 35, 72.01].map(x => ({ x, y: 0, radius: 25 }));
    const expected = discs.map(d => ({ ...d }));
    reference(expected, 1 / 60);
    separateDiscs(discs, 0.72, 40, 1 / 60);
    expect(discs[2]!.x).toBeGreaterThan(72.01);
    expect(discs).toEqual(expected);
  });

  it('負座標、異半徑及跨位元組的密集連鎖推擠逐步符合原結果', () => {
    const rng = createMulberry32(40702);
    for (const count of [31, 32, 33, 64, 129, 512]) {
      const discs = Array.from({ length: count }, () => ({
        x: rng() * 100 - 50, y: rng() * 100 - 50, radius: 2 + rng() * 12,
      }));
      const expected = discs.map(d => ({ ...d }));
      for (const dt of [1 / 60, 1 / 30, 0.5, 1 / 60]) {
        reference(expected, dt);
        separateDiscs(discs, 0.72, 40, dt);
        expect(discs).toEqual(expected);
      }
    }
  });
});
