import * as THREE from 'three';

// 每塊最多 4,096 個頂點。相機外的區塊可由 Three.js 直接剔除。
const CHUNK_SIZE = 32;

/** 區塊保留全圖格號，讓換膚及水面裁切使用同一批有效地格。 */
export interface FloorChunk {
  readonly geometry: THREE.BufferGeometry;
  readonly cellIndices: readonly number[];
}

/** 地圖高度及 UV 皆以全圖列優先排列，位置偏移與牆面使用同一座標系。 */
interface FloorSource {
  readonly width: number;
  readonly height: number;
  readonly cells: Float32Array;
  readonly heights: Float32Array;
  readonly cellSize: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly heightScale: number;
}

/** 將有效地格分區。每個網格由地圖資源管理器接管，所有區塊共用原地面材質。 */
export function buildFloorChunks(source: FloorSource): FloorChunk[] {
  const chunks: FloorChunk[] = [];
  for (let top = 0; top < source.height; top += CHUNK_SIZE) {
    for (let left = 0; left < source.width; left += CHUNK_SIZE) {
      const chunk = buildChunk(source, left, top);
      if (chunk) chunks.push(chunk);
    }
  }
  return chunks;
}

/** 使用原格角高度與三角形順序建立區塊，邊緣不足整塊時截斷，空區塊不建立網格。 */
function buildChunk(source: FloorSource, left: number, top: number): FloorChunk | undefined {
  const { width, height, cells, heights, heightScale, cellSize, offsetX, offsetY } = source;
  const right = Math.min(left + CHUNK_SIZE, width);
  const bottom = Math.min(top + CHUNK_SIZE, height);
  const cellIndices: number[] = [];
  for (let row = top; row < bottom; row++) {
    for (let col = left; col < right; col++) {
      const cell = row * width + col;
      if (Number.isFinite(cells[cell * 8])) cellIndices.push(cell);
    }
  }
  if (!cellIndices.length) return;
  const positions = new Float32Array(cellIndices.length * 12);
  const uvs = new Float32Array(cellIndices.length * 8);
  const indices = new Uint16Array(cellIndices.length * 6);
  for (let i = 0; i < cellIndices.length; i++) {
    const cell = cellIndices[i]!;
    const x = (cell % width) * cellSize + offsetX;
    const z = Math.floor(cell / width) * cellSize + offsetY;
    const start = cell * 4;
    const vertex = i * 4;
    for (let corner = 0; corner < 4; corner++) {
      const target = (vertex + corner) * 3;
      positions[target] = x + (corner % 2) * cellSize;
      positions[target + 1] = -heights[start + corner]! * heightScale;
      positions[target + 2] = z + (corner >= 2 ? cellSize : 0);
    }
    for (let k = 0; k < 8; k++) uvs[i * 8 + k] = cells[cell * 8 + k]!;
    indices.set([vertex, vertex + 2, vertex + 1, vertex + 1, vertex + 2, vertex + 3], i * 6);
  }
  // 地表著色器只取位置、UV 及光影圖集，不需生成頂點法線。
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  return { geometry, cellIndices };
}
