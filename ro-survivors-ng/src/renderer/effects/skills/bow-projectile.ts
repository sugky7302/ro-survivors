import * as THREE from 'three';

// 紋理以右方為箭頭，第一列是下緣。外框讓銀色箭頭、金色箭桿和紅白尾羽在明暗地面都可見。
const arrow = [
  '..........................##........',
  '#######...................#B##......',
  '.#RRRWW##..................#BB##....',
  '..#RRRRWW###################BBBB##..',
  '...#RRRRWWGGGGGGGGGGGGGGGGG#SSSSSS#.',
  '..#YWWYYYYYYYYYYYYYYYYYYYYY#WWWWWWW#',
  '...#RRRRWWYYYYYYYYYYYYYYYYY#SSSSSS#.',
  '..#RRRRWW###################WWWW##..',
  '.#RRRWW##..................#WW##....',
  '#######...................#W##......',
  '..........................##........',
] as const;
const colors: Readonly<Record<string, number>> = {
  '#': 0x241826, B: 0x5585b8, S: 0xbceaff, W: 0xffffff, R: 0xff4835, Y: 0xffeb96, G: 0xc27828,
};

/** 建立供整個場景共用的弓箭紋理。場景銷毀時須釋放。 */
export function createBowProjectileTexture(): THREE.DataTexture {
  const pixels = new Uint8Array(arrow.length * arrow[0].length * 4);
  for (const [index, key] of [...arrow.join('')].entries()) {
    const color = colors[key];
    if (color === undefined) continue;
    pixels.set([color >> 16, (color >> 8) & 255, color & 255, 255], index * 4);
  }
  const texture = new THREE.DataTexture(pixels, arrow[0].length, arrow.length);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
