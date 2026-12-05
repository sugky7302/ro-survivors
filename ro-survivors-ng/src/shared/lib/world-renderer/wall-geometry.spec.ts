import { describe, expect, it } from 'vitest';
import { decodeWallGeometry } from './wall-geometry';

describe('decodeWallGeometry', () => {
  it('解碼一面牆（4 頂點 + 8 UV）', () => {
    const walls = new Float32Array(20);
    // 頂點 A(0,0,0) B(1,0,0) C(0,1,0) D(1,1,0)，y=z=0
    walls[0] = 0; walls[1] = 0; walls[2] = 0;
    walls[3] = 1; walls[4] = 0; walls[5] = 0;
    walls[6] = 0; walls[7] = 0; walls[8] = 1;
    walls[9] = 1; walls[10] = 0; walls[11] = 1;
    for (let i = 0; i < 8; i += 1) walls[12 + i] = i / 7;

    const result = decodeWallGeometry(walls, 64, 6.4, 100, 200);
    expect(result.positions).toHaveLength(12);
    expect(result.uvs).toHaveLength(8);
    expect(result.indices).toHaveLength(6);
    expect(result.rejectedOffsets).toHaveLength(0);
    // 頂點 A 座標：x=0*64+100=100, y=-0*6.4=0, z=0*64+200=200
    expect(result.positions[0]).toBeCloseTo(100);
    expect(result.positions[1]).toBeCloseTo(0);
    expect(result.positions[2]).toBeCloseTo(200);
  });

  it('拒絕非有限數值的牆面', () => {
    const walls = new Float32Array(20).fill(Number.NaN);
    const result = decodeWallGeometry(walls, 64, 6.4, 0, 0);
    expect(result.positions).toHaveLength(0);
    expect(result.rejectedOffsets).toEqual([0]);
  });

  it('長度不是 20 的倍數時拋錯', () => {
    expect(() => decodeWallGeometry(new Float32Array(10), 64, 6.4, 0, 0)).toThrow();
  });
});
