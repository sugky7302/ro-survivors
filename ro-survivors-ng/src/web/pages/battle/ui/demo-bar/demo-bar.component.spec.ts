import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type { LocalTowerReplay } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { DemoBarComponent } from './demo-bar.component';

useLocaleFixtures();

describe('本機重播控制列', () => {
  /** 建立舊格式且沒有 tickRate 欄位的可播放紀錄。 */
  async function setup() {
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
    fixture.detectChanges();
    return fixture;
  }

  it('配置面板顯示翻譯後的職業、技能與塔強化名稱', async () => {
    const fixture = await setup();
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

  it('定位控制有名稱及時間值，並保留焦點元件的原生鍵盤操作', async () => {
    const fixture = await setup();
    const element: HTMLElement = fixture.nativeElement;
    const seek = vi.fn();
    const play = vi.fn();
    fixture.componentInstance.seek.subscribe(seek);
    fixture.componentInstance.togglePlay.subscribe(play);
    const range = element.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect(range.getAttribute('aria-label')).toBeTruthy();
    expect(range.getAttribute('aria-valuetext')).toContain('0:30');
    range.value = '360';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(seek).not.toHaveBeenCalled();
    range.dispatchEvent(new Event('change', { bubbles: true }));
    expect(seek).toHaveBeenCalledExactlyOnceWith(360);
    range.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(seek).toHaveBeenLastCalledWith(390);
    const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    element.querySelector('.demo-play')!.dispatchEvent(space);
    expect(space.defaultPrevented).toBe(false);
    expect(play).not.toHaveBeenCalled();
    element.querySelector<HTMLButtonElement>('.demo-play')!.click();
    expect(play).toHaveBeenCalledOnce();
  });
});
