import { expect, it } from 'vitest';
import type { WalkGrid } from '@engine';
import { buildRoomLayout, roomBounds } from './room-layout';
import { roomPlate } from './room-plate';

/** 由出生點以四向步行檢查碰撞收邊後的所有開放格，不允許對角線穿牆。 */
function connected({ mask, width, height }: WalkGrid): boolean {
  const open = mask.slice();
  const start = width * height / 2 + width / 2;
  if (!open[start]) return false;
  const stack = [start];
  open[start] = 0;
  while (stack.length) {
    const i = stack.pop()!;
    for (const next of [i - 1, i + 1, i - width, i + width]) {
      if (!open[next]) continue;
      open[next] = 0;
      stack.push(next);
    }
  }
  return !open.includes(1);
}

it('兩區各層短路線都能抽到寬房和長橋，岔路、石板與各出口前皆可步行抵達', () => {
  for (const theme of ['field', 'cave'] as const) {
    for (let floor = 1; floor <= 5; floor++) {
      const sizes = new Set<string>();
      for (let seed = 0; seed < 32; seed++) {
        let plates = 0;
        for (const index of [0, 1, 2, 3]) {
          const doors = seed % 4 + 1;
          const layout = buildRoomLayout(theme, 'fight', index, doors, seed, floor);
          const { rows, tileSize } = layout;
          const width = rows[0]!.length;
          if (width < 35) {
            expect(width).toBeGreaterThan(rows.length);
            expect(rows.join('').match(/[.P]/g)!.length).toBeGreaterThan(400);
            if (index === 0 && floor === 1) expect(rows.join('').match(/[.P]/g)!.length).toBeGreaterThan(480);
          }
          expect(rows.every(row => row.length === width && !/[.PO]/.test(row[0]! + row.at(-1)!))).toBe(true);
          expect(rows[0]! + rows.at(-1)!).not.toMatch(/[.PO]/);
          sizes.add(`${width}x${rows.length}`);
          const { walkGrid, isWalkable } = roomBounds(layout);
          expect(connected(walkGrid!), [theme, floor, seed, index].join('/')).toBe(true);
          const exits = [...rows[0]!.matchAll(/D/g)];
          expect(exits).toHaveLength(doors);
          for (const exit of exits) {
            expect(isWalkable!(2048 + (exit.index! - (width - 1) / 2) * tileSize,
              2048 - (rows.length - 3) / 2 * tileSize)).toBe(true);
          }
          const plate = roomPlate({
            index, layout, centerX: 2048, centerY: 2048, radius: 1600, kind: 'fight', cleared: false, remaining: 1,
          }, seed, floor);
          if (plate) {
            plates++;
            expect(isWalkable!(plate.x, plate.y)).toBe(true);
          }
        }
        expect(plates).toBe(1);
      }
      expect([...sizes], theme + floor).toEqual(expect.arrayContaining(['31x22', '29x26', '27x26', '31x26', '43x39', '35x49']));
    }
  }
});
