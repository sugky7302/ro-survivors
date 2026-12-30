import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { CHARACTER_STORAGE_KEY } from '@game/characters';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { TranslateService } from '@web/adapters/locale';
import { expect, it, onTestFinished, vi } from 'vitest';
import { ROOM_TRIAL_TOWN } from '../model/room-trial';
import { TownComponent } from './town.component';

useLocaleFixtures();

/** 隔離存檔並略過場景載入，僅驗證城鎮與隊長的實際視窗切換。 */
async function trialTown(created: boolean) {
  const hero = {
    id: 'trial-hero', slot: 0, name: 'Mage', job: 'mage', level: 5, jobLevel: 10,
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 }, record: {},
  };
  const map = new Map<string, string>([[CHARACTER_STORAGE_KEY, JSON.stringify([hero])]]);
  const storage: StoragePort = {
    keys: () => [...map.keys()], read: key => map.get(key) ?? null,
    write: (key, value) => map.set(key, value), remove: key => map.delete(key),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: ROOM_TRIAL_TOWN, useValue: true },
      provideRouter([]), { provide: LOCAL_STORAGE_PORT, useValue: storage },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ characterId: hero.id, roomDeparture: created ? '1' : '0' }) } } },
    ],
  });
  vi.spyOn(TownComponent.prototype, 'ngAfterViewInit').mockResolvedValue();
  // 測試環境未提供原生對話框操作，離開案例時還原原型。
  for (const [method, open] of [['showModal', true], ['close', false]] as const) {
    const prototype = HTMLDialogElement.prototype;
    const original = Object.getOwnPropertyDescriptor(prototype, method);
    Object.defineProperty(prototype, method, {
      configurable: true, value: function (this: HTMLDialogElement) { this.open = open; },
    });
    onTestFinished(() => {
      if (original) Object.defineProperty(prototype, method, original);
      else Reflect.deleteProperty(prototype, method);
    });
  }
  await TestBed.inject(TranslateService).preloadDomains(['plaza', 'character', 'job', 'stage', 'npc']);
  const fixture = TestBed.createComponent(TownComponent);
  fixture.detectChanges();
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  return { root, fixture };
}

it('試玩僅在建角後自動打開隊長', async () => {
  const { root } = await trialTown(true);
  expect(root.querySelector('ro-room-captain')).toBeTruthy();
});

it('回城可先配點，角色與城鎮只保留基礎等級，仍可按出發找到隊長', async () => {
  const { root, fixture } = await trialTown(false);
  expect(root.querySelector('ro-room-captain')).toBeNull();
  expect(root.querySelectorAll('.town-level')).toHaveLength(1);
  root.querySelector<HTMLButtonElement>('#lobby-char')!.click();
  fixture.detectChanges();
  expect(root.querySelector('.cp-header [data-points=talents]')).toBeNull();
  expect(root.querySelector('ro-character-header')?.textContent).not.toContain('Job Lv');
  expect(root.querySelectorAll('ro-character-header [role=tab]')).toHaveLength(6);
  root.querySelector<HTMLButtonElement>('ro-character-header [data-points=stats]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('ro-stats-tab')).toBeTruthy();
  fixture.componentInstance['closeWindow']();
  fixture.detectChanges();
  root.querySelector<HTMLButtonElement>('.trial-depart')!.click();
  fixture.detectChanges();
  expect(root.querySelector('ro-room-captain')).toBeTruthy();
});
