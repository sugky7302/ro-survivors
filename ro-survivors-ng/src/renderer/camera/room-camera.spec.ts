import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';

import { BattleCamera } from './battle-camera';

const center = 2048;
const tileSize = 64;
const sizes = [[15, 19], [17, 21], [21, 25], [15, 33]] as const;
const devices = [[820, 1180], [1180, 820], [390, 844], [844, 390]] as const;

/** 用不同長寬的完整外牆測試取景，避免只驗證可行走的內側。 */
function roomWithSize(width: number, height: number, exits = [-6, -2, 2, 6]) {
  const rows = Array.from({ length: height }, (_, i) =>
    i === 0 || i === height - 1 ? '#'.repeat(width) : '#' + '.'.repeat(width - 2) + '#');
  const north = [...rows[0]!];
  for (const column of exits) north[(width - 1) / 2 + column] = 'D';
  rows[0] = north.join('');
  return {
    kind: 'fight', index: 0, centerX: center, centerY: center, cleared: false,
    layout: { theme: 'field', rows, tileSize },
  } as const;
}

it('雙指縮回全寬後，移動、旋轉、震動與切換裝置方向仍看見左右外牆', () => {
  const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
  for (const [cols, rows] of sizes) {
    const room = roomWithSize(cols, rows);
    camera.applyBattleCamera(center, center, 0, 0, 0, 0, room);
    camera.zoomBy(-1);
    camera.applyBattleCamera(center, center, 0, 0, 0, 3, room);
    const halfX = cols * tileSize / 2;
    const halfZ = rows * tileSize / 2;
    for (const [width, height] of devices) {
      camera.resize(width, height);
      for (const yaw of [0, Math.PI / 2, -0.9, Math.PI]) {
        camera.rotateBy(yaw);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const x = center + sx * (halfX - tileSize);
          const z = center + sz * (halfZ - tileSize);
          camera.applyBattleCamera(x, z, 0, 7, -7, 1, { ...room });
          for (const wallX of [center - halfX, center + halfX]) {
            for (const wallZ of [center - halfZ, center + halfZ]) {
              const corner = camera.projectHudAnchor(wallX, 144, wallZ)!;
              expect(corner.x).toBeGreaterThan(width * 0.02);
              expect(corner.x).toBeLessThan(width * 0.98);
            }
          }
          const feet = camera.projectHudAnchor(x, 0, z)!;
          expect(feet.y).toBeGreaterThan(height * 0.14);
          expect(feet.y).toBeLessThan(height * 0.86);
          const picked = camera.pickGround(feet.x, feet.y)!;
          expect(picked.x).toBeCloseTo(x);
          expect(picked.y).toBeCloseTo(z);
        }
      }
    }
  }
});

it('預設比全寬近兩成至兩成半，往兩側移動都有跟隨，角色腳下仍能正確回投', () => {
  for (const [cols, rows] of sizes) {
    const room = roomWithSize(cols, rows);
    for (const [width, height] of devices) {
      const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
      camera.resize(width, height);
      camera.applyBattleCamera(center, center, 0, 0, 0, 0, room);
      const initial = camera.projectHudAnchor(center, 0, center)!;
      for (const side of [-1, 1]) {
        const x = center + side * (cols / 2 - 1) * tileSize;
        camera.applyBattleCamera(x, center, 0, 0, 0, 1, room);
        const mid = camera.projectHudAnchor(center, 0, center)!;
        expect((mid.x - initial.x) * side).toBeLessThan(-width * .1);
        const foot = camera.projectHudAnchor(x, 0, center)!;
        expect(foot.x).toBeGreaterThan(width * .1);
        expect(foot.x).toBeLessThan(width * .9);
        expect(camera.pickGround(foot.x, foot.y)!.x).toBeCloseTo(x);
      }
      camera.zoomBy(-1);
      camera.applyBattleCamera(center, center, 0, 0, 0, 3, room);
      const full = camera.projectHudAnchor(center, 0, center)!;
      expect(initial.scale / full.scale).toBeGreaterThan(1.2);
      expect(initial.scale / full.scale).toBeLessThan(1.25);
    }
  }
});

it('長房保留上下追蹤，雙指放大後能縮回，換房首幀恢復預設倍率', () => {
  const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
  const room = roomWithSize(15, 33);
  camera.resize(1180, 820);
  const x = center + 5 * tileSize;
  const z = center + 9 * tileSize;
  camera.applyBattleCamera(x, center, 0, 0, 0, 0, room);
  const initial = camera.projectHudAnchor(center, 0, center)!;
  const footX = camera.projectHudAnchor(x, 0, center)!.x;
  camera.applyBattleCamera(x, z, 0, 0, 0, 1, room);
  const scrolled = camera.projectHudAnchor(center, 0, center)!;
  expect(camera.projectHudAnchor(x, 0, z)!.x).toBeCloseTo(footX);
  expect(scrolled.y).toBeLessThan(initial.y);
  camera.zoomBy(Math.log(2));
  camera.applyBattleCamera(x, z, 0, 0, 0, 2, { ...room });
  expect(camera.projectHudAnchor(x, 0, z)!.x).toBeCloseTo(590);
  camera.zoomBy(-Math.log(2));
  camera.applyBattleCamera(x, z, 0, 0, 0, 3, room);
  expect(camera.projectHudAnchor(center, 0, center)!.x).toBeCloseTo(scrolled.x);
  camera.wheelZoom(-800);
  camera.applyBattleCamera(x, z, 0, 0, 0, 2, room);
  expect(camera.projectHudAnchor(x, 0, z)!.x).toBeCloseTo(590);
  camera.applyBattleCamera(x, z, 0, 0, 0, 0, { ...room, kind: 'boss', index: 7 });
  expect(camera.projectHudAnchor(center, 0, center)!.x).toBeCloseTo(scrolled.x);
});

it.each(['fight', 'pursuit'] as const)('%s 清房後從南端走到北牆時持續看見角色，接近寶箱時看清獎勵', kind => {
  const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
  for (const [cols, rows] of sizes) {
    const room = { ...roomWithSize(cols, rows), kind };
    const north = center - (rows - 1) * tileSize / 2;
    const chest = north + tileSize;
    const south = center + (rows - 3) * tileSize / 2;
    for (const [width, height] of devices) {
      camera.resize(width, height);
      camera.applyBattleCamera(center, south, 0, 0, 0, 0, room);
      const original = camera.projectHudAnchor(center, 0, south)!;
      const cleared = { ...room, cleared: true };
      camera.applyBattleCamera(center, south, 0, 8, 8, 0, cleared);
      expect(camera.projectHudAnchor(center, 0, south)).toEqual(original);
      for (let playerZ = south; playerZ >= chest; playerZ -= tileSize / 2) {
        camera.applyBattleCamera(center, playerZ, 0, 0, 0, 1 / 60, cleared);
        const player = camera.projectHudAnchor(center, 0, playerZ)!;
        expect(player.y).toBeGreaterThan(height * 0.14);
        expect(player.y).toBeLessThan(height * 0.87);
      }
      for (const column of [-6, 0, 6]) {
        const x = center + tileSize * column;
        camera.applyBattleCamera(x, chest, 0, 0, 0, 1 / 60, cleared);
        for (const exit of [-6, -2, 2, 6]) {
          const doorX = center + tileSize * exit;
          const top = camera.projectHudAnchor(doorX, 138, north)!;
          const reward = camera.projectHudAnchor(doorX, 100, chest)!;
          expect(top.y).toBeGreaterThan(96);
          expect(reward.y).toBeGreaterThan(96);
          expect(reward.x).toBeGreaterThan(40);
          expect(reward.x).toBeLessThan(width - 40);
        }
        expect(camera.projectHudAnchor(x, 0, chest)!.y).toBeLessThan(height * 0.7);
      }
    }
  }
});

it('清房時面向北牆，倍率容得下整排寶箱就維持，拉近過多只在接近出口時調整', () => {
  const room = roomWithSize(17, 21, [-3, 3]);
  const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
  camera.resize(820, 1180);
  camera.applyBattleCamera(center, center, 0, 0, 0, 0, room);
  camera.zoomBy(.08);
  camera.applyBattleCamera(center, center, 0, 0, 0, 3, room);
  const initial = camera.projectHudAnchor(center, 0, center)!.scale;
  camera.rotateBy(.9);
  camera.applyBattleCamera(center, center, 0, 0, 0, 3, room);
  const cleared = { ...room, cleared: true };
  camera.applyBattleCamera(center, center, 0, 0, 0, 0, cleared);
  expect(camera.yaw).toBe(0);
  expect(camera.projectHudAnchor(center, 0, center)!.scale).toBeCloseTo(initial);
  camera.zoomBy(1);
  camera.applyBattleCamera(center, center, 0, 0, 0, 3, cleared);
  expect(camera.projectHudAnchor(center, 0, center)!.scale).toBeGreaterThan(initial * 1.7);
  const z = center - 9 * tileSize;
  camera.applyBattleCamera(center + 3 * tileSize, z, 0, 0, 0, 1, cleared);
  expect(camera.projectHudAnchor(center - 3 * tileSize, 0, z)!.x).toBeGreaterThan(40);
  expect(camera.projectHudAnchor(center + 3 * tileSize, 0, z)!.x).toBeLessThan(780);
});

it('放大並旋轉後，落地警示圈的邊緣仍對應地面判定半徑', () => {
  const room = roomWithSize(17, 15);
  const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
  camera.resize(820, 1180);
  camera.applyBattleCamera(center, center, 0, 0, 0, 0, room);
  camera.zoomBy(0.85);
  camera.rotateBy(Math.PI / 2);
  camera.applyBattleCamera(center, center, 0, 0, 0, 3, room);
  const radius = 64;
  const marker = camera.projectGroundCircle(center, center, radius)!;
  const far = camera.pickGround(marker.x, marker.y - marker.height / 2)!;
  const near = camera.pickGround(marker.x, marker.y + marker.height / 2)!;
  expect(far.x).toBeCloseTo(center - radius);
  expect(near.x).toBeCloseTo(center + radius);
  const foot = camera.projectHudAnchor(center, 0, center)!;
  const right = camera.pickGround(marker.x + marker.width / 2, foot.y)!;
  expect(right.y).toBeCloseTo(center - radius);
});

it('商店不隨角色移動或手勢漂移，南側樓梯和北側門楣都避開操作區', () => {
  const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
  for (const [width, height] of devices) {
    camera.resize(width, height);
    const shop = {
      merchant: { x: center - 243.2, y: center },
      smith: { x: center + 243.2, y: center + 96 },
      dummy: { x: center + 256, y: center - 112 },
      radius: 80, active: false, damage: 0, elapsedMs: 0, dps: 0,
    };
    const room = { ...roomWithSize(13, 11, [-4, 0, 4]), shop, cleared: true };
    camera.applyBattleCamera(center, center + 166.4, 0, 0, 0, 0, room);
    const points = [shop.merchant, shop.smith, shop.dummy];
    const anchors = points.map(p => camera.projectHudAnchor(p.x, 0, p.y)!);
    camera.rotateBy(1.7);
    camera.zoomBy(1);
    camera.applyBattleCamera(shop.dummy.x, shop.dummy.y, 0, 8, 8, 3, { ...room, shop: { ...shop, active: true } });
    expect(camera.yaw).toBe(0);
    expect(points.map(p => camera.projectHudAnchor(p.x, 0, p.y)!)).toEqual(anchors);
    for (const [index, anchor] of anchors.entries()) {
      const projected = camera.pickGround(anchor.x, anchor.y)!;
      expect(projected.x).toBeCloseTo(points[index]!.x);
      expect(projected.y).toBeCloseTo(points[index]!.y);
    }
    for (const x of [center - 416, center + 416]) {
      for (const z of [center - 352, center + 352]) {
        expect(camera.projectHudAnchor(x, 144, z)!.x).toBeGreaterThan(10);
        expect(camera.projectHudAnchor(x, 144, z)!.x).toBeLessThan(width - 10);
      }
    }
    // 橫向手機的兩側是狀態欄，中間的南北通道可使用整段可見高度。
    const short = height === 390;
    expect(camera.projectHudAnchor(center, 144, center - 352)!.y).toBeGreaterThan(short ? 16 : 96);
    expect(camera.projectHudAnchor(center, -24, center + 352)!.y).toBeLessThan(height - (short ? 16 : 96));
    if (short) {
      expect(camera.projectHudAnchor(center - 320, 138, center - 320)!.x).toBeGreaterThan(275);
      expect(camera.projectHudAnchor(center + 320, 138, center - 320)!.x).toBeLessThan(width - 116);
      expect(camera.projectHudAnchor(center - 64, 0, center + 352)!.x).toBeGreaterThan(280);
      expect(camera.projectHudAnchor(center + 64, 0, center + 352)!.x).toBeLessThan(width - 160);
    }
    camera.applyBattleCamera(center, center, 0, 0, 0, 0, roomWithSize(17, 19));
    const fresh = new BattleCamera(new PerspectiveCamera(), () => 0);
    fresh.resize(width, height);
    fresh.applyBattleCamera(center, center, 0, 0, 0, 0, roomWithSize(17, 19));
    expect(camera.projectHudAnchor(center, 0, center)).toEqual(fresh.projectHudAnchor(center, 0, center));
  }
});

it('不同房型的預設鏡頭跟隨側室，玩家身旁一格的落點可正確拾取，縮回全寬可見外牆', () => {
  for (const [cols, rows] of [[29, 24], [27, 22], [31, 22], [29, 26], [27, 26], [31, 26], [35, 35], [43, 39], [35, 49], [39, 39]] as const) {
    const room = roomWithSize(cols, rows);
    for (const [width, height] of devices) {
      const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
      camera.resize(width, height);
      for (const side of [-1, 1]) {
        const x = center + side * (cols / 2 - 3.5) * tileSize;
        const z = center - side * 10 * tileSize;
        camera.applyBattleCamera(x, z, 0, 0, 0, 1, room);
        for (const offset of [-tileSize, tileSize]) {
          const point = camera.projectHudAnchor(x + offset, 0, z + offset)!;
          expect(Math.abs(point.x / width - .5)).toBeLessThan(.38);
          expect(Math.abs(point.y / height - .5)).toBeLessThan(.38);
          const picked = camera.pickGround(point.x, point.y)!;
          expect(picked.x).toBeCloseTo(x + offset);
          expect(picked.y).toBeCloseTo(z + offset);
        }
      }
      camera.zoomBy(-1);
      camera.applyBattleCamera(center, center, 0, 0, 0, 3, room);
      for (const side of [-1, 1]) {
        const edge = camera.projectHudAnchor(center + side * cols * tileSize / 2, 144, center + rows * tileSize / 2)!;
        expect(Math.abs(edge.x / width - .5)).toBeLessThan(.49);
      }
    }
  }
});
