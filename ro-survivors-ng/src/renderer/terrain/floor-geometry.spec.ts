import * as THREE from 'three';
import { expect, it } from 'vitest';
import { buildFloorChunks } from './floor-geometry';
import { applyThemeCellsToUvs } from './terrain';

it('跨區塊保留原始格號、地表高度和主題 UV，缺格與邊角不得重複', () => {
  const width = 65;
  const height = 33;
  const cells = Float32Array.from({ length: width * height * 8 }, (_, index) => index);
  const heights = Float32Array.from({ length: width * height * 4 }, (_, index) => index % 23);
  const omitted = [0, 31, 32, width + 5, width * height - 1];
  for (const cell of omitted) cells[cell * 8] = NaN;
  const chunks = buildFloorChunks({ width, height, cells, heights, cellSize: 64, offsetX: -15, offsetY: 7, heightScale: 2 });
  // 最右下角只剩一格且該格無效，不能配置空網格。
  expect(chunks).toHaveLength(5);
  const valid = Array.from({ length: width * height }, (_, i) => i).filter(i => !omitted.includes(i));
  expect(chunks.flatMap(c => c.cellIndices).sort((a, b) => a - b)).toEqual(valid);
  const theme = cells.map(value => value + 1);
  for (const { geometry, cellIndices } of chunks) {
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv').array as Float32Array;
    expect(geometry.getIndex()?.count).toBe(cellIndices.length * 6);
    expect(geometry.getIndex()?.array).toBeInstanceOf(Uint16Array);
    expect(position.count).toBe(cellIndices.length * 4);
    expect(Array.from(uv)).toEqual(cellIndices.flatMap(i => Array.from(cells.slice(i * 8, i * 8 + 8))));
    expect(applyThemeCellsToUvs(uv, cellIndices, theme)).toBe(true);
    expect(Array.from(uv)).toEqual(cellIndices.flatMap(i => Array.from(theme.slice(i * 8, i * 8 + 8))));
    for (const index of [0, cellIndices.length - 1]) {
      const cell = cellIndices[index]!;
      for (let corner = 0; corner < 4; corner++) {
        const point = new THREE.Vector3().fromBufferAttribute(position, index * 4 + corner);
        expect(point.toArray()).toEqual([
          (cell % width + corner % 2) * 64 - 15,
          -heights[cell * 4 + corner]! * 2,
          (Math.floor(cell / width) + Math.floor(corner / 2)) * 64 + 7,
        ]);
        expect(geometry.boundingSphere!.distanceToPoint(point)).toBeLessThanOrEqual(1e-6);
      }
    }
    geometry.dispose();
  }
});

it('固定視野只提交相交區塊，移至地圖另一側後可重新顯示', () => {
  const chunks = buildFloorChunks({
    width: 128, height: 32, cells: new Float32Array(128 * 32 * 8), heights: new Float32Array(128 * 32 * 4),
    cellSize: 1, offsetX: 0, offsetY: 0, heightScale: 1,
  });
  const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 1, 100);
  camera.up.set(0, 0, -1);
  for (const [x, index] of [[16, 0], [112, 3]] as const) {
    camera.position.set(x, 10, 16);
    camera.lookAt(x, 0, 16);
    camera.updateMatrixWorld();
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    expect(chunks.flatMap((chunk, i) => frustum.intersectsSphere(chunk.geometry.boundingSphere!) ? [i] : []))
      .toEqual([index]);
  }
  for (const chunk of chunks) chunk.geometry.dispose();
});
