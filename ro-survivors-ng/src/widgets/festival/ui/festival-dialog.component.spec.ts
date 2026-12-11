import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { festivalCosmeticIds, type CosmeticCollection } from '@entities/cosmetics';
import { AssetManifestService } from '@shared/lib/assets';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import {
  FESTIVAL_BALL_IDS,
  FESTIVAL_FRAGMENT_IDS,
  FESTIVAL_HISTORY_STORAGE_KEY,
  FESTIVAL_INCENSE_COSTS,
  FESTIVAL_INCENSE_ID,
  FESTIVAL_REEL_STOP_INDEX,
  FestivalDialogComponent,
  type FestivalChangeEvent,
  type FestivalPlayEvent,
} from '../index';

function createDialog(
  materials: Record<number, number>,
  owned: readonly number[] = [],
) {
  const storage = createBrowserStorage(() => sessionStorage);
  TestBed.configureTestingModule({
    imports: [FestivalDialogComponent],
    providers: [
      { provide: LOCAL_STORAGE_PORT, useValue: storage },
      { provide: AssetManifestService, useValue: { manifest: () => null, load: () => Promise.resolve(null) } },
    ],
  });
  const fixture = TestBed.createComponent(FestivalDialogComponent);
  fixture.componentRef.setInput('stash', normalizeAccountStash({ materials }));
  fixture.componentRef.setInput('gearScore', 470);
  fixture.componentRef.setInput('cosmetics', { owned: [...owned], worn: {} } satisfies CosmeticCollection);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, storage };
}

afterEach(() => sessionStorage.clear());

describe('FestivalDialogComponent', () => {
  it('裝備分數不足時鎖住出發但保留祭典操作', () => {
    const { fixture, component } = createDialog({ [FESTIVAL_INCENSE_ID]: 1 });
    const play = vi.fn();
    component.playFestival.subscribe(play);
    fixture.componentRef.setInput('gearScore', 469);
    fixture.detectChanges();
    component.onPlayFestival();
    expect(play).not.toHaveBeenCalled();
    fixture.componentRef.setInput('gearScore', 470);
    fixture.detectChanges();
    component.onPlayFestival();
    expect(play).toHaveBeenCalledWith({ stageId: 'louyang', useIncense: false });
  });
  it('可離線操作扭蛋／收藏／香火三分頁，抽獎寫入本機紀錄並顯示停格捲軸', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { fixture, component, storage } = createDialog({
      [FESTIVAL_BALL_IDS[0]]: 3,
      [FESTIVAL_FRAGMENT_IDS[2]]: FESTIVAL_INCENSE_COSTS[2],
      [FESTIVAL_INCENSE_ID]: 1,
    });

    const changes: FestivalChangeEvent[] = [];
    const plays: FestivalPlayEvent[] = [];
    component.stateChanged.subscribe((ev) => changes.push(ev));
    component.playFestival.subscribe((ev) => plays.push(ev));

    // 1. 轉蛋分頁：單抽
    component.onRoll(0, 1);
    fixture.detectChanges();
    expect(changes).toHaveLength(1);
    expect(changes[0]!.stash.materials[FESTIVAL_BALL_IDS[0]]).toBe(2);
    expect(component.revealSlots()).toHaveLength(1);
    const slot = component.revealSlots()[0]!;
    expect(slot.cells[FESTIVAL_REEL_STOP_INDEX]?.itemId).toBe(slot.draw.itemId);
    expect(storage.read(FESTIVAL_HISTORY_STORAGE_KEY)).toContain(String(slot.draw.itemId));

    // 2. 收藏分頁：顯示全部節慶外觀池
    component.activeTab.set('col');
    fixture.detectChanges();
    expect(component.poolIds(0).length).toBe(festivalCosmeticIds(0).length);

    // 3. 香火分頁：合成 1 支香火
    component.activeTab.set('inc');
    fixture.detectChanges();
    component.onCraftIncense(2, 1);
    fixture.detectChanges();
    expect(changes).toHaveLength(2);
    expect(changes[1]!.stash.materials[FESTIVAL_INCENSE_ID]).toBe(2);
    expect(component.lastCrafted()).toBe(1);

    // 4. 勾選點香並出發洛陽關卡
    component.useIncense.set(true);
    component.onPlayFestival();
    expect(plays).toEqual([{ stageId: 'louyang', useIncense: true }]);

    // 全程不發起任何後端 API 呼叫
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
