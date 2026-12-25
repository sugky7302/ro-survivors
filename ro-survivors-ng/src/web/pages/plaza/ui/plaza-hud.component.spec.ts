import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@web/adapters/locale';
import { BASE_LEVEL_CAP, baseExperienceToNext, jobExperienceToNext, normalizeCharacter } from '@game/characters';
import { PLAZA_NPCS } from '@game/stages';
import { PlazaHudComponent } from './plaza-hud.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

describe('PlazaHudComponent', () => {
  const hero = normalizeCharacter({
    id: 'hud', slot: 0, name: 'Legacy Marina', job: 'swordsman',
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 }, record: {},
  });

  /** 建立具備角色與 NPC 的廣場畫面，供互動及進度測試共用。 */
  async function createHud(nearNpcId?: string, promptLabel = 'npc.interact.captain') {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['plaza', 'npc', 'job']);
    const fixture = TestBed.createComponent(PlazaHudComponent);
    fixture.componentRef.setInput('npcs', PLAZA_NPCS.slice(0, 3));
    fixture.componentRef.setInput('character', hero);
    fixture.componentRef.setInput('nearNpcId', nearNpcId);
    fixture.componentRef.setInput('promptLabel', promptLabel);
    fixture.detectChanges();
    return { fixture, hud: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  it('依角色資料更新頭像、職業與兩種經驗，滿級時顯示全滿', async () => {
    const { fixture, el } = await createHud();
    expect(el.querySelector('.town-portrait')?.textContent?.trim()).toBe('L');
    expect(el.querySelector('.town-identity')?.textContent).toContain('劍士');
    fixture.componentRef.setInput('portraitUrl', 'data:image/png;base64,AA==');
    fixture.componentRef.setInput('character', {
      ...hero, exp: baseExperienceToNext(hero.level) * 0.65,
      jobExp: jobExperienceToNext(hero.jobLevel, hero) * 0.35,
    });
    fixture.detectChanges();
    expect(el.querySelector('.town-portrait img')).not.toBeNull();
    const levels = el.querySelectorAll('.town-level');
    expect(levels[0].textContent).toContain('65.0%');
    expect(levels[1].textContent).toContain('35.0%');
    fixture.componentRef.setInput('character', { ...hero, level: BASE_LEVEL_CAP, exp: 0 });
    fixture.detectChanges();
    expect(levels[0].textContent).toContain('100.0%');
  });

  it('顯示地名橫幅（普隆德拉 / 噴泉廣場）、右上角快捷鍵按鈕，且無小地圖', async () => {
    const { el } = await createHud();

    const place = el.querySelector('#lobby-place');
    expect(place?.querySelector('b')?.textContent?.trim()).toBe('普隆德拉');
    expect(place?.querySelector('small')?.textContent?.trim()).toBe('噴泉廣場');

    expect(el.querySelector('#lobby-char')?.textContent).toContain('角色');
    expect(el.querySelector('#lobby-char kbd')?.textContent?.trim()).toBe('C');
    expect(el.querySelector('#lobby-switch')?.textContent).toContain('切換角色');
    expect(el.querySelector('#lobby-switch kbd')?.textContent?.trim()).toBe('X');
    expect(el.querySelector('#lobby-options')?.textContent).toContain('⚙');
    expect(el.querySelector('#lobby-options kbd')?.textContent?.trim()).toBe('Esc');

    expect(el.querySelector('.minimap')).toBeNull();
    expect(el.querySelector('#lobby-prompt')).toBeNull();
  });

  it('南門共用標題與操作列，返回按鈕通知城鎮頁', async () => {
    const { fixture, hud, el } = await createHud();
    expect(el.querySelector('#lobby-travel')?.textContent).toContain('前往南門');
    const travel = vi.fn();
    hud.travel.subscribe(travel);
    fixture.componentRef.setInput('southGate', true);
    fixture.detectChanges();

    expect(el.querySelector('#lobby-heading #lobby-place')?.textContent).toContain('普隆德拉南門');
    expect(el.querySelector('#lobby-heading #lobby-char')).not.toBeNull();
    expect(el.querySelector('#lobby-switch')).toBeNull();
    const returnButton = el.querySelector<HTMLButtonElement>('#lobby-heading #lobby-travel');
    expect(returnButton?.textContent).toContain('返回廣場');
    returnButton?.click();
    expect(travel).toHaveBeenCalledOnce();
  });

  it('HUD 按鈕接收 Enter 與空白鍵，並保留瀏覽器預設啟動行為', async () => {
    const { el } = await createHud();
    const controls = el.querySelector<HTMLElement>('#lobby-actions')!;
    const button = controls.querySelector<HTMLButtonElement>('#lobby-char')!;
    const shortcut = vi.fn();
    el.addEventListener('keydown', shortcut);

    for (const key of ['Enter', ' ']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      button.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(shortcut).not.toHaveBeenCalled();
  });

  it('點擊或觸控鐵匠提示只送出一次互動', async () => {
    const { hud, el } = await createHud('smith', 'npc.interact.smith');
    const interact = vi.fn();
    hud.interact.subscribe(interact);
    const prompt = el.querySelector<HTMLButtonElement>('#lobby-prompt')!;
    for (const pointerType of ['touch', 'mouse']) {
      interact.mockClear();
      prompt.dispatchEvent(new PointerEvent('pointerdown', { pointerType, bubbles: true }));
      prompt.dispatchEvent(new PointerEvent('pointerup', { pointerType, bubbles: true }));
      prompt.click();
      expect(interact).toHaveBeenCalledExactlyOnceWith('smith');
    }
  });

  it('靠近 NPC 時顯示單顆深藍膠囊互動鈕（含 <kbd>空格</kbd>）且點擊會觸發 interact', async () => {
    const { hud, el } = await createHud('captain', 'npc.interact.captain');
    const onInteract = vi.fn();
    hud.interact.subscribe(onInteract);

    const prompt = el.querySelector<HTMLButtonElement>('#lobby-prompt');
    expect(prompt).not.toBeNull();
    expect(prompt?.dataset['npc']).toBe('captain');
    expect(prompt?.textContent).toContain('與隊長交談');
    expect(prompt?.querySelector('kbd')?.textContent?.trim()).toBe('空格');

    prompt?.click();
    expect(onInteract).toHaveBeenCalledWith('captain');
  });

  it('updateLabelPositions 直接寫入 DOM transform 與 visibility 以更新 NPC 與玩家標籤', async () => {
    const { hud, el } = await createHud();

    hud.updateLabelPositions(
      [
        { id: 'captain', x: 740.4, y: 312.6, visible: true },
        { id: 'vendor', x: -1e5, y: -1e5, visible: false },
      ],
      { x: 640, y: 460, visible: true },
    );

    const captainLabel = el.querySelector<HTMLElement>('[data-npc-label="captain"]');
    const vendorLabel = el.querySelector<HTMLElement>('[data-npc-label="vendor"]');
    const playerLabel = el.querySelector<HTMLElement>('[data-player-label]');

    expect(captainLabel?.textContent?.trim()).toBe('遠征隊長');
    expect(captainLabel?.style.visibility).toBe('visible');
    expect(captainLabel?.style.transform).toBe('translate(740px, 313px) translate(-50%, -100%)');
    expect(vendorLabel?.style.visibility).toBe('hidden');
    expect(playerLabel?.style.visibility).toBe('visible');
    expect(playerLabel?.style.transform).toMatch(/^translate\(640px, 460px\) translate\(-50%(, 0(px)?)?\)$/);
  });
});
