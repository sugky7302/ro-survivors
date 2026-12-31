import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';

import { BattleCamera } from './battle-camera';

const center = 2048;
const tileSize = 64;
const devices = [[820, 1180], [1180, 820], [390, 844], [844, 390]] as const;

/** 用不同長寬的完整外牆測試取景，避免只驗證可行走的內側。 */
function roomWithSize(width: number, height: number) {
  const rows = Array.from({ length: height }, (_, i) =>
    i === 0 || i === height - 1 ? '#'.repeat(width) : '#' + '.'.repeat(width - 2) + '#');
  return {
    kind: 'fight', index: 0, centerX: center, centerY: center, cleared: false,
    layout: { theme: 'field', rows, tileSize },
  } as const;
}

it('在房間邊緣移動、旋轉、震動與切換裝置方向後，外牆四角及門頂仍位於畫面左右界內', () => {
  const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
  for (const [cols, rows] of [[13, 21], [17, 13], [17, 21]] as const) {
    const room = roomWithSize(cols, rows);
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

it('長房只隨玩家上下捲動，雙指放大後左右跟隨，縮回與換房首幀立即恢復全景', () => {
  const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
  const room = roomWithSize(13, 21);
  camera.resize(1180, 820);
  const x = center + 5 * tileSize;
  const z = center + 9 * tileSize;
  camera.applyBattleCamera(x, center, 0, 0, 0, 0, room);
  const initial = camera.projectHudAnchor(center, 0, center)!;
  camera.applyBattleCamera(x, z, 0, 0, 0, 1, room);
  const scrolled = camera.projectHudAnchor(center, 0, center)!;
  expect(scrolled.x).toBeCloseTo(initial.x);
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

it.each(['fight', 'pursuit'] as const)('%s 清房首幀能回正，四扇門的頂部避開狀態列', kind => {
  const room = { ...roomWithSize(15, 21), kind };
  const camera = new BattleCamera(new PerspectiveCamera(), () => 0);
  for (const [width, height] of devices) {
    camera.resize(width, height);
    camera.applyBattleCamera(center, center, 0, 0, 0, 0, room);
    camera.rotateBy(Math.PI / 2);
    camera.zoomBy(1);
    camera.applyBattleCamera(center, center, 0, 0, 0, 1, room);
    camera.applyBattleCamera(center, center + 500, 0, 8, 8, 0, { ...room, cleared: true });
    expect(camera.yaw).toBe(0);
    for (const column of [-6, -2, 2, 6]) {
      const x = center + tileSize * column;
      const y = center - tileSize * 10;
      const top = camera.projectHudAnchor(x, 138, y)!;
      expect(top.y).toBeGreaterThan(96);
      expect(top.x).toBeGreaterThan(24);
      expect(top.x).toBeLessThan(width - 24);
      expect(camera.projectHudAnchor(x, 0, y)!.y).toBeLessThan(height * 0.51);
    }
  }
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
