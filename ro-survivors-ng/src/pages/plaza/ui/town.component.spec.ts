import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY } from '@entities/account-stash';
import { CHARACTER_STORAGE_KEY, normalizeCharacter, type CharacterV1 } from '@entities/character';
import { COSMETICS_STORAGE_KEY } from '@entities/cosmetics';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { RunSnapshotV1 } from '@entities/run-session';
import { RunProgress } from '@features/run-progress';
import { MenuAudio } from '@features/settings';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { TownComponent } from './town.component';

const hero: CharacterV1 = {
  id: 'town-test', slot: 0, name: 'Town Test', job: 'swordsman',
  look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 }, record: {},
};

function setup(snapshot: RunSnapshotV1 | null = null) {
  const storage = createBrowserStorage(() => sessionStorage);
  storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
  storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 700 }));
  storage.write(COSMETICS_STORAGE_KEY, JSON.stringify({ owned: [5016], worn: {} }));
  const run = { read: vi.fn(() => snapshot), discard: vi.fn(() => snapshot) };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]), { provide: LOCAL_STORAGE_PORT, useValue: storage },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ characterId: hero.id }) } } },
      { provide: MenuAudio, useValue: { playUi: vi.fn() } },
      { provide: RunProgress, useValue: run },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(TownComponent);
  return { town: fixture.componentInstance, storage, navigate, run };
}

afterEach(() => sessionStorage.clear());

describe('TownComponent', () => {
  it('使用儲存介面的倉庫和外觀，角色變更後重新讀取', () => {
    const { town, storage } = setup();
    expect(town['stash']().kafra).toBe(700);
    expect(town['cosmetics']().owned).toContain(5016);
    const character = { ...normalizeCharacter(hero), look: { ...hero.look, cloth: 2 } };
    town['saveChange']({ character });
    expect(town['activeCharacter']()?.look.cloth).toBe(2);
    expect(storage.read(CHARACTER_STORAGE_KEY)).toContain('"cloth":2');
  });

  it.each([
    ['vendor', 'shop'], ['petkeeper', 'petkeeper'], ['stylist', 'cosmetics'], ['chronicle', 'achievements'],
  ])('將 %s 接到 %s 視窗', (npc, window) => {
    const { town } = setup();
    town['interactNpc'](npc);
    expect(town['activeWindow']()).toBe(window);
    town['closeWindow']();
    expect(town['activeWindow']()).toBeNull();
  });

  it('依固定路由規格出征', () => {
    const { town, navigate } = setup();
    town['launchStage']({ stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY });
    expect(navigate).toHaveBeenCalledWith(['/battle'], { queryParams: { stageId: 'prontera', characterId: hero.id } });
  });

  it('在續玩和捨棄時套用各自的關卡', () => {
    const snapshot: RunSnapshotV1 = {
      v: 1, stage: 'sewer', time: 65, charExp: { base: 25 }, player: { x: 100, y: 100 },
      slots: [], passives: [], passiveRank: [], runItems: [], runLoot: [], runCards: [], weapons: [], bosses: [], pickups: [],
    };
    const { town, navigate, run } = setup(snapshot);
    const launch = { stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY };

    town['launchStage'](launch);
    expect(town['activeWindow']()).toBe('suspended');
    expect(navigate).not.toHaveBeenCalled();
    town['resumeRun']();
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], { queryParams: { stageId: 'sewer', characterId: hero.id, resume: 1 } });

    town['launchStage'](launch);
    town['discardRun']();
    expect(run.discard).toHaveBeenCalledWith(hero.id);
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], { queryParams: { stageId: 'prontera', characterId: hero.id } });
  });
});
