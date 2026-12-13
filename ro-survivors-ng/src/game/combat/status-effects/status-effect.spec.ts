import { describe, expect, it } from 'vitest';
import { getMonster, MonsterTier } from '../../monsters';
import {
  EXPANDED_STATUS_CATALOG,
  EXPANDED_STATUS_IDS,
  HARD_CC_IMMUNITY_SEC,
  MONSTER_STATUS_ATTACK_LIST,
  STATUS_DOT_INTERVAL_SEC,
  STATUS_LABEL_KEYS,
  applyDamageToActiveStatuses,
  checkStatusImmunity,
  computeStatusChanceResistance,
  computeStatusDurationResistance,
  computeStatusDurationSec,
  computeStatusStatModifiers,
  deriveMonsterStatusStats,
  evaluateStatusApplication,
  getExpandedStatus,
  getMonsterStatusAttack,
  isExpandedStatusDirection,
  isHardCcStatus,
  isImmuneToStatus,
  listExpandedStatuses,
  listMonsterStatusAttacks,
  tickActiveStatus,
  type ActiveStatusInstance,
  type ExpandedStatusId,
} from './index';

describe('E3 擴充異常狀態目錄與作用方向界定', () => {
  it('收錄全部 9 種 RO 異常狀態且皆標記為擴充內容並附來源', () => {
    expect(EXPANDED_STATUS_IDS).toHaveLength(9);
    const all = listExpandedStatuses();
    expect(all).toHaveLength(9);

    for (const def of all) {
      expect(def.expanded).toBe(true);
      expect(def.baseDurationSec).toBeGreaterThan(0);
      expect(def.stackable).toBe(false);
      expect(def.maxStacks).toBe(1);
      expect(def.source.length).toBeGreaterThan(0);
      expect(getExpandedStatus(def.id)).toBe(def);
    }
  });

  it('依原作盤點結果嚴格區分雙向全新與僅怪對玩家擴充', () => {
    // 玩家對怪物方向：sleep / curse / silence 與卡片冰凍 freeze 納入 E3 擴充範圍
    const playerToMonster = listExpandedStatuses('player_to_monster').map((d) => d.id);
    expect(playerToMonster).toEqual(['sleep', 'curse', 'silence', 'freeze']);

    // 怪物對玩家方向原作完全沒有通用異常系統，全部 9 種皆為擴充
    const monsterToPlayer = listExpandedStatuses('monster_to_player').map((d) => d.id);
    expect(monsterToPlayer).toEqual([...EXPANDED_STATUS_IDS]);

    expect(isExpandedStatusDirection('sleep', 'player_to_monster')).toBe(true);
    expect(isExpandedStatusDirection('freeze', 'player_to_monster')).toBe(true);
    expect(isExpandedStatusDirection('stun', 'player_to_monster')).toBe(false);
    expect(isExpandedStatusDirection('blind', 'player_to_monster')).toBe(false);
    expect(isExpandedStatusDirection('stun', 'monster_to_player')).toBe(true);
    expect(isExpandedStatusDirection('blind', 'monster_to_player')).toBe(true);
  });
});

describe('免疫判定（Boss / MVP、不死屬性／種族、毒屬性與外部免疫）', () => {
  it('MVP 與 Mini 頭目免疫全部 9 種異常狀態（含 MVP 免疫石化）', () => {
    for (const id of EXPANDED_STATUS_IDS) {
      expect(checkStatusImmunity(id, { tier: 'mvp' })).toEqual({
        immune: true,
        reason: 'boss_tier',
      });
      expect(checkStatusImmunity(id, { tier: 'mini' })).toEqual({
        immune: true,
        reason: 'boss_tier',
      });
      expect(isImmuneToStatus(id, { tier: 'normal' })).toBe(false);
    }
  });

  it('不死屬性與不死種族免疫冰凍、石化、睡眠、中毒、詛咒與出血，但不免疫暈眩、沉默、黑暗', () => {
    const undeadImmune: ExpandedStatusId[] = [
      'sleep',
      'curse',
      'freeze',
      'petrify',
      'poison',
      'bleed',
    ];
    const undeadVulnerable: ExpandedStatusId[] = ['stun', 'silence', 'blind'];

    for (const id of undeadImmune) {
      expect(checkStatusImmunity(id, { element: 'undead' })).toEqual({
        immune: true,
        reason: 'element',
      });
      expect(checkStatusImmunity(id, { race: 'undead' })).toEqual({
        immune: true,
        reason: 'race',
      });
    }
    for (const id of undeadVulnerable) {
      expect(isImmuneToStatus(id, { element: 'undead', race: 'undead' })).toBe(false);
    }
  });

  it('毒屬性免疫中毒，且支援全異常免疫與指定狀態免疫清單', () => {
    expect(checkStatusImmunity('poison', { element: 'poison' })).toEqual({
      immune: true,
      reason: 'element',
    });
    expect(isImmuneToStatus('bleed', { element: 'poison' })).toBe(false);
    expect(checkStatusImmunity('stun', { statusImmune: true })).toEqual({
      immune: true,
      reason: 'status_immune',
    });
    expect(checkStatusImmunity('silence', { immuneStatuses: ['silence'] })).toEqual({
      immune: true,
      reason: 'explicit',
    });
  });
});

describe('依素質計算抗性與實際持續時間', () => {
  it('VIT 抗暈眩與中毒，LUK 提供 1/3 輔助抗性，滿 100 達完全免疫', () => {
    expect(computeStatusChanceResistance('stun', { vit: 0, luk: 0 })).toBe(0);
    expect(computeStatusChanceResistance('stun', { vit: 50, luk: 0 })).toBeCloseTo(0.5, 6);
    expect(computeStatusChanceResistance('stun', { vit: 40, luk: 30 })).toBeCloseTo(0.5, 6);
    expect(computeStatusChanceResistance('stun', { vit: 100, luk: 0 })).toBe(1);
    expect(computeStatusChanceResistance('poison', { vit: 60, luk: 120 })).toBe(1);

    // 暈眩基本 1.5 s：50% 抗性 → 0.75 s，100% 抗性 → 0 s
    expect(computeStatusDurationSec('stun', { vit: 0 })).toBe(1.5);
    expect(computeStatusDurationSec('stun', { vit: 50 })).toBe(0.75);
    expect(computeStatusDurationSec('stun', { vit: 100 })).toBe(0);
  });

  it('INT 抗沉默與睡眠；冰凍與石化於無 mdef 時以 INT 代理，提供 mdef 時優先採 mdef', () => {
    expect(computeStatusChanceResistance('silence', { int: 60, luk: 30 })).toBeCloseTo(0.7, 6);
    expect(computeStatusDurationSec('silence', { int: 50 })).toBe(2.0);
    expect(computeStatusDurationSec('sleep', { int: 75 })).toBe(1.0);

    // 未傳 mdef：以 INT 代理
    expect(computeStatusChanceResistance('freeze', { int: 40, luk: 30 })).toBeCloseTo(0.5, 6);
    expect(computeStatusDurationSec('petrify', { int: 60 })).toBe(1.0);
    // 顯式傳入 mdef：優先採用 mdef
    expect(computeStatusChanceResistance('freeze', { int: 10, mdef: 80, luk: 0 })).toBeCloseTo(
      0.8,
      6,
    );
    expect(computeStatusDurationSec('petrify', { int: 10, mdef: 100 })).toBe(0);
  });

  it('詛咒的機率抗性由 LUK 決定、持續時間縮減由 VIT 獨立決定', () => {
    expect(computeStatusChanceResistance('curse', { luk: 60, vit: 0 })).toBeCloseTo(0.6, 6);
    expect(computeStatusDurationResistance('curse', { luk: 60, vit: 0 })).toBe(0);
    expect(computeStatusDurationSec('curse', { luk: 60, vit: 0 })).toBe(6.0);

    expect(computeStatusChanceResistance('curse', { luk: 0, vit: 50 })).toBe(0);
    expect(computeStatusDurationResistance('curse', { luk: 0, vit: 50 })).toBeCloseTo(0.5, 6);
    expect(computeStatusDurationSec('curse', { luk: 0, vit: 50 })).toBe(3.0);
    expect(computeStatusDurationSec('curse', { luk: 0, vit: 100 })).toBe(0);
  });

  it('黑暗由 (VIT+INT)/2 + LUK/3 抗性；出血由 (VIT+AGI)/2 + LUK/3 抗性', () => {
    expect(computeStatusChanceResistance('blind', { vit: 40, int: 60, luk: 0 })).toBeCloseTo(
      0.5,
      6,
    );
    expect(computeStatusDurationSec('blind', { vit: 40, int: 60 })).toBe(2.5);

    expect(computeStatusChanceResistance('bleed', { vit: 30, agi: 70, luk: 0 })).toBeCloseTo(
      0.5,
      6,
    );
    expect(computeStatusDurationSec('bleed', { vit: 30, agi: 70 })).toBe(4.0);
  });

  it('免疫目標的實際持續時間一律為 0，且怪物等級可推導等效抗性素質', () => {
    expect(computeStatusDurationSec('petrify', { int: 0 }, undefined, { tier: 'mvp' })).toBe(0);
    expect(deriveMonsterStatusStats(100)).toEqual({ vit: 40, int: 40, agi: 40, luk: 40 });
    expect(deriveMonsterStatusStats(0)).toEqual({ vit: 0, int: 0, agi: 0, luk: 0 });
  });
});

describe('異常狀態施加判定（expandedContent 閘門、方向過濾、亂數與刷新）', () => {
  it('expandedContent 關閉時一律拒絕，保持原有狀態不變', () => {
    const result = evaluateStatusApplication({
      statusId: 'sleep',
      direction: 'player_to_monster',
      expandedContent: false,
      baseChance: 1,
      targetStats: { int: 0 },
      rng: () => 0,
    });
    expect(result.applied).toBe(false);
    expect(result.reason).toBe('disabled');
    expect(result.nextState).toBeNull();
  });

  it('原作已有的玩家對怪物狀態在 player_to_monster 方向會被拒絕，避免覆蓋原作邏輯', () => {
    const result = evaluateStatusApplication({
      statusId: 'poison',
      direction: 'player_to_monster',
      expandedContent: true,
      baseChance: 1,
      targetStats: { vit: 0 },
      rng: () => 0,
    });
    expect(result.applied).toBe(false);
    expect(result.reason).toBe('direction_not_expanded');
  });

  it('抗性同時降低命中機率與持續時間，且重複施加時刷新為較長剩餘時間並保留 DoT 計時', () => {
    const resisted = evaluateStatusApplication({
      statusId: 'silence',
      direction: 'player_to_monster',
      expandedContent: true,
      baseChance: 0.8,
      targetStats: { int: 50 }, // 50% resist -> effectiveChance = 0.4
      rng: () => 0.45,
    });
    expect(resisted.applied).toBe(false);
    expect(resisted.reason).toBe('resisted');
    expect(resisted.effectiveChance).toBeCloseTo(0.4, 6);

    const applied = evaluateStatusApplication({
      statusId: 'poison',
      direction: 'monster_to_player',
      expandedContent: true,
      baseChance: 1,
      targetStats: { vit: 50 }, // 6.0 * 0.5 = 3.0 s
      existing: { id: 'poison', remainingSec: 1.2, tickAccSec: 0.35, stacks: 1 },
      rng: () => 0.1,
    });
    expect(applied.applied).toBe(true);
    expect(applied.nextState).toEqual({
      id: 'poison',
      remainingSec: 3.0,
      tickAccSec: 0.35,
      stacks: 1,
    });

    // 既有剩餘時間較長時不被縮短
    const shorterRefresh = evaluateStatusApplication({
      statusId: 'poison',
      direction: 'monster_to_player',
      expandedContent: true,
      baseChance: 1,
      baseDurationSec: 2,
      targetStats: { vit: 0 },
      existing: { id: 'poison', remainingSec: 4.5, tickAccSec: 0.2, stacks: 1 },
      rng: () => 0,
    });
    expect(shorterRefresh.applied).toBe(true);
    expect(shorterRefresh.nextState?.remainingSec).toBe(4.5);
  });

  it('詛咒目標滿 100 VIT 時雖機率未免疫，但實際時長為 0 秒仍不生效', () => {
    const result = evaluateStatusApplication({
      statusId: 'curse',
      direction: 'monster_to_player',
      expandedContent: true,
      baseChance: 1,
      targetStats: { luk: 0, vit: 100 },
      rng: () => 0,
    });
    expect(result.applied).toBe(false);
    expect(result.reason).toBe('zero_duration');
  });
});

describe('每 tick 持續傷害與受擊驚醒規則', () => {
  it('中毒每 0.5 s 扣 1.5% MaxHP，且 HP 降至 25% 下限即停止扣血（不致死）', () => {
    let state: ActiveStatusInstance = {
      id: 'poison',
      remainingSec: EXPANDED_STATUS_CATALOG.poison.baseDurationSec,
      tickAccSec: 0,
      stacks: 1,
    };

    // 1000 MaxHP -> 每 0.5 s 扣 15 HP；走 1.0 s 結算 2 次共 30 HP
    const step1 = tickActiveStatus(state, 1.0, 1000, 1000);
    expect(step1.tickCount).toBe(2);
    expect(step1.damage).toBe(30);
    expect(step1.nextHp).toBe(970);
    expect(step1.lethal).toBe(false);
    expect(step1.expired).toBe(false);
    state = step1.nextState!;

    // 血量接近 25% 下限（260 / 1000，下限 250）：僅扣 10 HP 後停在 250
    const nearFloor = tickActiveStatus(state, 1.0, 260, 1000);
    expect(nearFloor.damage).toBe(10);
    expect(nearFloor.nextHp).toBe(250);
    expect(nearFloor.lethal).toBe(false);

    // 已在 25% 以下時不再扣血
    const belowFloor = tickActiveStatus(state, 1.0, 200, 1000);
    expect(belowFloor.damage).toBe(0);
    expect(belowFloor.nextHp).toBe(200);
  });

  it('出血每 0.5 s 扣 1.0% MaxHP 且無 25% 下限保護（可致死）', () => {
    const bleed: ActiveStatusInstance = {
      id: 'bleed',
      remainingSec: 8.0,
      tickAccSec: 0,
      stacks: 1,
    };

    const tick1 = tickActiveStatus(bleed, STATUS_DOT_INTERVAL_SEC, 500, 1000);
    expect(tick1.tickCount).toBe(1);
    expect(tick1.damage).toBe(10);
    expect(tick1.nextHp).toBe(490);
    expect(tick1.lethal).toBe(false);

    // 殘血 15 HP 走 1.0 s（2 次 × 10）→ 致死歸 0
    const fatal = tickActiveStatus(bleed, 1.0, 15, 1000);
    expect(fatal.damage).toBe(15);
    expect(fatal.nextHp).toBe(0);
    expect(fatal.lethal).toBe(true);
  });

  it('石化每 0.5 s 扣 0.5% MaxHP 且不低於 25%；到期時不會額外結算超時 tick', () => {
    const petrify: ActiveStatusInstance = {
      id: 'petrify',
      remainingSec: 0.6,
      tickAccSec: 0,
      stacks: 1,
    };
    // 傳入 dt=2.0 s，但狀態僅剩 0.6 s → 只結算 1 次（0.5 s）並過期
    const res = tickActiveStatus(petrify, 2.0, 1000, 1000);
    expect(res.expired).toBe(true);
    expect(res.nextState).toBeNull();
    expect(res.tickCount).toBe(1);
    expect(res.damage).toBe(5);
    expect(res.nextHp).toBe(995);
  });

  it('受到直接傷害時僅解除具備 wakeOnDamage 的狀態（睡眠、冰凍、石化），保留其他狀態', () => {
    const active: ActiveStatusInstance[] = [
      { id: 'sleep', remainingSec: 3, tickAccSec: 0, stacks: 1 },
      { id: 'freeze', remainingSec: 1.5, tickAccSec: 0, stacks: 1 },
      { id: 'curse', remainingSec: 5, tickAccSec: 0, stacks: 1 },
      { id: 'poison', remainingSec: 4, tickAccSec: 0, stacks: 1 },
    ];

    const noHit = applyDamageToActiveStatuses(active, 0);
    expect(noHit.broken).toEqual([]);
    expect(noHit.remaining).toHaveLength(4);

    const onHit = applyDamageToActiveStatuses(active, 25);
    expect(onHit.broken).toEqual(['sleep', 'freeze']);
    expect(onHit.remaining.map((s) => s.id)).toEqual(['curse', 'poison']);
  });
});

describe('狀態能力修正彙總（黑暗命中、詛咒 LUK/移速、沉默施法、睡眠暴擊等）', () => {
  it('無異常狀態時所有倍率為 1 且旗標為 false', () => {
    expect(computeStatusStatModifiers([])).toEqual({
      incapacitated: false,
      cannotCastSkills: false,
      wakeOnDamage: false,
      blockNaturalRegen: false,
      fleeMult: 1,
      hitMult: 1,
      atkMult: 1,
      defMult: 1,
      moveSpeedMult: 1,
      lukOverride: null,
      incomingCritBonus: 0,
      visionScale: 1,
      elementOverride: null,
    });
  });

  it('單一狀態修正符合 RO 規則換算（黑暗、詛咒、沉默、睡眠、冰凍、石化）', () => {
    const blind = computeStatusStatModifiers(['blind']);
    expect(blind.hitMult).toBe(0.75);
    expect(blind.fleeMult).toBe(0.75);
    expect(blind.visionScale).toBe(0.6);

    const curse = computeStatusStatModifiers(['curse']);
    expect(curse.lukOverride).toBe(0);
    expect(curse.atkMult).toBe(0.75);
    expect(curse.moveSpeedMult).toBe(0.6);

    const silence = computeStatusStatModifiers(['silence']);
    expect(silence.cannotCastSkills).toBe(true);
    expect(silence.incapacitated).toBe(false);

    const sleep = computeStatusStatModifiers(['sleep']);
    expect(sleep.incapacitated).toBe(true);
    expect(sleep.fleeMult).toBe(0);
    expect(sleep.wakeOnDamage).toBe(true);
    expect(sleep.incomingCritBonus).toBe(0.5);

    const freeze = computeStatusStatModifiers(['freeze']);
    expect(freeze.defMult).toBe(0.5);
    expect(freeze.elementOverride).toBe('water');

    const petrify = computeStatusStatModifiers(['petrify']);
    expect(petrify.defMult).toBe(0.5);
    expect(petrify.elementOverride).toBe('earth');
  });

  it('多個狀態疊加時採倍率相乘、旗標聯集，且忽略已過期實例與重複 ID', () => {
    const combined = computeStatusStatModifiers([
      { id: 'poison', remainingSec: 4, tickAccSec: 0, stacks: 1 },
      { id: 'curse', remainingSec: 5, tickAccSec: 0, stacks: 1 },
      { id: 'blind', remainingSec: 3, tickAccSec: 0, stacks: 1 },
      { id: 'blind', remainingSec: 2, tickAccSec: 0, stacks: 1 }, // 重複不重複套乘
      { id: 'silence', remainingSec: 0, tickAccSec: 0, stacks: 1 }, // 已過期忽略
    ]);
    expect(combined.defMult).toBe(0.75);
    expect(combined.atkMult).toBe(0.75);
    expect(combined.moveSpeedMult).toBe(0.6);
    expect(combined.lukOverride).toBe(0);
    expect(combined.hitMult).toBe(0.75);
    expect(combined.fleeMult).toBe(0.75);
    expect(combined.blockNaturalRegen).toBe(true);
    expect(combined.cannotCastSkills).toBe(false);
  });
});

describe('一般怪物附帶異常狀態對應表與硬控免疫常數', () => {
  it('攻擊來源均為怪物目錄中的一般怪物，且能對玩家施加對應狀態', () => {
    for (const { monsterId, statusId } of MONSTER_STATUS_ATTACK_LIST) {
      expect(getMonster(monsterId)?.tier, monsterId).toBe(MonsterTier.Normal);
      expect(isExpandedStatusDirection(statusId, 'monster_to_player'), monsterId).toBe(true);
    }
  });

  it('每種怪物最多對應一種狀態、機率位於 5%–10% 且涵蓋全部 9 種異常狀態', () => {
    const list = listMonsterStatusAttacks();
    expect(list).toBe(MONSTER_STATUS_ATTACK_LIST);
    expect(list.length).toBeGreaterThanOrEqual(9);

    const seenMonsters = new Set<string>();
    const coveredStatuses = new Set<ExpandedStatusId>();
    for (const entry of list) {
      expect(seenMonsters.has(entry.monsterId)).toBe(false);
      seenMonsters.add(entry.monsterId);
      expect(entry.chance).toBeGreaterThanOrEqual(0.05);
      expect(entry.chance).toBeLessThanOrEqual(0.1);
      expect(entry.source.length).toBeGreaterThan(0);
      expect(getMonsterStatusAttack(entry.monsterId)).toBe(entry);
      coveredStatuses.add(entry.statusId);
    }

    for (const id of EXPANDED_STATUS_IDS) {
      expect(coveredStatuses.has(id)).toBe(true);
      expect(STATUS_LABEL_KEYS[id].length).toBeGreaterThan(0);
    }
    expect(getMonsterStatusAttack('poring')).toBeUndefined();
    expect(getMonsterStatusAttack('mastering')).toBeUndefined();
    expect(getMonsterStatusAttack('ink_serpent')).toBeUndefined();
  });

  it('硬控分類僅涵蓋暈眩／冰凍／石化／睡眠，且硬控解除後免疫期為 2 秒', () => {
    expect(HARD_CC_IMMUNITY_SEC).toBe(2.0);
    expect(isHardCcStatus('stun')).toBe(true);
    expect(isHardCcStatus('freeze')).toBe(true);
    expect(isHardCcStatus('petrify')).toBe(true);
    expect(isHardCcStatus('sleep')).toBe(true);
    expect(isHardCcStatus('poison')).toBe(false);
    expect(isHardCcStatus('curse')).toBe(false);
    expect(isHardCcStatus('silence')).toBe(false);
    expect(isHardCcStatus('blind')).toBe(false);
    expect(isHardCcStatus('bleed')).toBe(false);
  });
});
