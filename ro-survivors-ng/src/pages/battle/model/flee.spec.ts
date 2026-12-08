import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { ChatLog } from '@entities/chat-log';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { TranslateService } from '@shared/lib/i18n';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@shared/lib/storage';

import { recordBattleChat } from './battle-chat-log';
import { createBattleSimulator } from './battle-simulator';

useLocaleFixtures();

/** 建立可重現哥布林王逃跑事件的戰鬥。 */
function initSim() {
  const sim = createBattleSimulator();
  const character = createCharacter(
    { name: 'FleeTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'flee-test', createdAt: 1, characters: [] },
  );
  sim.init({
    character,
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
  });
  return sim;
}

/** 將哥布林王放在低於逃跑門檻的血量。 */
function spawnFleeingKing(sim: ReturnType<typeof createBattleSimulator>): void {
  sim.spawnTestMonster({ defId: 'goblin_king', x: 1500, y: 1500, tier: 'mvp' });
  // spawnTestMonster 會把 maxHp 設成 hp；測試直接改內部怪物的 hp（maxHp 保持定義值 2475000）。
  const internal = sim as unknown as { monsters: Array<{ defId: string; hp: number }> };
  const king = internal.monsters.find((m) => m.defId === 'goblin_king');
  if (king) king.hp = 1;
}

describe('goblin_king 低血逃跑的公告與音效（原作 Co.killEnemy）', () => {
  it('哥布林王逃跑以語言 key 發佈，聊天沿用名稱與台詞原稿', async () => {
    const sim = initSim();
    spawnFleeingKing(sim);
    sim.step(50, { moveX: 0, moveY: 0 });
    const events = sim.drainEvents();
    const announce = events.find((e) => e.type === 'announce');
    expect(announce).toBeDefined();
    expect(announce).toMatchObject({
      key: 'battle.ui.nameLine',
      args: {
        name: 'monster.goblinKing.announcementName',
        line: 'monster.goblinKing.fleeLine',
      },
    });

    // 隔離聊天頁籤偏好，避免其他測試選中的頻道隱藏逃跑公告。
    TestBed.configureTestingModule({ providers: [{
      provide: LOCAL_STORAGE_PORT,
      useValue: { keys: () => [], read: () => null, write: vi.fn(), remove: vi.fn() } satisfies StoragePort,
    }] });
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['battle', 'monster']);
    await i18n.setLocale('zh-TW');
    const chat = TestBed.inject(ChatLog);
    recordBattleChat(chat, events, i18n);
    const message = chat.linesForTab().find(({ key }) => key === 'battle.ui.nameLine');
    expect(message?.args).toEqual({
      name: 'Goblin King',
      line: '¡Bah! Quedaos con esa chatarra... ¡El rey de los goblins volverá, y entonces os arrepentiréis!',
    });
  });

  it('逃跑時不播死亡音效（無 sfx）', () => {
    const sim = initSim();
    spawnFleeingKing(sim);
    sim.step(50, { moveX: 0, moveY: 0 });
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'sfx')).toBe(false);
  });
});

describe('怪物死亡音效（原作 dieSounds）', () => {
  it('一般怪物死亡發出對應音效（poring → poring_die）', () => {
    const sim = initSim();
    sim.spawnTestMonster({ defId: 'poring', x: 1250, y: 1200 });
    let heardDeathSound = false;
    for (let i = 0; i < 60 && !heardDeathSound; i++) {
      sim.step(50, { moveX: 0, moveY: 0 });
      heardDeathSound = sim.drainEvents().some((event) => event.type === 'sfx' && event.sound === 'poring_die');
    }
    expect(heardDeathSound).toBe(true);
  });
});
