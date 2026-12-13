import { expect, it } from 'vitest';
import { getJob } from '../jobs';
import { getMonster } from '../monsters';
import { getSkill } from '../skills';
import {
  EXPANDED_CARD_DROPS, getExpandedCardById, JEWEL_BASIC_SKILL_PREFIX, JEWEL_SKILL_TABLE,
  JewelBaseJobId, makeBasicJewelWhat, resolveJewelSkillOwner,
} from './index';

it('擴充卡片的指定掉落來源與鑲嵌部位符合怪物和卡片目錄', () => {
  for (const { monsterId, cardId, slot } of EXPANDED_CARD_DROPS) {
    expect(getMonster(monsterId)?.id).toBe(monsterId);
    expect(getExpandedCardById(cardId)?.compound).toBe(slot);
  }
});

it('六個基礎職業的寶石技能可解析，普攻依職業區分相同的技能鍵', () => {
  for (const job of Object.values(JewelBaseJobId)) {
    expect(getJob(job)?.id).toBe(job);
    for (const skill of Object.keys(JEWEL_SKILL_TABLE[job])) {
      // 普攻沒有獨立技能資料，寶石鍵必須附上基礎職業才可還原歸屬。
      const basic = skill === JEWEL_BASIC_SKILL_PREFIX;
      const key = basic ? makeBasicJewelWhat(job) : skill;
      if (!basic) expect(getSkill(skill)?.id).toBe(skill);
      expect(resolveJewelSkillOwner(key), key).toEqual({ job, skill });
    }
  }
});
