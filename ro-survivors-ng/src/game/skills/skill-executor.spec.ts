import { TALENT_EFFECT_DETAILS } from '../talents/talent-effects.catalog';
import { describe, expect, it, vi } from 'vitest';
import { boltLevelCount } from './skill-modifiers';

import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { createEmptySkillMod } from '../combat/battle-constants';
import { ForgeSkillEffectKind } from '../equipment/forge-skill-effect';
import { normalizeAccountStash } from '../inventory/account-stash';
import { ADVANCED_SKILLS } from './advanced-skills.catalog';
import { isSecondJobSkill } from './second-job-skills.catalog';
import { skillLevelValue } from './skill-level-curve.rules';
import { SkillTag } from './skill.constants';

import { computeBattleStats } from '../characters/stats/compute-battle-stats';
import { EMPTY_BUFF_SNAPSHOT } from '../combat/damage-pipeline';
import { skillCastVolume } from './battle-skill-audio';
import {
  type SkillExecutionHost,
  type SkillTargetRef,
  applySkillUpgrade,
  computeEffectiveSkillMod,
  computeSkillCooldownMs,
  counterPlayerHit,
  createRuntimeSkillSlot,
  executeActiveSkill,
  rollSkillUpgrade,
  sharedSkillUpgrades,
  skillTooltipStats,
  tickSkillSlot,
} from './skill-executor';
import { SKILL_REGISTRY } from './skill-registry.catalog';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from './skill-specs.catalog';
import type { ActiveSkillSpec } from './skill-specs.schema';
import { toPublicSkillSlot } from './skill-slots';

/** 建立可觀察技能施放和戰鬥數值的測試宿主。 */
function createMockHost(
  lowHp = false,
  doubleChanceOverride?: number,
  extOverride?: Record<string, number>,
) {
  const base = createCharacter(
    { name: 'Mage', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'skill-test', createdAt: 1, characters: [] },
  );
  const character = {
    ...base,
    stats: { str: 10, agi: 15, vit: 10, int: 25, dex: 20, luk: 10 },
  };
  const computed = computeBattleStats({
    character,
    stash: normalizeAccountStash({}),
    runLevel: 1,
    passives: {},
    runItems: {},
  });

  const target: SkillTargetRef = {
    id: 1,
    defId: 'poring',
    x: 1060,
    y: 1000,
    radius: 22,
    hp: 500,
    maxHp: 500,
    isBoss: false,
    isElite: false,
    dead: false,
  };

  let directHits = 0;
  let projectiles = 0;
  let zones = 0;
  let buffs = 0;
  let heals = 0;
  let shields = 0;
  let zenyGained = 0;
  let selfHpConsumed = 0;
  let signumApplied = 0;
  let detectMarks = 0;
  let vendingMachines = 0;
  let markedVending = false;
  const buffMap: Record<string, { value: number; durationMs: number; stacks: number }> = {};
  const scheduled: Array<() => void> = [];

  const stats =
    doubleChanceOverride !== undefined
      ? { ...computed.stats, doubleChance: doubleChanceOverride }
      : computed.stats;
  const derived = extOverride
    ? { ...computed.derived, ext: { ...computed.derived.ext, ...extOverride } }
    : computed.derived;

  const host: SkillExecutionHost = {
    playerX: 1000,
    playerY: 1000,
    playerHp: lowHp ? Math.round(stats.maxHp * 0.15) : stats.maxHp,
    playerMaxHp: stats.maxHp,
    summonMirror: (hp, durationMs) => {
      if (hp <= 0 || durationMs <= 0) return false;
      buffs++;
      return true;
    },
    facingX: 1,
    facingY: 0,
    aimX: 1,
    aimY: 0,
    stats,
    derived,
    buffs: EMPTY_BUFF_SNAPSHOT,
    easyMode: false,
    rng: () => 0.2,
    findNearestEnemy: () => target,
    findNearestEnemies: () => [target],
    findEnemiesInRadius: () => [target],
    findRandomEnemies: () => [target],
    dealDirectDamage: () => {
      directHits += 1;
    },
    spawnProjectile: () => {
      projectiles += 1;
    },
    spawnZone: () => {
      zones += 1;
    },
    applyBuff: (id, value, durationMs, stacks = 1) => {
      buffs += 1;
      buffMap[id] = { value, durationMs, stacks };
    },
    healPlayer: () => {
      heals += 1;
    },
    grantShield: () => {
      shields += 1;
    },
    grantZeny: (amt) => {
      zenyGained += amt;
    },
    consumeSelfHp: (amt) => {
      selfHpConsumed += amt;
    },
    applySignum: () => {
      signumApplied += 1;
    },
    applyDetectMark: () => {
      detectMarks += 1;
    },
    startVending: (vending) => {
      vendingMachines += 1;
      markedVending = vending.marked;
    },
    emitSkillCast: () => {},
    emitFx: () => {},
    emitSfx: () => {},
    scheduleAction: (_delay, fn) => {
      scheduled.push(fn);
    },
  };

  return {
    host,
    stats: computed.stats,
    derived,
    buffMap,
    flushScheduled: () => {
      for (const action of scheduled.splice(0)) action();
    },
    counts: () => ({
      directHits,
      projectiles,
      zones,
      buffs,
      heals,
      shields,
      zenyGained,
      selfHpConsumed,
      signumApplied,
      detectMarks,
      vendingMachines,
      markedVending,
      scheduled: scheduled.length,
    }),
  };
}

describe('skill-executor 原作 200 技能完整性與執行', () => {
  const originalActive = Object.values(ACTIVE_SKILL_SPECS).filter((spec) => !isSecondJobSkill(spec.id) && !spec.id.startsWith('advanced_'));
  it('註冊了全部 170 主動技能（含新增的能量外套）與 30 被動技能（合計 200 技能；已刪除被動「能量外套」）並涵蓋 8 種原型', () => {
    const activeList = originalActive;
    const passiveList = Object.values(PASSIVE_SKILL_SPECS);
    expect(activeList.length).toBe(170);
    expect(passiveList.length).toBe(30);
    expect(activeList.length + passiveList.length).toBe(200);

    const archetypes = new Set(activeList.map((s) => s.type));
    expect([...archetypes].sort()).toEqual([
      'aoe',
      'buff',
      'control',
      'multi',
      'orbit',
      'projectile',
      'single',
      'zone',
    ]);
  });

  it('對照所有參考欄位的第 1 級數值，列出靜態規格的差異', () => {
    const fields = {
      area: null,
      burst: 'burst',
      cd: 'cdBase',
      cells: 'count',
      cooldown: 'cdBase',
      count: 'count',
      dmg: 'dmgBase',
      duration: 'duration',
      pierce: 'pierce',
      pulseRoom: null,
      radius: 'radius',
      range: 'range',
      splash: 'splash',
      ticks: 'ticks',
      volleys: null,
    } satisfies Record<string, keyof ActiveSkillSpec | null>;
    const differences: Record<string, readonly [number | null, number]> = {};
    let checked = 0;
    for (const spec of Object.values(ACTIVE_SKILL_SPECS)) {
      for (const [key, field] of Object.entries(fields)) {
        const reference = skillLevelValue(spec.id, key, 1);
        if (reference === undefined) continue;
        const value = field === null ? null : spec[field] ?? null;
        if (value !== reference) differences[`${spec.id}.${key}`] = [value, reference];
        checked++;
      }
    }

    expect(checked).toBe(170);
    expect(differences).toEqual({
      'arrow_rain.area': [null, 92],
      'arrow_shower.pulseRoom': [null, 3],
      'arrow_shower.volleys': [null, 2],
      'coldbolt.dmg': [19.0451, 19.045125],
      'counter_kick.cd': [6, 3.6],
      'counter_kick.cooldown': [6, 3.6],
      'double_strafe.dmg': [31.7333, 31.733333],
      'envenom.dmg': [61.3333, 61.333333],
      'firebolt.dmg': [18.0929, 18.092869],
      'flaming_petals.area': [null, 80],
      'heavens_drive.area': [null, 110],
      'lightning.dmg': [23.0446, 23.044601],
      'lord_of_vermilion.area': [null, 185],
      'meteor_storm.area': [null, 130],
      'napalm.splash': [85.39, 85.3875],
      'ore_discovery.area': [null, 115],
      'storm_gust.area': [null, 150],
      'sword_dance.dmg': [15.7617, 15.761662],
      'thunderstorm.area': [null, 114],
      'thunderstorm.dmg': [61.1297, 61.129688],
    });
  });

  it.each([
    { ext: { boltConduit: 1 }, fireRank: 5, coldRank: 2 },
    { ext: { boltConduit: 2 }, fireRank: 3, coldRank: 5 },
    { ext: { boltConduit: 1, allColdBolt: 1 }, fireRank: 5, coldRank: 5 },
    { ext: { boltConduit: 7, allColdBolt: 1 }, fireRank: 5, coldRank: 5 },
  ])('冷系或 Conduit 只共享卡片加成 $ext', ({ ext, fireRank, coldRank }) => {
    const { host, derived } = createMockHost();
    const fire = createRuntimeSkillSlot('firebolt', false);
    const cold = createRuntimeSkillSlot('coldbolt', false);
    const wind = createRuntimeSkillSlot('lightning', false);
    const unrelated = createRuntimeSkillSlot('soul_strike', false);
    applySkillUpgrade(fire, { aspect: 'dmg', rarity: 0, amount: 0.1 });
    applySkillUpgrade(fire, { aspect: 'cd', rarity: 0, amount: 0.03 });
    applySkillUpgrade(cold, { aspect: 'dmg', rarity: 0, amount: 0.2 });
    applySkillUpgrade(wind, { aspect: 'area', rarity: 0, amount: 0.1 });
    applySkillUpgrade(unrelated, { aspect: 'dmg', rarity: 0, amount: 0.5 });
    const skills = [fire, cold, wind, unrelated];
    const scope = { ...derived, ext: { boltConduit: ext.boltConduit, allColdBolt: ext.allColdBolt ?? 0 } };
    const resolve = (slot: typeof fire) => sharedSkillUpgrades(slot, skills, scope);
    const fireUp = resolve(fire);
    const coldUp = resolve(cold);
    expect(fireUp.rank).toBe(3);
    expect(coldUp.rank).toBe(2);
    expect(fireUp.up.dmg).toBeCloseTo(fireRank === 5 ? 0.3 : 0.1);
    expect(coldUp.up.cd).toBeCloseTo(coldRank === 5 ? 0.03 : 0);
    expect(resolve(unrelated).rank).toBe(2);

    const damage: number[] = [];
    expect(executeActiveSkill(fire, {
      ...host,
      sharedSkillUpgrades: resolve,
      dealDirectDamage: (hit) => damage.push(hit.rawDamage),
      scheduleAction: (_, action) => action(),
    })).toBe(true);
    // 等級發數加在每個目標的連發數。
    expect(damage).toHaveLength(1 + boltLevelCount('firebolt', fire.level));
    expect(damage[0]).toBeGreaterThan(0);
  });

  it.each(['firebolt', 'lightning'])('%s 轉為水屬性冰箭並保留局內強化，冰箭天賦只影響原生冰箭', id => {
    const { host } = createMockHost(false, 0, { allColdBolt: 1 });
    const mod = { ...createEmptySkillMod(), dmg: 2, effect: 1 };
    const hit = vi.fn<SkillExecutionHost['dealDirectDamage']>();
    const augmented = {
      ...host, convertedBoltPower: { stats: host.stats, derived: host.derived },
      stats: { ...host.stats, skillMods: { [id]: mod, coldbolt: mod } },
      derived: { ...host.derived, skillHitMods: { coldbolt: TALENT_EFFECT_DETAILS['mage.1.frozen_bolt']!.modHitByRank![0]! } },
      dealDirectDamage: hit, scheduleAction: (_ms: number, action: () => void) => action(),
    };
    const slot = createRuntimeSkillSlot(id, false);
    expect(executeActiveSkill(slot, augmented)).toBe(true);
    expect(hit).toHaveBeenCalledTimes(1);
    const converted = hit.mock.calls[0]![0];
    expect(converted).toMatchObject({ skillId: 'coldbolt', element: 'water', hitContext: { convertedBolt: true } });
    expect(converted.hitFlags?.['coldBoltFreezeChance']).toBeUndefined();
    hit.mockClear();
    applySkillUpgrade(slot, { aspect: 'dmg', amount: 0.25, rarity: 0 });
    executeActiveSkill(slot, augmented);
    expect(hit.mock.calls[0]![0].rawDamage).toBeGreaterThan(converted.rawDamage);
    hit.mockClear();
    executeActiveSkill(createRuntimeSkillSlot('coldbolt', false), augmented);
    expect(hit.mock.calls[0]![0].hitFlags).toMatchObject({ slow: 1.7, coldBoltFreezeChance: 0.2 });
    expect(hit.mock.calls[0]![0].hitContext?.convertedBolt).toBeUndefined();
  });

  it('進階路線的 73 種招式都能施放並產生戰鬥效果', () => {
    expect(ADVANCED_SKILLS.size).toBe(73);
    for (const id of ADVANCED_SKILLS.keys()) {
      const mock = createMockHost(id !== 'advanced_martyr');
      const slot = createRuntimeSkillSlot(id, false);
      expect(executeActiveSkill(slot, mock.host), id).toBe(true);
      mock.flushScheduled();
      const { directHits, zones, buffs, heals } = mock.counts();
      expect(directHits + zones + buffs + heals, id).toBeGreaterThan(0);
    }
  });

  it('螺旋擊刺分五次結算，共用最後一段才顯示總傷的浮字群組', () => {
    const mock = createMockHost();
    const hit = vi.fn();
    const slot = createRuntimeSkillSlot('advanced_spiral', false);
    expect(executeActiveSkill(slot, { ...mock.host, dealDirectDamage: hit })).toBe(true);
    expect(hit).toHaveBeenCalledTimes(1);
    mock.flushScheduled();
    expect(hit).toHaveBeenCalledTimes(5);
    const [first] = hit.mock.calls[0];
    expect(first.numberSeries.endsAtMs).toBe(480);
    expect(first.hitFlags.stun).toBe(0.7);
    expect(hit.mock.calls[4][0].numberSeries).toBe(first.numberSeries);
    expect(hit.mock.calls[4][0].hitFlags.stun).toBeUndefined();
  });

  it('原作 169 個主動與普攻技能加能量外套皆可施放並產生戰鬥效果', () => {
    for (const spec of originalActive) {
      const mock = createMockHost(true);
      const slot = createRuntimeSkillSlot(spec.id, spec.tags.includes('basic'));
      if (spec.id === 'counter_kick') {
        expect(executeActiveSkill(slot, mock.host)).toBe(false);
        tickSkillSlot(slot, 400, mock.host);
        counterPlayerHit(slot, mock.host.findNearestEnemy(90)!, mock.host);
      } else {
        const fired = executeActiveSkill(slot, mock.host);
        expect(fired, `skill ${spec.id} (${spec.type}) should fire`).toBe(true);
      }
      mock.flushScheduled();
      const c = mock.counts();
      const totalEffect = c.directHits + c.projectiles + c.zones + c.buffs + c.heals + c.shields + c.vendingMachines + c.detectMarks;
      expect(totalEffect, `skill ${spec.id} should produce an effect`).toBeGreaterThan(0);
    }
  });

  it('升級系統 rollSkillUpgrade 與 applySkillUpgrade 正確提升等級與冷卻加速', () => {
    const mock = createMockHost();
    const slot = createRuntimeSkillSlot('bash', false);
    const cdBefore = computeSkillCooldownMs(
      slot,
      ACTIVE_SKILL_SPECS['bash']!,
      mock.stats,
      mock.derived,
      EMPTY_BUFF_SNAPSHOT,
      false,
    );

    const up = rollSkillUpgrade(slot, 3, () => 0.3);
    expect(up).not.toBeNull();
    applySkillUpgrade(slot, { aspect: 'cd', rarity: 4, amount: 0.3 });
    expect(slot.level).toBe(2);

    const cdAfter = computeSkillCooldownMs(
      slot,
      ACTIVE_SKILL_SPECS['bash']!,
      mock.stats,
      mock.derived,
      EMPTY_BUFF_SNAPSHOT,
      false,
    );
    expect(cdAfter).toBeLessThan(cdBefore);
  });

  it('詠唱時間與雙重施法回音按步長精確觸發', () => {
    const mock = createMockHost(false, 1);
    const slot = createRuntimeSkillSlot('firebolt', false);
    slot.cooldownMs = 0;

    // 第一步開始詠唱（firebolt castTime = 2s, dex = 20 → 1.6s）
    tickSkillSlot(slot, 50, mock.host);
    expect(slot.castingMs).toBeGreaterThan(0);
    expect(mock.counts().directHits).toBe(0);

    // 推進 2000ms 完成詠唱釋放，同時排入 250ms 雙重施法回音
    tickSkillSlot(slot, 2000, mock.host);
    expect(mock.counts()).toMatchObject({ directHits: 0, scheduled: 1 });
    mock.flushScheduled();
    const afterFirstCast = mock.counts().directHits;
    expect(afterFirstCast).toBeGreaterThan(0);
    expect(slot.echoDelayMs).toBe(250);

    // 再推進 300ms 觸發雙重施法回音
    tickSkillSlot(slot, 300, mock.host);
    expect(mock.counts()).toMatchObject({ directHits: afterFirstCast, scheduled: 1 });
    mock.flushScheduled();
    expect(mock.counts().directHits).toBeGreaterThan(afterFirstCast);
  });

  it('SKILL_REGISTRY 完整對照原作 180 個 Ae/Ye/Ct/YT 技能與 20 個武器普攻（總計 199；已刪除被動「能量外套」）', () => {
    const entries = Object.values(SKILL_REGISTRY);
    const byReg = { Ae: 0, Ye: 0, Ct: 0, YT: 0, basic: 0 };
    for (const e of entries) byReg[e.regKind] += 1;
    expect(byReg).toEqual({ Ae: 84, Ye: 65, Ct: 28, YT: 2, basic: 20 });
    expect(entries.length).toBe(199);
  });

  it('特化技能與全部技能內 ie() 天賦效果（endure/heal/blessing/grand_cross/steal_coin/greed/detecting/sandman/vending/signum_crucis/aqua_benedicta/safety_wall/kaupe/potion_pitcher 等）皆精確生效', () => {
    const ext: Record<string, number> = {
      endureSecs: 3,
      endureHeal: 0.1,
      fountain: 1,
      graceDmg: 0.25,
      blessHaste: 15,
      stepLifesteal: 0.1,
      fervorCharges: 3,
      quickenCrit: 0.1,
      guardCap: 0.2,
      volcanoBuff: 0.15,
      delugeHeal: 0.04,
      abraLuck: 1,
      deadlyDive: 1,
      detectMark: 0.15,
      detectDamage: 0.12,
      detectCrit: 0.08,
      detectSpeed: 0.1,
      bigCharge: 1,
      trapRearm: 1,
      sleepExtra: 1,
      sandWeaken: 0.2,
      sandSlow: 0.2,
      sandField: 1,
      lullabyTime: 2,
      veilDmg: 12,
      drumPower: 0.1,
      drumArmor: 2,
      siegPower: 0.1,
      siegHeal: 0.1,
      sanctHeal: 0.02,
      wallHits: 2,
      impoPower: 0.1,
      magniPower: 0.1,
      magniRegen: 0.02,
      furyCrit: 0.1,
      furyHaste: 0.1,
      cloakDmg: 0.15,
      cloakCrit: 0.2,
      divestWeak: 0.15,
      divestTime: 3,
      coinZeny: 0.5,
      greedZeny: 2,
      homunHaste: 0.5,
      pitcherHeal: 0.15,
      pitcherRegen: 0.02,
      pitcherBurst: 25,
      cpPower: 0.1,
      unionPower: 0.15,
      aquaHeal: 0.5,
      divineJudgement: 1,
      chargePath: 0.5,
      gcCost: 0.05,
      gcHeal: 0.1,
      danceReach: 1,
      rushCart: 1,
      greatMerchant: 1,
      vendDouble: 1,
      groundDur: 0.3,
      kaupeCharges: 2,
    };

    const m = createMockHost(true, 1, ext);
    const run = (id: string) => executeActiveSkill(createRuntimeSkillSlot(id, false), m.host);

    expect(run('endure')).toBe(true);
    expect(m.buffMap['reduction']?.durationMs).toBe(11000);

    expect(run('heal')).toBe(true);
    expect(m.buffMap['grace']?.value).toBe(0.25);

    expect(run('blessing')).toBe(true);
    expect(m.buffMap['haste']?.value).toBe(15);

    expect(run('shadowstep')).toBe(true);
    expect(m.buffMap['lifesteal']?.value).toBe(0.1);

    expect(run('signum_crucis')).toBe(true);
    expect(m.buffMap['fervor']?.stacks).toBe(3);

    expect(run('grand_cross')).toBe(true);
    expect(run('steal_coin')).toBe(true);
    expect(run('greed')).toBe(true);
    expect(run('detecting')).toBe(true);
    expect(run('sandman')).toBe(true);
    expect(run('vending')).toBe(true);
    expect(run('safety_wall')).toBe(true);
    expect(m.buffMap['safetywall']?.stacks).toBe(5);

    expect(run('kaupe')).toBe(true);
    expect(m.buffMap['kaupe']?.stacks).toBe(5);

    expect(run('potion_pitcher')).toBe(true);
    expect(run('spear_quicken')).toBe(true);
    expect(run('auto_guard')).toBe(true);
    expect(run('volcano')).toBe(true);
    expect(run('deluge')).toBe(true);
    expect(run('abracadabra')).toBe(true);
    expect(run('blitz_beat')).toBe(true);
    expect(run('claymore_trap')).toBe(true);
    expect(run('lullaby')).toBe(true);
    expect(run('lokis_veil')).toBe(true);
    expect(run('drum_battlefield')).toBe(true);
    expect(run('siegfried')).toBe(true);
    expect(run('sanctuary')).toBe(true);
    expect(run('impositio')).toBe(true);
    expect(run('magnificat')).toBe(true);
    expect(run('fury')).toBe(true);
    expect(run('cloaking')).toBe(true);
    expect(run('divest_weapon')).toBe(true);
    expect(run('call_homunculus')).toBe(true);
    expect(run('chemical_protection')).toBe(true);
    expect(run('union')).toBe(true);
    expect(run('aqua_benedicta')).toBe(true);
    expect(run('charge_attack')).toBe(true);
    expect(run('cart_rush')).toBe(true);
    expect(run('sword_dance')).toBe(true);

    expect(run('enlarge_weight')).toBe(true);
    const fullHpMock = createMockHost(false);
    expect(executeActiveSkill(createRuntimeSkillSlot('enlarge_weight', false), fullHpMock.host)).toBe(false);

    const c = m.counts();
    expect(c.zenyGained).toBeGreaterThan(0);
    expect(c.selfHpConsumed).toBeGreaterThan(0);
    expect(c.signumApplied).toBeGreaterThan(0);
    expect(c.detectMarks).toBeGreaterThan(0);
    expect(c.markedVending).toBe(true);
    expect(c.zones).toBeGreaterThan(5);
  });
});

it('雷爆術只在中心發出一次雷暴特效與一次地面範圍提示，保留七段傷害判定', () => {
  const { host, flushScheduled, counts } = createMockHost();
  const emitFx = vi.fn();
  const emitSfx = vi.fn();
  const slot = createRuntimeSkillSlot('thunderstorm', false);
  expect(executeActiveSkill(slot, { ...host, emitFx, emitSfx })).toBe(true);
  flushScheduled();
  expect(counts().directHits).toBe(7);
  const fxCalls = emitFx.mock.calls;
  expect(fxCalls.filter(([, , , fx]) => fx === 'fx_thunderstorm'))
    .toEqual([[1060, 1000, expect.any(Number), 'fx_thunderstorm', 1000]]);
  const hints = fxCalls.filter(([, , , fx]) => fx === 'fx_scatter_area');
  expect(hints).toEqual([[1060, 1000, expect.any(Number), 'fx_scatter_area', expect.any(Number)]]);
  const stormRadius = fxCalls.find(([, , , fx]) => fx === 'fx_thunderstorm')![2] as number;
  expect(hints[0]![2]).toBeGreaterThan(stormRadius);
  expect(fxCalls).toHaveLength(2);
  const castSounds = emitSfx.mock.calls.filter(([sound]) => sound === 'magician_thunderstorm');
  expect(castSounds).toEqual([['magician_thunderstorm', skillCastVolume('magician_thunderstorm', 0.45), 2]]);
});

it.each(['meteor_storm', 'storm_gust', 'lord_of_vermilion', 'heavens_drive', 'flaming_petals'])(
  '%s 隨機散布落擊期間發出一次涵蓋散布範圍的地面提示', (id) => {
    const { host, flushScheduled } = createMockHost();
    const emitFx = vi.fn();
    const slot = createRuntimeSkillSlot(id, false);
    expect(executeActiveSkill(slot, { ...host, emitFx })).toBe(true);
    flushScheduled();
    const hints = emitFx.mock.calls.filter(([, , , fx]) => fx === 'fx_scatter_area');
    expect(hints).toHaveLength(1);
    expect(hints[0]![2]).toBeGreaterThan(0);
    expect(hints[0]![4]).toBeGreaterThan(300);
  });

it.each(['firebolt', 'coldbolt', 'lightning'])('%s 各目標依序落下且不讀取戰鬥亂數', (id) => {
  /** 隔離目標選擇，讓測試直接觀察排程、傷害與亂數呼叫。 */
  function cast(casts: number, targetCount = 4) {
    const { host } = createMockHost();
    const baseTarget = host.findNearestEnemy(100)!;
    const targets = Array.from({ length: targetCount }, (_, i) => ({ ...baseTarget, id: i + 1 }));
    const slot = { ...createRuntimeSkillSlot(id, false), level: 1, casts };
    slot.mods = { ...slot.mods, effect: 2 };
    const todo: { at: number; fn: () => void }[] = [];
    const impacts: { at: number; targetId: number; rawDamage: number }[] = [];
    const rng = vi.fn(host.rng);
    let now = 0;
    expect(executeActiveSkill(slot, {
      ...host,
      rng,
      findRandomEnemies: () => targets,
      scheduleAction: (delay, fn) => todo.push({ at: now + delay, fn }),
      dealDirectDamage: ({ targetId, rawDamage }) => impacts.push({ at: now, targetId, rawDamage }),
    })).toBe(true);
    while (todo.length > 0) {
      todo.sort((a, b) => a.at - b.at);
      const task = todo.shift()!;
      now = task.at;
      task.fn();
    }
    expect(rng).not.toHaveBeenCalled();
    return impacts;
  }

  const single = cast(1, 1);
  const impacts = cast(1);
  expect(impacts).toEqual(cast(1));
  expect(impacts).not.toEqual(cast(2));
  expect(impacts).toHaveLength(12);
  expect(Math.max(...impacts.map(({ at }) => at))).toBeLessThanOrEqual(850);
  let previousFirstImpact = 0;
  for (let targetId = 1; targetId <= 4; targetId++) {
    const hits = impacts.filter((event) => event.targetId === targetId);
    const first = hits[0]!.at;
    expect(first - previousFirstImpact).toBeGreaterThanOrEqual(1000 / 60);
    previousFirstImpact = first;
    expect(hits.map(({ at }) => Math.round(at - first))).toEqual([0, 100, 200]);
    expect(hits.map(({ rawDamage }) => rawDamage)).toEqual(single.map(({ rawDamage }) => rawDamage));
  }
  expect(Math.max(...cast(1, 8).map(({ at }) => at))).toBeCloseTo(850);
});

describe('上游 0a645e6 技能傷害平衡', () => {
  /** 記錄一般施放及回擊交給傷害系統的數值，也實際執行已排程的命中。 */
  function recordRawDamage(id: string, physicalPower = 1, magicPower = 1): number[] {
    const { host, flushScheduled } = createMockHost();
    const amounts: number[] = [];
    const target = host.findNearestEnemy(100)!;
    const slot = createRuntimeSkillSlot(id, false);
    const damageHost: SkillExecutionHost = {
      ...host,
      derived: {
        ...host.derived, powerMelee: physicalPower, powerRanged: physicalPower, powerMagic: magicPower,
        powerHybrid: 1, hybridDmg: 0, skillMelee: 1, skillRanged: 1, skillMagic: 1, skillHybrid: 1,
      },
      findEnemyById: () => target,
      dealDirectDamage: ({ rawDamage }) => { amounts.push(rawDamage); },
      spawnProjectile: ({ rawDamage }) => { amounts.push(rawDamage); },
      spawnZone: ({ rawDamagePerTick }) => { amounts.push(rawDamagePerTick); },
    };
    if (id === 'counter_kick') {
      slot.cooldownMs = 0;
      counterPlayerHit(slot, target, damageHost);
    } else {
      expect(executeActiveSkill(slot, damageHost)).toBe(true);
      for (let i = 0; i < 10; i++) flushScheduled();
    }
    return amounts.filter((amount) => amount > 0);
  }

  it.each([
    ['tornado_kick', 24 * 1.5],
    ['heel_drop', 30 * 1.5],
    ['roundhouse', 22 * 1.5],
    ['counter_kick', 35 * 1.291 * 1.5],
  ] as const)('%s 以物理與魔法威力的較大值計算，傷害再乘 2.5', (id, base) => {
    expect(recordRawDamage(id, 2, 3)[0]).toBeCloseTo(base * 3 * 2.5);
    expect(recordRawDamage(id, 4, 1)[0]).toBeCloseTo(base * 4 * 2.5);
  });

  it.each([
    'brandish_spear', 'charge_attack', 'pierce', 'spear_boomerang',
    'auto_counter', 'bowling_bash', 'shield_charge', 'holy_cross',
    'grand_cross', 'shield_boomerang', 'meteor_storm', 'fire_pillar',
    'frost_nova', 'storm_gust', 'jupitel_thunder', 'lord_of_vermilion',
    'volcano', 'earth_spike', 'heavens_drive', 'abracadabra',
    'blitz_beat', 'claymore_trap', 'beast_strafing', 'phantasmic_arrow',
    'arrow_vulcan', 'dissonance', 'benedictio', 'magnus_exorcismus',
    'finger_offensive', 'chain_combo', 'combo_finish', 'asura_strike',
    'sonic_blow', 'grimtooth', 'venom_dust', 'venom_knife',
    'back_stab', 'raid', 'intimidate', 'steal_coin',
    'graffiti', 'axe_tornado', 'axe_boomerang', 'rush_quake',
    'greed', 'ore_discovery', 'acid_terror', 'demonstration',
    'summon_flora', 'warmth_sun', 'solar_burst', 'full_moon_kick',
    'new_moon_kick', 'falling_star', 'esma', 'estin',
    'estun',
  ])('%s 在正式施放路徑將傷害倍率從 1 提升到 1.3', (id) => {
    const spec = ACTIVE_SKILL_SPECS[id]!;
    const currentDamage = recordRawDamage(id);
    expect(currentDamage.length).toBeGreaterThan(0);
    expect(spec.dmgScale).toBe(1.3);

    // 暫時還原舊倍率，保留該招既有的施放、連擊及延遲結算規則。
    Object.assign(spec, { dmgScale: 1 });
    try {
      const previousDamage = recordRawDamage(id);
      expect(currentDamage).toHaveLength(previousDamage.length);
      for (const [index, amount] of previousDamage.entries()) {
        expect(currentDamage[index]).toBeCloseTo(amount * 1.3);
      }
    } finally {
      Object.assign(spec, { dmgScale: 1.3 });
    }
  });

  it.each(['sanctuary', 'deluge'])('%s 的治療區維持原倍率', (id) => {
    expect(ACTIVE_SKILL_SPECS[id]?.dmgScale).toBe(1);
  });
});

describe('技能說明視窗的目前數值', () => {
  it.each([
    ['firebolt', 1],
    ['coldbolt', 2],
    ['lightning', 1],
  ] as const)('%s 首級與升級後顯示施放使用的目標數及發數', (id, base) => {
    const { host, flushScheduled } = createMockHost();
    const slot = createRuntimeSkillSlot(id, false);
    const target = host.findNearestEnemy(380)!;
    const findTargets = vi.spyOn(host, 'findRandomEnemies').mockImplementation((count) =>
      Array.from({ length: count }, (_, index) => ({ ...target, id: target.id + index })),
    );
    const hits = vi.spyOn(host, 'dealDirectDamage');
    const expectCast = (upgradeTotal: number, upgradeBonus: number, upgradeShots: number): void => {
      // 技能等級每 2 級自動多 1 發，加在每個目標的連發數，不增加目標數。
      const levelBonus = boltLevelCount(id, slot.level);
      const total = upgradeTotal;
      const bonus = upgradeBonus;
      const shots = upgradeShots + levelBonus;
      const info = skillTooltipStats(slot, [slot], host.stats, host.derived, host.buffs, host.easyMode);
      expect(info?.detail).toEqual(expect.arrayContaining([
        { labelKey: 'skill.tooltip.targets', value: total, bonus },
        { labelKey: 'skill.tooltip.hitsPerTarget', value: shots, bonus: shots - 1 },
      ]));
      hits.mockClear();
      expect(executeActiveSkill(slot, host)).toBe(true);
      // 先排完分次出手，再結算這些出手所排定的命中。
      flushScheduled();
      flushScheduled();
      expect(findTargets).toHaveBeenLastCalledWith(total, expect.any(Number));
      expect(hits).toHaveBeenCalledTimes(total * shots);
      for (let index = 0; index < total; index++) {
        expect(hits.mock.calls.filter(([event]) => event.targetId === target.id + index)).toHaveLength(shots);
      }
    };

    expectCast(base, 0, 1);
    applySkillUpgrade(slot, { aspect: 'count', rarity: 0, amount: 1 });
    expectCast(base + 1, 1, 1);
    applySkillUpgrade(slot, { aspect: 'cd', rarity: 0, amount: 0.06 });
    expectCast(base + 1, 1, 1);
    applySkillUpgrade(slot, { aspect: 'dmg', rarity: 0, amount: 0.1 });
    expectCast(base + 1, 1, 1);
    applySkillUpgrade(slot, { aspect: 'count', rarity: 0, amount: 1 });
    expectCast(base + 2, 2, 1);
  });

  it.each([
    ['soul_strike', 3],
    ['earth_spike', 1],
    ['esma', 1],
  ] as const)('%s 保留原有每目標發數', (id, shots) => {
    const { host } = createMockHost();
    const slot = createRuntimeSkillSlot(id, false);
    slot.level = 3;
    const info = skillTooltipStats(slot, [slot], host.stats, host.derived, host.buffs, host.easyMode);
    expect(info?.detail).toContainEqual(expect.objectContaining({
      labelKey: 'skill.tooltip.hitsPerTarget',
      value: shots,
    }));
  });

  it('投射物說明包含累積發數、貫穿機率與速度', () => {
    const { host } = createMockHost();
    const slot = createRuntimeSkillSlot('atk_bow', true);
    const stats = { ...host.stats, extraProjectiles: 0, pierceChance: 0, projSpeedMult: 1 };
    const detail = () => skillTooltipStats(slot, [slot], stats, host.derived, host.buffs, host.easyMode)?.detail;
    expect(detail()).toContainEqual({ labelKey: 'skill.tooltip.projectiles', value: 1, bonus: 0 });
    applySkillUpgrade(slot, { aspect: 'count', rarity: 0, amount: 2 });
    applySkillUpgrade(slot, { aspect: 'pierce', rarity: 0, amount: 0.15 });
    applySkillUpgrade(slot, { aspect: 'speed', rarity: 0, amount: 0.25 });
    expect(detail()).toEqual(expect.arrayContaining([
      { labelKey: 'skill.tooltip.projectiles', value: 3, bonus: 2 },
      { labelKey: 'skill.tooltip.pierceChance', value: 0.15, format: 'percent' },
      { labelKey: 'skill.tooltip.projectileSpeed', value: 0.25, format: 'modifier' },
    ]));
  });

  it('範圍和時間強化更新場地技能的數值', () => {
    const { host } = createMockHost();
    const slot = createRuntimeSkillSlot('fire_wall', false);
    const detail = () => skillTooltipStats(slot, [slot], host.stats, host.derived, host.buffs, host.easyMode)?.detail;
    const base = detail()?.find((row) => row.labelKey === 'skill.tooltip.duration');
    expect(base).toMatchObject({ format: 'seconds', bonus: 0 });
    applySkillUpgrade(slot, { aspect: 'area', rarity: 0, amount: 0.12 });
    applySkillUpgrade(slot, { aspect: 'duration', rarity: 0, amount: 0.25 });
    expect(detail()?.find((row) => row.labelKey === 'skill.tooltip.area')).toMatchObject({
      value: expect.closeTo(0.12), format: 'modifier',
    });
    expect(detail()?.find((row) => row.labelKey === 'skill.tooltip.duration')).toMatchObject({
      value: expect.closeTo((base as { value: number }).value * 1.25), bonus: 0.25, format: 'seconds',
    });
  });

});

describe('新制裝備技能結算', () => {
  it('先將總傷害和半徑限制在技能基準，再執行實際冷卻下限', () => {
    const { host } = createMockHost();
    const slot = createRuntimeSkillSlot('storm_gust', false);
    const spec = ACTIVE_SKILL_SPECS[slot.id]!;
    const bonus = { ...createEmptySkillMod(), dmg: 0.9, area: 0.9, cd: 10 };
    const base = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, false);
    const baseCooldown = computeSkillCooldownMs(slot, spec, host.stats, host.derived, host.buffs, false);
    const stats = { ...host.stats, skillMods: { [slot.id]: bonus }, equipmentSkillMods: { [slot.id]: bonus } };
    const equipment = computeEffectiveSkillMod(slot, spec, stats, host.derived, false);
    expect(equipment.dmgFactor / base.dmgFactor).toBeCloseTo(1.35);
    expect(equipment.areaFactor / base.areaFactor).toBeCloseTo(1.30);
    expect(computeSkillCooldownMs(slot, spec, stats, host.derived, host.buffs, false) / baseCooldown).toBeCloseTo(0.8, 3);

    const cards = { ...bonus, dmg: 10, area: 10, cd: 100 };
    const combined = computeEffectiveSkillMod(slot, spec, stats, host.derived, true, cards);
    expect(combined.dmgFactor / base.dmgFactor).toBeCloseTo(2.5);
    expect(combined.areaFactor / base.areaFactor).toBeLessThanOrEqual(1.8);
    expect(computeSkillCooldownMs(slot, spec, stats, host.derived, host.buffs, true, cards) / baseCooldown).toBeCloseTo(0.4, 3);
  });

  it.each(['arrow_repel', 'shuriken'])('%s 增發分攤原施放傷害並標記額外發數的裝備觸發', (id) => {
    const { host, flushScheduled } = createMockHost();
    const slot = createRuntimeSkillSlot(id, false);
    const ordinary = vi.fn();
    const extra = vi.fn();
    expect(executeActiveSkill(slot, { ...host, spawnProjectile: ordinary })).toBe(true);
    flushScheduled();
    const stats = {
      ...host.stats, equipmentSkillMods: {},
      forgeSkillAffixes: [{ stat: ForgeSkillEffectKind.Projectile, skill: slot.id, value: 2 }],
    };
    expect(executeActiveSkill(slot, { ...host, stats, spawnProjectile: extra })).toBe(true);
    flushScheduled();
    expect(extra).toHaveBeenCalledTimes(2);
    expect(extra.mock.calls[0]![0]).toMatchObject({ pierce: ordinary.mock.calls[0]![0].pierce });
    expect(extra.mock.calls[1]![0].hitContext).toEqual({ suppressEquipmentProcs: true });
    expect(extra.mock.calls.reduce((total, [projectile]) => total + projectile.rawDamage, 0)).toBeCloseTo(ordinary.mock.calls[0]![0].rawDamage);
  });

  it('抽到火元素的隨機技能改用火傷詞條，治療只提高治療量', () => {
    const { host } = createMockHost(true);
    const slot = createRuntimeSkillSlot('abracadabra', false);
    const stats = {
      ...host.stats, equipmentSkillMods: {},
      forgeSkillAffixes: [
        { stat: ForgeSkillEffectKind.Element, skill: SkillTag.Fire, value: 0.2 },
        { stat: ForgeSkillEffectKind.Healing, value: 0.1 },
      ],
    };
    const ordinary = vi.fn();
    const boosted = vi.fn();
    executeActiveSkill(slot, { ...host, rng: () => 0, dealDirectDamage: ordinary });
    executeActiveSkill(slot, { ...host, stats, rng: () => 0, dealDirectDamage: boosted });
    expect(boosted.mock.calls[0]![0].rawDamage / ordinary.mock.calls[0]![0].rawDamage).toBeCloseTo(1.2);
    const baseHeal = vi.fn();
    const gearHeal = vi.fn();
    executeActiveSkill(slot, { ...host, rng: () => 0.5, healPlayer: baseHeal });
    executeActiveSkill(slot, { ...host, stats, rng: () => 0.5, healPlayer: gearHeal });
    expect(gearHeal.mock.calls[0]![0] / baseHeal.mock.calls[0]![0]).toBeCloseTo(1.1);
  });
});

it.each([undefined, 15])('沉默只推進等待時間，解除後續唱一次（AGI %s）', expeditionAgi => {
  const { host } = createMockHost(false, 0);
  const battle = { ...host, expeditionAgi };
  const slot = createRuntimeSkillSlot('soul_strike', false);
  slot.cooldownMs = 500;
  if (expeditionAgi !== undefined) {
    slot.castingTotalMs = 300;
    slot.phases = { id: slot.id, actionMs: 200, cooldownMs: 300, castMs: 300 };
  }
  tickSkillSlot(slot, 250, battle, 'silenced');
  expect(slot.cooldownMs).toBe(250);
  tickSkillSlot(slot, 1000, battle, 'silenced');
  expect(slot.cooldownMs).toBe(0);
  expect(slot.castingMs).toBe(0);
  expect(slot.casts).toBe(0);
  tickSkillSlot(slot, 1, battle);
  const remaining = slot.castingMs;
  expect(remaining).toBeGreaterThan(0);
  expect(remaining).toBeCloseTo(slot.castingTotalMs - (expeditionAgi === undefined ? 0 : 1));
  tickSkillSlot(slot, remaining + 100, battle, 'silenced');
  expect(slot.castingMs).toBe(remaining);
  expect(slot.casts).toBe(0);
  tickSkillSlot(slot, remaining, battle);
  expect(slot.casts).toBe(1);
});

describe('遠征技能施放', () => {
  it('遠征聖靈召喚在詠唱完成才發射，下一輪冷卻期間不顯示詠唱', () => {
    const { host } = createMockHost(false, 0);
    const emitFx = vi.fn();
    const battle = { ...host, expeditionAgi: 15, emitFx };
    const slot = createRuntimeSkillSlot('soul_strike', false);
    tickSkillSlot(slot, 1, battle);
    expect(slot.castingMs).toBe(0);
    expect(slot.castingTotalMs).toBeGreaterThan(1);
    tickSkillSlot(slot, slot.cooldownMs + slot.castingTotalMs - 1, battle);
    expect(slot.castingMs).toBeCloseTo(1);
    expect(emitFx).not.toHaveBeenCalled();
    tickSkillSlot(slot, 1, battle);
    expect(emitFx.mock.calls.some(call => call.includes('fx_soul_strike'))).toBe(true);
    expect(slot.castingMs).toBe(0);
    expect(slot.casts).toBe(1);
    tickSkillSlot(slot, 250, battle);
    expect(slot.castingMs).toBe(0);
  });
});

it.each([
  { targets: 1, enabled: true, ids: [1, 1, 1, 1], times: [400, 800, 1200, 1600], scales: [1, 0.5, 0.25, 0.125] },
  { targets: 2, enabled: true, ids: [1, 2, 1, 2], times: [400, 400, 800, 800], scales: [1, 1, 0.5, 0.5] },
  { targets: 3, enabled: true, ids: [1, 2, 3, 1], times: [400, 400, 400, 800], scales: [1, 1, 1, 0.5] },
  { targets: 4, enabled: true, ids: [1, 2, 3, 4], times: [400, 400, 400, 400], scales: [1, 1, 1, 1] },
  { targets: 1, enabled: false, ids: [1], times: [400], scales: [1] },
])('流星墜落依目標各自遞減，目標數 $targets，追擊 $enabled', ({ targets, enabled, ids, times, scales }) => {
  const { host } = createMockHost();
  const pool = Array.from({ length: targets }, (_, i) => ({ ...host.findNearestEnemy(100)!, id: i + 1 }));
  const queue: { at: number; run: () => void }[] = [];
  const hits: { id: number; at: number; damage: number }[] = [];
  let now = 0;
  expect(executeActiveSkill(createRuntimeSkillSlot('falling_star', false), {
    ...host, starSkillRules: enabled,
    findRandomEnemies: count => pool.slice(0, count),
    findEnemyById: id => pool.find(m => m.id === id) ?? null,
    scheduleAction: (delay, run) => queue.push({ at: now + delay, run }),
    dealDirectDamage: hit => hits.push({ id: hit.targetId, at: now, damage: hit.rawDamage }),
  })).toBe(true);
  while (queue.length) {
    queue.sort((a, b) => a.at - b.at);
    const task = queue.shift()!;
    now = task.at;
    task.run();
  }
  expect(hits.map(hit => hit.id)).toEqual(ids);
  expect(hits.map(hit => hit.at)).toEqual(times);
  expect(hits[0].damage).toBeGreaterThan(0);
  expect(hits.map(hit => hit.damage / hits[0].damage)).toEqual(scales);
});

it('周圍沒有敵人時不開始詠唱，敵人出現才讀條；讀條開始後一定出手並進冷卻', () => {
  const { host } = createMockHost();
  const target = host.findNearestEnemy(500)!;
  let present = false;
  const hits: number[] = [];
  const battle = {
    ...host, expeditionAgi: 15,
    findNearestEnemy: () => (present ? target : undefined),
    findRandomEnemies: (count: number) => (present ? Array.from({ length: count }, () => target) : []),
    dealDirectDamage: () => { hits.push(1); },
    scheduleAction: (_: number, fn: () => void) => fn(),
  } as typeof host;
  const slot = createRuntimeSkillSlot('coldbolt', false);
  slot.readyOnLearn = true;
  for (let t = 0; t < 8000; t++) tickSkillSlot(slot, 1, battle);
  expect(slot.casts).toBe(0);
  expect(slot.castingMs).toBe(0);
  expect(slot.cooldownMs).toBe(0);
  present = true;
  tickSkillSlot(slot, 20, battle);
  expect(slot.castingMs).toBeGreaterThan(0);
  present = false;
  for (let t = 0; t < 2000; t += 20) tickSkillSlot(slot, 20, battle);
  // 讀條結束時敵人已離開：不出手，但一定進冷卻。
  expect(hits).toHaveLength(0);
  expect(slot.cooldownMs).toBeGreaterThan(500);
});

it.each(['coldbolt', 'firebolt'])('%s 冷卻結束的那一步沒有敵人時，餘量不能偷跑進詠唱條', (id) => {
  const { host } = createMockHost();
  const target = host.findNearestEnemy(500)!;
  let present = true;
  const battle = {
    ...host, expeditionAgi: 15,
    findNearestEnemy: () => (present ? target : undefined),
    findRandomEnemies: (count: number) => (present ? Array.from({ length: count }, () => target) : []),
    dealDirectDamage: () => undefined,
    scheduleAction: (_: number, fn: () => void) => fn(),
  } as typeof host;
  const slot = createRuntimeSkillSlot(id, false);
  slot.readyOnLearn = true;
  // 先正常施放一次，進入冷卻。
  for (let t = 0; t < 3000 && slot.casts === 0; t += 16) tickSkillSlot(slot, 16, battle);
  expect(slot.casts).toBe(1);
  present = false;
  let casting = 0;
  for (let t = 0; t < 20000; t += 16) {
    tickSkillSlot(slot, 16, battle);
    if (slot.castingMs > 0 && slot.cooldownMs <= 0) casting++;
  }
  // 沒有敵人時不能出現詠唱條，也不能播起手聲。
  expect(casting).toBe(0);
  expect(slot.casts).toBe(1);
  expect(slot.castingMs).toBe(0);
});

it.each(['thunderstorm', 'meteor_storm'])('遠征範圍技 %s 一開始詠唱就帶出範圍提示，出手後清除', (id) => {
  const { host } = createMockHost();
  const battle = { ...host, expeditionAgi: 15, scheduleAction: (_: number, fn: () => void) => fn() } as typeof host;
  const slot = createRuntimeSkillSlot(id, false);
  tickSkillSlot(slot, 1, battle);
  tickSkillSlot(slot, slot.cooldownMs + 1, battle);
  expect(slot.castingMs).toBeGreaterThan(0);
  expect(toPublicSkillSlot(slot).castVisual?.area?.radius).toBeGreaterThan(0);
  tickSkillSlot(slot, slot.castingMs + 1, battle);
  expect(slot.casts).toBe(1);
  expect(slot.groundCast).toBeUndefined();
});
