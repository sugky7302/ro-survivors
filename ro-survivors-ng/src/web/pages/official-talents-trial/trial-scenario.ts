import { createAssassinTrialProfile } from '@game';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '@game/characters';
import { createStarterGear } from '@game/equipment';
import { normalizeAccountStash } from '@game/inventory';
import { buildWizardTrialProfile } from '@game/skills';
import { applySkillUpgrade, DEFAULT_DIFFICULTY, DefaultBattleSimulator, type BattleSimulator } from '@game/stages';

export const OFFICIAL_TRIAL_PATH = 'dev/official-talents';
export const OFFICIAL_TRIAL_STAGE = 'byalan';

export const OFFICIAL_TRIAL_JOBS = {
  knight: {
    skills: ['bash', 'magnum', 'pierce'],
    cards: [
      { id: 'knight.0.gunpowder_bash', nameKey: 'talent.gunpowderBash.name', descriptionKey: 'talent.gunpowderBash.description', trigger: 'bash' },
      { id: 'knight.1.trident_pierce', nameKey: 'talent.tridentPierce.name', descriptionKey: 'talent.tridentPierce.description', trigger: 'pierce' },
      { id: 'knight.0.ironwall_bash', nameKey: 'talent.ironwallBash.name', descriptionKey: 'talent.ironwallBash.description', trigger: 'bash' },
    ],
  },
  assassin: {
    skills: ['sonic_blow', 'venom_knife', 'grimtooth'],
    cards: [
      { id: 'cross_sonic', nameKey: 'talent.crossSonic.name', descriptionKey: 'talent.crossSonic.description', trigger: 'sonic_blow' },
      { id: 'venom_fangs', nameKey: 'talent.venomFangs.name', descriptionKey: 'talent.venomFangs.description', trigger: 'venom_knife' },
      { id: 'red_shadow', nameKey: 'talent.redShadow.name', descriptionKey: 'talent.redShadow.description', trigger: 'atk_katar' },
    ],
  },
  wizard: {
    skills: ['coldbolt', 'lightning', 'firebolt'],
    cards: [
      { id: 'icePrison', nameKey: 'talent.icePrison.name', descriptionKey: 'talent.icePrison.description', trigger: 'coldbolt' },
      { id: 'thunderIceNeedle', nameKey: 'talent.thunderIceNeedle.name', descriptionKey: 'talent.thunderIceNeedle.description', trigger: 'coldbolt' },
      { id: 'doublePageChant', nameKey: 'talent.doublePageChant.name', descriptionKey: 'talent.doublePageChant.description', trigger: 'firebolt' },
    ],
  },
} as const;

/** 提供配裝與技能條件完整的正式二轉試玩角色。 */
export type OfficialTrialJob = keyof typeof OFFICIAL_TRIAL_JOBS;

/** 騎士使用槍以保留三招共存的武器條件。 */
function createTrialKnight() {
  const base = createCharacter({
    job: 'swordsman', name: '騎士', slot: 0, look: DEFAULT_CHARACTER_LOOK,
    stats: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 },
  }, { id: 'official-talents-knight', createdAt: 0, characters: [] });
  const slots = { weapon: 1407, armor: 2357, garment: 2504, shoes: 2406 };
  const gear = Object.entries(slots).map(([slot, itemId]) =>
    [slot, { ...createStarterGear('official-trial-' + slot, itemId, base.id), refine: 8 }] as const);
  return {
    character: {
      ...base, promotion: 'knight' as const, level: 90, jobLevel: 45, starterGiven: true,
      stats: { str: 66, agi: 16, vit: 74, int: 1, dex: 49, luk: 3 },
      equipped: Object.fromEntries(gear.map(([slot, item]) => [slot, item.uid])),
    },
    stash: { inventory: gear.map(([, item]) => item) },
  };
}

/** 沿用兩組已驗收的裝備與屬性，試玩入口另行隔離儲存。 */
function trialProfile(job: OfficialTrialJob) {
  if (job === 'knight') return createTrialKnight();
  if (job === 'assassin') return createAssassinTrialProfile();
  const { character, inventory } = buildWizardTrialProfile();
  return { character, stash: { inventory } };
}

/** 每手都來自正式抽牌規則，跳過與試玩目標無關的固定種子手牌。 */
function openTrialHand(sim: DefaultBattleSimulator, targetId: string): number {
  const trigger = Object.values(OFFICIAL_TRIAL_JOBS).flatMap(job => [...job.cards])
    .find(card => card.id === targetId)?.trigger;
  const slot = sim.skills.find(skill => skill.id === trigger);
  if (!slot) throw new Error('試玩角色缺少觸發技能：' + targetId);
  const nextTalentLevel = Math.ceil((slot.level + 1) / 3) * 3 - 1;
  while (slot.level < nextTalentLevel) applySkillUpgrade(slot, { rarity: 0, aspect: 'dmg', amount: .08 });
  sim.pendingLevelUps = 1;
  sim.openLevelPicker('level');
  for (let attempt = 0; attempt < 128 && sim.pendingPicker; attempt++) {
    const choices = sim.pendingPicker.choices;
    const index = choices.findIndex(card => card.kind === 'talent' && card.targetId === targetId);
    if (choices.length === 3 && index >= 0) return index;
    sim.pendingPicker = { ...sim.pendingPicker, choices: sim.rollCurrentLevelChoices() };
  }
  throw new Error('無法建立正式試玩手牌：' + targetId);
}

/** 建立柏伊亞嵐島中期快照。全開模式先取得兩招，餘下一招留在正式手牌。 */
export function createOfficialTrialScenario(job: OfficialTrialJob, selection: string) {
  const { skills, cards } = OFFICIAL_TRIAL_JOBS[job];
  const target = selection === 'all' ? cards[2].id : selection;
  const profile = trialProfile(job);
  const { character } = profile;
  const stash = normalizeAccountStash(profile.stash);
  const difficulty = { ...DEFAULT_DIFFICULTY, bank: 0 as const };
  const sim = new DefaultBattleSimulator();
  sim.init({
    stageId: OFFICIAL_TRIAL_STAGE, seed: 4373, character, stash, difficulty,
    officialTalents: true, skillPoolRules: true, talentGrowthRules: true, combatBalanceRules: true,
    standaloneBalanceRules: true, phasedSkills: true, deadTargetMultiHitRules: true,
    secondJobSkillRules: true, skillAtomsRules: 4,
    testInitialSkills: skills.map(id => ({ id, level: 1 })),
  });
  sim.playerX = 4480;
  sim.playerY = 4480;
  sim.level = 15;
  sim.elapsedMs = 165_000;
  if (selection === 'all') {
    for (const card of cards.slice(0, 2)) sim.choosePickerOption(openTrialHand(sim, card.id));
  }
  openTrialHand(sim, target);
  return { character, stash, difficulty, snapshot: sim.toSnapshot() };
}


/** 讀檔完成後補上中期怪群。一般戰鬥快照只保存首領，試玩怪群不寫入存檔。 */
export function spawnOfficialTrialMonsters(
  sim: BattleSimulator, isWalkable: (x: number, y: number) => boolean,
): void {
  const { x, y } = sim.getState().player;
  const species = ['cornutus', 'marse', 'obeaune', 'marine_sphere'] as const;
  for (let i = 0; i < 64; i++) {
    // 以不等半徑分散中期怪群，讓近距和遠距天賦都有真實目標。
    const angle = i * 2.39996;
    const radius = 65 + (i * 83) % 440;
    const spawnX = x + Math.cos(angle) * radius;
    const spawnY = y + Math.sin(angle) * radius;
    if (isWalkable(spawnX, spawnY)) sim.spawnTestMonster({
      defId: species[i % species.length], x: spawnX, y: spawnY,
    });
  }
}
