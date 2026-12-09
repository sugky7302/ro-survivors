import zhBattle from '../../../../public/locales/zh-tw/battle.json';
import { describe, expect, it } from 'vitest';
import {
  MERGED_BURN_DPS_KEY,
  MERGED_POISON_DPS_KEY,
  computeSummaryDpsBarStyle,
  formatSummaryDpsLabel,
  normalizeSummaryDpsPart,
  translateSummaryDpsPart,
} from './dps-summary.rules';

const ZH_DICT: Record<string, string> = {
  'Ataque: Espada': '攻擊：劍',
  Bash: '狂擊',
  'battle.damagePart.quemadura': '燃燒',
  'battle.damagePart.combustion': '燃燒',
  'battle.damagePart.talento': '天賦',
  'battle.damagePart.sangrado': '流血',
  'battle.damagePart.deity': '神祇',
  Venenos: '毒',
  Cono: '錐形',
};

const tZh = (key: string): string => key === 'battle.damage.poison' ? zhBattle.damage.poison : ZH_DICT[key] ?? key;

describe('dps-summary.rules', () => {
  it('保留深藍滿列，並限制背景明度以維持白字對比', () => {
    // 第 1 名占 67%、滿條 100%：深藍 hsl(222, 62%, 36%)，名稱與右側數值皆白字
    const first = computeSummaryDpsBarStyle(0.67, 100);
    expect(first).toEqual({
      light: 36,
      dark: true,
      full: true,
      background: 'hsl(222, 62%, 36%)',
    });

    // 第 2 名占 33%、半條 50%：中藍 hsl(222, 62%, 57%)，色條位於文字下方
    const second = computeSummaryDpsBarStyle(0.33, 50);
    expect(second).toEqual({
      light: 57,
      dark: true,
      full: false,
      background: 'hsl(222, 62%, 57%)',
    });

    expect(computeSummaryDpsBarStyle(0.33, 95)).toMatchObject({ full: false, background: 'hsl(222, 62%, 57%)' });
    expect(computeSummaryDpsBarStyle(0.33, 100)).toMatchObject({ full: true, background: 'hsl(222, 62%, 54%)' });

    // 低占比 10%、條寬 15%：淺藍 hsl(222, 62%, 74%)，維持深字
    const low = computeSummaryDpsBarStyle(0.1, 15);
    expect(low).toEqual({
      light: 74,
      dark: false,
      full: false,
      background: 'hsl(222, 62%, 74%)',
    });
  });

  it('normalizeSummaryDpsPart 依原作 Dw 隱藏 Golpe 與基礎 Cono、歸一 Deity', () => {
    expect(normalizeSummaryDpsPart(undefined)).toBe('');
    expect(normalizeSummaryDpsPart('Golpe')).toBe('');
    expect(normalizeSummaryDpsPart('Cono', true)).toBe('');
    expect(normalizeSummaryDpsPart('Cono', false)).toBe('Cono');
    expect(normalizeSummaryDpsPart('Golpe (Deity)')).toBe('Deity');
    expect(normalizeSummaryDpsPart('Sangrado')).toBe('Sangrado');
  });

  it('translateSummaryDpsPart 依原作 Eb 支援複合括號鍵翻譯', () => {
    expect(translateSummaryDpsPart('Sangrado', tZh)).toBe('流血');
    expect(translateSummaryDpsPart('Quemadura (talento)', tZh)).toBe('燃燒 (天賦)');
    expect(translateSummaryDpsPart('hit', tZh)).toBe('hit');
  });

  it('formatSummaryDpsLabel 依原作 wg 決定是否加「· 類型」字尾', () => {
    expect(formatSummaryDpsLabel({ name: 'Ataque: Espada', part: 'Golpe', isBasic: true }, tZh)).toBe('攻擊：劍');
    expect(formatSummaryDpsLabel({ name: 'Ataque: Espada', part: 'Cono', isBasic: true }, tZh)).toBe('攻擊：劍');
    expect(formatSummaryDpsLabel({ name: 'Bash', part: 'Sangrado' }, tZh)).toBe('狂擊 · 流血');
    expect(formatSummaryDpsLabel({ name: 'Bash', part: 'Rayo (Deity)' }, tZh)).toBe('狂擊 · 神祇');
    expect(formatSummaryDpsLabel({ name: 'Bash', part: 'Quemadura (talento)' }, tZh)).toBe('狂擊 · 燃燒 (天賦)');
    expect(formatSummaryDpsLabel({ name: MERGED_POISON_DPS_KEY }, tZh)).toBe('毒');
    expect(formatSummaryDpsLabel({ name: MERGED_BURN_DPS_KEY }, tZh)).toBe('燃燒 (燃燒)');
  });
});
