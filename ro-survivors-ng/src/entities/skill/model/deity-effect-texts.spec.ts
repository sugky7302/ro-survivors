import { expect, it } from 'vitest';
import { deityEffectTexts } from './deity-effect-texts';

it('依神祇階級顯示原作增幅、額外目標及特殊效果', () => {
  expect(deityEffectTexts('bash', 1)[0]).toBe('+20% de daño');
  expect(deityEffectTexts('bash', 4).slice(0, 2)).toEqual(['+80% de daño', '+2 objetivos']);
  expect(deityEffectTexts('bash', 10)[2]).toContain('Guardia del golpe');
  expect(deityEffectTexts('invalid', 1)).toEqual([]);
});
