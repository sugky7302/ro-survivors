import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSkillTags } from '@game/skills';
import type { BattleState } from '@game';
import { TranslateService } from '@web/adapters/locale';
import { localeFixtureTranslator, useLocaleFixtures } from '@web/adapters/locale/testing';
import { RoomExpedition, type RoomChoice, type RoomReward } from '../model/room-expedition';
import { acceptsBoost, roomBoostTags } from '../model/room-tracks';
import { RoomOverlayComponent } from './room-overlay.component';

useLocaleFixtures();

/** 直接開啟房間獎勵以驗證按鈕和鍵盤。領獎後回到原地選門，不啟動場景。 */
async function openReward(reward: RoomReward, choices?: readonly RoomChoice[], setupBoss?: (run: RoomExpedition) => void) {
  TestBed.configureTestingModule({ imports: [RoomOverlayComponent] });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  await i18n.preloadDomains(['skill', 'equipment', 'battle', 'hud', 'talent', 'stage']);
  const run = new RoomExpedition(['coldbolt', 'firebolt', 'fire_wall'], { designated: ['coldbolt'], banished: [] });
  const roomCombat = {
    kind: 'fight', index: 0, centerX: 320, centerY: 320, cleared: true, remaining: 0, radius: 256,
    layout: { theme: 'field', tileSize: 64, rows: ['#D#D#D#', '#.....#', '#.....#', '#.....#', '###E###'] },
  } as const;
  if (reward === 'expand') {
    // 交給遠征的王房流程判斷先擴充、直接覺醒，或已無合法獎勵。
    run.route.set([1, 2, 5, 9, 13]);
    run.cleared.set(4);
    setupBoss?.(run);
    run.observe({ roomCombat: { ...roomCombat, kind: 'boss', index: 4 }, loot: { zeny: 0 } } as unknown as BattleState);
  } else {
    // 依實際落點移動，等本房寶箱落地後再拾取。
    for (const elapsedMs of [0, 400]) {
      run.observe({
        roomCombat, phase: 'running', player: elapsedMs ? run.chest : { x: 320, y: 320 }, loot: { zeny: 0 }, wave: { elapsedMs },
      } as unknown as BattleState);
    }
    expect(run.screen()).toBe('choose');
  }
  // 第一房固定為技能。其他房型只替換獎勵，沿用同一套領取及回到選門的流程。
  if (choices) {
    run.reward.set(reward);
    run.choices.set(choices);
  }
  const proceed = vi.spyOn(run, 'proceed');
  vi.useFakeTimers();
  const fixture = TestBed.createComponent(RoomOverlayComponent);
  fixture.componentRef.setInput('run', run);
  fixture.componentRef.setInput('state', { phase: 'running', player: { name: '測試', level: 3, hp: 9, maxHp: 10, skills: [] } });
  const next = vi.fn();
  fixture.componentInstance.nextRoom.subscribe(next);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  return { root, fixture, run, proceed, next };
}

describe('房間獎勵沿用升級選單', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('稀有房直接顯示三張優秀強化卡，點選即解鎖出口', async () => {
    const choices = ['quick', 'burst', 'giant'].map(id => ({
      offer: { kind: 'boost' as const, id, level: 2, name: 'skill.roomTracks.' + id,
        description: 'skill.roomTracks.' + id + 'Info', params: {} }, cost: 0,
    }));
    const { root, run, fixture } = await openReward('chest', choices);
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    const cards = root.querySelectorAll<HTMLButtonElement>('.pk-card');
    expect(cards).toHaveLength(3);
    expect([...cards].map(card => card.closest('.pk-slot')?.getAttribute('data-quality'))).toEqual(['1', '1', '1']);
    expect(cards[1].textContent).toContain('優秀 · Lv.2');
    expect([...cards].map(card => [...card.querySelectorAll('.pk-tag')].map(tag => tag.textContent))).toEqual([
      ['所有技能'], ['傷害技能', '不含還擊踢'], ['範圍技能'],
    ]);
    expect(root.querySelector('[data-choice=unlock]')).toBeNull();
    cards[1].click();
    expect(run.exitReady()).toBe(true);
    expect(run.picked()).toBe(choices[1]);
    expect(run.wallet()).toBe(0);
  });

  it.each([
    ['1', [4, 3, 4]], ['2', [3, 4, 4]], ['3', [3, 3, 2, 4]],
  ] as const)('擴充面板可按 %s 選卡一次，動畫期間保持原格數', async (key, expected) => {
    const { root, fixture, run, proceed } = await openReward('expand');
    const cards = [...root.querySelectorAll<HTMLButtonElement>('#pk-cards .pk-card')];
    expect(cards.map(card => card.querySelector('.pk-name')?.textContent)).toEqual(['擴充第 1 軌', '擴充第 2 軌', '新增第 3 軌']);
    expect(cards.map(card => card.querySelector('.pk-sub')?.textContent)).toEqual(['3 格 → 4 格', '3 格 → 4 格', '0 格 → 2 格']);
    expect(cards.map(card => card.querySelector('img')?.getAttribute('src'))).toEqual([
      'icons/room-tracks/extend-1.svg', 'icons/room-tracks/extend-2.svg', 'icons/room-tracks/new.svg',
    ]);
    expect(root.querySelector('#pk-title')?.textContent).toContain('擴充軌道');
    window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    expect(run.screen()).toBe('choose');
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    fixture.detectChanges();
    expect(run.tracks.rows().map(row => row.capacity)).toEqual(expected);
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(run.screen()).toBe('checkpoint');
    expect(root.querySelector('[data-settle]')).toBeTruthy();
  });

  it.each([[6, 4, 3], [6, 6, 4], [6, 6, 6]])('滿軌會略過，保留未滿軌的編號與格數 %i/%i/%i', async (a, b, c) => {
    const { root, fixture, run } = await openReward('expand', undefined, current => {
      current.tracks.rows.set([a, b, c, 4].map(capacity => ({ capacity, cards: [] })));
    });
    const cards = root.querySelectorAll<HTMLButtonElement>('#pk-cards .pk-card');
    expect(cards).toHaveLength([a, b, c].filter(n => n < 6).length);
    if (!cards.length) {
      expect(run.screen()).toBe('checkpoint');
      return;
    }
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
    expect(run.screen()).toBe('choose');
    const last = cards[cards.length - 1]!;
    expect(last.querySelector('.pk-name')?.textContent).toBe('擴充第 3 軌');
    expect(last.querySelector('.pk-sub')?.textContent).toBe(`${c} 格 → ${c + 1} 格`);
    last.click();
    fixture.detectChanges();
    expect(run.tracks.rows().map(row => row.capacity)).toEqual([a, b, c + 1, 4]);
    expect(run.screen()).toBe('checkpoint');
  });

  it('滿級技能在擴充後仍可覺醒，完成後才進入區域結算', async () => {
    const { root, fixture, run } = await openReward('expand', undefined, current => {
      const cold = current.tracks.offers('skill')[0];
      for (let level = 1; level <= 5; level++) current.tracks.take(cold);
    });
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.pk-card[data-choice="new"]')!.click();
    fixture.detectChanges();
    expect(run.reward()).toBe('awaken');
    expect(run.choices().map(choice => choice.offer?.awakening)).toEqual(['echo', 'rapid']);
    expect(root.querySelector('level-up-picker')).toBeNull();
    root.querySelector<HTMLButtonElement>('[data-choice="coldbolt"]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[data-room-next]')!.click();
    fixture.detectChanges();
    expect(run.tracks.active()[0].awakening).toBe('echo');
    expect(run.screen()).toBe('checkpoint');
  });

  it.each(['zh-TW', 'en', 'ja', 'es', 'pt-BR'] as const)('%s 顯示稀有房費用、卡片等級及擴充格數', locale => {
    const t = localeFixtureTranslator(locale);
    for (const id of ['spread', 'burst', 'giant', 'quick', 'onHit']) {
      for (const key of roomBoostTags(id)!) {
        expect(t(key)).not.toContain('skill.roomTracks.');
        expect(t(key)).not.toMatch(/\d|%|SP/);
        if (locale !== 'zh-TW') expect(t(key)).not.toContain('技能');
      }
    }
    expect(t('battle.rooms.chestPrice', { n: 10 })).toContain('10 z');
    expect(t('battle.rooms.fine')).toContain('2');
    const params = { row: 2, before: 4, slots: 5 };
    expect(t('skill.roomTracks.expand', params)).toContain('2');
    expect(t('skill.roomTracks.new')).toContain('3');
    expect(t('skill.roomTracks.capacity', params)).toMatch(/4.*→.*5/u);
    for (const key of ['extendHint', 'newHint']) {
      const text = t('skill.roomTracks.' + key);
      expect(text).not.toContain('skill.roomTracks.');
      if (locale !== 'zh-TW') expect(text).not.toContain('軌道');
    }
  });

  it('先顯示指定技能，動畫期間不接受誤觸，數字鍵只領一次並回到選門', async () => {
    const { root, fixture, run, proceed, next } = await openReward('skill');
    expect(root.querySelector('#pk-title')?.textContent).toContain(TestBed.inject(TranslateService).t('battle.rooms.skill'));
    expect(root.querySelectorAll('#pk-cards.pk-sized .pk-card')).toHaveLength(3);
    const first = root.querySelector<HTMLButtonElement>('.pk-card')!;
    expect(first.dataset['choice']).toBe('coldbolt');
    expect(first.textContent).toContain('Lv.1');
    expect(first.querySelector('.pk-card-kind')?.textContent).toBe(TestBed.inject(TranslateService).t('skill.picker.types.multiTarget'));
    expect(first.querySelector('.pk-tags')).toBeNull();
    expect(root.querySelector('#pk-bar')).toBeNull();
    first.click();
    expect(run.picked()).toBeNull();
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    first.click();
    expect(run.tracks.active()[0]?.id).toBe('coldbolt');
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
    expect(run.screen()).toBe('doors');
  });

  it.each(['spread', 'burst', 'giant', 'quick', 'onHit'])('選牌和軌道使用同一份 %s 強化圖示', async id => {
    const { root, fixture } = await openReward('boost', [{
      offer: { id, kind: 'boost', name: 'skill.roomTracks.' + id, description: 'skill.roomTracks.' + id + 'Info', params: {} },
      cost: 0,
    }]);
    vi.advanceTimersByTime(550);
    fixture.detectChanges();
    const face = root.querySelector<HTMLButtonElement>('.pk-card')!;
    expect([...face.querySelectorAll('.pk-tag.ro-skill-tag')].map(tag => tag.textContent))
      .toEqual(roomBoostTags(id)!.map(key => TestBed.inject(TranslateService).t(key)));
    const icon = face.querySelector<HTMLImageElement>('.pk-art img')!.getAttribute('src');
    expect(icon).toBe(`icons/room-boost/${id}.svg`);
    face.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('app-room-tracks .toggle')!.click();
    fixture.detectChanges();
    expect(root.querySelector<HTMLImageElement>('.cell img')!.getAttribute('src')).toBe(icon);
  });

  it('材料按卡片順序領取，不要求再按繼續', async () => {
    const choices = (['str', 'dex', 'int'] as const).map(material => ({ material, cost: 0 }));
    const { root, fixture, run, next } = await openReward('material', choices);
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    for (const [id, effect] of [['str', '近戰物理攻擊'], ['dex', '遠程物理攻擊'], ['int', '魔法攻擊']]) {
      const card = root.querySelector<HTMLElement>(`.pk-card[data-choice="${id}"]`)!;
      expect(card.querySelector('.pk-sub')?.textContent).toContain('取得 2 個詞綴碎片與 2 個鋁');
      const details = card.querySelector('.pk-details')!.textContent;
      expect(details).toContain('鑄造 T1 詞綴並穿戴後');
      expect(details).toContain(id.toUpperCase() + ' +1～2');
      expect(details).toContain(effect);
    }
    root.querySelector<HTMLButtonElement>('.pk-card[data-choice="dex"]')!.click();
    expect(run.prizes).toEqual([choices[1]]);
    expect(next).not.toHaveBeenCalled();
    expect(run.screen()).toBe('doors');
    expect(root.querySelector('[data-room-next]')).toBeNull();
  });

  it('裝備沿用實物圖示和品質，依點選的卡片保留對應裝備', async () => {
    const choices = [2102, 2262, 2404].map((itemId, quality) => ({
      equipment: { uid: 'room-' + itemId, itemId, quality, cards: [] }, cost: 0,
    }));
    const { root, fixture, run, next } = await openReward('gear', choices);
    fixture.componentRef.setInput('manifest', {
      icons: {}, items: Object.fromEntries(choices.map(({ equipment }) =>
        [equipment.itemId, { icon: 'items/' + equipment.itemId + '.png' }])),
    });
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    const card = root.querySelector<HTMLButtonElement>('.pk-card[data-choice="2404"]')!;
    expect(card.closest('.pk-slot')?.getAttribute('data-quality')).toBe('2');
    // 共用圖示可切換高畫質素材，兩種來源都必須指向同一件裝備。
    expect(card.querySelector('img')?.getAttribute('src')).toMatch(/\/2404\.(?:webp|png)$/);
    card.click();
    expect(run.prizes).toEqual([choices[2]]);
    expect(next).not.toHaveBeenCalled();
  });

  it('軌道滿格時保留可整理和略過的入口，不直接發出進房要求', async () => {
    const { root, fixture, run, next } = await openReward('skill');
    vi.spyOn(run.tracks, 'take').mockReturnValue(false);
    vi.advanceTimersByTime(500);
    root.querySelector<HTMLButtonElement>('.pk-card')!.click();
    fixture.detectChanges();
    expect(next).not.toHaveBeenCalled();
    expect(root.querySelector('app-room-tracks')).toBeTruthy();
    expect(root.querySelector('[data-room-next]')).toBeTruthy();
  });

  it('顯示正式戰鬥的角色造型，不重建角色或丟失等級', async () => {
    const { root, fixture } = await openReward('shop', [{ item: 'heal', cost: 5 }]);
    const portrait = 'data:image/png;base64,AA==';
    fixture.componentRef.setInput('portraitUrl', portrait);
    fixture.detectChanges();
    expect(root.querySelector<HTMLImageElement>('.ro-player-portrait #hud-portrait')?.src).toBe(portrait);
    expect(root.querySelector('[data-testid=hud-level]')?.textContent).toContain('3');
  });

  it('商品房仍顯示售價和離開按鈕', async () => {
    const { root } = await openReward('shop', [{ item: 'heal', cost: 5 }]);
    expect(root.querySelector('level-up-picker')).toBeNull();
    expect(root.querySelector('[data-choice="heal"]')?.textContent).toContain('5 z');
    expect(root.querySelector<HTMLButtonElement>('[data-choice="heal"]')?.disabled).toBe(true);
    expect(root.querySelector('[data-room-next]')).toBeTruthy();
  });
});

it('標籤區分適用的技能條件，不以投射物標籤代替方向與目標規則', () => {
  expect(roomBoostTags('spread')!.map(key => localeFixtureTranslator('zh-TW')(key))).toEqual(['可增方向或目標']);
  expect(getSkillTags('retreat')).toContain('projectile');
  expect(acceptsBoost('retreat', 'spread')).toBe(false);
  expect(acceptsBoost('bash', 'spread')).toBe(true);
  expect(acceptsBoost('coldbolt', 'giant')).toBe(false);
  expect(acceptsBoost('counter_kick', 'giant')).toBe(true);
  expect(acceptsBoost('counter_kick', 'onHit')).toBe(false);
  expect(acceptsBoost('counter_kick', 'burst')).toBe(false);
  expect(acceptsBoost('blessing', 'burst')).toBe(false);
  expect(acceptsBoost('blessing', 'onHit')).toBe(true);
  expect(acceptsBoost('blessing', 'quick')).toBe(true);
  expect(roomBoostTags('unknown')).toBeUndefined();
});
