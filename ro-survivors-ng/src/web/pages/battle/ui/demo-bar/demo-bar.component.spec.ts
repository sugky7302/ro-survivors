import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { LocalTowerReplay } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { DemoBarComponent } from './demo-bar.component';

useLocaleFixtures();

describe('本機重播控制列', () => {
  it('DemoBarComponent Build 面板顯示翻譯後的職業、技能與塔強化名稱（不顯示原始 ID）', async () => {
    await TestBed.configureTestingModule({ imports: [DemoBarComponent] }).compileComponents();
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['battle', 'skill', 'equipment', 'talent', 'job', 'tower']);

    const replay: LocalTowerReplay = {
      id: 'demo-i18n',
      characterId: 'qa1',
      characterName: 'TowerKnight',
      job: 'swordsman',
      promotion: 'knight',
      startedAt: 1765000000000,
      startFloor: 1,
      maxFloor: 60,
      floorReached: 12,
      score: 48200,
      seed: 1,
      totalTicks: 900,
      runs: [],
      picks: [],
      build: {
        level: 55,
        jobLevel: 50,
        stats: { str: 60 },
        talents: { 'swordsman.0.magnum_inferno': 1 },
        skills: ['bash', 'magnum'],
        towerUps: { damage: 2, haste: 1, boss: 1 },
        equippedItemIds: [],
      },
    };
    const fixture = TestBed.createComponent(DemoBarComponent);
    fixture.componentRef.setInput('replay', replay);
    fixture.componentRef.setInput('tick', 0);
    fixture.componentRef.setInput('totalTicks', 900);
    fixture.componentRef.setInput('playing', false);
    fixture.componentRef.setInput('speed', 1);
    fixture.componentInstance.showBuild.set(true);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('騎士');
    expect(text).toContain('狂擊');
    expect(text).toContain('怒爆');
    expect(text).toContain('傷害');
    expect(text).toContain('冷卻縮減');
    expect(text).toContain('對頭目與菁英傷害');
    expect(text).not.toContain('magnum');
    expect(text).not.toContain('damage');
    expect(text).not.toContain('haste');
  });
});
