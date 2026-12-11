import { resolveStageStory } from '@widgets/battle-arena';
import { describe, expect, it } from 'vitest';
import {
  minimapAreaCoord,
  minimapFindArea,
  minimapGridCoord,
} from './minimap.rules';

const areas = resolveStageStory('sunken_story')!.minimapAreas!;

describe('minimap 換算與區域', () => {
  it('世界座標換算成未取整數的格座標（中心與邊角）', () => {
    expect(minimapGridCoord(0, 0, 64)).toEqual({ l: 0, c: 0 });
    expect(minimapGridCoord(32, 32, 64)).toEqual({ l: 1, c: 1 });
    expect(minimapGridCoord(2400, 2400, 64)).toEqual({ l: 75, c: 75 });
  });

  it('區域相對座標：c 有小數時也正確（原作 floor(y1-c)）', () => {
    // l=10.5、c=5.5、區域 x0=0、y1=200 → x=floor(10.5)=10、y=floor(200-5.5)=194
    expect(minimapAreaCoord(10.5, 5.5, { x0: 0, y1: 200 })).toEqual({ x: 10, y: 194 });
    // c=199.9 → y=floor(0.1)=0
    expect(minimapAreaCoord(0, 199.9, { x0: 0, y1: 200 })).toEqual({ x: 0, y: 0 });
  });

  it('找出所在區域（區域內、區域邊界、區域外）', () => {
    expect(minimapFindArea(100, 100, areas)?.name).toBe('Barco hundido 1F');
    expect(minimapFindArea(300, 100, areas)?.name).toBe('Barco hundido 2F');
    // 邊界 x1 為開區間，l=200 屬於第二區
    expect(minimapFindArea(200, 100, areas)?.name).toBe('Barco hundido 2F');
    // 區域外（y1=140 以上）
    expect(minimapFindArea(450, 160, areas)).toBeUndefined();
  });
});
