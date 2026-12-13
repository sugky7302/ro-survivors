import { expect, it } from 'vitest';
import { getMonster, getOriginalMonsterAttributes } from '../monsters';
import { listStages } from './stage.rules';
import { SPECIAL_STAGES } from './stages.catalog';

it('一般、擴充及特殊關卡的首領都有定義，波次保留王座的六個屬性別名', () => {
  const inherited: string[] = [];
  for (const stage of [...listStages(true), ...Object.values(SPECIAL_STAGES)]) {
    if (stage.mvp) expect(getMonster(stage.mvp.id)?.id, stage.id).toBe(stage.mvp.id);
    const waves = [...(stage.waves ?? []), ...('nativeWaves' in stage ? stage.nativeWaves ?? [] : [])];
    for (const id of new Set(waves.flatMap(wave => wave.pool))) {
      if (getMonster(id)) continue;
      // 王座波次的六個識別碼只繼承原版屬性。不能把屬性回退套用到生成查詢。
      expect(stage.id).toBe('goblin_throne');
      const base = id.slice(0, -2);
      expect(getMonster(base)?.id).toBe(base);
      const attributes = getOriginalMonsterAttributes(id);
      expect(attributes).toBeDefined();
      expect(attributes).toBe(getOriginalMonsterAttributes(base));
      inherited.push(id);
    }
  }
  expect(inherited.sort()).toEqual([
    'goblin_1_t', 'goblin_2_t', 'goblin_3_t', 'goblin_4_t', 'goblin_5_t', 'goblin_archer_t',
  ]);
});
