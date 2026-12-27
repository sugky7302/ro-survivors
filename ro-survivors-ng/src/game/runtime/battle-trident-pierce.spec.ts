import { describe, expect, it } from 'vitest';
import { meleeContacts } from '../events/melee-contact';
import { MonsterTier } from '../monsters/monster.constants';
import { executeActiveSkill } from '../skills/skill-executor';
import { TRIDENT_PIERCE } from '../talents/trident-pierce';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';
import { TRIDENT_PIERCE_PART } from './battle-trident-pierce';

/** 固定角色、種子與技能，從正式施放流程取得接觸排程。 */
function fixture(picked = true) {
  const sim = new DefaultBattleSimulator();
  sim.init({ ...legacyExpedition().setup, stageId: 'prontera', knightTalentTrial: 'trident' });
  if (picked) {
    sim.config = { ...sim.config, expeditionPlan: {
      ...sim.config.expeditionPlan!, pickedTalents: { [TRIDENT_PIERCE.id]: 1 },
    } };
  }
  sim.drainEvents();
  /** 以玩家為原點建立敵人，避免測試依賴關卡出生位置。 */
  function enemy(x: number, y: number, tier: MonsterTier = MonsterTier.Normal) {
    const id = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + x, y: sim.playerY + y, hp: 500_000, tier })!;
    return sim.monstersById.get(id)!;
  }
  /** 只讀取接觸當幀可見的傷害，排除模擬器保留的舊回饋。 */
  function cast() {
    executeActiveSkill(sim.skills.find(slot => slot.id === 'pierce')!, sim.buildSkillHost(sim.getBuffSnapshot()));
    const start = sim.drainEvents().find(event => event.type === 'skill_cast' && event.skillId === 'pierce')!;
    return meleeContacts.get(start)!.events.filter(event => event.type === 'damage');
  }
  return { sim, enemy, cast };
}

describe('三叉連刺', () => {
  it('兩側各取最近活敵，忽略已死敵人。兩道槍影共用主刺接觸且傷害有上限', () => {
    const { enemy, cast } = fixture();
    const main = enemy(40, 0);
    const dead = enemy(45, -5);
    dead.dead = true;
    const left = enemy(60, -20);
    const far = enemy(65, -55);
    const right = enemy(88, 22);
    const hits = cast();
    expect(hits.map(hit => hit.y)).toEqual([main.y, left.y, right.y]);
    expect(far.hp).toBe(far.maxHp);
    expect(left.statuses.stunMs).toBe(250);
    expect(right.statuses.stunMs).toBe(250);
    for (const hit of hits.slice(1)) {
      expect(hit.part).toBe(TRIDENT_PIERCE_PART);
      expect(hit.amount).toBe(Math.floor(hits[0]!.amount * 0.40));
    }
  });

  it('缺側回刺主敵，射程外敵人不受傷，側敵不會觸發第二輪命中卡', () => {
    const { sim, enemy, cast } = fixture();
    sim.derived = { ...sim.derived, ext: { ...sim.derived.ext, sonicBlowChance: 1 } };
    const primary = enemy(40, 0);
    const right = enemy(60, 20);
    const distant = enemy(30, -300);
    expect(cast().map(hit => hit.y)).toEqual([primary.y, primary.y, right.y]);
    expect(distant.hp).toBe(distant.maxHp);
    expect(sim.scheduled.filter(task => task.delayMs === 50)).toHaveLength(1);
  });

  it('前一道槍影擊殺共用目標時，後一道改刺下一個活敵', () => {
    const { enemy, cast } = fixture();
    const main = enemy(40, 0);
    const right = enemy(60, 20);
    const spare = enemy(75, 0);
    main.hp = 8;
    right.hp = 1;
    expect(cast().map(hit => hit.x)).toEqual([main.x, right.x, spare.x]);
  });

  it('首領獨存時三槍合攏，只施加一次短定身且保留較長的既有狀態', () => {
    const { enemy, cast } = fixture();
    const boss = enemy(40, 0, MonsterTier.Mvp);
    expect(cast().map(hit => hit.x)).toEqual([boss.x, boss.x, boss.x]);
    expect(boss.statuses.stunMs).toBe(250);
    boss.statuses.stunMs = 900;
    cast();
    expect(boss.statuses.stunMs).toBe(900);
  });

  it('正式對局即使收到試玩卡狀態，也不增加槍影', () => {
    const { sim, enemy, cast } = fixture();
    sim.config = { ...sim.config, knightTalentTrial: undefined };
    enemy(40, 0);
    expect(cast()).toHaveLength(1);
  });

  it('未選卡時只有原本的傷害，首領不會定身', () => {
    const { enemy, cast } = fixture(false);
    const boss = enemy(40, 0, MonsterTier.Mvp);
    expect(cast()).toHaveLength(1);
    expect(boss.statuses.stunMs).toBe(0);
  });
});
