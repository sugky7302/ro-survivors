import { expect, it } from 'vitest';
import { skillDamagePreview } from './skill-damage-preview';

it('套用技能的首級傷害、技能倍率與傷害分類', () => {
  expect(skillDamagePreview('bash')).toEqual({ base: 183.75, kind: 'melee' });
  expect(skillDamagePreview('fire_arrow')?.kind).toBe('hybrid');
  expect(skillDamagePreview('provoke')).toBeUndefined();
});
