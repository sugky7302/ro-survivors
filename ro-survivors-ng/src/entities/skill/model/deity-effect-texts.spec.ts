import { expect, it } from 'vitest';
import esSkill from '../../../../public/locales/es-es/skill/deity.json';
import { createKeyTranslator } from '@shared/lib/i18n/key-catalog';
import { deityEffectTexts } from './deity-effect-texts';

const es = createKeyTranslator({ skill: { deity: esSkill } }, {});

it('依神祇階級顯示原作增幅、額外目標及特殊效果', () => {
  expect(deityEffectTexts('bash', 1, es)[0]).toBe('+20% de daño');
  expect(deityEffectTexts('bash', 4, es).slice(0, 2)).toEqual(['+80% de daño', '+2 objetivos']);
  expect(deityEffectTexts('bash', 10, es)[2]).toContain('Guardia del golpe');
  expect(deityEffectTexts('invalid', 1, es)).toEqual([]);
});
