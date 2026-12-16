import { expect, it } from 'vitest';
import { normalizeAccountStash } from '@game/inventory';
import {
  CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, normalizeCharacter,
} from '@game/characters';
import { evaluateStageUnlockById, getStageById } from '@game/stages';
import type { StoragePort } from '@web/adapters/storage';
import { computeCharacterGearScore, preserveStageGearAccess } from './stage-gear-access';

/** 建立含舊版入場臨界裝備的角色，保留真正的倉庫與角色鍵。 */
function fixture() {
  const character = createCharacter({ name: '舊門檻驗收', slot: 0, job: 'swordsman',
    look: DEFAULT_CHARACTER_LOOK, stats: initialStats() }, { id: 'wave412b-legacy', characters: [], createdAt: 1 });
  const { legacyStageGearAccess: _access, ...old } = character;
  const record = { ...old, equipped: { weapon: 'weapon' }, mvpsDefeated: ['mastering', 'golden_thief_bug'],
    starterGiven: true, jobLevel: 18, level: 99, levelRules: character.levelRules };
  const gear = { uid: 'weapon', itemId: 1104, quality: 0, tier: 1 as const,
    cards: [], affixes: [{ stat: 'str' as const, value: 12 }] };
  let raw = JSON.stringify([record]);
  let writes = 0;
  const storage: StoragePort = {
    keys: () => [CHARACTER_STORAGE_KEY],
    read: (key) => key === CHARACTER_STORAGE_KEY ? raw : null,
    write: (key, value) => {
      expect(key).toBe(CHARACTER_STORAGE_KEY);
      raw = value;
      writes++;
    },
    remove: () => undefined,
  };
  const stash = normalizeAccountStash({ inventory: [gear] });
  return { character, record, stash, storage, writes: () => writes };
}

it('角色初次讀入時保存舊可入場關卡。再次讀取及換裝後保留同一資格', () => {
  const { record, stash, storage, writes } = fixture();
  const previous = computeCharacterGearScore(normalizeCharacter(record), stash, true);
  const present = computeCharacterGearScore(normalizeCharacter(record), stash);
  const stage = getStageById('sunken')!;
  expect(previous).toBeGreaterThanOrEqual(stage.legacyGsMin!);
  expect(present).toBeLessThan(stage.gsMin);
  const [saved] = preserveStageGearAccess(storage, [record], stash);
  expect(saved?.legacyStageGearAccess).toContain('sunken');
  expect(evaluateStageUnlockById({ ...saved, jobLevel: 18, gearScore: present }, 'sunken')?.unlocked).toBe(true);
  expect(writes()).toBe(1);
  const stored = JSON.parse(storage.read(CHARACTER_STORAGE_KEY)!);
  expect(preserveStageGearAccess(storage, stored, normalizeAccountStash())).toBe(stored);
  expect(writes()).toBe(1);
});

it('新版角色用新版門檻。已有資格滿足 GS 後仍須通過其他門檻', () => {
  const { character, record, stash, storage, writes } = fixture();
  const fresh = [{ ...record, legacyStageGearAccess: character.legacyStageGearAccess }];
  expect(preserveStageGearAccess(storage, fresh, stash)).toBe(fresh);
  expect(writes()).toBe(0);
  expect(evaluateStageUnlockById({ ...fresh[0], jobLevel: 18, gearScore: 40 }, 'sunken')).toMatchObject({ gsOk: false, unlocked: true });
  expect(evaluateStageUnlockById({ job: 'swordsman', jobLevel: 30, gearScore: 0, legacyStageGearAccess: ['deep_tide_rift'],
    mvpsDefeated: ['stormy_knight'], stagesCleared: ['toy_factory'] }, 'deep_tide_rift', true))
    .toMatchObject({ gsOk: true, promotionOk: false, unlocked: true });
  expect(evaluateStageUnlockById({ jobLevel: 18, gearScore: 0, legacyStageGearAccess: ['sunken'] }, 'sunken'))
    .toMatchObject({ gsOk: true, mvpOk: false, unlocked: true });
});

it('既有季節關卡 GS 資格在遷移後可以個別辨識', () => {
  const qualified = { jobLevel: 18, gearScore: 100, legacyStageGearAccess: ['louyang'] };
  expect(evaluateStageUnlockById(qualified, 'louyang')?.unlocked).toBe(true);
  expect(evaluateStageUnlockById({ jobLevel: 18, gearScore: 100, forgeStageEligibility: ['louyang'] }, 'louyang')?.unlocked).toBe(false);
});
