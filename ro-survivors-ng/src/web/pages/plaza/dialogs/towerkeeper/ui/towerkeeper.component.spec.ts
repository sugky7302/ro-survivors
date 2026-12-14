import { TestBed } from '@angular/core/testing';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@game/characters';
import { TOWER_BLOCKS, TOWER_RULES, createTowerProgress } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { expect, it, vi } from 'vitest';
import { TowerkeeperComponent } from './towerkeeper.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

async function setup() {
  const progress = { ...createTowerProgress(), best: 5, reached: 6, earned: 20, spent: 1, ups: { damage: 1 } };
  const character: CharacterV1 = {
    id: 'hero', slot: 0, name: 'Hero', job: 'swordsman', promotion: 'knight',
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 }, record: {}, endless: progress,
  };
  const records = new Map([
    [CHARACTER_STORAGE_KEY, JSON.stringify([character])],
    ['ro-survivors.selected-character.v1', character.id],
  ]);
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: {
    keys: () => [...records.keys()],
    read: (key: string) => records.get(key) ?? null,
    write: (key: string, value: string) => records.set(key, value),
    remove: (key: string) => records.delete(key),
  } }] });
  await TestBed.inject(TranslateService).preloadDomains(['tower', 'stage', 'skill']);
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  const fixture = TestBed.createComponent(TowerkeeperComponent);
  fixture.componentRef.setInput('progress', progress);
  fixture.componentRef.setInput('maxFloor', 20);
  fixture.componentRef.setInput('kafra', TOWER_RULES.resetKafra);
  fixture.componentRef.setInput('bestRecord', { characterId: 'hero', floor: 5, score: 35700, clearedAt: 123456 });
  fixture.componentRef.setInput('replays', [{ id: 'replay-1', floor: 5, score: 35700 }]);
  fixture.detectChanges();
  const element: HTMLElement = fixture.nativeElement;
  const click = (selector: string) => {
    element.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  };
  return { fixture, element, records, click };
}

it('塔守衛主頁保留四分頁、三張數據卡與各主題樓層', async () => {
  const { fixture, element, click } = await setup();
  expect(element.querySelectorAll('.tk-nav-card')).toHaveLength(4);
  expect(element.querySelector('.tk-banner')?.textContent).toContain('1 分鐘一層');
  expect([...element.querySelectorAll('.tk-chips dd')].map((value) => value.textContent?.trim())).toEqual(['35700', '5', '19']);
  expect(element.querySelectorAll('.tk-floor')).toHaveLength(TOWER_BLOCKS.length);
  expect(element.querySelectorAll('.tk-floor:not(:disabled)')).toHaveLength(2);
  expect(element.querySelector('.tk-floor')?.textContent).toContain('第 1–10 層');
  const enter = vi.fn();
  fixture.componentInstance.enterTower.subscribe(enter);
  click('.tk-floor:nth-child(2)');
  click('.tk-enter');
  expect(enter).toHaveBeenCalledExactlyOnceWith(11);
});

it('二轉塔用技能最多選五個，排除裝備不符的技能並寫回當前角色', async () => {
  const { element, records, click } = await setup();
  click('[data-tab="skills"]');
  expect(element.querySelector('.tk-count')?.textContent).toBe('0/5');
  expect(element.querySelector('[data-skill="shield_bash"]')).toBeNull();
  const skills = [...element.querySelectorAll<HTMLButtonElement>('[data-skill]')].map((button) => button.dataset['skill']!);
  expect(skills.length).toBeGreaterThan(5);
  for (const id of skills.slice(0, 5)) click(`[data-skill="${id}"]`);
  expect(element.querySelector('.tk-count')?.textContent).toBe('5/5');
  expect(element.querySelector<HTMLButtonElement>(`[data-skill="${skills[5]}"]`)?.disabled).toBe(true);
  expect(JSON.parse(records.get(CHARACTER_STORAGE_KEY)!)[0].endless.skills).toEqual(skills.slice(0, 5));
  click(`[data-skill="${skills[0]}"]`);
  expect(JSON.parse(records.get(CHARACTER_STORAGE_KEY)!)[0].endless.skills).toEqual(skills.slice(1, 5));
});

it('強化重置使用原作點數縮寫，排行榜分頁只顯示本機紀錄與重播', async () => {
  const { fixture, element, click } = await setup();
  const reset = vi.fn();
  const replay = vi.fn();
  fixture.componentInstance.reset.subscribe(reset);
  fixture.componentInstance.replay.subscribe(replay);
  click('[data-tab="upgrades"]');
  expect(element.querySelector('.tk-reset')?.textContent).toMatch(/重置強化\s+500\s+KP/);
  click('.tk-reset');
  expect(reset).toHaveBeenCalledOnce();
  click('[data-tab="records"]');
  expect(element.querySelector('.tk-best')?.textContent).toContain('35700');
  expect(element.querySelector('.tk-replays')?.textContent).toContain('本機重播');
  click('.tk-replay');
  expect(replay).toHaveBeenCalledExactlyOnceWith('replay-1');
});
