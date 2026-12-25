import { TestBed } from '@angular/core/testing';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@game/characters';
import { TOWER_BLOCKS, TOWER_RULES, createTowerProgress } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { expect, it, vi } from 'vitest';
import { TowerkeeperComponent } from './towerkeeper.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

/** 以合成角色、帳戶點數和重播建立可操作的塔樓視窗。 */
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
  await TestBed.inject(TranslateService).preloadDomains(['tower', 'stage', 'monster', 'skill', 'global']);
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  const fixture = TestBed.createComponent(TowerkeeperComponent);
  fixture.componentRef.setInput('progress', progress);
  fixture.componentRef.setInput('maxFloor', 20);
  fixture.componentRef.setInput('kafra', TOWER_RULES.resetKafra);
  fixture.componentRef.setInput('bestRecord', { characterId: 'hero', floor: 5, score: 35700, clearedAt: 123456 });
  fixture.componentRef.setInput('replays', [{ id: 'replay-1', floor: 5, score: 35700 }]);
  fixture.detectChanges();
  const element: HTMLElement = fixture.nativeElement;
  const dialog = element.querySelector<HTMLDialogElement>('.tk-reset-dialog');
  if (dialog) {
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };
  }
  const click = (selector: string) => {
    element.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  };
  return { fixture, element, records, click };
}

it('樓層頁以四個可鍵盤切換的頁籤呈現六區、最佳場次與實際樓層時限', async () => {
  const { fixture, element, click } = await setup();
  const tabs = [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['樓層', '技能', '強化', '紀錄']);
  expect(element.querySelector('.tk-best-summary')?.textContent).toContain('35,700');
  expect(element.querySelectorAll('.tk-floor')).toHaveLength(TOWER_BLOCKS.length);
  expect(element.querySelectorAll('.tk-floor:not(:disabled)')).toHaveLength(2);
  expect(element.querySelector('.tk-floor')?.textContent).toContain('第 1–10 層');
  const floor = element.querySelector<HTMLInputElement>('input[type="number"]')!;
  floor.value = '10';
  floor.dispatchEvent(new Event('input'));
  fixture.detectChanges();
  expect(element.querySelector('.tk-floor-time')?.textContent).toContain('120');
  tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  fixture.detectChanges();
  expect(tabs[1].getAttribute('aria-selected')).toBe('true');
  tabs[0].click();
  fixture.detectChanges();
  expect(element.querySelector<HTMLInputElement>('input[type="number"]')?.value).toBe('10');
  const enter = vi.fn();
  fixture.componentInstance.enterTower.subscribe(enter);
  click('.tk-floor:nth-child(2)');
  click('.tk-enter');
  expect(enter).toHaveBeenCalledExactlyOnceWith(11);
});

it('二轉塔用技能最多選五個，排除裝備不符的技能並寫回當前角色', async () => {
  const { element, records, click } = await setup();
  click('[role="tab"]:nth-child(2)');
  expect(element.querySelector('.tk-count')?.textContent).toBe('0/5');
  expect(element.querySelector('[data-skill="shield_bash"]')).toBeNull();
  const skills = [...element.querySelectorAll<HTMLButtonElement>('[data-skill]')].map((button) => button.dataset['skill']!);
  expect(skills.length).toBeGreaterThan(5);
  expect(element.querySelector(`[data-skill="${skills[0]}"]`)?.textContent).toContain('可選');
  for (const id of skills.slice(0, 5)) click(`[data-skill="${id}"]`);
  expect(element.querySelector('.tk-count')?.textContent).toBe('5/5');
  expect(element.querySelector(`[data-skill="${skills[0]}"]`)?.textContent).toContain('已選');
  expect(element.querySelector<HTMLButtonElement>(`[data-skill="${skills[5]}"]`)?.disabled).toBe(true);
  expect(JSON.parse(records.get(CHARACTER_STORAGE_KEY)!)[0].endless.skills).toEqual(skills.slice(0, 5));
  click(`[data-skill="${skills[0]}"]`);
  expect(JSON.parse(records.get(CHARACTER_STORAGE_KEY)!)[0].endless.skills).toEqual(skills.slice(1, 5));
});

it('顯示分組與重置報價，取消時保留點數，確認後才請求重置', async () => {
  const { fixture, element, click } = await setup();
  const reset = vi.fn();
  fixture.componentInstance.reset.subscribe(reset);
  click('[role="tab"]:nth-child(3)');
  expect(element.querySelectorAll('.tk-upgrade-group')).toHaveLength(4);
  expect(element.querySelectorAll('.tk-upgrade')).toHaveLength(20);
  click('.tk-reset');
  const confirm = element.querySelector('.tk-reset-dialog')!;
  expect(confirm.textContent).toContain('返還 1 塔點數');
  expect(confirm.textContent).toContain('500 卡普拉點數');
  expect(confirm.textContent).toContain('餘額 0');
  expect(reset).not.toHaveBeenCalled();
  click('.tk-reset-cancel');
  expect(reset).not.toHaveBeenCalled();
  click('.tk-reset');
  click('.tk-reset-confirm');
  expect(reset).toHaveBeenCalledOnce();
});

it('樓層頁依遊戲資料顯示首領、配技與強化，切換區域時更新首領', async () => {
  const { element, click } = await setup();
  const challenge = () => element.querySelector('.tk-challenge')?.textContent?.replace(/\s+/g, ' ');
  expect(element.querySelector('.tk-floor')?.textContent).toContain('波利之王');
  expect(challenge()).toContain('波利之王');
  expect(challenge()).toContain('第 10 層');
  expect(challenge()).toContain('0/5');
  expect(challenge()).toContain('19');
  click('.tk-floor:nth-child(2)');
  expect(challenge()).toContain('黃金蟲');
  expect(challenge()).toContain('第 20 層');
  click('[role="tab"]:nth-child(2)');
  const skill = element.querySelector<HTMLButtonElement>('[data-skill]:not(:disabled)')!;
  const name = skill.querySelector('b')!.textContent!.trim();
  click(`[data-skill="${skill.dataset['skill']}"]`);
  click('[role="tab"]:first-child');
  expect(challenge()).toContain('1/5');
  expect(challenge()).toContain(name);
});

it('紀錄分頁區分可播放場次和仍保留的角色最佳樓層', async () => {
  const { fixture, element, click } = await setup();
  const replay = vi.fn();
  fixture.componentInstance.replay.subscribe(replay);
  click('[role="tab"]:nth-child(4)');
  expect(element.querySelector('.tk-best')?.textContent).toContain('35,700');
  expect(element.querySelector('.tk-replays')?.textContent).toContain('本機重播');
  click('.tk-replay');
  expect(replay).toHaveBeenCalledExactlyOnceWith('replay-1');
  fixture.componentRef.setInput('replays', []);
  fixture.componentRef.setInput('bestRecord', undefined);
  fixture.detectChanges();
  expect(element.querySelector('.tk-best')?.textContent).toContain('第 5 層');
  expect(element.querySelector('.tk-replays')?.textContent).toContain('尚無本機重播');
});
