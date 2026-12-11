import { describe, expect, it } from 'vitest';
import { buildStoryObjective } from './story-quest.rules';

describe('buildStoryObjective（任務框文字）', () => {
  it('explore 目標：Explora el barco con Lain', () => {
    expect(buildStoryObjective('Explora el barco con Lain', 0, 0, 0, 0).key).toBe('Explora el barco con Lain');
  });

  it('defend 目標：Aguanta el asalto orco junto al rey: {time}', () => {
    const obj = buildStoryObjective('Aguanta el asalto orco junto al rey: {time}', 0, 90_000, 0, 0);
    expect(obj.key).toBe('Aguanta el asalto orco junto al rey: {time}');
    expect(obj.time).toBe('90s');
  });

  it('locks 目標：Activa los mecanismos de la barrera ({n}/3) 並帶進度', () => {
    const obj = buildStoryObjective('Activa los mecanismos de la barrera ({n}/3)', 2, 0, 0, 0);
    expect(obj.key).toBe('Activa los mecanismos de la barrera ({n}/3)');
    expect(obj.n).toBe(2);
  });
});
