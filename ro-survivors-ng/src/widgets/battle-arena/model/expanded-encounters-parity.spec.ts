import { describe, expect, it } from 'vitest';
import { getExpandedMonsterCardDrop } from '@entities/card';
import {
  EXPANDED_STAGE_ENCOUNTERS,
  EXPANSION_GEAR_DROPS,
  EXPANSION_GEAR_SOURCES,
  STAGE_ENCOUNTERS,
  getStageEncounters,
  listStages,
} from '@entities/stage';
import { getMonsterGearDrops, MONSTER_CARD_DROPS, MONSTER_GEAR_DROPS } from './battle-tables';

describe('E6 擴充頭目掉寶顯示資料與實戰掉落表一致性', () => {
  it('關閉擴充時，保留原版條目、合併新增武器，隱藏擴充遭遇', () => {
    const encounters = getStageEncounters(false);
    expect(getStageEncounters()).toBe(encounters);
    expect(Object.keys(encounters)).toEqual(Object.keys(STAGE_ENCOUNTERS));
    expect(encounters['eddga']).toEqual(STAGE_ENCOUNTERS['eddga']);
    expect(encounters['drainliar']?.gear).toContain(1803);
    expect(getStageEncounters(false)['baphomet']).toBeUndefined();
    expect(getStageEncounters(false)['orc_hero']).toBeUndefined();
    expect(getStageEncounters(false)['hatii']).toBeUndefined();
    expect(getStageEncounters(false)['stormy_knight']).toBeUndefined();
  });

  it('開啟擴充時補齊巴風特（4147）、獸人英雄（4143）、卡崙（4324）與冰暴騎士（4318）卡片顯示，並保留原作全部條目', () => {
    const encounters = getStageEncounters(true);
    expect(encounters['baphomet']).toEqual({ gear: [2256, 1466, 2255, 1460], card: 4147 });
    expect(encounters['orc_hero']).toEqual({ gear: [2299, 1304, 2205, 1460], card: 4143 });
    expect(encounters['hatii']).toEqual({ gear: [], card: 4324 });
    expect(encounters['stormy_knight']).toEqual({ gear: [], card: 4318 });
    expect(encounters['osiris']).toEqual({ ...STAGE_ENCOUNTERS['osiris'],
      gear: [...STAGE_ENCOUNTERS['osiris']!.gear, 1262] });
    expect(encounters['vagabond_wolf']).toEqual(STAGE_ENCOUNTERS['vagabond_wolf']);
    expect(encounters['dragon_fly']).toEqual(STAGE_ENCOUNTERS['dragon_fly']);
    expect(encounters['high_orc']).toEqual(STAGE_ENCOUNTERS['high_orc']);
  });

  it('EXPANDED_STAGE_ENCOUNTERS 的每張卡片與裝備皆存在於 battle-tables 實戰掉落表', () => {
    const entries = Object.entries(EXPANDED_STAGE_ENCOUNTERS);
    expect(entries.length).toBeGreaterThan(0);

    for (const [monsterId, details] of entries) {
      expect(details).toBeDefined();
      if (details!.card !== undefined) {
        const actualCard = MONSTER_CARD_DROPS[monsterId] ?? getExpandedMonsterCardDrop(monsterId);
        expect(
          actualCard,
          `怪物 ${monsterId} 顯示卡片 ${details!.card} 必須與實戰掉落表一致`,
        ).toBe(details!.card);
      }
      const actualGearIds = new Set((MONSTER_GEAR_DROPS[monsterId] ?? []).map((entry) => entry.id));
      for (const gearId of details!.gear) {
        expect(
          actualGearIds.has(gearId),
          `怪物 ${monsterId} 顯示裝備 ${gearId} 必須存在於 battle-tables 實際掉落`,
        ).toBe(true);
      }
    }
  });

  it('擴充裝備來源與掉落預覽相符，且不借用來源怪物的卡片', () => {
    const preview = getStageEncounters(true);
    for (const [monsterId, rates] of Object.entries(EXPANSION_GEAR_DROPS)) {
      expect(getMonsterGearDrops(monsterId, true, true)).toEqual(rates);
      expect(preview[monsterId]?.gear).toEqual(rates?.map(({ id }) => id));
      expect(getMonsterGearDrops(monsterId, true)).toHaveLength(0);
    }
    for (const [monsterId, sourceId] of Object.entries(EXPANSION_GEAR_SOURCES)) {
      expect(sourceId).toBeDefined();
      const inherited = MONSTER_GEAR_DROPS[sourceId!];
      expect(inherited.length).toBeGreaterThan(0);
      expect(getMonsterGearDrops(monsterId, true, true)).toEqual(inherited);
      expect(preview[monsterId]?.gear).toHaveLength(inherited.length);
      expect(preview[monsterId]?.gear).toEqual(expect.arrayContaining(inherited.map(({ id }) => id)));
      expect(preview[monsterId]?.card).toBe(
        MONSTER_CARD_DROPS[monsterId] ?? getExpandedMonsterCardDrop(monsterId),
      );
      expect(getMonsterGearDrops(monsterId, true)).toHaveLength(0);
    }
  });

  it('原生金字塔與擴充關卡頭目的顯示掉寶與實戰掉落一致', () => {
    const encounters = getStageEncounters(true);
    const expandedStages = listStages(true).filter((stage) => stage.expanded || stage.id === 'pyramid');
    const bossIds = [
      ...new Set(
        expandedStages.flatMap((stage) => [...stage.minis.map((m) => m.id), stage.mvp.id]),
      ),
    ];

    expect(bossIds).toEqual(
      expect.arrayContaining([
        'ghostring', 'deviling', 'osiris', 'vagabond_wolf', 'dragon_fly', 'baphomet',
        'high_orc', 'orc_hero', 'baby_hatii', 'hatii', 'stormy_knight',
      ]),
    );

    for (const bossId of bossIds) {
      const shown = encounters[bossId];
      const actualCard = MONSTER_CARD_DROPS[bossId] ?? getExpandedMonsterCardDrop(bossId);
      const actualGear = getMonsterGearDrops(bossId, true, true);
      const actualGearIds = [...new Set(actualGear.map((g) => g.id))].sort((a, b) => a - b);
      const shownGearIds = [...(shown?.gear ?? [])].sort((a, b) => a - b);

      expect(shown?.card, `頭目 ${bossId} 卡片顯示須與實戰掉落一致`).toBe(actualCard);
      expect(shownGearIds, `頭目 ${bossId} 裝備顯示須與實戰掉落一致`).toEqual(actualGearIds);
    }
  });
});
