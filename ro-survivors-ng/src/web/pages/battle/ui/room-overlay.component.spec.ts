import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { RoomExpedition } from '../model/room-expedition';
import { RoomOverlayComponent } from './room-overlay.component';

useLocaleFixtures();

/** 模擬房間戰鬥畫面，由遠征模型判斷道具是否應消耗。 */
async function combatOverlay() {
  TestBed.configureTestingModule({ imports: [RoomOverlayComponent] });
  const locale = TestBed.inject(TranslateService);
  await locale.setLocale('zh-TW');
  await locale.preloadDomains(['battle', 'skill']);
  const run = new RoomExpedition(['coldbolt'], { designated: [], banished: [] });
  const state = {
    phase: 'running', wave: { elapsedMs: 5000 },
    roomCombat: { kind: 'fight', index: 0, remaining: 2, cleared: false },
    player: { name: '測試', level: 3, hp: 9, maxHp: 10, skills: [] },
  };
  const fixture = TestBed.createComponent(RoomOverlayComponent);
  fixture.componentRef.setInput('run', run);
  fixture.componentRef.setInput('state', state);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  return { fixture, root, run, state };
}

it('道具區獨立於技能列，兩格正方形按鈕下方各顯示名稱', async () => {
  const { root } = await combatOverlay();
  const supplies = root.querySelector<HTMLElement>('.supplies')!;
  expect(supplies.closest('app-room-tracks')).toBeNull();
  expect(supplies.querySelector('strong')?.textContent).toBe('道具');
  const buttons = [...supplies.querySelectorAll<HTMLButtonElement>('[data-supply]')];
  expect(buttons.map(button => button.dataset['supply'])).toEqual(['heal', 'freeze']);
  expect(buttons.map(button => button.nextElementSibling?.textContent)).toEqual(['回復', '冰凍']);
  for (const button of buttons) {
    expect(button.getAttribute('aria-label')).toBe(button.nextElementSibling?.textContent);
    expect(button.querySelector('img')?.draggable).toBe(false);
    expect(getComputedStyle(button).width).toBe('44px');
    expect(getComputedStyle(button).height).toBe('44px');
  }
});

it('保留原本的道具格編號，使用失敗不扣除，成功後空格無法再次觸發', async () => {
  const { fixture, root, run, state } = await combatOverlay();
  run.items.set(['speed', 'heal']);
  const clicks: number[] = [];
  fixture.componentInstance.useItem.subscribe(index => {
    clicks.push(index);
    run.use(index, item => item === 'speed');
  });
  fixture.detectChanges();
  root.querySelector<HTMLButtonElement>('[data-supply="heal"]')!.click();
  expect(run.items()).toEqual(['speed', 'heal']);
  root.querySelector<HTMLButtonElement>('[data-supply="speed"]')!.click();
  fixture.detectChanges();
  expect(run.items()).toEqual([null, 'heal']);
  const empty = root.querySelector<HTMLButtonElement>('[data-supply="empty"]')!;
  expect(empty.disabled).toBe(true);
  expect(empty.getAttribute('aria-label')).toBe('空格');
  expect(empty.querySelector('img')).toBeNull();
  empty.click();
  expect(clicks).toEqual([1, 0]);
  fixture.componentRef.setInput('state', { ...state, phase: 'paused' });
  fixture.detectChanges();
  expect(root.querySelector('.supplies')).toBeNull();
});

it('戰場、商店與替換選單共用局內道具插圖，高清圖失敗時保留同款小圖', async () => {
  const { fixture, root, run } = await combatOverlay();
  const heal = 'hd/runitems/v1/p_hp.webp';
  const freeze = 'hd/runitems/v1/e_area.webp';
  const speed = 'hd/runitems/v1/p_speed.webp';
  /** 只取指令實際載入的相對路徑，避免測試依賴瀏覽器的網址。 */
  const icons = (selector: string) => [...root.querySelectorAll(selector)].map(img => img.getAttribute('src'));
  expect(icons('[data-supply] img')).toEqual([heal, freeze]);
  root.querySelector('[data-supply="heal"] img')!.dispatchEvent(new Event('error'));
  fixture.detectChanges();
  expect(icons('[data-supply] img')).toEqual(['assets/runitems/p_hp.png', freeze]);

  // 保留兩個已裝備的道具，讓新買的加速藥水進入替換流程。
  run.reward.set('shop');
  run.screen.set('doors');
  fixture.detectChanges();
  // 同一個道具格切換至選門時沿用已載入的小圖，不重試失敗的高清資源。
  expect(icons('[data-supply] img')).toEqual(['assets/runitems/p_hp.png', freeze]);
  expect(root.querySelectorAll('[data-supply]:disabled')).toHaveLength(2);
  run.screen.set('choose');
  run.balance.set(10);
  run.choices.set([{ item: 'heal', cost: 5 }, { item: 'speed', cost: 5 }, { item: 'freeze', cost: 5 }]);
  fixture.detectChanges();
  expect(icons('[data-choice] img')).toEqual([heal, speed, freeze]);
  root.querySelector<HTMLButtonElement>('[data-choice="speed"]')!.click();
  fixture.detectChanges();
  expect(icons('[data-replace] img')).toEqual([heal, freeze]);
  root.querySelector<HTMLButtonElement>('[data-replace="0"]')!.click();
  fixture.detectChanges();
  expect(run.items()).toEqual(['speed', 'freeze']);
  expect(run.wallet()).toBe(5);
  run.screen.set('combat');
  fixture.detectChanges();
  expect(icons('[data-supply] img')).toEqual([speed, freeze]);
});

it('一間店可買多件，每件只扣一次，替換取消後不會標成售完', async () => {
  const { fixture, root, run, state } = await combatOverlay();
  const spot = { x: 300, y: 200 };
  const shop = { merchant: spot, smith: spot, dummy: spot, damage: 0, elapsedMs: 0, dps: 0, active: false, radius: 80 };
  run.screen.set('doors');
  run.shopping.set(true);
  run.reward.set('shop');
  run.exitReady.set(true);
  run.balance.set(20);
  run.items.set([null, null]);
  const deal = run.tracks.offers('skill', { market: true })[0];
  const boost = { ...run.tracks.offers('boost')[0], id: 'giant', level: 5,
    name: 'skill.roomTracks.giant', description: 'skill.roomTracks.giantInfo' };
  run.choices.set([
    { offer: deal, cost: 10 }, { offer: boost, cost: 8 },
    { item: 'heal', cost: 5 }, { item: 'speed', cost: 5 }, { item: 'freeze', cost: 5 },
  ]);
  fixture.componentRef.setInput('state', { ...state, roomCombat: {
    ...state.roomCombat, cleared: true, centerX: 300, centerY: 200, shop,
    layout: { rows: ['#D#D#D#', '#.....#', '###E###'], tileSize: 64, theme: 'field' },
  } });
  fixture.componentRef.setInput('scene', { projectPlayerFeet: (x: number, y: number) => ({ x, y, scale: 1 }) });
  fixture.detectChanges();
  fixture.detectChanges();
  const prices = [...root.querySelectorAll('.ware .price')].map(el => el.textContent!.trim());
  expect(prices).toEqual(['10 z', '8 z', '5 z', '5 z', '5 z']);
  expect(root.querySelector('[data-room-chest]')).toBeNull();
  expect(root.querySelectorAll('[data-door]')).toHaveLength(3);
  const stock = root.querySelectorAll<HTMLButtonElement>('[data-product]');
  stock[1].click();
  fixture.detectChanges();
  expect(root.querySelector('.offer-tags')?.textContent?.trim()).toBe('範圍技能');
  expect(root.querySelector('[data-offer] p')?.textContent).toContain('擴大技能範圍');
  stock[2].dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
  fixture.detectChanges();
  expect(root.querySelector('[data-offer]')?.textContent).toContain('40%');
  expect(root.querySelector('.offer-tags')).toBeNull();
  stock[3].click();
  fixture.detectChanges();
  expect(root.querySelector('[data-offer]')?.textContent).toContain('加速');
  expect(run.wallet()).toBe(20);
  const buy = root.querySelector<HTMLButtonElement>('[data-buy]')!;
  buy.click();
  buy.click();
  fixture.detectChanges();
  expect(run.wallet()).toBe(15);
  expect(run.items()).toEqual(['speed', null]);
  expect(root.querySelector('[data-buy]')).toBeNull();
  expect(root.querySelectorAll('.ware.sold')).toHaveLength(1);
  stock[4].click();
  fixture.detectChanges();
  root.querySelector<HTMLButtonElement>('[data-buy]')!.click();
  fixture.detectChanges();
  expect(run.items()).toEqual(['speed', 'freeze']);
  expect(run.wallet()).toBe(10);
  expect(root.querySelectorAll('.ware.sold')).toHaveLength(2);
  stock[2].click();
  fixture.detectChanges();
  root.querySelector<HTMLButtonElement>('[data-buy]')!.click();
  fixture.detectChanges();
  expect(run.replacing()?.item).toBe('heal');
  expect(run.wallet()).toBe(10);
  run.replacing.set(null);
  fixture.detectChanges();
  expect(root.querySelectorAll('.ware.sold')).toHaveLength(2);
  run.take(run.choices()[3]);
  expect(run.wallet()).toBe(10);
  expect(run.chooseDoor('skill')?.kind).toBe('fight');
  expect(run.shopping()).toBe(false);
  expect(run.purchased().size).toBe(0);
});

it('空 SP 仍顯示數字，石板只在附近顯示站定進度，滿血與使用後不再讀條', async () => {
  const { fixture, root, state } = await combatOverlay();
  /** 重送戰鬥快照模擬玩家靠近與離開石板。 */
  const update = (x: number, available: boolean, used: boolean) => {
    fixture.componentRef.setInput('state', {
      ...state, player: { ...state.player, x, y: 0, sp: 0, maxSp: 100 },
      roomCombat: { ...state.roomCombat, plate: { x: 0, y: 0, radius: 35, holdMs: 350, requiredMs: 700, used, available } },
    });
    fixture.detectChanges();
  };
  update(200, true, false);
  expect(root.querySelector('.mana b')?.textContent).toContain('SP 0 / 100');
  expect(root.querySelector('.healing')).toBeNull();
  update(20, true, false);
  expect(root.querySelector('progress')?.position).toBe(.5);
  update(0, false, false);
  expect(root.querySelector('.healing')?.textContent).toContain('HP 已滿');
  expect(root.querySelector('progress')).toBeNull();
  update(0, false, true);
  expect(root.querySelector('.healing')).toBeNull();
});

it('洞穴標題顯示層數，只有第五層使用最終結算提示', async () => {
  const { fixture, root, run } = await combatOverlay();
  run.area.set(1);
  run.screen.set('checkpoint');
  for (const floor of [1, 4, 5]) {
    run.floor.set(floor);
    fixture.detectChanges();
    expect(root.querySelector('.location')?.textContent).toContain(floor + 'F');
    expect(root.querySelector('[data-room-screen] p')?.textContent?.includes('月夜貓')).toBe(floor === 5);
  }
});

it('暫停後封鎖戰鬥列，選項只開啟設定，按繼續才要求恢復戰鬥', async () => {
  const { fixture, root, state } = await combatOverlay();
  const events: string[] = [];
  fixture.componentInstance.pause.subscribe(() => events.push('pause'));
  fixture.componentInstance.openOptions.subscribe(() => events.push('options'));
  expect(root.querySelector('[data-room-options]')).toBeNull();
  fixture.componentRef.setInput('state', { ...state, phase: 'paused' });
  fixture.detectChanges();
  expect(root.querySelector<HTMLElement>('.hud')!.inert).toBe(true);
  const options = root.querySelector<HTMLButtonElement>('[data-room-options]')!;
  expect(options.textContent?.trim()).toBe('選項');
  options.click();
  expect(events).toEqual(['options']);
  root.querySelector<HTMLButtonElement>('[data-room-resume]')!.click();
  expect(events).toEqual(['options', 'pause']);
});

it('預警保留操作提示，畫面不再以網頁圓形覆蓋角色', async () => {
  const { fixture, root, state } = await combatOverlay();
  const warning = { x: 2000, y: 2180, radius: 64, durationMs: 1350, remainingMs: 800 };
  fixture.componentRef.setInput('state', { ...state, roomCombat: { ...state.roomCombat, warning } });
  fixture.detectChanges();
  expect(root.querySelector('.warn')).toBeNull();
  expect(root.querySelector('.advice')?.textContent?.trim()).toBe(TestBed.inject(TranslateService).translate('battle.rooms.jump'));
});

it('詛咒圖示跟隨負面狀態，暫停不扣時，刷新不重複，消失時不殘留', async () => {
  const { fixture, root, state } = await combatOverlay();
  await TestBed.inject(TranslateService).preloadDomains(['hud']);
  fixture.componentRef.setInput('hudStatuses', [
    { id: 'curse', labelKey: 'hud.status.curse', iconUrl: 'assets/icons/curse_breathless.png' },
    { id: 'speed', isBuff: true, labelKey: 'hud.runTooltip.effect.speed', iconUrl: 'assets/icons/al_incagi.png' },
  ]);
  /** 固定狀態採樣，僅更新戰鬥快照以驗證倒數與過期。 */
  const update = (remainingMs: number, phase = 'running') => {
    fixture.componentRef.setInput('state', { ...state, phase, player: {
      ...state.player, statuses: remainingMs ? [{ id: 'curse', remainingMs }] : [],
    } });
    fixture.detectChanges();
  };
  update(5940);
  expect(root.querySelectorAll('.timed-statuses [data-status]')).toHaveLength(1);
  expect(root.querySelector('[data-status=curse] img')?.getAttribute('src')).toContain('curse_breathless.png');
  expect(root.querySelector('[data-status=curse]')?.textContent).toContain('詛咒');
  expect(root.querySelector('.timed-statuses time')?.textContent).toBe('6 秒');
  update(2100);
  update(2100, 'paused');
  expect(root.querySelector('.timed-statuses time')?.textContent).toBe('2.1 秒');
  update(5940);
  expect(root.querySelectorAll('[data-status=curse]')).toHaveLength(1);
  expect(root.querySelector('.timed-statuses time')?.textContent).toBe('6 秒');
  update(0);
  expect(root.querySelector('.timed-statuses')).toBeNull();
});


it('心神凝聚與詛咒並列，刷新、暫停、過門和到期均依戰鬥快照更新', async () => {
  const { fixture, root, state } = await combatOverlay();
  await TestBed.inject(TranslateService).preloadDomains(['hud']);
  const focus = { id: 'agiDex', isBuff: true, labelKey: 'skill.concentration.name', iconUrl: 'assets/icons/ac_concentration.png' };
  fixture.componentRef.setInput('hudStatuses', [
    focus, { ...focus }, { id: 'curse', labelKey: 'hud.status.curse', iconUrl: 'assets/icons/curse_breathless.png' },
    { ...focus, id: 'speed', labelKey: 'hud.runTooltip.effect.speed' }, { ...focus, id: 'charges' },
  ]);
  /** 模擬 HUD 尚未取到新資料時，角色增益的續期與清房狀態。 */
  const update = (remainingMs: number, phase = 'running', cleared = false) => {
    const buff = { id: 'agiDex', remainingMs, durationMs: 10000, stacks: 1, value: .12 };
    fixture.componentRef.setInput('state', {
      ...state, phase, roomCombat: { ...state.roomCombat, cleared },
      player: { ...state.player, statuses: cleared ? [] : [{ id: 'curse', remainingMs: 2200 }],
        buffs: [buff, { ...buff, id: 'speed', remainingMs: 0 }, { ...buff, id: 'charges', remainingMs: Number.MAX_SAFE_INTEGER }] },
    });
    fixture.detectChanges();
  };
  update(4210);
  expect(root.querySelectorAll('.timed-statuses [data-status]')).toHaveLength(2);
  expect(root.querySelector('.debuff b')?.textContent).toBe('詛咒');
  const icon = root.querySelector('.buff[data-status="agiDex"]')!;
  expect(icon.querySelector('b')?.textContent).toBe('心神凝聚');
  expect(icon.querySelector('img')?.getAttribute('src')).toContain('ac_concentration.png');
  expect(icon.querySelector('time')?.textContent).toBe('4.3 秒');
  update(4210, 'paused');
  expect(icon.querySelector('time')?.textContent).toBe('4.3 秒');
  update(9999);
  expect(root.querySelectorAll('.buff')).toHaveLength(1);
  expect(icon.querySelector('time')?.textContent).toBe('10 秒');
  update(1, 'running', true);
  expect(root.querySelector('.debuff')).toBeNull();
  expect(icon.querySelector('time')?.textContent).toBe('0.1 秒');
  update(0, 'running', true);
  expect(root.querySelector('.timed-statuses')).toBeNull();
});
