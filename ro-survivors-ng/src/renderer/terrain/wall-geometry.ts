/** 牆面二進位資料解碼。來源：assets/maps/<id>/walls.bin（每面牆 20 個 float）。 */

export interface DecodedWallGeometry {
  positions: number[];
  uvs: number[];
  indices: number[];
  rejectedOffsets: number[];
}

/**
 * 把 walls.bin 的 Float32Array 解成牆面幾何。
 * 每面牆 20 個 float：4 個頂點（x, y, z 各 3）＋ 8 個 UV。
 * 座標轉換：x × cellSize + offsetX、z × cellSize + offsetY、y 取負並乘 heightScale。
 */
export function decodeWallGeometry(
  walls: Float32Array,
  cellSize: number,
  heightScale: number,
  offsetX: number,
  offsetY: number,
): DecodedWallGeometry {
  if (walls.length % 20 !== 0) throw new Error('牆面資料長度不是 20 的倍數。');
  if (![cellSize, heightScale, offsetX, offsetY].every(Number.isFinite)) throw new Error('牆面比例或位移不是有限數值。');

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rejectedOffsets: number[] = [];

  for (let offset = 0; offset < walls.length; offset += 20) {
    let valid = true;
    for (let index = 0; index < 20; index += 1) {
      if (!Number.isFinite(walls[offset + index])) {
        valid = false;
        break;
      }
    }
    if (valid) {
      valid =
        walls[offset] === walls[offset + 6] &&
        walls[offset + 1] === walls[offset + 7] &&
        walls[offset + 3] === walls[offset + 9] &&
        walls[offset + 4] === walls[offset + 10] &&
        Math.hypot(walls[offset] - walls[offset + 3], walls[offset + 1] - walls[offset + 4]) > 1e-6;
      for (let index = 12; index < 20; index += 1) {
        if (walls[offset + index] < 0 || walls[offset + index] > 1) valid = false;
      }
    }
    if (!valid) {
      rejectedOffsets.push(offset);
      continue;
    }
    const vertex = positions.length / 3;
    for (let index = 0; index < 4; index += 1) {
      positions.push(
        walls[offset + index * 3] * cellSize + offsetX,
        -walls[offset + index * 3 + 2] * heightScale,
        walls[offset + index * 3 + 1] * cellSize + offsetY,
      );
    }
    for (let index = 0; index < 8; index += 1) uvs.push(walls[offset + 12 + index]);
    indices.push(vertex, vertex + 1, vertex + 2, vertex + 1, vertex + 3, vertex + 2);
  }
  return { positions, uvs, indices, rejectedOffsets };
}
