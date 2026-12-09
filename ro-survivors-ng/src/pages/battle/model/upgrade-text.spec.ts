import { describe, expect, it } from 'vitest';
import zhSkill from '../../../../public/locales/zh-tw/skill.json';
import esSkill from '../../../../public/locales/es-es/skill.json';
import { createKeyTranslator } from '@shared/lib/i18n/key-catalog';
import { formatUpgradeHistory, mergeUpgradeHistory } from './upgrade-text';

describe('強化歷程格式', () => {
  const es = createKeyTranslator({ skill: esSkill }, {});
  const zh = createKeyTranslator({ skill: zhSkill }, {});

  it('數值使用整數百分點或依技能計數單位顯示', () => {
    expect(formatUpgradeHistory({ aspect: 'dmg', amount: 0.155 }, 'projSpeed', 'proyectil', es))
      .toBe('+16% de daño');
    expect(formatUpgradeHistory({ aspect: 'dmg', amount: 0.155 }, 'projSpeed', 'proyectil', zh))
      .toBe('+16% 傷害');
    expect(formatUpgradeHistory({ aspect: 'count', amount: 2 }, 'projSpeed', 'objetivo', es))
      .toBe('+2 objetivos');
  });

  it('不同的文字效果參數不合併，普通數值仍依屬性累加', () => {
    const rows = mergeUpgradeHistory([
      { aspect: 'count', amount: 1 }, { aspect: 'count', amount: 2 },
      { aspect: 'effect', amount: 0, effect: 'skill.picker.strongerEffect', effectArgs: { 0: 2 } },
      { aspect: 'effect', amount: 0, effect: 'skill.picker.strongerEffect', effectArgs: { 0: 3 } },
    ]);
    expect(rows.map((row) => row.amount)).toEqual([3, 0, 0]);
  });
});
