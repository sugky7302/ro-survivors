import { describe, expect, it } from 'vitest';
import { formatUpgradeLines, splitUpgradeText } from './picker-line-format';

const translate = (text: string, args?: Record<string, string | number>): string =>
  args ? text.replace(/\{(\w+)\}/g, (_, key: string) => String(args[key] ?? '')) : text;

describe('升級卡片說明格式（使用者 2026-12-08）', () => {
  it('拆解「舊 → 新」字串', () => {
    expect(splitUpgradeText('+5 → +8 de daño')).toEqual({ from: '+5', to: '+8', suffix: ' de daño' });
    expect(splitUpgradeText('+12% → +15% de daño')).toEqual({ from: '+12%', to: '+15%', suffix: ' de daño' });
    expect(splitUpgradeText('sin flecha')).toBeNull();
  });

  it('第一行顯示增加量、第二行顯示目前值（灰色小字用同一字串）', () => {
    const lines = formatUpgradeLines('+5 → +8 de daño', 5, translate);
    expect(lines.delta).toBe('+3 de daño');
    expect(lines.currentText).toBe('Ahora +5 de daño');
  });

  it('百分比保留百分號與小數逗號', () => {
    expect(formatUpgradeLines('+12,5% → +15% de daño', 12.5, translate).delta).toBe('+2,5% de daño');
  });

  it('新技能（目前 0）不顯示第二行', () => {
    const lines = formatUpgradeLines('+0 → +3 de daño', 0, translate);
    expect(lines.delta).toBe('+3 de daño');
    expect(lines.currentText).toBe('');
  });

  it('遞減後的實際增量以字串中的新舊值計算', () => {
    // 原作會套用收益遞減，因此「+5 → +7」代表實際 +2。
    expect(formatUpgradeLines('+5 → +7 de daño', 5, translate).delta).toBe('+2 de daño');
  });

  it('沒有箭頭的字串原樣保留（例如效果類說明）', () => {
    const lines = formatUpgradeLines('Efecto más fuerte', 0, translate);
    expect(lines.delta).toBe('Efecto más fuerte');
    expect(lines.currentText).toBe('');
  });
});

describe('小數點語系與各種卡片', () => {
  const translate = (text: string, args?: Record<string, string | number>): string =>
    args ? text.replace(/\{(\w+)\}/g, (_, key: string) => String(args[key] ?? '')) : text;

  it('西語／葡語用逗號，其他語系用句點', () => {
    expect(formatUpgradeLines('+7,5 → +10 de Celeridad', 7.5, translate, ',').delta).toBe('+2,5 de Celeridad');
    expect(formatUpgradeLines('+7,5 → +10 de Celeridad', 7.5, translate, '.').delta).toBe('+2.5 de Celeridad');
    expect(formatUpgradeLines('+7,5 → +10 de Celeridad', 7.5, translate, '.').currentText).toBe(
      'Ahora +7.5 de Celeridad',
    );
  });

  it('沒有箭頭的升級卡（只有升級後的總值）也會產生第二行', () => {
    const lines = formatUpgradeLines('+7,5 de Celeridad', 7.5, translate, ',');
    expect(lines.delta).toBe('+0 de Celeridad');
    expect(lines.currentText).toBe('Ahora +7,5 de Celeridad');
  });

  it('新技能與新道具（目前值 0）沒有第二行', () => {
    expect(formatUpgradeLines('+7,5 de Celeridad', 0, translate, ',').currentText).toBe('');
    expect(formatUpgradeLines('Aprendes la skill Bash.', 0, translate).currentText).toBe('');
  });

  it('多段升級（+A + B）每一段都轉成差額與目前值', () => {
    const lines = formatUpgradeLines('+2 → +4 de daño + 3 → +5 de área', 2, translate, ',');
    // 原作 zd 以 ' + ' 連接各段，每段本身都帶 '+'，因此第二段是「+ +2」。
    expect(lines.delta).toBe('+2 de daño + +2 de área');
    expect(lines.currentText).toBe('Ahora +2 de daño + +3 de área');
  });
});

describe('升級卡一定要顯示目前值（使用者 2026-12-08 12:30）', () => {
  const translate = (text: string, args?: Record<string, string | number>): string =>
    args ? text.replace(/\{(\w+)\}/g, (_, key: string) => String(args[key] ?? '')) : text;
  const showCurrent = true;

  it('冰箭術 Lv 3「+1 投射物」：目前值是 0 也要顯示（目前 +0 投射物）', () => {
    const lines = formatUpgradeLines('+0 → +1 proyectiles', 0, translate, '.', showCurrent);
    expect(lines.delta).toBe('+1 proyectiles');
    expect(lines.currentText).toBe('Ahora +0 proyectiles');
  });

  it('攻擊：法杖 Lv 2「+7.5 冷卻縮減」：第二行是目前值', () => {
    const lines = formatUpgradeLines('+7,5 → +19,5 de Celeridad', 0.075, translate, '.', showCurrent);
    expect(lines.delta).toBe('+12 de Celeridad');
    expect(lines.currentText).toBe('Ahora +7.5 de Celeridad');
  });

  it('火狩 Lv 2「+6 冷卻縮減」：第二行沿用升級前的值', () => {
    const lines = formatUpgradeLines('+6 → +11,4 de Celeridad', 0.06, translate, '.', showCurrent);
    expect(lines.delta).toBe('+5.4 de Celeridad');
    expect(lines.currentText).toBe('Ahora +6 de Celeridad');
  });

  it('沒有目前值的呼叫端（新技能、新道具）仍然只有一行', () => {
    expect(formatUpgradeLines('+0 → +1 proyectiles', 0, translate).currentText).toBe('');
    expect(formatUpgradeLines('Aprendes la skill Bash.', 0, translate).currentText).toBe('');
  });
});
