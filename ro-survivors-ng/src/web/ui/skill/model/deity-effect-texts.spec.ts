import { expect, it } from 'vitest';
import esSkill from '../../../../../public/locales/es-es/skill/deity.json';
import zhSkill from '../../../../../public/locales/zh-tw/skill/deity.json';
import { createKeyTranslator } from '@web/adapters/locale';
import { localeFixtureTranslator } from '@web/adapters/locale/testing';
import { deityEffectTexts } from './deity-effect-texts';

const es = createKeyTranslator({ skill: { deity: esSkill } }, {});

it('依神祇階級顯示原作增幅、額外目標及特殊效果', () => {
  expect(deityEffectTexts('bash', 1, es)[0]).toBe('+20% de daño');
  expect(deityEffectTexts('bash', 4, es).slice(0, 2)).toEqual(['+80% de daño', '+2 objetivos']);
  expect(deityEffectTexts('bash', 10, es)[2]).toContain('Guardia del golpe');
  expect(deityEffectTexts('invalid', 1, es)).toEqual([]);
});

it.each(['zh-TW', 'en', 'es', 'pt-BR', 'ja'] as const)('各階級的法師特效使用 %s 語系及完整參數', (locale) => {
  const t = localeFixtureTranslator(locale);
  const expected = [
    ['thunderstorm', [18]],
    ['coldbolt', [50]],
    ['firebolt', [1, 4, 20]],
    ['fire_wall', [45]],
    ['lightning', [2, 31]],
    ['soul_strike', []],
    ['napalm', [2, 18, 4]],
    ['frost_diver', [5, 1]],
    ['sight', [2, 41]],
    ['atk_rod', [8]],
  ] as const;
  for (const [id, values] of expected) {
    const lines = deityEffectTexts(id, 4, t, true);
    expect(lines.length, id).toBeGreaterThan(0);
    expect(lines.join(' '), id).not.toMatch(/battle\.skillDeity|\{\w+\}/u);
    for (const value of values) expect(lines.join(' '), id).toContain(String(value));
    expect(deityEffectTexts(id, 4, t)).toEqual(expect.arrayContaining([...lines]));
  }
});

it('雷爆術只列實際神祇範圍與收尾落雷，極寒的實際機率最多 100%', () => {
  const battle = localeFixtureTranslator('zh-TW');
  const skill = createKeyTranslator({ skill: { deity: zhSkill } }, {});
  const t: typeof battle = (key, args) => key.startsWith('skill.deity.') ? skill(key, args) : battle(key, args);
  expect(deityEffectTexts('thunderstorm', 1, t)).toEqual([
    '+12% 範圍', expect.stringContaining('15%'),
  ]);
  expect(deityEffectTexts('coldbolt', 10, t, true)).toEqual([expect.stringContaining('100%')]);
  expect(deityEffectTexts('constructor', 1, t)).toEqual([]);
});
