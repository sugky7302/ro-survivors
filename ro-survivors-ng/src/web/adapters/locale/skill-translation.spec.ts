import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { getSkill, skillTooltipDescription } from '@game/skills';

useLocaleFixtures();

describe('技能語系', () => {
  it('技能原名保留，兩種普攻提示皆使用目前語系', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['skill']);
    await i18n.setLocale('zh-TW');
    expect(i18n.t(getSkill('charge_attack')!.originalNameKey)).toBe('Charge Attack');
    expect(i18n.t(skillTooltipDescription('atk_bow'))).toBe('向最近的敵人射出一支箭。');
    expect(i18n.t(skillTooltipDescription('atk_bow', 'battle'))).toBe('向最近的敵人射出一支箭。');
    await i18n.setLocale('en');
    expect(i18n.t(skillTooltipDescription('atk_bow', 'battle'))).toBe('Fires an arrow at the nearest enemy.');
  });
});
