import { TestBed } from '@angular/core/testing';
import { normalizeCharacter, type Character } from '@game/characters';
import { ACHIEVEMENT_STORAGE_KEY } from '@game/inventory';
import { huntLevel } from '@game/stages';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { expect, it, vi } from 'vitest';
import { RoomCaptainComponent } from './room-captain.component';

useLocaleFixtures();

/** 使用記憶體存檔與實際角色正規化流程，避免測試改寫瀏覽器的進度。 */
function captain() {
  const values = new Map<string, string>();
  const storage: StoragePort = {
    read: key => values.get(key) ?? null,
    write: (key, value) => values.set(key, value),
    keys: () => [...values.keys()],
    remove: key => values.delete(key),
  };
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
  const fixture = TestBed.createComponent(RoomCaptainComponent);
  const root: HTMLElement = fixture.nativeElement;
  const initial = normalizeCharacter({
    id: 'mage', name: 'Mage', slot: 0, job: 'mage', record: {},
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
  });
  /** 模擬城鎮將當前角色寫回後重新載入。 */
  const show = (hero: Character) => {
    fixture.componentRef.setInput('character', normalizeCharacter(hero));
    fixture.detectChanges();
  };
  fixture.componentInstance.loadoutChanged.subscribe(show);
  show(initial);
  /** 點選後同步畫面，確保下一次點擊取得新格數。 */
  const click = (selector: string) => {
    root.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  };
  return { fixture, root, click, show, initial, values };
}

it('可不指定技能直接出發，只有普隆德拉入口和四種難度', () => {
  const { fixture, root, click } = captain();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  expect(root.querySelectorAll('[data-level]')).toHaveLength(4);
  click('[data-action=setup]');
  click('[data-level=hell6]');
  click('[data-action=confirm]');
  expect(launch).toHaveBeenCalledWith(expect.objectContaining({ stageId: 'prontera', isStory: false }));
  expect(huntLevel(launch.mock.calls[0][0].difficulty)).toBe('hell6');
});

it('法師解鎖五格後可以放逐五招並出發，第六招維持停用', () => {
  const { fixture, root, click } = captain();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  const banned = ['firebolt', 'lightning', 'soul_strike', 'napalm', 'fire_wall'];
  click('[data-action=setup]');
  for (const id of banned) {
    click('[data-unlock=banished]');
    click(`[data-skill=${id}] [data-kind=banished]`);
  }
  expect(fixture.componentInstance.character().expedition?.banished).toEqual(banned);
  expect(root.querySelector<HTMLButtonElement>('[data-skill=coldbolt] [data-kind=banished]')!.disabled).toBe(true);
  click('[data-action=confirm]');
  expect(launch).toHaveBeenCalledOnce();
});

it('跨角色共用試玩格數，免費調整保留指定順序，已指定的技能不能再放逐', () => {
  const { fixture, root, click, show, initial, values } = captain();
  click('[data-action=setup]');
  click('[data-unlock=designated]');
  click('[data-unlock=designated]');
  click('[data-unlock=banished]');
  const balance = values.get(ACHIEVEMENT_STORAGE_KEY);
  click('[data-skill=coldbolt] [data-kind=designated]');
  click('[data-skill=firebolt] [data-kind=designated]');
  expect(root.querySelector<HTMLButtonElement>('[data-skill=firebolt] [data-kind=banished]')!.disabled).toBe(true);
  click('[data-skill=lightning] [data-kind=banished]');
  const mage = fixture.componentInstance.character();
  expect(mage.expedition).toMatchObject({ designated: ['coldbolt', 'firebolt'], banished: ['lightning'] });
  show({ ...initial, id: 'second' });
  click('[data-skill=firebolt] [data-kind=designated]');
  expect(fixture.componentInstance.character().expedition?.designated).toEqual(['firebolt']);
  show(mage);
  click('[data-skill=coldbolt] [data-kind=designated]');
  expect(fixture.componentInstance.character().expedition).toMatchObject({ designated: ['firebolt'], banished: ['lightning'] });
  expect(values.get(ACHIEVEMENT_STORAGE_KEY)).toBe(balance);
});

it('預覽國際或尚未解鎖的斐揚後，難度與技能仍可從原野出發', () => {
  const { fixture, root, click } = captain();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  const button = root.querySelector<HTMLButtonElement>('[data-action=confirm]')!;
  for (const preview of ['nav button:nth-child(2)', '[data-location=payon_cave]']) {
    click('nav button:first-child');
    click(preview);
    expect(button.disabled).toBe(true);
    click('[data-action=setup]');
    expect(button.disabled).toBe(false);
    expect(root.querySelector('[data-floor="1"][aria-pressed=true]')).toBeTruthy();
    click('[data-action=confirm]');
    expect(launch).toHaveBeenLastCalledWith(expect.objectContaining({ stageId: 'prontera', roomFloor: 1 }));
  }
  expect(launch).toHaveBeenCalledTimes(2);
});

it('預覽未開放地點不會覆蓋斐揚的起始樓層，返回世界地圖也保留選擇', () => {
  const { fixture, root, click, show, initial } = captain();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  show({ ...initial, stagesCleared: ['prontera'] });
  click('[data-location=payon_cave]');
  click('[data-floor="5"]');
  click('[data-location=sewer]');
  click('[data-action=confirm]');
  expect(launch).not.toHaveBeenCalled();
  click('[data-action=setup]');
  expect(root.querySelector('[data-floor="5"][aria-pressed=true]')).toBeTruthy();
  click('[data-action=confirm]');
  expect(launch).toHaveBeenCalledWith(expect.objectContaining({ stageId: 'payon_cave', roomFloor: 5 }));
  click('nav button:first-child');
  expect(root.querySelector('[data-location=payon_cave][aria-pressed=true]')).toBeTruthy();
});

it('斐揚需先通關原野，未開放地點即使有紀錄也不能出發', () => {
  const { fixture, root, click, show, initial } = captain();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  click('[data-location=payon_cave]');
  click('[data-action=confirm]');
  expect(launch).not.toHaveBeenCalled();
  show({ ...initial, stagesCleared: ['prontera', 'sewer'] });
  expect(root.querySelectorAll('[data-floor]')).toHaveLength(5);
  click('[data-floor="5"]');
  click('[data-action=confirm]');
  expect(launch).toHaveBeenCalledWith(expect.objectContaining({ stageId: 'payon_cave', roomFloor: 5 }));
  click('[data-location=sewer]');
  click('[data-action=confirm]');
  expect(launch).toHaveBeenCalledTimes(1);
  click('[data-location=prontera_field]');
  click('[data-action=confirm]');
  expect(launch).toHaveBeenLastCalledWith(expect.objectContaining({ stageId: 'prontera', roomFloor: 1 }));
});
