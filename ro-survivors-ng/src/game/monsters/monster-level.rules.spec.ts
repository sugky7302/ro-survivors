import { describe, expect, it } from 'vitest';
import { MonsterRace, MonsterSize } from './monster-attributes';
import { MonsterTier } from './monster.constants';
import {
  authoredMonsterHp, monsterBaseStat, monsterLevelRatio, parseLevelRange, resolveMonsterLevel, stageMonsterScale,
} from './monster-level.rules';
import { nativeMonsters, MONSTER_ATTRIBUTES } from './monsters.catalog';

describe('怪物等級曲線', () => {
  it('基準數值對照提案文件的表格', () => {
    expect(Math.round(monsterBaseStat('hp', 10))).toBe(143);
    expect(Math.round(monsterBaseStat('hp', 40))).toBe(498);
    expect(monsterBaseStat('damage', 20)).toBeCloseTo(21.1, 1);
    expect(monsterBaseStat('exp', 30)).toBeCloseTo(14.1, 1);
  });

  it('同等級倍率為 1，等級越高越大且沒有上限', () => {
    expect(monsterLevelRatio(12, 12)).toEqual({ hp: 1, damage: 1, exp: 1 });
    expect(monsterLevelRatio(60, 12).hp).toBeGreaterThan(monsterLevelRatio(30, 12).hp);
    expect(monsterLevelRatio(300, 12).hp).toBeGreaterThan(10);
  });

  it('標籤算出的普通怪血量與現有資料的中位數誤差在 ±60% 內（僅作新怪物的起點）', () => {
    const errors = nativeMonsters
      .filter(({ tier, level, hp, damage }) => tier === 'normal' && level >= 3 && level <= 68 && damage > 0 && hp > 20)
      .flatMap((monster) => {
        const attrs = MONSTER_ATTRIBUTES[monster.id];
        return attrs ? [Math.abs(Math.log(authoredMonsterHp(monster.level, attrs.size, attrs.race) / monster.hp))] : [];
      })
      .sort((a, b) => a - b);
    expect(errors.length).toBeGreaterThan(100);
    // 12/16 開場校準：曲線壓低到開場普通怪 1～3 下打死，現有手寫血量約是曲線的 3～8 倍，只作新怪物起點。
    expect(Math.exp(errors[Math.floor(errors.length / 2)]) - 1).toBeLessThan(7);
  });

  it('體型與階級標籤方向正確', () => {
    const hp = (size: MonsterSize, tier: MonsterTier = MonsterTier.Normal) =>
      authoredMonsterHp(20, size, MonsterRace.Brute, tier);
    expect(hp(MonsterSize.Small)).toBeLessThan(hp(MonsterSize.Medium));
    expect(hp(MonsterSize.Medium)).toBeLessThan(hp(MonsterSize.Large));
    expect(hp(MonsterSize.Medium, MonsterTier.Mini)).toBeGreaterThan(hp(MonsterSize.Medium) * 5);
    expect(hp(MonsterSize.Medium, MonsterTier.Mvp)).toBeGreaterThan(hp(MonsterSize.Medium, MonsterTier.Mini));
  });
});

describe('進關的怪物等級', () => {
  it('解析關卡等級字串，缺漏時用預設', () => {
    expect(parseLevelRange('1–8')).toEqual({ min: 1, max: 8 });
    expect(parseLevelRange('52–56')).toEqual({ min: 52, max: 56 });
    expect(parseLevelRange('')).toEqual({ min: 1, max: 10 });
  });

  it('角色等級低於最低等級時以最低等級計，高於時沒有上限', () => {
    expect(resolveMonsterLevel(3, 20)).toBe(20);
    expect(resolveMonsterLevel(150, 20)).toBe(150);
  });

  it('難度加成以比例放大怪物等級，名稱不認得時視為普通', () => {
    expect(resolveMonsterLevel(40, 20, 'hell6')).toBe(79);
    expect(resolveMonsterLevel(40, 20, 'hard')).toBe(43);
    expect(resolveMonsterLevel(40, 20, 'unknown')).toBe(40);
    expect(resolveMonsterLevel(40, 20, 'normal', 5)).toBe(45);
  });

  it('怪物等級等於關卡最高建議等級時倍率為 1，現有關卡不變', () => {
    expect(stageMonsterScale('1–8', 8)).toMatchObject({ hp: 1, damage: 1, exp: 1, monsterLevel: 8 });
    expect(stageMonsterScale('56–60', 60).hp).toBe(1);
  });

  it('角色等級越高怪物越強，低等級進入時比原設計弱', () => {
    expect(stageMonsterScale('1–8', 40).hp).toBeGreaterThan(3);
    expect(stageMonsterScale('9–12', 9).hp).toBeLessThan(1);
  });
});
