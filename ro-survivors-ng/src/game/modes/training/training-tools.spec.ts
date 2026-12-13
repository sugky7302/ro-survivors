import { describe, expect, it } from 'vitest';
import { planDummySlots } from './dummy-slots';
import { DEFAULT_DUMMY_SETUP, validateTrainingIntent, type TrainingIntent, type TrainingToolsView } from './training-tools';

const view: TrainingToolsView = {
  skillOptions: [{ id: 'bash', nameKey: 'skill.bash.name', maxRank: 8 }],
  talentOptions: [{ id: 'swordsman.0.sword_mastery', nameKey: 'talent.swordMastery.name', maxRank: 3 }],
  runItemOptions: [{ id: 'p_dmg', nameKey: 'battle.item.damagePotion' }],
  availableRunItems: [{ id: 'item-17', nameKey: 'battle.item.damagePotion' }],
  dummies: [], level: 1, status: 'ready',
};

const setup = { ...DEFAULT_DUMMY_SETUP, defense: 23, magicDefense: 77 };
const valid: readonly TrainingIntent[] = [
  { type: 'replaceDummies', count: 20, setup },
  { type: 'updateDummies', setup },
  { type: 'clearDummies' },
  { type: 'grantRunItem', itemId: 'p_dmg', quality: 4 },
  { type: 'useRunItem', instanceId: 'item-17' },
  { type: 'setSkill', skillId: 'bash', level: 8 },
  { type: 'removeSkill', skillId: 'bash' },
  { type: 'setTalent', talentId: 'swordsman.0.sword_mastery', rank: 0 },
  { type: 'setStat', stat: 'str', value: 999 },
  { type: 'setLevel', level: 999 },
];

describe('validateTrainingIntent', () => {
  it.each(valid)('驗證並複製 $type 的核准欄位', (intent) => {
    const result = validateTrainingIntent({ ...intent, extra: true }, view);
    expect(result).toEqual({ ok: true, intent });
    if (result.ok && 'setup' in result.intent) expect(result.intent.setup).not.toBe(setup);
  });

  it.each([0, 21, 1.5, Infinity, NaN, '2'])('拒絕無效假人數量 %s', (count) => {
    expect(validateTrainingIntent({ type: 'replaceDummies', count, setup }, view))
      .toEqual({ ok: false, key: 'training.errors.dummyCount' });
  });

  it.each([
    { hp: 0 }, { hp: Infinity }, { defense: -1 }, { magicDefense: -1 }, { defense: 1.25 }, { magicDefense: NaN },
    { element: 'physical' }, { race: 'invalid' }, { size: 'giant' },
  ])('拒絕無效假人設定 %j', (fields) => {
    expect(validateTrainingIntent({ type: 'updateDummies', setup: { ...setup, ...fields } }, view).ok).toBe(false);
  });

  it.each([
    [{ type: 'setSkill', skillId: 'firebolt', level: 1 }, 'skillNotInJob'],
    [{ type: 'removeSkill', skillId: 'firebolt' }, 'skillNotInJob'],
    [{ type: 'setSkill', skillId: 'bash', level: 9 }, 'skillLevelUnsupported'],
    [{ type: 'setSkill', skillId: 'bash', level: 0 }, 'skillLevelUnsupported'],
    [{ type: 'setTalent', talentId: 'other', rank: 1 }, 'talentUnavailable'],
    [{ type: 'setTalent', talentId: 'swordsman.0.sword_mastery', rank: 4 }, 'talentRankUnsupported'],
    [{ type: 'grantRunItem', itemId: 'invalid', quality: 0 }, 'itemUnavailable'],
    [{ type: 'grantRunItem', itemId: 'p_dmg', quality: 5 }, 'invalidValue'],
    [{ type: 'useRunItem', instanceId: 'p_dmg' }, 'itemUnavailable'],
    [{ type: 'setStat', stat: 'crit', value: 1 }, 'invalidValue'],
    [{ type: 'setStat', stat: 'str', value: -1 }, 'invalidValue'],
    [{ type: 'setLevel', level: 1000 }, 'invalidValue'],
    [{ type: 'setLevel', level: 0 }, 'invalidValue'],
    [{ type: 'unrecognized' }, 'invalidValue'],
    [null, 'invalidValue'],
  ])('為無效輸入 %j 回傳錯誤 key', (intent, error) => {
    expect(validateTrainingIntent(intent, view)).toEqual({ ok: false, key: `training.errors.${error}` });
  });
});

describe('planDummySlots', () => {
  it('由近至遠逐列填滿方陣，固定先放列的左側', () => {
    const origin = { x: 10, y: -2 };
    const facing = { x: 4, y: 0 };
    expect(planDummySlots(1, origin, facing, 6)).toEqual([{ x: 16, y: -2 }]);
    expect(planDummySlots(5, origin, facing, 6)).toEqual([
      { x: 16, y: -8 }, { x: 16, y: -2 }, { x: 16, y: 4 }, { x: 22, y: -8 }, { x: 22, y: -2 },
    ]);
    const full = planDummySlots(20, origin, facing, 6);
    expect(full).toHaveLength(20);
    expect(full[19]).toEqual({ x: 34, y: 10 });
    expect(new Set(full.map(({ x, y }) => `${x},${y}`)).size).toBe(20);
  });

  it('依面向旋轉格點，方向向量長度不影響結果', () => {
    expect(planDummySlots(4, { x: 0, y: 0 }, { x: 0, y: -9 }, 2)).toEqual([
      { x: -1, y: -2 }, { x: 1, y: -2 }, { x: -1, y: -4 }, { x: 1, y: -4 },
    ]);
  });

  it.each([
    [0, { x: 0, y: 0 }, { x: 1, y: 0 }, 1],
    [21, { x: 0, y: 0 }, { x: 1, y: 0 }, 1],
    [2.5, { x: 0, y: 0 }, { x: 1, y: 0 }, 1],
    [1, { x: Infinity, y: 0 }, { x: 1, y: 0 }, 1],
    [1, { x: 0, y: 0 }, { x: 0, y: 0 }, 1],
    [1, { x: 0, y: 0 }, { x: NaN, y: 0 }, 1],
    [1, { x: 0, y: 0 }, { x: 1, y: 0 }, 0],
    [1, { x: 0, y: 0 }, { x: 1, y: 0 }, Infinity],
    [1, { x: Number.MAX_VALUE, y: 0 }, { x: 1, y: 0 }, Number.MAX_VALUE],
  ] as const)('遇到無效幾何輸入即回傳空陣列', (count, origin, facing, spacing) => {
    expect(planDummySlots(count, origin, facing, spacing)).toEqual([]);
  });
});
