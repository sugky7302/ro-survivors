import * as THREE from 'three';

// 紋理以右方為箭頭，第一列是下緣。外框讓銀色箭頭、金色箭桿和橙白尾羽在明暗地面都可見。
const arrow = [
  '..........................##........',
  '#######...................#B##......',
  '.#RRRWW##..................#BB##....',
  '..#RRRRWW###################BBBB##..',
  '...#RRRRWWGGGGGGGGGGGGGGGGG#SSSSSS#.',
  '..#YWWYYWWWWWWWWWWWWWWWWWWWYWWWWWWW#',
  '...#RRRRWWYYYYYYYYYYYYYYYYY#SSSSSS#.',
  '..#RRRRWW###################WWWW##..',
  '.#RRRWW##..................#WW##....',
  '#######...................#W##......',
  '..........................##........',
] as const;
const colors: Readonly<Record<string, number>> = {
  '#': 0x3b2633, B: 0xffd354, S: 0xe5faff, W: 0xfffce0, R: 0xff9a41, Y: 0xffec66, G: 0xffcb30,
};

const tail = 16;
const width = tail + arrow[0].length;
const pixelSize = 1.5;

/** 僅向箭尾延伸平面，讓原本的箭身中心仍對準投射物位置。 */
export function createBowProjectileGeometry(): THREE.PlaneGeometry {
  return new THREE.PlaneGeometry(width * pixelSize, arrow.length * pixelSize).translate(-tail * pixelSize / 2, 0, 0);
}

/** 建立共用的亮色弓箭紋理。光尾與箭身使用同一材質，跟隨特效透明度。場景銷毀時須釋放。 */
export function createBowProjectileTexture(): THREE.DataTexture {
  const pixels = new Uint8Array(arrow.length * width * 4);
  for (const [y, row] of arrow.entries()) {
    for (let x = 0; x < width; x++) {
      const color = colors[row[x - tail]];
      const offset = (y * width + x) * 4;
      if (color !== undefined) {
        pixels.set([color >> 16, (color >> 8) & 255, color & 255, 255], offset);
      } else if (x < tail + 4) {
        // 光尾沿飛行軸漸窄、漸淡，邊緣保留透明像素，避免線性取樣拉出方形邊框。
        const t = Math.min(1, x / (tail + 2));
        const distance = (y - (arrow.length - 1) / 2) / (0.6 + 1.7 * t);
        pixels.set([255, 222, 103, Math.round(178 * t ** 1.5 * Math.exp(-(distance ** 2)))], offset);
      }
    }
  }
  const texture = new THREE.DataTexture(pixels, width, arrow.length);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
