import { describe, expect, it } from 'vitest';
import { WeaponType } from '../../items/item-identifiers';
import { DefaultBattleSimulator } from '../../runtime/battle-simulator';
import { executeActiveSkill } from '../../skills/active-skill-casts';
import type { SkillTargetRef } from '../../skills/skill-execution-host';
import { GallopTrial } from './gallop-trial';
import { createGallopTrial } from './gallop-trial-config';

describe('馳騁試玩', () => {
  it('連續位移 1.2 秒才亮燈，停步清空蓄力與亮燈', () => {
    const trial = new GallopTrial(true);
    trial.advance(1199, 12, 0, true, WeaponType.Spear);
    expect(trial.read().ready).toBe(false);
    trial.advance(1, 1, 0, true, WeaponType.Spear);
    expect(trial.read()).toMatchObject({ ready: true, readyCount: 1, stoppedCount: 0 });
    trial.advance(20, 0, 0, true, WeaponType.Spear);
    expect(trial.read()).toMatchObject({ ready: false, readyCount: 1, stoppedCount: 1 });
    trial.advance(600, 10, 0, true, WeaponType.Spear);
    trial.advance(20, 0, 0, true, WeaponType.Spear);
    trial.advance(600, 10, 0, true, WeaponType.Spear);
    expect(trial.read()).toMatchObject({ ready: false, stoppedCount: 1 });
  });

  it.each([
    [true, WeaponType.TwoHandSpear, true],
    [true, WeaponType.Sword, false],
    [true, undefined, false],
    [false, WeaponType.Spear, false],
  ] as const)('核對騎士 %s 持用 %s 的全速資格', (knight, weapon, eligible) => {
    const trial = new GallopTrial(true);
    trial.advance(1200, 12, 0, knight, weapon);
    expect(trial.read().ready).toBe(eligible);
  });

  it('只耗用一次全速，按當步位移方向取直線內不同敵人', () => {
    const trial = new GallopTrial(true);
    trial.advance(1200, 12, 0, true, WeaponType.Spear);
    trial.advance(20, 0, 1, true, WeaponType.Spear);
    const enemies = [
      { id: 1, x: 102, y: 310 }, { id: 1, x: 102, y: 310 },
      { id: 2, x: 132, y: 145 }, { id: 3, x: 160, y: 133 },
      { id: 4, x: 103, y: 90 }, { id: 5, x: 103, y: 350 },
    ] as SkillTargetRef[];
    const thrust = trial.thrust({ x: 100, y: 100 }, () => enemies);
    expect(thrust?.targets.map(target => target.id)).toEqual([1, 2]);
    expect(thrust?.direction).toEqual({ x: 0, y: 1 });
    expect(trial.thrust({ x: 100, y: 100 }, () => enemies)).toBeUndefined();
    expect(trial.read()).toMatchObject({ ready: false, castCount: 1, targetsPerCast: 2, stoppedCount: 0 });
  });

  it('實際連刺對沿線每隻怪只造成一次原傷害，側面或背後不命中', () => {
    const cast = (enabled: boolean) => {
      const sim = new DefaultBattleSimulator();
      const config = createGallopTrial(enabled);
      sim.init({ ...config, rng: () => 0.5 });
      const targets = [[70, 0], [190, 12], [70, 65], [-80, 0]].map(([x, y]) => {
        const id = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + x!, y: sim.playerY + y!, hp: 1e5 });
        return sim.monstersById.get(id!)!;
      });
      config.gallopTrial.advance(1200, 1, 0, true, WeaponType.Spear);
      const skill = sim.skills.find(slot => slot.id === 'pierce')!;
      expect(executeActiveSkill(skill, sim.buildSkillHost(sim.getBuffSnapshot()))).toBe(true);
      const damage = targets.map(target => 1e5 - target.hp);
      return { damage, trial: config.gallopTrial.read() };
    };
    const normal = cast(false);
    const enhanced = cast(true);
    expect(normal.damage[0]).toBeGreaterThan(0);
    expect(normal.damage.slice(1)).toEqual([0, 0, 0]);
    expect(enhanced.damage).toEqual([normal.damage[0], normal.damage[0], 0, 0]);
    expect(enhanced.trial).toMatchObject({ castCount: 1, targetsPerCast: 2 });
  });

  it('關閉開關與未安裝規則的同一角色產生相同戰況與事件', () => {
    const { gallopTrial, ...base } = createGallopTrial(false);
    const normal = new DefaultBattleSimulator();
    const trial = new DefaultBattleSimulator();
    expect(trial.init({ ...base, gallopTrial })).toEqual(normal.init(base));
    for (let tick = 0; tick < 360; tick++) {
      const input = { moveX: tick % 120 < 72 ? 1 : 0, moveY: tick % 120 < 72 ? 0 : 1 };
      expect(trial.step(1000 / 60, input)).toEqual(normal.step(1000 / 60, input));
      expect(trial.drainEvents()).toEqual(normal.drainEvents());
    }
    expect(gallopTrial.read()).toMatchObject({ castCount: 0, readyCount: 0, movementRatio: 1 });
  });
});
