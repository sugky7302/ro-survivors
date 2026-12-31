import * as THREE from 'three';
import type { BattleState } from '@game/presentation';
import { Masonry } from './room-gates';

/** 補給石板由戰鬥狀態決定使用次數和站定進度。 */
type Plate = NonNullable<NonNullable<BattleState['roomCombat']>['plate']>;

/** 建立灰石鑲金底座與生命符號。各網格直接交由房間管理，離場一起釋放。 */
export function healingPlate(x: number, z: number) {
  const stone = new Masonry();
  stone.lathe(0, 0, [
    [0, 38, 0x393948], [3, 38, 0x96999c], [6, 34, 0xf2c370],
    [7, 30, 0x534631], [7, 27, 0x304346],
  ]);
  for (const side of [-1, 1]) {
    stone.block(side * 30, 7, 0, 7, 3, 9, 0xffdc8b);
    stone.block(0, 7, side * 30, 9, 3, 7, 0xffdc8b);
  }
  stone.block(0, 8, 43, 68, 2, 11, 0x252731);
  const base = stone.finish('room-healing-plate');
  base.position.set(x, 0, z);
  const mark = new Masonry();
  mark.block(0, 7, 0, 13, 3, 42, 0xffffff);
  for (const side of [-1, 1]) mark.block(side * 13, 7, 0, 14, 3, 13, 0xffffff);
  const cross = mark.finish('room-healing-cross');
  cross.position.set(x, 0, z);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(64, 2, 7), new THREE.MeshBasicMaterial({ color: 0xa3ffb5 }));
  bar.name = 'room-healing-progress';
  return {
    meshes: [base, cross, bar],
    /** 只調整色彩與讀條長度，進度以遊戲時間為準。 */
    update(plate: Plate): void {
      const ratio = plate.holdMs / plate.requiredMs;
      (cross.material as THREE.MeshBasicMaterial).color.setHex(
        plate.used ? 0x465357 : plate.available ? 0x9effb1 : 0x78aa92,
      );
      bar.visible = !plate.used && ratio > 0;
      bar.scale.x = ratio;
      bar.position.set(x - 32 * (1 - ratio), 11, z + 43);
    },
  };
}
