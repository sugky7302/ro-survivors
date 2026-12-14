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

  it('HP 低於 25% 時 HP 條加上 low（原作 k<25）', async () => {
    const low = await render({ hp: 24, maxHp: 100 });
    expect(low.nativeElement.querySelector('[data-testid="hud-hp"]').classList.contains('low')).toBe(true);
    TestBed.resetTestingModule();
    const ok = await render({ hp: 25, maxHp: 100 });
    expect(ok.nativeElement.querySelector('[data-testid="hud-hp"]').classList.contains('low')).toBe(false);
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

  it('df() 依六個固定槽位順序顯示品質、+等級、空格與鎖定說明', async () => {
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
      emptySlot('deity', 'battle.ui.artifact'),
      {
        ...emptySlot('skill', 'battle.ui.deityChosenOnReachingLvN'),
        state: 'locked', nameArgs: { n: 20 },
      },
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
      'potion', 'elixir', 'blessing', 'dish', 'deity', 'skill',
    ]);
    expect(slots[0].classList.contains('r3')).toBe(true);
    expect(slots[0].querySelector('img')?.getAttribute('src')).toBe('assets/items/501.png');
    expect(slots[0].querySelector('.lvl')?.textContent).toBe('+2');
    expect(slots[1].classList.contains('empty')).toBe(true);
    expect(slots[1].textContent?.trim()).toBe('+');
    expect(slots[1].title).toBe('秘藥');
    expect(slots[2].querySelector('.lvl')?.textContent).toBe('+0');
    expect(slots[5].matches('div.locked')).toBe(true);
    expect(slots[5].textContent?.trim()).toBe('🔒');
    expect(slots[5].title).toBe('神祇：達到 Lv 20 時選擇');
  });

  it('df() 的待選神祇槽顯示可按的 !，按一下輸出 pickDeity，隱藏時移除整格', async () => {
    const pendingSlot: RunItemSlotHudView = {
      ...emptySlot('skill', 'skill.picker.chooseDeity'), state: 'pending',
    };
    const baseSlots = [emptySlot('potion', 'battle.ui.potion')];
    const fixture = await render({ runItemSlotViews: [...baseSlots, pendingSlot] });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'monster', 'equipment']);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const picks: void[] = [];
    fixture.componentInstance.pickDeity.subscribe((value) => picks.push(value));
    const pending = root.querySelector<HTMLButtonElement>('button.pending[data-slot="skill"]')!;
    expect(pending.title).toBe('選擇你的神祇');
    expect(pending.getAttribute('aria-label')).toBe(pending.title);
    expect(pending.textContent?.trim()).toBe('!');
    pending.click();
    expect(picks).toEqual([undefined]);

    fixture.componentRef.setInput('view', {
      ...view(), runItemSlotViews: [...baseSlots, { ...pendingSlot, state: 'hidden' }],
    } satisfies BattleHudView);
    fixture.detectChanges();
    expect(root.querySelector('[data-slot="skill"]')).toBeNull();
    expect(root.querySelectorAll('.run-slot')).toHaveLength(1);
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

  it('聖靈召喚的靈魂充能顯示在技能格左下角，和右下角的等級分開', async () => {
    const fixture = await render({
      skills: [
        { id: 'soul_strike', nameKey: 'skill.soulStrike.name', icon: '', cooldownMs: 0, maxCooldownMs: 3500, level: 5, soulCharge: 3 },
        { id: 'bash', nameKey: 'skill.bash.name', icon: '', cooldownMs: 0, maxCooldownMs: 3000, level: 2 },
      ],
    });
    const root: HTMLElement = fixture.nativeElement;
    const soul = root.querySelector<HTMLElement>('[data-testid="cd-soul_strike"]')!;
    const badge = soul.querySelector<HTMLElement>('.soul-charge')!;
    expect(badge.textContent?.trim()).toBe('3');
    expect(badge.getAttribute('data-soul-charge')).toBe('soul_strike');
    expect(badge.getAttribute('title')).toBeTruthy();
    // 等級徽章與充能徽章分開存在。
    expect(soul.querySelector('.lvl')?.textContent?.trim()).toBe('5');
    expect(root.querySelector('[data-testid="cd-bash"] .soul-charge')).toBeNull();
  });

  it('沒有充能時不顯示技能格的充能徽章', async () => {
    const fixture = await render({
      skills: [{ id: 'soul_strike', nameKey: 'skill.soulStrike.name', icon: '', cooldownMs: 0, maxCooldownMs: 3500, level: 5 }],
    });
    expect(fixture.nativeElement.querySelector('.soul-charge')).toBeNull();
  });

  it('玩家無擴充異常狀態時不顯示狀態列；有狀態時顯示圖示、倒數與無障礙名稱，並支援四語系', async () => {
    const empty = await render({ playerStatuses: [] });
    expect(empty.nativeElement.querySelector('[data-testid="hud-player-statuses"]')).toBeNull();
    TestBed.resetTestingModule();

    const fixture = await render({
      playerStatuses: [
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
    expect(statusBar?.nextElementSibling?.classList.contains('hud-map-controls')).toBe(true);
    expect(root.querySelector<HTMLElement>('[data-status="poison"] .status-sweep')?.style
      .getPropertyValue('--status-remaining')).toBe('0.5');
    expect(root.querySelector('[data-status="poison"] .status-stacks')).toBeNull();
    expect(root.querySelector('[data-status="curse"].status-debuff.status-expiring .status-stacks')?.textContent).toBe('2');

    // 驗證四語系（zh-TW / en / es / ja）皆正確翻譯
    await translate.setLocale('zh-TW');
    fixture.detectChanges();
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

  it('靈魂充能在狀態列顯示圖示與層數，層數變動時重建元素以重播動畫', async () => {
    const fixture = await render({
      playerStatuses: [
        { id: 'soulCharge', labelKey: 'hud.status.soulCharge', iconUrl: 'assets/icons/mg_soulstrike.png', stacks: 2, isBuff: true, animateOnStackChange: true },
      ],
    });
    const root: HTMLElement = fixture.nativeElement;
    const badge = root.querySelector<HTMLElement>('[data-status="soulCharge"]')!;
    expect(badge.querySelector('.status-icon')?.getAttribute('src')).toBe('assets/icons/mg_soulstrike.png');
    expect(badge.querySelector('.status-sweep')).toBeNull();
    expect(badge.querySelector('.status-stacks')?.textContent).toBe('2');
    expect(badge.classList.contains('status-pop')).toBe(true);
    expect(badge.classList.contains('status-debuff')).toBe(false);
    expect(badge.getAttribute('data-stacks')).toBe('2');

    await TestBed.inject(TranslateService).setLocale('zh-TW');
    fixture.detectChanges();
    expect(badge.getAttribute('aria-label')).toBe('靈魂充能');
  });

  it('靈魂充能 0 層時不顯示狀態列', async () => {
    const fixture = await render({ playerStatuses: [] });
    expect(fixture.nativeElement.querySelector('[data-testid="hud-player-statuses"]')).toBeNull();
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
