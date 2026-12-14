import { describe, expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, normalizeCharacter, settleCharacterRun } from '../characters/character.rules';
import { initialStats, isAwakened, jobExperienceToNext } from '../characters/character-growth.rules';
import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createRuntimeSkillSlot, rollSkillUpgrade, applySkillUpgrade } from '../skills/skill-executor';
import { maxSkillSlotsForRank } from '../combat/battle-constants';
import { CastleStoryController } from '../stages/prt_castle/story-controller';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { canJobEquipItem, reconcileSoulLinkerWeapon } from '../equipment/loadouts/job-equipment';
import { listArmoryWeaponsForCharacter, listCollectionOffers } from '../shop/armory.rules';
import { DefaultBattleSimulator } from './battle-simulator';
import type { BattleInitConfig } from './battle-init';

const character = createCharacter(
  { name: 'Ninja', job: 'ninja', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
  { id: 'ninja1', createdAt: 1, characters: [] },
);
const config: BattleInitConfig = {
  character, stash: normalizeAccountStash({}), difficulty: DEFAULT_DIFFICULTY, seed: 107, stageId: 'prontera',
};
const idle = { moveX: 0, moveY: 0 };

describe('王城覺醒', () => {
  it.each(['ninja', 'gunslinger'] as const)('%s 完成本人劇情後可練到 Job 100，沿用前五十級門檻', job => {
    const hero = { ...character, job };
    const sim = new DefaultBattleSimulator();
    sim.init({ ...config, character: hero, isStory: true, stageId: 'prt_castle' });
    const hp = sim.stats.maxHp;
    const power = sim.derived.powerRanged;
    expect(sim.charJobLimit).toBe(50);
    expect(sim.awakenStoryPlayer().player.jobRank).toBe(2);
    expect(sim.derived.powerRanged).toBeGreaterThan(power * 1.2);
    expect(sim.stats.maxHp).toBe(hp);
    expect(isAwakened(hero)).toBe(false);
    const old = normalizeCharacter({ ...hero, stagesCleared: ['prt_castle'], jobLevel: 69 });
    expect(old.jobLevel).toBe(69);
    expect(isAwakened({ ...old, promotion: 'knight' })).toBe(false);
    expect(isAwakened({ ...old, job: 'taekwon' })).toBe(false);
    for (const lv of [1, 25, 49]) expect(jobExperienceToNext(lv + 50, old)).toEqual(jobExperienceToNext(lv));
    sim.init({ ...config, stageId: 'geffen', character: old });
    expect(maxSkillSlotsForRank(sim.derived.jobRank)).toBe(5);
    expect([sim.charJobLimit, sim.charJobStageCap, sim.charJobDecay]).toEqual([100, 70, 0.5]);
    sim.init({ ...config, stageId: 'payon_cave', character: old });
    expect([sim.charJobStageCap, sim.charJobDecay]).toEqual([49, 0.1]);
    sim.init({ ...config, stageId: 'payon_cave', character: hero });
    expect(sim.charJobDecay).toBe(0.5);
    const max = settleCharacterRun(old, { win: true, level: 1, kills: 1, time: 1, baseExp: 0, jobExp: 1e12 });
    expect(max.jobLevel).toBe(100);
  });

  it('城堡尾聲新增兩句對話，兩句之間只送出一次覺醒', () => {
    const story = new CastleStoryController({ width: 270, height: 100, start: [69, 173] }, () => true, true);
    const sim = new DefaultBattleSimulator();
    sim.init(config);
    story.restore({ ...sim.toSnapshot(), mvpsKilled: ['high_orc'] }, {
      player: story.spawn, monsters: [], wave: { elapsedMs: 95000, killsByMonster: { high_orc: 1 } },
    });
    for (let i = 0; i < 3; i++) story.advance(story.spawn);
    expect(story.dialogue?.[1]).toBe('battle.story.awakeningCall');
    expect(story.advance(story.spawn)).toEqual({ type: 'awaken' });
    expect(story.dialogue?.[1]).toBe('battle.story.awakeningGift');
    expect(story.advance(story.spawn)).toEqual({ type: 'complete' });
  });
});

/** 關閉其他攻擊，讓測試只觀察分身與指定怪物的互動。 */
function mirrorBattle() {
  const sim = new DefaultBattleSimulator();
  sim.init({ ...config, character: { ...character, talents: { 'ninja.2.mirror': 1 } } });
  expect(sim.loadout.learnedSkills).not.toContain('mirror_image');
  expect(sim.config.expeditionPlan?.pool.some(s => s.id === 'mirror_image')).toBe(true);
  const slot = createRuntimeSkillSlot('mirror_image', false);
  slot.cooldownMs = 0;
  sim.skills = [slot];
  return { sim, slot };
}

describe('分身術', () => {
  it('第七級分身依線性倍率提高生命，維持四秒持續時間', () => {
    const { sim, slot } = mirrorBattle();
    slot.level = 7;
    sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 165, y: sim.playerY, bornAtSec: -1 });
    sim.step(20, idle);
    const image = sim.mirrorImage!;
    expect(image.hp).toBe(Math.round(sim.stats.maxHp * 1.9));
    expect(image.expiresMs - image.startedMs).toBe(4000);
  });

  it('附近無怪不施放。有怪時分身固定在背後，續玩保留生命、位置及到期時間', () => {
    const { sim, slot } = mirrorBattle();
    sim.step(20, idle);
    expect(sim.mirrorImage).toBeUndefined();
    expect(slot.cooldownMs).toBeLessThan(1000);
    sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 165, y: sim.playerY, bornAtSec: -1 });
    slot.cooldownMs = 0;
    sim.step(20, idle);
    const image = sim.mirrorImage!;
    expect(image.hp).toBe(sim.stats.maxHp);
    expect(image.expiresMs - image.startedMs).toBe(4000);
    expect(Math.hypot(sim.playerX - image.x, sim.playerY - image.y)).toBeCloseTo(18);
    expect(slot.cooldownMs).toBeGreaterThan(10000);
    slot.cooldownMs = 0;
    sim.step(20, idle);
    expect(sim.mirrorImage).toBe(image);
    expect(slot.cooldownMs).toBeLessThan(1000);
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot()))!;
    const other = new DefaultBattleSimulator();
    other.fromSnapshot(saved, config);
    expect(other.mirrorImage).toEqual(image);
    sim.skills = [];
    sim.elapsedMs = image.expiresMs;
    sim.step(20, idle);
    expect(sim.getState().mirrorImage).toBeDefined();
    sim.elapsedMs += 250;
    expect(sim.step(20, idle).mirrorImage).toBeUndefined();
  });

  it('六級分身套用卡片生命與技能成長，仍可繼續抽取', () => {
    const { sim, slot } = mirrorBattle();
    for (const rarity of [0, 1, 2, 3, 4]) {
      const card = rollSkillUpgrade(slot, rarity, () => 0.99)!;
      expect(card).toMatchObject({ aspect: 'effect', amount: [1, 1, 2, 2, 3][rarity] });
      applySkillUpgrade(slot, card);
    }
    expect(rollSkillUpgrade(slot, 4, () => 0.99)).toMatchObject({ aspect: 'effect', amount: 3 });
    sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 120, y: sim.playerY, bornAtSec: -1 });
    sim.step(20, idle);
    const image = sim.mirrorImage!;
    expect(image.expiresMs - image.startedMs).toBe(4000);
    expect(image.maxHp).toBe(Math.round(sim.stats.maxHp * 1.9 * 1.75));
  });

  it('遠程攻擊鎖定分身，預警期間分身失效時不轉傷玩家', () => {
    const { sim } = mirrorBattle();
    const id = sim.spawnTestMonster({ defId: 'mandragora', x: sim.playerX + 130, y: sim.playerY, bornAtSec: -1 });
    const mob = sim.monsters.find(m => m.id === id)!;
    mob.attackCooldownMs = 0;
    sim.step(20, idle);
    const image = sim.mirrorImage!;
    const hp = sim.hp;
    expect(mob.telegraph?.mirror).toBe(image);
    mob.telegraph!.remainingMs = 10;
    sim.step(20, idle);
    expect(image.hp).toBeLessThan(image.maxHp);
    mob.attackCooldownMs = 0;
    sim.step(20, idle);
    expect(mob.telegraph?.mirror).toBe(image);
    mob.telegraph!.remainingMs = 10;
    image.expiresMs = sim.elapsedMs + 5;
    sim.step(20, idle);
    expect(sim.hp).toBe(hp);
    expect(mob.rangedImpact).toBeFalsy();
  });

  it('小怪轉向分身，分身被擊破後追本人，首領一直追本人', () => {
    const { sim } = mirrorBattle();
    const start = sim.playerX;
    const id = sim.spawnTestMonster({ defId: 'poring', x: start + 100, y: sim.playerY, bornAtSec: -1 });
    sim.step(20, idle);
    sim.skills = [];
    const image = sim.mirrorImage!;
    const mob = sim.monsters.find(m => m.id === id)!;
    sim.playerX = start + 220;
    const bossId = sim.spawnTestMonster({ defId: 'golden_thief_bug', x: start + 100, y: sim.playerY + 80, bornAtSec: -1 });
    const boss = sim.monsters.find(m => m.id === bossId)!;
    expect(image).toBeDefined();
    const before = mob.x;
    sim.step(30, idle);
    expect(mob.x).toBeLessThan(before);
    expect(boss.x).toBeGreaterThan(start + 100);
    mob.x = image.x;
    mob.y = image.y;
    mob.attackCooldownMs = 0;
    image.hp = 1;
    const hp = sim.hp;
    sim.step(30, idle);
    expect(image.hp).toBe(0);
    expect(sim.hp).toBe(hp);
    mob.x = start + 80;
    sim.step(30, idle);
    expect(mob.x).toBeGreaterThan(start + 80);
  });
});

describe('拳套與法杖', () => {
  const shared = [1803, 1805, 1809, 1812, 1813];
  it('五把共用拳套限跆拳、拳聖、武僧，悟靈士轉用法杖', () => {
    for (const id of [1801, 1806, ...shared]) {
      for (const job of ['taekwon', 'star_gladiator'] as const) expect(canJobEquipItem(job, id)).toBe(true);
      expect(canJobEquipItem('monk', id)).toBe(shared.includes(id));
      expect(canJobEquipItem('soul_linker', id)).toBe(false);
      expect(canJobEquipItem('swordsman', id)).toBe(false);
    }
    expect(canJobEquipItem('soul_linker', 1607)).toBe(true);
    const hero = { ...character, job: 'taekwon' as const };
    expect(listArmoryWeaponsForCharacter(hero).map(item => item.id)).toEqual([1801]);
    const offers = listCollectionOffers(hero, 'gear').map(item => item.id);
    expect(offers.filter(id => shared.includes(id)).sort()).toEqual(shared);
    expect(offers).not.toContain(1806);
    expect(offers).not.toContain(1801);
    const sim = new DefaultBattleSimulator();
    sim.init({ ...config, character: { ...hero, equipped: { weapon: 'fist' } },
      stash: normalizeAccountStash({ inventory: [{ uid: 'fist', itemId: 1801, cards: [] }] }) });
    expect(sim.skills.find(slot => slot.isBasic)?.id).toBe('atk_knuckle');
  });

  it('悟靈士讀取舊拳套存檔時優先重用本人的杖', () => {
    const hero = { ...character, job: 'soul_linker' as const, equipped: { weapon: 'fist' } };
    const stash = normalizeAccountStash({ inventory: [
      { uid: 'fist', itemId: 1806, cards: [4003, null, null], refine: 2 },
      { uid: 'other', itemId: 1601, owner: 'other', cards: [] },
      { uid: 'rod', itemId: 1601, owner: hero.id, cards: [] },
    ] });
    const result = reconcileSoulLinkerWeapon(hero, stash, () => { throw new Error('不應重發'); });
    expect(result.character.equipped['weapon']).toBe('rod');
    expect(result.stash).toBe(stash);
  });
});
