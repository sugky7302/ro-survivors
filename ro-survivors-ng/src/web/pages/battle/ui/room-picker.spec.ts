import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BattleState } from '@game';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { RoomExpedition, type RoomChoice, type RoomReward } from '../model/room-expedition';
import { RoomOverlayComponent } from './room-overlay.component';

useLocaleFixtures();

/** 直接開啟房間獎勵以驗證按鈕和鍵盤。領獎後回到原地選門，不啟動場景。 */
async function openReward(reward: RoomReward, choices?: readonly RoomChoice[]) {
  TestBed.configureTestingModule({ imports: [RoomOverlayComponent] });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  await i18n.preloadDomains(['skill', 'equipment', 'battle', 'hud', 'talent', 'stage']);
  const run = new RoomExpedition(['coldbolt', 'firebolt', 'fire_wall'], { designated: ['coldbolt'], banished: [] });
  const roomCombat = {
    kind: 'fight', index: 0, centerX: 320, centerY: 320, cleared: true, remaining: 0, radius: 256,
    layout: { theme: 'field', tileSize: 64, rows: ['#D#D#D#', '#.....#', '#.....#', '#.....#', '###E###'] },
  } as const;
  // 依實際落點移動，等本房寶箱落地後再拾取。
  for (const elapsedMs of [0, 400]) {
    run.observe({
      roomCombat, phase: 'running', player: elapsedMs ? run.chest : { x: 320, y: 320 }, loot: { zeny: 0 }, wave: { elapsedMs },
    } as unknown as BattleState);
  }
  expect(run.screen()).toBe('choose');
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

  it('先顯示指定技能，動畫期間不接受誤觸，數字鍵只領一次並回到選門', async () => {
    const { root, fixture, run, proceed, next } = await openReward('skill');
    expect(root.querySelector('#pk-title')?.textContent).toContain(TestBed.inject(TranslateService).t('battle.rooms.skill'));
    expect(root.querySelectorAll('#pk-cards.pk-sized .pk-card')).toHaveLength(3);
    const first = root.querySelector<HTMLButtonElement>('.pk-card')!;
    expect(first.dataset['choice']).toBe('coldbolt');
    expect(first.textContent).toContain('Lv.1');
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
