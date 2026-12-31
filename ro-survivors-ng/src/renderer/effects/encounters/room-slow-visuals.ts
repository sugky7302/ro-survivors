import * as THREE from 'three';
import type { BattlePlayerState } from '@game/presentation';

/** 讀取實際降低移速的效果。一般減速和詛咒各自計時，不因王房或召喚事件自行啟動。 */
export function roomSlowRemaining(player: Pick<BattlePlayerState, 'buffs' | 'statuses'>): number {
  const curse = player.statuses?.find(effect => effect.id === 'curse');
  const slow = player.buffs?.find(effect => effect.id === 'slow' && effect.value > 0);
  return Math.max(0, curse?.remainingMs ?? 0, slow?.remainingMs ?? 0);
}

/** 製作帶深紫描邊的冰藍雙箭頭。像素列由下向上交給貼圖，避免箭頭倒置。 */
function slowArrows(): THREE.DataTexture {
  const rows = [
    '...11111...', '...13231...', '...13231...', '11113231111', '12333233321',
    '.123333321.', '..1233321..', '...12321...', '....121....', '.....1.....',
    '.11.....11.', '.121...121.', '..1211121..', '...12221...', '....121....', '.....1.....',
  ];
  const colors = [[0, 0, 0, 0], [53, 27, 105, 255], [57, 186, 255, 255], [222, 253, 255, 255]];
  // 透明位置也必須寫滿四個色彩分量，才能完整上傳每列貼圖。
  const pixels = new Uint8Array(rows.reverse().flatMap(row =>
    [...row].flatMap(cell => colors[cell === '.' ? 0 : Number(cell)]!)));
  const texture = new THREE.DataTexture(pixels, rows[0].length, rows.length);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** 將減速提示固定在角色兩側，不在地板疊加色塊。場景結束時由持有者釋放。 */
export class RoomSlowVisuals {
  private readonly texture = slowArrows();
  private readonly material = new THREE.SpriteMaterial({
    map: this.texture, transparent: true, depthWrite: false, depthTest: false, toneMapped: false,
  });
  private readonly arrows = [new THREE.Sprite(this.material), new THREE.Sprite(this.material)];

  /** 共用同一張像素貼圖，使用面向鏡頭的中心偏移，旋轉視角時仍位在角色左右。 */
  constructor(parent: THREE.Group) {
    this.arrows.forEach((arrow, index) => {
      arrow.name = 'room-slow';
      arrow.visible = false;
      arrow.renderOrder = 16;
      arrow.scale.set(19, 28, 1);
      arrow.center.set(index ? -0.65 : 1.65, 0);
      parent.add(arrow);
    });
  }

  /** 以戰鬥剩餘時間驅動下落。暫停時位置不變，減少動態時只保留靜止箭頭。 */
  update(x: number, y: number, ground: number, remainingMs: number, reducedMotion: boolean, opacity: number): void {
    const phase = reducedMotion ? .5 : remainingMs % 800 / 800;
    this.material.opacity = opacity * (.72 + .28 * Math.sin(phase * Math.PI));
    for (const arrow of this.arrows) {
      arrow.visible = remainingMs > 0 && opacity > 0;
      if (arrow.visible) arrow.position.set(x, ground + 7 + phase * 17, y);
    }
  }

  /** 歸還自有材質和貼圖，保留 Three.js 在精靈間共用的幾何。 */
  dispose(): void {
    for (const arrow of this.arrows) arrow.removeFromParent();
    this.material.dispose();
    this.texture.dispose();
  }
}
