import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createStarterGear } from '../equipment/loadouts/job-equipment';

/** 合成角色的識別碼固定，記憶體續玩與量測可共用同一份配置。 */
export const WIZARD_TRIAL_CHARACTER_ID = 'wizard-talents-trial';

/** 建立可量測的 Lv.90 魔攻配置。只在巫師試玩中發放這套裝備。 */
export function buildWizardTrialProfile() {
  const novice = createCharacter({
    job: 'mage', name: '試玩巫師', slot: 0, look: DEFAULT_CHARACTER_LOOK,
    stats: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 },
  }, { id: WIZARD_TRIAL_CHARACTER_ID, createdAt: 0, characters: [] });
  const staff = {
    ...createStarterGear('trial-staff', 1648, novice.id), refine: 10, tier: 3,
    baseProgress: { tier: 3, fp: 14, branch: 'power' } as const, cards: [null, null],
  };
  const armor = { ...createStarterGear('trial-armor', 2357, novice.id), refine: 7, cards: [4054] };
  const garment = { ...createStarterGear('trial-mantle', 2507, novice.id), refine: 7, cards: [4174] };
  const shoes = { ...createStarterGear('trial-boots', 2419, novice.id), refine: 7 };
  const shield = { ...createStarterGear('trial-shield', 2115, novice.id), refine: 7, cards: [4128] };
  const crown = { ...createStarterGear('trial-crown', 2234, novice.id), refine: 7, cards: [4110] };
  return {
    character: {
      ...novice, promotion: 'wizard' as const, level: 90, jobLevel: 45, starterGiven: true,
      stats: { str: 1, agi: 1, vit: 82, int: 80, dex: 50, luk: 3 },
      equipped: { weapon: staff.uid, armor: armor.uid, garment: garment.uid, shoes: shoes.uid,
        shield: shield.uid, head_top: crown.uid },
    },
    inventory: [staff, armor, garment, shoes, shield, crown],
    difficulty: { ...DEFAULT_DIFFICULTY, count: 2.6, damage: 1.2, hp: 2.5, speed: 1.25, events: 1.4, bank: 1 as const },
  };
}
