import { AdvancedJob } from '../characters/advancement';
import { initialStats } from '../characters/character-growth.rules';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import type { Character } from '../characters/character.types';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../inventory/account-stash';
import type { BattleInitConfig } from '../runtime/battle-init';
import { captureRunSnapshot } from '../saves/run-session';

export const LEGACY_SEED = 20261214;

/** 建立互相隔離的舊帳號副本。快照與倉庫引用同一件裝備，遷移時只能補償一次。 */
export function legacyExpedition() {
  const first = createCharacter(
    { name: 'Pilot', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'pilot', createdAt: 1, characters: [] },
  );
  const second: Character = {
    ...first, id: 'knight2', name: 'Knight', slot: 1, level: 80, jobLevel: 50, job: 'knight',
    promotion: 'knight', spec: 0, equipped: { armor: 'armor15' },
  };
  const advanced: Character = {
    ...second, id: 'lord3', name: 'Lord', slot: 2, equipped: {},
    glastRescued: true, advancedJob: AdvancedJob.LordKnight, secondarySpec: 1,
  };
  const armor = {
    uid: 'armor15', itemId: 2357, refine: 15, tier: 3, quality: 3, cards: [4001],
    jewels: ['g.str.4'], runes: ['poringGel', 'thiefBugShell'],
  };
  const stash = normalizeAccountStash({
    inventory: [armor], jewels: { 'g.str.2': 3 }, dust: 250, forgeDust: 17,
  });
  const slots = ['bash', 'magnum', 'sword_dance', 'shield_bash', 'provoke'];
  const setup: BattleInitConfig = {
    character: second, stash, seed: LEGACY_SEED, stageId: 'pyramid', difficulty: DEFAULT_DIFFICULTY,
  };
  const captured = captureRunSnapshot({
    stage: 'pyramid', time: 300, level: 20, kills: 30, zeny: 100, chestsOpened: 2,
    player: { x: 100, y: 100 }, charExp: { base: 28, job: 8 },
    pendingLevelUps: 1,
    pyramidPlayer: { v: 1, deityOpen: true, buffs: [], weapons: [] },
    slots, weapons: slots.map(id => ({ id, history: [] })),
    affixLoadout: { gear: [armor], equipped: second.equipped },
    runItems: new Map([
      ['deity', { item: 'g_avarice', vals: [10], quality: 1 }],
      ['potion', { item: 'p_regen', vals: [3], quality: 1 }],
    ]),
    passives: [], passiveRank: [], runLoot: [], runCards: [], bosses: [], pickups: [],
    killsBy: new Map([['poring', 30]]), dmgLog: new Map(), dmgSince: new Map(), dmgMax: new Map(),
    difficulty: { id: 'normal' },
  }, 500);
  // 舊版快照仍帶有已移除的神祇欄位，讀檔時必須略過而不是拒絕。
  const snapshot = { ...captured, skillDeityPending: 1, autoDeity: 1, deityCombatRules: 1, soulCharge: 2 };
  return { first, second, advanced, setup, snapshot };
}
