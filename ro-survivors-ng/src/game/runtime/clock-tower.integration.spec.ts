import { expect, it, vi } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../characters';
import { DEFAULT_DIFFICULTY } from '../difficulty';
import { normalizeAccountStash } from '../inventory/account-stash';
import { prepareExpedition } from '../modes/expedition/entry';
import { startExpedition } from '../modes/expedition/start';
import { MonsterTier } from '../monsters/monster.constants';
import { applyHitStatus } from '../bosses/resolution/motion-effects';
import { clockTowerCardFactor } from './battle-monster-damage';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session';
import type { DefaultBattleSimulator } from './battle-simulator';

const hero = createCharacter({
  name: '探索者', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'tower', createdAt: 1, characters: [] });

function prepare(gearScore = 520, mvpsDefeated = ['dark_lord', 'doppelganger'], level = 99) {
  return prepareExpedition({
    stageId: 'clock_tower', gearScore, character: { ...hero, level, mvpsDefeated },
    stash: normalizeAccountStash(), difficulty: DEFAULT_DIFFICULTY, resuming: false, expandedContent: false,
  });
}

function tower(snapshot?: Parameters<typeof startExpedition>[2]): DefaultBattleSimulator {
  return startExpedition(prepare()!, {
    seed: 5, debugEvents: true, walkGrid: null, isWalkable: () => true,
  }, snapshot).simulator as DefaultBattleSimulator;
}

it('鐘塔角色等級 60 即可進入，三隻首領依序在 180、360、540 秒登場', () => {
  expect(prepare(520, ['dark_lord', 'doppelganger'], 59)).toBeNull();
  expect(prepare()?.hunt?.selection.entryId).toBe('hunt_clock_tower');
  const { script } = tower().waveState;
  expect(script).toMatchObject({ mapId: 'c_tower2', stageTier: 4, runLengthSec: 720,
    spawnCell: [107, 68], mvpCell: [72, 34], jobCap: 100, jobExpMult: 4 });
  expect(script.bosses.map(boss => [boss.id, boss.t])).toEqual([
    ['angry_clock', 180], ['c_tower_manager', 360], ['timeholder', 540],
  ]);
});

it('時間暫停命中時交給主機定住玩家 3 秒', () => {
  const stopPlayerTime = vi.fn();
  applyHitStatus({ onHit: { kind: 'timeStop', durationMs: 3000 } } as never, { host: { stopPlayerTime } } as never);
  expect(stopPlayerTime).toHaveBeenCalledWith(3000);
});

it('定身期間存檔後續玩仍無法行動', () => {
  const sim = tower();
  sim.step(16, { moveX: 0, moveY: 0 });
  const status = { id: 'stun', remainingSec: 3, durationSec: 3, tickAccSec: 0, stacks: 1 };
  (sim as unknown as { playerStatuses: unknown[] }).playerStatuses = [status];
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(100)))!;
  const resumed = tower(saved);
  expect((resumed as unknown as { playerStatuses: { id: string }[] }).playerStatuses.map(s => s.id)).toEqual(['stun']);
  const { x, y } = { x: resumed.playerX, y: resumed.playerY };
  resumed.step(100, { moveX: 1, moveY: 0 });
  expect(resumed.playerX).toBe(x);
  expect(resumed.playerY).toBe(y);
});

it('長者與憤怒古鐘的卡片只在各自的魔物階級與傷害類型生效', () => {
  const ext = { magicBossDamage: 0.15, physicalMobDamage: 0.15 };
  expect(clockTowerCardFactor(ext, MonsterTier.Mvp, ['magic'])).toBeCloseTo(1.15);
  expect(clockTowerCardFactor(ext, MonsterTier.Mini, ['physical'])).toBe(1);
  expect(clockTowerCardFactor(ext, MonsterTier.Normal, ['physical'])).toBeCloseTo(1.15);
  expect(clockTowerCardFactor(ext, MonsterTier.Normal, ['magic'])).toBe(1);
  expect(clockTowerCardFactor({}, MonsterTier.Normal, ['physical'])).toBe(1);
});
