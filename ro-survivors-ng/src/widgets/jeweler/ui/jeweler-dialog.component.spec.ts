import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { ForgeQuality, rollForgePilot } from '@entities/item';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { TranslateService } from '@shared/lib/i18n';
import { OverlayService } from '@shared/ui';
import { JewelerDialogComponent } from './jeweler-dialog.component';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';

useLocaleFixtures();

const hero = createCharacter(
  { name: 'Marina', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
  { id: 'jw-hero', characters: [], createdAt: 0 },
);

describe('JewelerDialogComponent', () => {
  it('無第 3 階裝備與寶石時隱藏製作／粉碎分頁與錢包，顯示原作提示句', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);
    const fixture = TestBed.createComponent(JewelerDialogComponent);
    fixture.componentRef.setInput('character', hero);
    fixture.componentRef.setInput('stash', normalizeAccountStash({ kafra: 256, inventory: [] }));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(el.querySelectorAll('#jw-tabs button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(tabs).toEqual([]);
    expect(el.querySelector('#jw-wallet')).toBeNull();
    expect(el.querySelector('.jw-empty')?.textContent?.trim()).toBe(
      '你沒有第 3 階裝備。只有第 3 階關卡的裝備有寶石孔。',
    );
    expect(el.querySelector('.jw-hole-grid')).toBeNull();
  });

  it('擁有第 3 階裝備或寶石粉時顯示全部三個分頁與錢包', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);
    const fixture = TestBed.createComponent(JewelerDialogComponent);
    fixture.componentRef.setInput('character', hero);
    fixture.componentRef.setInput(
      'stash',
      normalizeAccountStash({ kafra: 500, dust: 12, inventory: [] }),
    );
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(el.querySelectorAll('#jw-tabs button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(tabs).toEqual(['鑲嵌', '製作', '粉碎']);
    expect(el.querySelector('#jw-wallet')?.textContent).toContain('12');
  });

  it('移除已鑲嵌寶石時跳出銷毀確認且不返還庫存／粉塵；粉碎分頁依品質 0..4 給 20/40/70/100/160 並對史詩／傳說顯示警示', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);
    const overlay = TestBed.inject(OverlayService);
    const fixture = TestBed.createComponent(JewelerDialogComponent);
    const emitted: { stash: ReturnType<typeof normalizeAccountStash> }[] = [];
    fixture.componentInstance.stashChanged.subscribe((ev) => emitted.push(ev));

    const stash = normalizeAccountStash({
      kafra: 1200,
      dust: 0,
      inventory: [{ uid: 't3-wep', itemId: 1104, tier: 3, quality: 3, cards: [], jewels: ['g.str.2'] }],
      jewels: { 'g.str.0': 1, 'g.agi.1': 1, 'g.vit.2': 1, 'g.int.3': 1, 'g.dex.4': 1 },
    });
    fixture.componentRef.setInput('character', hero);
    fixture.componentRef.setInput('stash', stash);
    fixture.detectChanges();

    // 1. 移除已鑲嵌寶石跳出銷毀確認，確認後原寶石不返還庫存且粉塵仍為 0
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.work-foot button')?.click();
    expect(overlay.activeDialog()).toBeTruthy();
    overlay.closeTopDialog('ok');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(emitted).toHaveLength(1);
    expect(emitted[0]!.stash.inventory[0]?.jewels).toEqual([null]);
    expect(emitted[0]!.stash.jewels?.['g.str.2']).toBeUndefined();
    expect(emitted[0]!.stash.dust).toBe(0);

    // 2. 粉碎分頁：標記 Q0..Q4 各 1 顆 → 總粉塵 20+40+70+100+160 = 390，且顯示高稀有度警示 .break-warn
    fixture.componentInstance.activeTab.set('break');
    fixture.componentInstance.breakSelection.set({
      'g.str.0': 1, 'g.agi.1': 1, 'g.vit.2': 1, 'g.int.3': 1, 'g.dex.4': 1,
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.breakDustPreview()).toBe(20 + 40 + 70 + 100 + 160);
    expect(el.querySelector('.break-warn')).toBeTruthy();
    fixture.destroy();
  });
});

it('點選已鑲孔位可標記和取消拆卸，確認後扣款並退回卡片', async () => {
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  await i18n.preloadDomains(['npc', 'equipment', 'attribute', 'card', 'skill']);
  const fixture = TestBed.createComponent(JewelerDialogComponent);
  const gear = rollForgePilot({
    uid: 'new-shield', itemId: 2104, quality: ForgeQuality.Epic, cards: [4066], runes: [null],
  }, () => 0.3)!;
  fixture.componentRef.setInput('character', hero);
  fixture.componentRef.setInput('stash', normalizeAccountStash({ inventory: [gear], kafra: 67 }));
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const remove = root.querySelector<HTMLButtonElement>('[data-forge-remove]')!;
  const card = root.querySelector<HTMLButtonElement>('[data-forge-hole="card-0"]')!;
  const rune = root.querySelector<HTMLButtonElement>('[data-forge-hole="rune-0"]')!;
  expect(remove.disabled).toBe(true);
  expect(root.querySelector('ro-detail-footer')?.textContent).toContain('GS');

  card.click();
  fixture.detectChanges();
  expect(card.getAttribute('aria-pressed')).toBe('true');
  expect(remove.textContent).toContain('13 卡普拉點數');
  card.click();
  fixture.detectChanges();
  expect(remove.disabled).toBe(true);

  rune.click();
  fixture.detectChanges();
  expect(rune.getAttribute('aria-pressed')).toBe('true');
  expect(root.querySelector('.jw-stock-empty')?.textContent).toContain('倉庫沒有可鑲入的物品。');
  card.click();
  fixture.detectChanges();
  const dialog = root.querySelector<HTMLDialogElement>('dialog')!;
  const modal = vi.fn();
  dialog.showModal = modal;
  remove.click();
  expect(modal).toHaveBeenCalledOnce();
  const saved = vi.fn();
  fixture.componentInstance.stashChanged.subscribe(saved);
  dialog.returnValue = 'confirm';
  dialog.dispatchEvent(new Event('close'));
  expect(saved).toHaveBeenCalledWith({ stash: expect.objectContaining({
    kafra: 54,
    cards: { 4066: 1 },
    inventory: [expect.objectContaining({ cards: [null] })],
  }) });
});
