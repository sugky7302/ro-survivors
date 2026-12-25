import { initialStats } from '../../characters/character-growth.rules';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../../characters/character.rules';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../../inventory/account-stash';
import type { BattleInitConfig } from '../../runtime/battle-init';
import { GallopTrial } from './gallop-trial';

const GEAR = [
  ['weapon', 1402], ['armor', 2302], ['shield', 2115], ['shoes', 2402],
  ['garment', 2502], ['head_top', 2207], ['acc1', 22847], ['acc2', 22847],
] as const;

const GALLOP_TRIAL_SEED = 40702;
export const GALLOP_TRIAL_SPAWN_CELL = [210, 141] as const;
export const GALLOP_TRIAL_DURATION_MS = 90_000;

/** 用同一名已學騎乘的合成騎士建立哥布靈營地一般難度局。每次呼叫都建立獨立的資料和統計。 */
export function createGallopTrial(enabled: boolean): BattleInitConfig & { readonly gallopTrial: GallopTrial } {
  const base = createCharacter({
    name: '試玩騎士', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK,
    stats: initialStats(),
  }, { id: 'gallop-trial', createdAt: 0, characters: [] });
  return {
    character: {
      ...base, job: 'knight', promotion: 'knight', level: 36, jobLevel: 20,
      stats: { str: 21, agi: 15, vit: 13, int: 1, dex: 15, luk: 1 },
      talents: { 'knight.0.p0': 1 },
      equipped: Object.fromEntries(GEAR.map(([slot]) => [slot, slot])),
    },
    stash: normalizeAccountStash({ inventory: GEAR.map(([slot, itemId]) => ({
      uid: slot, itemId, quality: 3, tier: 2, refine: 6, cards: [],
    })) }),
    stageId: 'goblin_camp',
    seed: GALLOP_TRIAL_SEED,
    difficulty: DEFAULT_DIFFICULTY,
    monsterLevelRules: true,
    phasedSkills: true,
    standaloneBalanceRules: true,
    combatBalanceRules: true,
    testInitialTalentEffects: { 'knight.0.p0': 1 },
    testInitialSkills: ['pierce'],
    gallopTrial: new GallopTrial(enabled),
  };
}
