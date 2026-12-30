import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@web/adapters/locale';
import { BattleHudComponent } from './battle-hud.component';
import type { BattleHudView, RunItemSlotHudView } from '../model/battle-hud.view';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

/** 準備可覆寫的戰況顯示樣本。 */
function view(): BattleHudView {
  return {
    hp: 50, maxHp: 100, exp: 25, expNext: 100, level: 3,
    elapsedMs: 65000, kills: 12, combo: 7, banking: false, bankCount: 0,
    playerName: 'QA', jobLabel: 'Espadachín', minimap: null,
    skills: [{ id: 'bash', nameKey: 'skill.bash.name', icon: '', cooldownMs: 500, maxCooldownMs: 1000 }],
  };
}

describe('BattleHudComponent', () => {
  it('渲染 HUD 資料與技能冷卻', async () => {
    await TestBed.configureTestingModule({ imports: [BattleHudComponent] }).compileComponents();
  await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'monster', 'equipment']);
    const fixture = TestBed.createComponent(BattleHudComponent);
    fixture.componentRef.setInput('view', view());
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="hud-hp"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="cd-bash"]')).toBeTruthy();
  });
});

describe('BattleHudComponent 戰鬥狀態', () => {
  /** 掛載 HUD 以驗證畫面與事件。 */
  async function render(overrides: Partial<BattleHudView>) {
    await TestBed.configureTestingModule({ imports: [BattleHudComponent] }).compileComponents();
  await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'monster', 'equipment']);
    const fixture = TestBed.createComponent(BattleHudComponent);
    fixture.componentRef.setInput('view', { ...view(), ...overrides });
    fixture.detectChanges();
    return fixture;
  }

  it.each([4, 5, 6])('普攻與 %i 招各自顯示，249 毫秒隱藏遮罩，250 毫秒保留，無目標重試顯示就緒', async maxSkills => {
    const skills = ['atk_sword', 'bash', 'firebolt', 'coldbolt', 'sight', 'magnum', 'fire_wall'].slice(0, maxSkills + 1).map((id, index) => ({
      id, nameKey: id, icon: id + '.png', isBasic: !index, cooldownMs: 120,
      maxCooldownMs: index ? 250 : 249, retrying: index === 2,
    }));
    const fixture = await render({ skills, maxSkills });
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('.skill-slot img')).toHaveLength(maxSkills + 1);
    expect(root.querySelectorAll('.skill-slot.empty')).toHaveLength(0);
    expect(root.querySelector('.skill-slot.basic.fast')).toBeTruthy();
    expect(root.querySelector('.basic .cd')).toBeNull();
    expect(root.querySelector('[data-cd="bash"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="cd-firebolt"].ready')).toBeTruthy();
  });

  it('血量與護盾數值獨立於填色，且只出現在血條內', async () => {
    const fixture = await render({ hp: 7, maxHp: 9876543, shield: 12 });
    const root: HTMLElement = fixture.nativeElement;
    const hp = root.querySelector<HTMLElement>('[data-testid="hud-hp"]')!;
    const label = root.querySelector<HTMLElement>('[data-testid="hud-hp-text"]')!;
    expect(label.parentElement).toBe(hp);
    expect(hp.getAttribute('role')).toBe('meter');
    expect(hp.getAttribute('aria-valuetext')).toBe(label.textContent?.trim());
    expect(label.textContent).toContain('+12');
    expect(root.querySelector('.hud-name')?.contains(label)).toBe(false);
  });

  it('窄版只在選單展開時建立詳情按鈕，選擇狀態後收合選單', async () => {
    const fixture = await render({ playerStatuses: [
      { id: 'poison', labelKey: 'hud.status.poison', iconUrl: 'poison.png', isBuff: false },
    ] });
    fixture.componentRef.setInput('layout', 'portrait');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="hud-player-statuses"]')).toBeNull();
    const toggle = root.querySelector<HTMLButtonElement>('.hud-menu-toggle')!;
    expect(root.querySelector('.hud-menu, #skillbar')).toBeNull();
    toggle.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.hud-menu-grid button')).toHaveLength(6);
    expect(root.querySelectorAll('#skillbar .skill-slot')).toHaveLength(1);
    const open = vi.fn();
    fixture.componentInstance.toggleDrawer.subscribe(open);
    root.querySelector<HTMLButtonElement>('[data-battle-panel="status"]')!.click();
    expect(open).toHaveBeenCalledWith('status');
    fixture.componentRef.setInput('drawer', 'status');
    fixture.detectChanges();
    expect(root.querySelector('.hud-menu')).toBeNull();
    expect(root.querySelector('[data-testid="hud-player-statuses"]')).toBeTruthy();
  });

  it('重播隱藏聊天，地圖捷徑可切換抽屜，返回只收起一次選單', async () => {
    const fixture = await render({});
    fixture.componentRef.setInput('layout', 'landscape');
    fixture.componentRef.setInput('replay', true);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const toggle = vi.fn();
    fixture.componentInstance.toggleDrawer.subscribe(toggle);
    root.querySelector<HTMLButtonElement>('.hud-quick-map')!.click();
    expect(toggle).toHaveBeenCalledWith('map');
    fixture.componentRef.setInput('drawer', 'map');
    fixture.detectChanges();
    expect(root.querySelector('.hud-quick-map')?.getAttribute('aria-pressed')).toBe('true');
    root.querySelector<HTMLButtonElement>('.hud-menu-toggle')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.hud-menu-grid button')).toHaveLength(5);
    expect(root.querySelector('[data-battle-panel="chat"]')).toBeNull();
    expect(fixture.componentInstance.closeMenu()).toBe(true);
    expect(fixture.componentInstance.closeMenu()).toBe(false);
  });

  it('窄版將本局傷害總計置於標題列，其他抽屜不顯示傷害總計', async () => {
    const fixture = await render({});
    fixture.componentRef.setInput('layout', 'portrait');
    fixture.componentRef.setInput('drawer', 'damage');
    fixture.componentRef.setInput('damageTotals', { totalDamage: 21140, totalDps: 41 });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const header = root.querySelector('.hud-drawer > header')!;
    expect(header.querySelector('.hud-damage-total')?.textContent).toMatch(/21.14K.*41 DPS/);
    expect(header.querySelector('.ro-window-close')?.getAttribute('type')).toBe('button');
    fixture.componentRef.setInput('drawer', 'quest');
    fixture.detectChanges();
    expect(root.querySelector('.hud-damage-total')).toBeNull();
  });

  it('窄版 EXP 旁的四位數寶箱價格在同一行保留完整貨幣單位', async () => {
    const fixture = await render({ chestCost: 9999, zeny: 500 });
    fixture.componentRef.setInput('layout', 'portrait');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const price = root.querySelector<HTMLElement>('.hud-exp #chest-cost')!;
    expect(price.textContent?.trim()).toContain('9999 z');
    expect(getComputedStyle(price).whiteSpace).toBe('nowrap');
    expect(root.querySelector('[data-testid="hud-exp"]')?.parentElement).toBe(price.parentElement);
  });

  it('HP 低於 25% 時 HP 條加上 low（原作 k<25）', async () => {
    const low = await render({ hp: 24, maxHp: 100 });
    expect(low.nativeElement.querySelector('[data-testid="hud-hp"]').classList.contains('low')).toBe(true);
    TestBed.resetTestingModule();
    const ok = await render({ hp: 25, maxHp: 100 });
    expect(ok.nativeElement.querySelector('[data-testid="hud-hp"]').classList.contains('low')).toBe(false);
  });

  it('有護盾時在生命數值後獨立顯示護盾', async () => {
    const fixture = await render({
      hp: 100, maxHp: 100, shield: 25,
      playerBar: { x: 640, y: 420, scale: 1.2, hpRatio: 1, shieldRatio: 0.25 },
    });
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="hud-hp-text"]')?.textContent?.trim()).toBe('100 / 100 +25');

    for (const [fillSelector, shieldSelector, lightness] of [
      ['.bar.hp > div:first-child', '[data-testid="hud-shield"]', '44%'],
      ['#player-bar .pb-fill', '[data-testid="hud-player-shield"]', '56%'],
    ]) {
      const fill = root.querySelector<HTMLElement>(fillSelector)!;
      const shield = root.querySelector<HTMLElement>(shieldSelector)!;
      expect(fill.style.getPropertyValue('--hp-h')).toBe('140');
      expect(fill.style.getPropertyValue('--hp-s')).toBe('88%');
      expect(fill.style.getPropertyValue('--hp-l')).toBe(lightness);
      expect(fill.style.width).toBe('80%');
      expect(shield.style.insetInlineStart).toBe(fill.style.width);
      expect(shield.style.width).toBe('20%');
    }
    TestBed.resetTestingModule();
    const none = await render({ hp: 106, maxHp: 106 });
    expect(none.nativeElement.querySelector('[data-testid="hud-hp-text"]').textContent.replace(/\s+/g, ' ').trim()).toBe('106 / 106');
  });

  it('非累積模式不顯示累積按鈕', async () => {
    const fixture = await render({ banking: false, bankCount: 3 });
    expect(fixture.nativeElement.querySelector('[data-testid="hud-bank"]')).toBeNull();
  });

  it('累積模式顯示待選數，按下時送出 bank', async () => {
    const fixture = await render({ banking: true, bankCount: 2 });
    let pressed = 0;
    fixture.componentInstance.bank.subscribe(() => pressed++);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="hud-bank"]');
    expect(button.textContent).toContain('2');
    button.click();
    expect(pressed).toBe(1);
  });

  it('局內道具（runItems）有資料時顯示槽位與 +等級', async () => {
    const fixture = await render({
      runItems: [
        { id: 'potion', icon: 'assets/items/501.png', level: 2 },
        { id: 'elixir', icon: 'assets/items/656.png', level: 0 },
      ],
      runItemMaxSlots: 5,
    });
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="hud-runitems"]')).toBeTruthy();
    expect(root.querySelectorAll('[data-testid="hud-runitems"] .run-slot').length).toBe(5);
    expect(root.querySelector('[data-item="potion"] .lvl')?.textContent).toBe('+2');
    expect(root.querySelector('[data-item="elixir"] .lvl')).toBeNull();
  });

  it('局內道具無資料時不顯示 runitems', async () => {
    const fixture = await render({ runItems: [] });
    expect(fixture.nativeElement.querySelector('[data-testid="hud-runitems"]')).toBeNull();
  });

  const emptySlot = (slot: RunItemSlotHudView['slot'], nameKey: string): RunItemSlotHudView => ({
    slot, nameKey, itemId: null, icon: '', quality: null, qualityCls: '', level: 0, state: 'empty',
  });

  it('局內道具抽屜保留名稱與統計鈕，點擊外部才要求關閉', async () => {
    const fixture = await render({ runItemSlotViews: [emptySlot('bag1', 'skill.picker.items')] });
    const root: HTMLElement = fixture.nativeElement;
    const close = vi.fn();
    const toggle = vi.fn();
    fixture.componentInstance.closeDrawer.subscribe(close);
    fixture.componentInstance.toggleDrawer.subscribe(toggle);
    fixture.componentRef.setInput('layout', 'portrait');
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.hud-menu-toggle')!.click();
    fixture.detectChanges();
    const button = root.querySelector<HTMLButtonElement>('[data-battle-panel="items"]')!;
    button.querySelector('b')!.click();
    expect(toggle).toHaveBeenCalledWith('items');
    fixture.componentRef.setInput('drawer', 'items');
    fixture.detectChanges();
    const drawer = root.querySelector<HTMLElement>('#battle-hud-drawer')!;
    expect(root.querySelector('.hud-menu')).toBeNull();
    expect(drawer.getAttribute('aria-label')).toBe(TestBed.inject(TranslateService).t('hud.drawer.items'));
    expect(drawer.querySelector('header, .ro-window-close')).toBeNull();
    expect(drawer.querySelector('#run-stats-btn')).toBeTruthy();
    drawer.querySelector<HTMLElement>('#runitems')!.click();
    expect(close).not.toHaveBeenCalled();
    document.body.click();
    expect(close).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput('drawer', 'quest');
    fixture.detectChanges();
    document.body.click();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('大直向的局內道具列只隨抽屜縮放，並沿用手機道具尺寸', async () => {
    const fixture = await render({ runItemSlotViews: [
      emptySlot('bag1', 'skill.picker.items'),
      emptySlot('bag2', 'skill.picker.items'),
      {
        ...emptySlot('bag3', 'skill.picker.items'), state: 'filled', itemId: 'potion',
        icon: 'assets/items/501.png', quality: 0, qualityCls: 'r0',
      },
    ] });
    const root: HTMLElement = fixture.nativeElement;
    const scale = 1340 / 390;
    root.style.setProperty('--battle-ui-scale', String(scale));
    fixture.componentRef.setInput('layout', 'tall');
    fixture.componentRef.setInput('drawer', 'items');
    fixture.detectChanges();

    const drawer = root.querySelector<HTMLElement>('#battle-hud-drawer')!;
    const items = drawer.querySelector<HTMLElement>('#runitems')!;
    const slot = items.querySelector<HTMLElement>('[data-slot="bag3"]')!;
    const icon = slot.querySelector<HTMLImageElement>('img')!;
    expect(getComputedStyle(drawer).zoom).toMatch(/^(2|min\(2,)/);
    expect(getComputedStyle(items).zoom).toBe('1');
    expect(getComputedStyle(items).gap).toBe('3px');
    expect(getComputedStyle(icon).width).toBe('20px');
    expect(getComputedStyle(slot).borderRadius).toBe('8px');
  });

  it.each(['portrait', 'landscape', 'tall', 'desktop'] as const)(
    '%s 版型的兩個 +0 分別定位在各自道具格的右下角', async layout => {
      const filledSlots = (['bag1', 'bag3'] as const).map(slot => ({
        ...emptySlot(slot, 'skill.picker.items'), state: 'filled' as const, itemId: 'potion',
        icon: 'assets/items/501.png', quality: 0, qualityCls: 'r0',
      }));
      const fixture = await render({
        runItemSlotViews: [filledSlots[0], emptySlot('bag2', 'skill.picker.items'), filledSlots[1]],
      });
      const root: HTMLElement = fixture.nativeElement;
      fixture.componentRef.setInput('layout', layout);
      fixture.componentRef.setInput('drawer', layout === 'desktop' ? null : 'items');
      fixture.detectChanges();

      const list = root.querySelector<HTMLElement>('#runitems')!;
      const badges = [...list.querySelectorAll<HTMLElement>('.lvl')];
      expect(badges).toEqual([
        list.querySelector('[data-slot="bag1"] > .lvl'),
        list.querySelector('[data-slot="bag3"] > .lvl'),
      ]);
      for (const badge of badges) {
        expect(badge.textContent).toBe('+0');
        expect(getComputedStyle(badge.parentElement!).position).toBe('relative');
        expect(getComputedStyle(badge)).toMatchObject({ position: 'absolute', right: '1px', bottom: '0px' });
      }
    },
  );

  it('df() 依四個固定槽位順序顯示品質、+等級、空格與鎖定說明', async () => {
    const runItemSlotViews: RunItemSlotHudView[] = [
      {
        ...emptySlot('potion', 'battle.ui.potion'), state: 'filled', itemId: 'potion',
        icon: 'assets/items/501.png', quality: 3, qualityCls: 'r3', level: 2,
      },
      emptySlot('elixir', 'battle.ui.elixir'),
      {
        ...emptySlot('blessing', 'battle.ui.blessing'), state: 'filled', itemId: 'blessing',
        icon: 'assets/items/656.png', quality: 1, qualityCls: 'r1',
      },
      emptySlot('dish', 'battle.ui.dish'),
    ];
    const fixture = await render({
      runItemSlotViews,
      runItems: [{ id: 'legacy', icon: '', level: 1 }],
      runItemMaxSlots: 7,
    });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'monster', 'equipment']);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const slots = [...root.querySelectorAll<HTMLElement>('.run-slot')];
    expect(slots.map((slot) => slot.dataset['slot'])).toEqual([
      'potion', 'elixir', 'blessing', 'dish',
    ]);
    expect(slots[0].classList.contains('r3')).toBe(true);
    expect(slots[0].querySelector('img')?.getAttribute('src')).toBe('assets/items/501.png');
    expect(slots[0].querySelector('.lvl')?.textContent).toBe('+2');
    expect(slots[1].classList.contains('empty')).toBe(true);
    expect(slots[1].textContent?.trim()).toBe('+');
    expect(slots[1].title).toBe('秘藥');
    expect(slots[2].querySelector('.lvl')?.textContent).toBe('+0');
  });

  it('固定道具列明確提供空陣列時，仍以固定道具列為準', async () => {
    const fixture = await render({
      runItemSlotViews: [],
      runItems: [{ id: 'potion', icon: 'assets/items/501.png', level: 2 }],
      runItemSlots: 1,
      runItemMaxSlots: 5,
    });
    expect(fixture.nativeElement.querySelector('[data-testid="hud-runitems"]')).toBeNull();
  });

  it('MVP 倒數使用差值進位，剩餘 30 秒開始提示，到期顯示 00:00', async () => {
    const fixture = await render({ elapsedMs: 65_000, mvpEnrageAtMs: 95_001 });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'monster', 'equipment']);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('#timer')?.textContent).toBe('01:05');
    const timer = root.querySelector<HTMLElement>('.timer-countdown')!;
    expect(timer.querySelector('time')?.textContent).toBe('00:31');
    expect(timer.textContent).toContain('剩餘擊敗 MVP 時間');
    expect(timer.classList.contains('mvp')).toBe(true);
    expect(timer.classList.contains('loot')).toBe(false);

    fixture.componentRef.setInput('view', { ...view(), elapsedMs: 65_001, mvpEnrageAtMs: 95_001 });
    fixture.detectChanges();
    expect(timer.querySelector('time')?.textContent).toBe('00:30');
    expect(timer.classList.contains('loot')).toBe(true);

    fixture.componentRef.setInput('view', { ...view(), elapsedMs: 100_000, mvpEnrageAtMs: 95_001 });
    fixture.detectChanges();
    expect(timer.querySelector('time')?.textContent).toBe('00:00');
  });

  it('勝利後撿寶倒數優先於 MVP 倒數，從 15 秒更新到最後一秒', async () => {
    const fixture = await render({ elapsedMs: 65_000, mvpEnrageAtMs: 100_000, lootUntilMs: 80_000 });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'monster', 'equipment']);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('#timer')?.textContent).toBe('01:05');
    const timer = root.querySelector<HTMLElement>('.timer-countdown')!;
    expect(timer.querySelector('time')?.textContent).toBe('00:15');
    expect(timer.textContent).toContain('剩餘拾取戰利品時間');
    expect(timer.classList.contains('mvp')).toBe(false);
    expect(timer.classList.contains('loot')).toBe(true);

    fixture.componentRef.setInput('view', { ...view(), elapsedMs: 79_999, lootUntilMs: 80_000 });
    fixture.detectChanges();
    expect(timer.querySelector('time')?.textContent).toBe('00:01');
    fixture.componentRef.setInput('view', { ...view(), elapsedMs: 80_000, lootUntilMs: 80_000 });
    fixture.detectChanges();
    expect(timer.querySelector('time')?.textContent).toBe('00:00');
  });

  it.each(['portrait', 'tall', 'landscape', 'desktop'])('%s 版型顯示波利大王名稱、頭目標籤與剩餘血量', async layout => {
    const fixture = await render({ bosses: [
      { id: 2, nameKey: 'global.trial.chief', tier: 'chief', hp: 375, maxHp: 1000 },
    ] });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['global', 'hud']);
    fixture.componentRef.setInput('layout', layout);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const bar = root.querySelector<HTMLElement>('.boss-row.chief [role="meter"]')!;
    expect(root.querySelectorAll('.boss-row')).toHaveLength(1);
    expect(root.querySelector('.boss-row .mvp-tag')?.textContent).toBe('頭目');
    expect(bar.getAttribute('aria-label')).toBe('波利大王');
    expect(bar.querySelector('div')?.style.width).toBe('37.5%');
    expect(bar.querySelector('.boss-hp')?.textContent).toMatch(/^375 \/ 1,?000$/);
  });

  it('原作 jx=6：超過六個頭目時顯示五條血條與其餘頭目數', async () => {
    const bosses: NonNullable<BattleHudView['bosses']> = [
      { id: 1, nameKey: 'monster.mastering.name', tier: 'mvp', hp: 71, maxHp: 100 },
      { id: 2, nameKey: 'monster.poring.name', tier: 'mini', hp: 25, maxHp: 50 },
      { id: 3, nameKey: 'monster.poring.name', tier: 'mini', hp: 10, maxHp: 50 },
      ...Array.from({ length: 4 }, (_, i) => (
        { id: i + 4, nameKey: 'monster.poring.name', tier: 'mini' as const, hp: 50, maxHp: 50 }
      )),
    ];
    const fixture = await render({ bosses });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'monster', 'equipment']);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const row = (id: number) => root.querySelector<HTMLElement>(`[data-boss="${id}"]`)!;
    const fill = (id: number) => row(id).querySelector<HTMLElement>('.bar > div')!;
    expect(root.querySelectorAll('.boss-row')).toHaveLength(6);
    expect(root.querySelectorAll('.boss-row [role="meter"]')).toHaveLength(5);
    expect(root.querySelector('.boss-row:last-child')?.textContent).toContain('還有2個頭目');
    expect(root.querySelector('[data-boss="6"]')).toBeNull();
    expect(row(1).textContent).toContain('波利之王');
    expect(row(2).textContent).toContain('頭目');
    expect(fill(1).style.width).toBe('71%');
    expect(fill(2).style.width).toBe('50%');
    expect(fill(3).style.width).toBe('20%');

    fixture.componentRef.setInput('view', { ...view(), bosses: [
      { ...bosses[0]!, hp: 24 }, { ...bosses[1]!, hp: -5 }, ...bosses.slice(2),
    ] });
    fixture.detectChanges();
    expect(fill(1).style.width).toBe('24%');
    expect(fill(2).style.width).toBe('0%');
    expect(fill(3).style.width).toBe('20%');

    fixture.componentRef.setInput('view', { ...view(), bosses: bosses.slice(0, 6) });
    fixture.detectChanges();
    expect(root.querySelectorAll('.boss-row [role="meter"]')).toHaveLength(6);
    expect(root.querySelector('.boss-more')).toBeNull();
  });

  it('沒有新欄位時沿用經過時間並隱藏頭目血條', async () => {
    const fixture = await render({ elapsedMs: 65_999 });
    const root: HTMLElement = fixture.nativeElement;
    const timer = root.querySelector<HTMLElement>('.timer')!;
    expect(timer.textContent).toBe('01:05');
    expect(root.querySelector('.timer-countdown')).toBeNull();
    expect(root.querySelector('.boss-bar')).toBeNull();
  });

  it('顯示頭像圖片、Lv 徽章、擊殺／Zeny／寶箱費用與天氣文字', async () => {
    const fixture = await render({
      level: 7,
      kills: 18,
      zeny: 420,
      chestCost: 57,
      zenyIcon: 'assets/icons/zeny.png',
      portraitUrl: 'data:image/png;base64,AA==',
      weatherLabel: '早晨 · 晴朗',
    });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'monster', 'equipment']);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector<HTMLImageElement>('#hud-portrait')?.src).toContain('data:image/png');
    expect(root.querySelector('#lv')?.textContent).toBe('7');
    expect(root.querySelector('#kills')?.textContent).toContain('18');
    expect(root.querySelector('#zeny-text')?.textContent).toContain('420 z');
    expect(root.querySelector('#chest-cost')?.textContent).toContain('寶箱 57 z');
    expect(root.querySelector('#weather')?.textContent).toBe('早晨 · 晴朗');
  });

  it('已接受的祭壇詛咒顯示在計時旁', async () => {
    const fixture = await render({ level: 3, curses: ['frenzy', 'drought'] });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud']);
    fixture.detectChanges();
    const chips = [...fixture.nativeElement.querySelectorAll('[data-testid="hud-curse"]')] as HTMLElement[];
    expect(chips.map(chip => chip.textContent?.trim())).toEqual(['☠ 狂暴', '☠ 枯竭']);
  });

  it('沒有詛咒時不顯示詛咒標籤', async () => {
    const fixture = await render({ level: 3 });
    expect(fixture.nativeElement.querySelector('[data-testid="hud-curse"]')).toBeNull();
  });

  it('相同小地圖不重繪，標題仍能更新，方向、寶箱、怪物、縮放與尺寸改變會重繪', async () => {
    const context = {
      clearRect: vi.fn(), beginPath: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(),
      rotate: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
      stroke: vi.fn(), rect: vi.fn(), arc: vi.fn(),
    };
    const draw = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(context as unknown as CanvasRenderingContext2D);
    try {
      const map = {
        width: 400, height: 400, playerX: 200, playerY: 200, facingX: 0, facingY: 1,
        imageUrl: '', areaName: '原野', coordX: 10, coordY: 10, dots: [], chests: [],
      };
      const fixture = await render({ minimap: map });
      const root: HTMLElement = fixture.nativeElement;
      /** 模擬下一次取樣。每次建立新物件，測試畫面內容相同時的處理。 */
      const update = (minimap: BattleHudView['minimap']) => {
        fixture.componentRef.setInput('view', { ...view(), minimap });
        fixture.detectChanges();
      };
      update({ ...map, areaName: '廣場', dots: [], chests: [] });
      expect(root.querySelector('#minimap-name')?.textContent).toBe('廣場');
      expect(context.clearRect).toHaveBeenCalledTimes(1);
      update({ ...map, facingY: -1 });
      expect(context.clearRect).toHaveBeenCalledTimes(2);
      const chest = { ...map, facingY: -1, chests: [{ x: 10, y: 15 }] };
      update(chest);
      expect(context.clearRect).toHaveBeenCalledTimes(3);
      const boss = { ...chest, dots: [{ x: 15, y: 35, kind: 'mvp' as const }] };
      update(boss);
      update({ ...boss, dots: [{ ...boss.dots[0]! }], chests: [{ ...chest.chests[0]! }] });
      expect(context.clearRect).toHaveBeenCalledTimes(4);
      root.querySelector<HTMLButtonElement>('[data-zoom="in"]')!.click();
      expect(context.clearRect).toHaveBeenCalledTimes(5);
      Object.defineProperty(root.querySelector('.mm-canvas'), 'clientWidth', { value: 100 });
      update({ ...boss });
      expect(context.clearRect).toHaveBeenCalledTimes(6);
    } finally {
      draw.mockRestore();
    }
  });

  it('顯示底部武器分隔線與 4 個空槽、角色腳下血條、小地圖標題座標與 DPS／本局素質鈕', async () => {
    const fixture = await render({
      skills: [{ id: 'atk_sword', nameKey: 'Ataque', icon: '', cooldownMs: 0, maxCooldownMs: 1000, isBasic: true, level: 1 }],
      maxSkills: 4,
      dpsOpen: true,
      playerBar: { x: 640, y: 420, scale: 1.2, hpRatio: 0.2 },
      runItemSlotViews: [emptySlot('potion', 'battle.ui.potion')],
      minimap: {
        width: 12800, height: 12800, playerX: 6400, playerY: 6400, facingX: 0, facingY: 1,
        imageUrl: '', areaName: '普隆德拉原野', coordX: 200, coordY: 200, dots: [], chests: [],
      },
    });
    const root: HTMLElement = fixture.nativeElement;
    let dpsClicks = 0;
    let statsClicks = 0;
    fixture.componentInstance.toggleDps.subscribe(() => dpsClicks++);
    fixture.componentInstance.runStats.subscribe(() => statsClicks++);

    expect(root.querySelector('.slot-sep')).toBeTruthy();
    expect(root.querySelectorAll('[data-testid="skill-empty"]')).toHaveLength(4);
    expect(root.querySelector('[data-testid="cd-atk_sword"] .lvl')?.textContent).toBe('1');
    expect(root.querySelector('#player-bar .pb-fill')?.classList.contains('low')).toBe(true);
    expect(root.querySelector('#minimap .ro-title')?.textContent).toContain('普隆德拉原野 (200, 200)');

    const dpsBtn = root.querySelector<HTMLButtonElement>('#dps-toggle')!;
    expect(dpsBtn.classList.contains('on')).toBe(true);
    expect(dpsBtn.getAttribute('aria-pressed')).toBe('true');
    dpsBtn.click();
    expect(dpsClicks).toBe(1);

    root.querySelector<HTMLButtonElement>('#run-stats-btn')!.click();
    expect(statsClicks).toBe(1);
  });

  it('基本武器格在無目標 150ms 重試期保持就緒且不顯示冷卻數字，僅 >=950ms 顯示倒數秒數', async () => {
    const fixture = await render({
      skills: [
        { id: 'atk_sword', nameKey: 'Ataque', icon: '', cooldownMs: 150, maxCooldownMs: 900, isBasic: true, level: 1 },
        { id: 'bash', nameKey: 'skill.bash.name', icon: '', cooldownMs: 950, maxCooldownMs: 3000, isBasic: false, level: 2 },
      ],
    });
    const root: HTMLElement = fixture.nativeElement;
    const basic = root.querySelector<HTMLElement>('[data-testid="cd-atk_sword"]')!;
    expect(basic.classList.contains('basic')).toBe(true);
    expect(basic.classList.contains('ready')).toBe(true);
    expect(basic.querySelector('.cdt')).toBeNull();

    const bash = root.querySelector<HTMLElement>('[data-testid="cd-bash"]')!;
    expect(bash.classList.contains('ready')).toBe(false);
    expect(bash.querySelector('.cdt')?.textContent).toBe('1');
  });

  it('玩家無擴充異常狀態時不顯示狀態列；有狀態時顯示圖示、倒數與無障礙名稱，並支援四語系', async () => {
    const empty = await render({ playerStatuses: [] });
    expect(empty.nativeElement.querySelector('[data-testid="hud-player-statuses"]')).toBeNull();
    TestBed.resetTestingModule();

    const fixture = await render({
      playerStatuses: [
        { id: 'silence', labelKey: 'hud.status.silence', iconUrl: 'assets/icons/pr_lexdivina.png' },
        { id: 'poison', labelKey: 'hud.status.poison', iconUrl: 'assets/icons/tf_poison.png',
          countdown: { ratio: .5, expiring: false } },
        { id: 'curse', labelKey: 'hud.status.curse', iconUrl: 'assets/icons/curse_breathless.png',
          countdown: { ratio: .2, expiring: true }, stacks: 2 },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    const root: HTMLElement = fixture.nativeElement;

    const statusBar = root.querySelector('[data-testid="hud-player-statuses"]');
    expect(statusBar).toBeTruthy();
    expect(statusBar?.parentElement?.id).toBe('basic-info');
    expect(root.querySelector('.hud > battle-hud-stats-button')).toBeTruthy();
    expect(root.querySelector<HTMLElement>('[data-status="poison"] .status-sweep')?.style
      .getPropertyValue('--status-remaining')).toBe('0.5');
    expect(root.querySelector('[data-status="poison"] .status-stacks')).toBeNull();
    expect(root.querySelector('[data-status="curse"].status-debuff.status-expiring .status-stacks')?.textContent).toBe('2');

    // 驗證四語系（zh-TW / en / es / ja）皆正確翻譯
    await translate.setLocale('zh-TW');
    fixture.detectChanges();
    expect(root.querySelector('.silence-label')?.textContent).toBe('沉默');
    expect(root.querySelector('[data-status="poison"]')?.getAttribute('aria-label')).toBe('中毒');
    expect(root.querySelector('[data-status="curse"]')?.getAttribute('aria-label')).toBe('詛咒');

    await translate.setLocale('en');
    fixture.detectChanges();
    expect(root.querySelector('[data-status="poison"]')?.getAttribute('aria-label')).toBe('Poison');
    expect(root.querySelector('[data-status="curse"]')?.getAttribute('aria-label')).toBe('Curse');

    await translate.setLocale('es');
    fixture.detectChanges();
    expect(root.querySelector('[data-status="poison"]')?.getAttribute('aria-label')).toBe('Envenenado');
    expect(root.querySelector('[data-status="curse"]')?.getAttribute('aria-label')).toBe('Maldito');

    await translate.setLocale('ja');
    fixture.detectChanges();
    expect(root.querySelector('[data-status="poison"]')?.getAttribute('aria-label')).toBe('毒');
    expect(root.querySelector('[data-status="curse"]')?.getAttribute('aria-label')).toBe('呪い');
  });
});

describe('BattleHudComponent 冷卻圈逐幀更新', () => {
  it('paintCooldowns 直接更新冷卻圈比例，不必等 HUD 重新整理', async () => {
    await TestBed.configureTestingModule({ imports: [BattleHudComponent] }).compileComponents();
  await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'monster', 'equipment']);
    const fixture = TestBed.createComponent(BattleHudComponent);
    fixture.componentRef.setInput('view', view());
    fixture.detectChanges();
    /** 讀取這一幀的比例，避免整個 HUD 重建掩蓋未更新的冷卻圈。 */
    const sweep = (): string =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.cd[data-cd="bash"]')!.style.getPropertyValue('--p');

    fixture.componentInstance.paintCooldowns([{ id: 'bash', cooldownMs: 500, maxCooldownMs: 1000 }]);
    expect(sweep()).toBe('0.5000');
    fixture.componentInstance.paintCooldowns([{ id: 'bash', cooldownMs: 483, maxCooldownMs: 1000 }]);
    expect(sweep()).toBe('0.4830');

    const updated = view();
    fixture.componentRef.setInput('view', {
      ...updated, skills: [{ ...updated.skills[0]!, id: 'new-slot' }],
    });
    fixture.detectChanges();
    const bar = fixture.nativeElement.querySelector('battle-hud-bottom-bar') as HTMLElement;
    const next = bar.querySelector<HTMLElement>('.cd[data-cd="new-slot"]')!;
    const query = vi.spyOn(bar, 'querySelector');
    fixture.componentInstance.paintCooldowns([
      { id: 'bash', cooldownMs: 10, maxCooldownMs: 1000 },
      { id: 'new-slot', cooldownMs: 250, maxCooldownMs: 1000 },
    ]);
    expect(next.style.getPropertyValue('--p')).toBe('0.2500');
    expect(query).not.toHaveBeenCalled();
  });
});
