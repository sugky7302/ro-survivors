import { expect, it } from 'vitest';
import { DEFAULT_CHARACTER_LOOK, normalizeCharacter } from '../characters/character.rules';
import { getEquipmentById, isRelicItem } from '../equipment/equipment.rules';
import { isForgeBase } from '../equipment/forge.rules';
import { GearSlotKind, RarityIndex } from '../items/item-identifiers';
import { getFirstJobs, getSecondJobs } from '../jobs';
import { getStageMaxLevel, getStageTier } from '../stages/stage.rules';
import { PROMOTION_TRIAL_MATERIAL, promotionPracticeBranches, promotionTrialAvailable, promotionTrialGear } from './index';
import { PROMOTION_TRIAL_REWARDS } from './promotion-trial.catalog';

it('所有一轉角色只能在城堡參加，二轉、已領獎及開發角色一律排除', () => {
  for (const { id: job } of getFirstJobs()) {
    const hero = normalizeCharacter({
      id: 'trial', name: 'Trial', slot: 0, job, look: DEFAULT_CHARACTER_LOOK, record: {},
    });
    expect(promotionTrialAvailable(hero, 'prt_castle')).toBe(true);
    expect(promotionTrialAvailable(hero, 'sunken_story')).toBe(false);
    expect(promotionTrialAvailable({ ...hero, id: 'dev' }, 'prt_castle')).toBe(false);
    expect(promotionTrialAvailable({ ...hero, dev: true }, 'prt_castle')).toBe(false);
    expect(promotionTrialAvailable({ ...hero, promotionTrialClaimed: true }, 'prt_castle')).toBe(false);
    for (const { id } of getSecondJobs(job)) {
      expect(promotionTrialAvailable({ ...hero, promotion: id }, 'prt_castle')).toBe(false);
      expect(promotionTrialAvailable({ ...hero, job: id }, 'prt_castle')).toBe(false);
    }
  }
});

it('每個二轉職業具備三條專精，各有兩個可查譯文的練習技能', () => {
  const secondJobs = getFirstJobs().flatMap(({ id }) => getSecondJobs(id));
  expect(secondJobs).toHaveLength(14);
  for (const { id } of secondJobs) {
    const branches = promotionPracticeBranches(id);
    expect(branches, id).toHaveLength(3);
    for (const branch of branches) {
      expect(branch.skills, branch.nameKey).toHaveLength(2);
      for (const { nameKey, descriptionKey } of branch.skills) {
        expect(nameKey).toMatch(/^skill\./u);
        expect(descriptionKey).toMatch(/^skill\./u);
      }
    }
  }
});

it('材料保留原識別碼與名稱鍵，後備底材仍為盾牌', () => {
  expect(PROMOTION_TRIAL_MATERIAL).toEqual({ itemId: 1010, nameKey: 'equipment.1010.name' });
  expect(getEquipmentById(PROMOTION_TRIAL_REWARDS.fallbackGearId)?.slot).toBe(GearSlotKind.Shield);
});

it('每個二轉職業都有普通且可鍛造的練習武器，階級與物品等級跟隨城堡', () => {
  for (const { id } of getFirstJobs().flatMap(({ id }) => getSecondJobs(id))) {
    const { item, nameKey, slotKey } = promotionTrialGear(id);
    const weapon = getEquipmentById(item.id);
    expect(weapon?.slot, id).toBe(GearSlotKind.Weapon);
    expect(isForgeBase(item.id), id).toBe(true);
    expect(isRelicItem(item.id), id).toBe(false);
    expect(item.quality).toBe(RarityIndex.Common);
    expect(item.tier).toBe(getStageTier('prt_castle'));
    expect(item.ilvl).toBe(getStageMaxLevel('prt_castle'));
    expect(nameKey).toBe('equipment.' + item.id + '.name');
    expect(slotKey).toBe('equipment.slot.weapon');
  }
});
