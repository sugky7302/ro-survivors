import { expect, it, vi } from 'vitest';
import { bossAtomHandlers } from '../bosses/atoms';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../characters';
import { DEFAULT_DIFFICULTY } from '../difficulty';
import { normalizeAccountStash } from '../inventory/account-stash';
import { prepareExpedition } from '../modes/expedition/entry';
import { startExpedition } from '../modes/expedition/start';
import type { DefaultBattleSimulator } from './battle-simulator';

const hero = createCharacter({
  name: '探索者', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'lab', createdAt: 1, characters: [] });
const idle = { moveX: 0, moveY: 0 };

function prepare(gearScore = 550, mvpsDefeated = ['dark_lord', 'doppelganger', 'timeholder'], level = 99) {
  return prepareExpedition({
    stageId: 'biolab_b1', gearScore, character: { ...hero, level, mvpsDefeated },
    stash: normalizeAccountStash(), difficulty: DEFAULT_DIFFICULTY, resuming: false, expandedContent: false,
  });
}

function lab(): DefaultBattleSimulator {
  return startExpedition(prepare()!, {
    seed: 9, debugEvents: true, walkGrid: null, isWalkable: () => true,
  }).simulator as DefaultBattleSimulator;
}

it('研究所角色等級 64 即可進入，六隻首領兩兩成對登場', () => {
  expect(prepare(550, ['timeholder'], 63)).toBeNull();
  expect(prepare(0, [], 64)).not.toBeNull();
  expect(prepare()?.hunt?.selection.entryId).toBe('hunt_biolab_b1');
  const { script } = lab().waveState;
  expect(script).toMatchObject({ mapId: 'lhz_dun01_arena', stageTier: 4, runLengthSec: 720, spawnCell: [64, 68] });
  expect(script.bosses.map(boss => [boss.id, boss.t])).toEqual([
    ['lab_assassin', 180], ['lab_wizard', 180], ['lab_knight', 360], ['lab_priest', 360],
    ['lab_blacksmith', 540], ['lab_hunter', 540],
  ]);
});

it('祭司的治療招式把指定同伴與範圍交給主機', () => {
  const healAlly = vi.fn();
  bossAtomHandlers.HealAlly({ id: 'heal', type: 'HealAlly', targets: ['lab_knight', 'lab_priest'], radius: 620, ratio: 0.05 },
    { healAlly } as never);
  expect(healAlly).toHaveBeenCalledWith(['lab_knight', 'lab_priest'], 620, 0.05);
});
