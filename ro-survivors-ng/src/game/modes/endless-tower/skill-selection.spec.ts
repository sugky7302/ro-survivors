import { describe, expect, it } from 'vitest';

import { JobId } from '../../jobs/job.constants';
import { createTowerProgress } from './progress.rules';
import { toggleTowerSkill, towerSkillSelection } from './skill-selection';

const swordsman = { job: JobId.Swordsman, equipped: { weapon: 'blade', shield: 'guard' } };

describe('無盡塔預選技能', () => {
  it('改用雙手武器後重新核對盾牌限制，舊存檔維持原值', () => {
    const progress = { ...createTowerProgress(), skills: ['shield_bash', 'bash'] };
    const sword = [{ uid: 'blade', itemId: 1104 }];
    const greatsword = [{ uid: 'blade', itemId: 1117 }];
    expect(towerSkillSelection(swordsman, sword, progress).chosen).toEqual(progress.skills);
    expect(towerSkillSelection(swordsman, greatsword, progress).chosen).toEqual(['bash']);
    expect(toggleTowerSkill(swordsman, greatsword, progress, 'shield_bash')).toBeUndefined();
    expect(progress.skills).toEqual(['shield_bash', 'bash']);
  });

  it('滿格時只允許取消選擇，未知技能不得寫入', () => {
    const progress = { ...createTowerProgress(), skills: ['bash', 'magnum', 'sword_dance', 'provoke'] };
    expect(toggleTowerSkill(swordsman, [], progress, 'demoralizing_shout')).toBeUndefined();
    expect(toggleTowerSkill(swordsman, [], progress, 'bash')?.skills).toEqual(progress.skills.slice(1));
    expect(toggleTowerSkill(swordsman, [], createTowerProgress(), 'unknown')).toBeUndefined();
  });
});
