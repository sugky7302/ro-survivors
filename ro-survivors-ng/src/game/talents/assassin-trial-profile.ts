import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createStarterGear } from '../equipment/loadouts/job-equipment';
import type { GearInstance } from '../inventory/account-stash';

export const ASSASSIN_TRIAL_CHARACTER_ID = 'assassin-talents-trial';

/** 讓試玩與量測使用同一個高壓場次、滿額強化基底與合法 Lv.90 暴擊配點。 */
export function createAssassinTrialProfile() {
  const id = ASSASSIN_TRIAL_CHARACTER_ID;
  const novice = createCharacter({ job: 'thief', name: '試玩刺客', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id, createdAt: 0, characters: [] });
  /** 建立已達第三階基底的指定裝備。卡片依正式裝備部位配置。 */
  function gear(uid: string, itemId: number, branch: 'power' | 'defense', cards: GearInstance['cards']): GearInstance {
    return { ...createStarterGear(uid, itemId, id), tier: 3, ilvl: 90, quality: 4, refine: 10,
      baseProgress: { tier: 3, fp: 14, branch }, cards };
  }
  const weapon = gear('trial-katar', 1252, 'power', [4086, 4091]);
  const armor = gear('trial-plate', 2357, 'defense', [4001, 4001]);
  const garment = gear('trial-mantle', 2504, 'defense', [4006, 4006]);
  const shoes = gear('trial-boots', 2406, 'defense', [null, null]);
  return {
    character: {
      ...novice, promotion: 'assassin' as const, level: 90, jobLevel: 45, starterGiven: true,
      stats: { str: 52, agi: 37, vit: 49, int: 1, dex: 27, luk: 84 },
      equipped: { weapon: weapon.uid, armor: armor.uid, garment: garment.uid, shoes: shoes.uid },
    },
    stash: { inventory: [weapon, armor, garment, shoes] },
    difficulty: { ...DEFAULT_DIFFICULTY, count: 2.6, damage: 1.2, hp: 2.5, speed: 1.25, events: 1.4 },
  };
}
