import { describe, expect, it } from 'vitest';

import {
  ACHIEVEMENT_CATALOG, completedAchievements, measureAchievement, normalizeAchievements,
} from '../achievements/achievement.rules';
import { getMonsterSummonSpecs, planMonsterSplit } from '../monsters/monster-behaviors.rules';

import {
  applyBattleKillsToAchievements,
  recordMonsterKillToLedger,
  type KillLedgerSnapshot,
} from './monster-settlement';

describe('E6 monsters 擊殺統計與成就進度結算（含 Porings 分裂怪與 MVP）', () => {
  it('擊殺一般 Poring、Mastering 分裂出的 8 隻 Poring 與 Mastering MVP 皆正確寫入 killsBy 與成就進度，並排除 T3 臨時單位', () => {
    let ledger: KillLedgerSnapshot = {
      kills: 0,
      bossKills: 0,
      killsByMonster: {},
      mvpsDefeated: [],
    };

    // 1. 模擬 Mastering 觸發「¡Me parto en Porings!」分裂出 8 隻 Poring
    const splitSpec = getMonsterSummonSpecs('mastering')[0]!;
    const splitSpawns = planMonsterSplit({
      spec: splitSpec,
      originX: 800,
      originY: 800,
      waveTimeSec: 180,
      mobHpMult: 1,
      rng: () => 0.25,
    });
    expect(splitSpawns).toHaveLength(8);

    // 2. 擊殺 92 隻場上 Poring + 8 隻分裂 Poring + 1 隻 Mastering MVP + 2 隻 T3 圖騰
    for (let i = 0; i < 92; i++) {
      ledger = recordMonsterKillToLedger(ledger, { defId: 'poring', tier: 'normal' });
    }
    for (const spawned of splitSpawns) {
      ledger = recordMonsterKillToLedger(ledger, { defId: spawned.defId, tier: 'normal' });
    }
    ledger = recordMonsterKillToLedger(ledger, { defId: 'mastering', tier: 'mvp' });
    ledger = recordMonsterKillToLedger(ledger, { defId: 't3_totem', tier: 'normal', isT3Unit: true });
    ledger = recordMonsterKillToLedger(ledger, { defId: 't3_caster', tier: 'normal', isT3Unit: true });

    expect(ledger.killsByMonster['poring']).toBe(100);
    expect(ledger.killsByMonster['mastering']).toBe(1);
    expect(ledger.killsByMonster['t3_totem']).toBeUndefined();
    expect(ledger.killsByMonster['t3_caster']).toBeUndefined();
    expect(ledger.mvpsDefeated).toEqual(['mastering']);
    expect(ledger.bossKills).toBe(1);

    // 3. 結算寫入帳號成就進度（對齊 main `Rw` -> `SI` @100500）
    const emptyProgress = normalizeAchievements({}, []);
    const updated = applyBattleKillsToAchievements(emptyProgress, {
      characterId: 'hero-1',
      jobId: 'swordsman',
      summary: {
        kills: ledger.kills,
        victory: true,
        killsByMonster: ledger.killsByMonster,
        mvpsDefeated: ledger.mvpsDefeated,
      },
    });

    expect(updated.kills['poring']).toBe(100);
    expect(updated.kills['mastering']).toBe(1);
    expect(updated.kills['t3_totem']).toBeUndefined();
    expect(updated.totalKills).toBe(103);
    expect(updated.runs).toBe(1);
    expect(updated.wins).toBe(1);
    expect(updated.jobs).toContain('swordsman');

    // 4. 驗證真實 ACHIEVEMENT_CATALOG 內的狩獵／頭目成就進度確實推進
    const poringHunt = ACHIEVEMENT_CATALOG.find(
      (a) => a.measure.kind === 'kills' && a.measure.ids.includes('poring'),
    );
    const masteringBoss = ACHIEVEMENT_CATALOG.find(
      (a) => a.measure.kind === 'kills' && a.measure.ids.includes('mastering'),
    );
    expect(poringHunt).toBeDefined();
    expect(masteringBoss).toBeDefined();
    expect(measureAchievement(poringHunt!, updated)).toBe(100);
    expect(measureAchievement(masteringBoss!, updated)).toBe(1);

    const unlockedIds = completedAchievements(updated).map((a) => a.id);
    expect(unlockedIds).toContain(masteringBoss!.id);
  });

  it('dev 角色與 skipped 場次不計入成就進度（對齊 main SI @100500）', () => {
    const base = normalizeAchievements({}, []);
    const devRes = applyBattleKillsToAchievements(base, {
      characterId: 'dev',
      jobId: 'swordsman',
      summary: { kills: 50, victory: true, killsByMonster: { poring: 50 }, mvpsDefeated: ['mastering'] },
    });
    expect(devRes.totalKills).toBe(0);
    expect(devRes.kills['poring']).toBeUndefined();

    const skippedRes = applyBattleKillsToAchievements(base, {
      characterId: 'hero-1',
      jobId: 'swordsman',
      skipped: true,
      summary: { kills: 50, victory: true, killsByMonster: { poring: 50 }, mvpsDefeated: [] },
    });
    expect(skippedRes.runs).toBe(0);
  });
});
