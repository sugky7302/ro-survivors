import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';

import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { normalizeAccountStash } from '@game/inventory';
import { createBattleSimulator, DEFAULT_DIFFICULTY, type BattleInitConfig } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

it.each([
  { kind: '付費', draw: 0.5, paid: 30, text: '寶箱已存入「升級」' },
  { kind: '免費', draw: 0, paid: 0, text: '免費寶箱！已存入「升級」' },
])('繁中語系拾取 $kind 寶箱時顯示存入升級的訊息', async ({ draw, paid, text }) => {
  const translate = TestBed.inject(TranslateService);
  await translate.setLocale('zh-TW');
  await translate.preloadDomains(['battle']);

  const config: BattleInitConfig = {
    character: createCharacter(
      { name: 'Tester', job: 'merchant', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'banked-chest-test', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: { ...DEFAULT_DIFFICULTY, bank: 1 },
    rng: () => draw,
    testInitialTalentEffects: { 'merchant.0.zeny_slow': 1 },
  };
  const sim = createBattleSimulator();
  sim.init(config);
  const snapshot = sim.toSnapshot(0);
  sim.fromSnapshot({
    ...snapshot,
    zeny: 100,
    pickups: [{ kind: 'chest', x: snapshot.player.x, y: snapshot.player.y, value: 0 }],
  }, config);
  sim.drainEvents();
  sim.step(50, { moveX: 0, moveY: 0 });

  expect(sim.getState().loot).toMatchObject({ chestsOpened: 1, zeny: 100 - paid });
  const messages = sim.drainEvents().flatMap(event =>
    event.type === 'loot_message' ? [translate.t(event.key, event.args)] : [],
  );
  expect(messages).toEqual([text]);
});
