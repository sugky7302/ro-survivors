import { describe, expect, it } from 'vitest';
import { loadTranslator } from '@shared/lib/i18n/catalog';
import { FU, pP, zd } from './upgrade-text';

describe('upgrade-text 西班牙文說明行（移植 soul_linker FU/zd/pP）', () => {
  it('pP 依方向產生原作西班牙文字串（每方向一例）', () => {
    expect(pP('dmg', 0.15)).toBe('+15% de daño');
    expect(pP('cd', 0.12)).toBe('+12 de Celeridad');
    expect(pP('cast', 0.15)).toBe('+15 de rapidez de casteo');
    expect(pP('area', 0.3)).toBe('+30% de área');
    expect(pP('reach', 0.24)).toBe('+24% de alcance cuerpo a cuerpo');
    expect(pP('count', 1)).toBe('+1 proyectil');
    expect(pP('count', 2)).toBe('+2 proyectiles');
    expect(pP('targets', 1)).toBe('+1 objetivo');
    expect(pP('targets', 2)).toBe('+2 objetivos');
    expect(pP('pierce', 0.02)).toBe('+2% de perforación');
    expect(pP('projSpeed', 0.15)).toBe('+15% de velocidad de proyectil');
    expect(pP('duration', 0.25)).toBe('+25% de duración');
    expect(zd({ aspect: 'effect', amount: 0 })).toBe('Efecto más fuerte');
  });

  it('FU 產生「舊值 → 新值」並套用遞減', () => {
    expect(FU({ aspect: 'dmg', amount: 0.05 }, () => [0.15, 0])).toBe('+15% → +20% de daño');
  });

  it('FU 先翻譯單句再換數字，zh-TW 有箭頭仍是中文', async () => {
    const zh = await loadTranslator('zh-TW');
    const out = FU({ aspect: 'dmg', amount: 0.05 }, () => [0.15, 0], 'projSpeed', '', (t) => zh(t));
    expect(out).toBe('+15% → +20% 傷害');
  });

  it('es 保留小數逗號', async () => {
    const es = await loadTranslator('es');
    const out = FU({ aspect: 'dmg', amount: 0.005 }, () => [0.15, 0], 'projSpeed', '', (t) => es(t));
    expect(out).toBe('+15% → +15,5% de daño');
  });

  it('zh-TW 翻譯結果不含西班牙文', async () => {
    const translate = await loadTranslator('zh-TW');
    expect(translate('+15% de daño')).toBe('+15% 傷害');
    expect(translate('+12 de Celeridad')).not.toMatch(/Celeridad/);
    expect(translate('+1 proyectil')).not.toMatch(/proyectil/);
  });
});

it('計數強化沿用該技能的計數單位', () => {
  expect(zd({ aspect: 'count', amount: 2 }, 'projSpeed', '', undefined, 'objetivo')).toBe('+2 objetivos');
  expect(FU({ aspect: 'count', amount: 1 }, () => [2, 0], 'projSpeed', '', undefined, 'objetivo'))
    .toBe('+2 → +3 objetivos');
});
