import { describe, expect, it } from 'vitest';
import { bossTreeDefinition } from '../../monsters/boss-trees.catalog';
import { deepTideAttackData, offsetTidePoint } from './index';

describe('深潮裂口', () => {
  it('七個招式的名稱、冷卻和距離與首領行為樹一致', () => {
    const attacks = new Set<string>();
    for (const id of ['tide_merman', 'tide_sentry', 'tide_spirit', 'deep_tide_lord']) {
      const tree = bossTreeDefinition(id);
      expect(tree?.fieldStageId).toBe('deep_tide_rift');
      for (const program of tree!.attacks) {
        if (program.root.type !== 'DeepTide') throw new Error('深潮招式未使用預期的行為節點。');
        const key = program.root.attack;
        const spec = deepTideAttackData[key];
        expect(program.nameKey).toBe(spec.nameKey);
        expect(program.cooldownMs).toBe(spec.cooldownSec * 1000);
        expect(program.range).toBe(spec.range);
        expect(program.lockMs).toBeGreaterThanOrEqual(spec.windupMs);
        attacks.add(key);
      }
    }
    expect([...attacks].sort()).toEqual(Object.keys(deepTideAttackData).filter(key => !key.startsWith('$')).sort());
  });

  it('潮柱依面向旋轉，左右偏移互為鏡像且不改寫原點', () => {
    const origin = { x: 10, y: 20 };
    expect(offsetTidePoint(origin, 0, 480)).toEqual({ x: 490, y: 20 });
    for (const side of [-1, 1]) {
      const point = offsetTidePoint(origin, Math.PI / 2, 80, side * 138);
      expect(point.x).toBeCloseTo(10 - side * 138);
      expect(point.y).toBeCloseTo(100);
    }
    expect(origin).toEqual({ x: 10, y: 20 });
  });
});
