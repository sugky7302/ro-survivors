import { expeditionSkillLevels } from '../../equipment/skill-level-affix.rules';
import { describe, expect, it } from 'vitest';
import { initialStats } from '../../characters/character-growth.rules';
import { legacyExpedition } from '../../testing/legacy-expedition';
import { parseExpeditionRecord, type ExpeditionCatalog, type ExpeditionRecord } from './expedition-contract';

const catalog: ExpeditionCatalog = {
  skills: new Set(['firebolt', 'coldbolt', 'lightning', 'sight', 'napalm', 'firewall', 'thunderstorm']),
  basics: new Set(['atk_staff']), stages: new Set(['pyramid']), items: new Set(['p_regen']),
  materials: new Set(['ore']), cards: new Set([4001]), runes: new Set(['poringGel']),
  upgrades: new Set(['damage']), affixes: new Set(['vit', 'skillLevel']), cardSkills: new Set(['meteor_storm']),
  talents: new Map([['mage', new Set(['bolt'])]]), slots: new Map([[2357, new Set(['armor'])]]),
};
const timers = { castMs: 0, actionMs: 90, cooldownMs: 10 };
const gear = {
  uid: 'armor15', itemId: 2357, tier: 2 as const, branch: 'defense' as const, quality: 2, refine: 4, fp: 7,
  cards: [4001], runes: ['poringGel'], affixes: [{ id: 'vit', tier: 1, value: 2, grafted: false }],
};
const character = {
  id: 'hero', job: 'mage' as const, level: 101, jobLevel: 20, stats: initialStats(),
  talents: { mage: { bolt: 1 } }, equipped: { armor: gear.uid },
  selection: { core: 'firebolt', banished: ['coldbolt'] },
};
const battle = {
  id: 'run2', stage: 'pyramid', rules: 2 as const, rng: 20261214,
  weights: Object.fromEntries([...catalog.skills].map(id => [id, 100])),
  hp: 90, elapsedMs: 1200, level: 3, kills: 5, basic: { ...timers, id: 'atk_staff' },
  skills: [{ ...timers, id: 'firebolt', level: 2, upgrades: { damage: 0.1 } }],
  items: [{ id: 'p_regen', values: [2] }],
  events: [{ sequence: 1, atMs: 1260, skill: 'meteor_storm', source: 'card' as const, depth: 1 as const, kind: 'cast' as const }],
};
const settlement = { runId: 'run1', characterId: 'hero', gold: 100, materials: { ore: 1 } };
const valid: ExpeditionRecord = {
  v: 2, character, inventory: { gear: [gear], materials: { ore: 3 } }, battle, settlements: [settlement],
};

describe('出征資料契約', () => {
  it('保存大廳與單局的獨立副本，卡片念咒不占技能池', () => {
    for (const snapshot of [valid, { ...valid, battle: null }]) {
      const copy = parseExpeditionRecord(snapshot, catalog);
      expect(copy).toEqual(snapshot);
      expect(copy?.inventory.gear[0]).not.toBe(gear);
      expect(copy?.character.selection.banished).not.toBe(character.selection.banished);
    }
  });

  it.each([
    ['舊快照', legacyExpedition().snapshot], ['未來版本', { ...valid, v: 3 }],
    ['缺欄', { ...valid, inventory: undefined }], ['職業', { ...valid, character: { ...character, job: 'fake' } }],
    ['重複 UID', { ...valid, inventory: { gear: [gear, gear], materials: {} } }],
    ['孤立 UID', { ...valid, inventory: { gear: [], materials: {} } }],
    ['非法卡片', { ...valid, inventory: { gear: [{ ...gear, cards: [999] }], materials: {} } }],
    ['非法天賦', { ...valid, character: { ...character, talents: { mage: { unknown: 1 } } } }],
    ['核心互斥', { ...valid, character: { ...character, selection: { core: 'coldbolt', banished: ['coldbolt'] } } }],
    ['重複結算', { ...valid, settlements: [settlement, settlement] }],
    ['在途結算', { ...valid, settlements: [{ ...settlement, runId: battle.id }] }],
    ['錯誤場地', { ...valid, battle: { ...battle, stage: 'unknown' } }],
    ['舊神器', { ...valid, battle: { ...battle, items: [{ id: 'g_war', values: [1] }] } }],
    ['放逐後仍學會', { ...valid, battle: { ...battle, skills: [{ ...battle.skills[0], id: 'coldbolt' }] } }],
    ['重複事件', { ...valid, battle: { ...battle, events: [...battle.events, ...battle.events] } }],
  ])('拒絕%s，保留原始輸入', (_, input) => {
    const before = JSON.stringify(input);
    expect(parseExpeditionRecord(input, catalog)).toBeNull();
    expect(JSON.stringify(input)).toBe(before);
  });
});

it('只合計穿戴中的合法加級詞綴，不從倉庫授予技能', () => {
  const affix = { id: 'skillLevel', tier: 5, value: 2, grafted: false, skill: 'firebolt' };
  const armor = { ...gear, affixes: [affix] };
  const record = { ...valid, inventory: { ...valid.inventory, gear: [armor, { ...armor, uid: 'spare' }] } };
  const parsed = parseExpeditionRecord(record, catalog);
  expect(parsed).not.toBeNull();
  expect(expeditionSkillLevels(parsed!)).toEqual({ firebolt: 2 });
  expect(parsed?.battle?.skills).toEqual(battle.skills);
  for (const invalid of [{ value: 3 }, { value: 0 }, { skill: 'atk_staff' }, { skill: 'missing' }]) {
    const item = { ...armor, affixes: [{ ...affix, ...invalid }] };
    expect(parseExpeditionRecord({ ...valid, inventory: { ...valid.inventory, gear: [item] } }, catalog)).toBeNull();
  }
});

it('依職業驗證主動格，普攻另存，現有職業不得讀入第六招', () => {
  const skills = [...catalog.skills].filter(id => id !== 'coldbolt').map(id => ({ ...battle.skills[0], id }));
  for (const job of ['mage', 'wizard'] as const) {
    const limit = job === 'mage' ? 4 : 5;
    const data = { ...valid, character: { ...character, job } };
    const full = { ...data, battle: { ...battle, skills: skills.slice(0, limit) } };
    expect(parseExpeditionRecord(full, catalog)).toEqual(full);
    expect(parseExpeditionRecord({ ...data, battle: { ...battle, skills: skills.slice(0, limit + 1) } }, catalog)).toBeNull();
  }
});
