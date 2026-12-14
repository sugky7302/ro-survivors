import { RUN_SKILL_SLOTS, maxSkillSlotsForRank } from '../../combat/combat.constants';
import { combatRank } from '../../characters/character-growth.rules';
import { z } from 'zod';
import { expeditionProfile, type ExpeditionProfile } from '../../characters/expedition-profile';
import { expeditionId, isEligibleSelection } from '../../equipment/loadouts/expedition';
import { expeditionInventory, type ExpeditionInventory } from '../../inventory/expedition-inventory';

/** 依規則版本提供可信的合法目錄。續玩時不得以大廳當前配裝替代入場資料。 */
export interface ExpeditionCatalog {
  readonly skills: ReadonlySet<string>;
  readonly cardSkills: ReadonlySet<string>;
  readonly upgrades: ReadonlySet<string>;
  readonly basics: ReadonlySet<string>;
  readonly stages: ReadonlySet<string>;
  readonly items: ReadonlySet<string>;
  readonly materials: ReadonlySet<string>;
  readonly cards: ReadonlySet<number>;
  readonly runes: ReadonlySet<string>;
  readonly affixes: ReadonlySet<string>;
  readonly talents: ReadonlyMap<string, ReadonlySet<string>>;
  readonly slots: ReadonlyMap<number, ReadonlySet<string>>;
}

const natural = z.int().nonnegative();
const timer = z.number().nonnegative();
const clock = z.strictObject({
  id: expeditionId, castMs: timer, actionMs: timer, cooldownMs: timer, retryMs: timer.optional(),
});
const skill = clock.extend({ level: z.int().positive(), upgrades: z.record(expeditionId, z.number()) });
const loot = z.strictObject({ gold: natural, materials: z.record(expeditionId, natural) });

const run = z.strictObject({
  id: expeditionId, stage: expeditionId, rules: z.literal(2), rng: natural,
  weights: z.record(expeditionId, z.number().positive()),
  hp: timer, elapsedMs: timer, level: z.int().positive(), kills: natural,
  basic: clock, skills: z.array(skill).max(RUN_SKILL_SLOTS[3]),
  items: z.array(z.strictObject({ id: expeditionId, values: z.array(z.number()).min(1) })).max(6),
  nextSequence: natural.optional(),
  triggerReadyAt: z.record(expeditionId, timer).optional(),
  events: z.array(z.strictObject({
    sequence: natural, atMs: timer, skill: expeditionId, source: z.enum(['original', 'copy', 'card', 'talent']),
    depth: z.literal([0, 1]), kind: z.enum(['cast', 'hit']), targetId: natural.optional(), critical: z.literal(true).optional(),
  }).refine(e => (e.source === 'card' || e.source === 'talent') === (e.depth === 1))),
});

const record = z.strictObject({
  v: z.literal(2), character: expeditionProfile, inventory: expeditionInventory,
  battle: run.nullable(),
  settlements: z.array(loot.extend({ runId: expeditionId, characterId: expeditionId })),
});

/** 保存獨立的大廳或單局副本。結算依場次識別碼去重。 */
export type ExpeditionRecord = z.infer<typeof record>;

/** 驗證裝備實例、鑲嵌、材料與穿戴引用，不修補來源資料。 */
function validInventory(profile: ExpeditionProfile, inventory: ExpeditionInventory, catalog: ExpeditionCatalog): boolean {
  const items = new Map(inventory.gear.map(gear => [gear.uid, gear.itemId]));
  const equipped = Object.entries(profile.equipped);
  return new Set(Object.values(profile.equipped)).size === equipped.length &&
    equipped.every(([slot, uid]) => {
      const item = uid && items.get(uid);
      return !!item && catalog.slots.get(item)?.has(slot);
    }) &&
    Object.keys(inventory.materials).every(id => catalog.materials.has(id)) &&
    inventory.gear.every(gear => catalog.slots.has(gear.itemId) &&
      gear.cards.every(id => id === null || catalog.cards.has(id)) &&
      gear.runes.every(id => id === null || catalog.runes.has(id)) &&
      gear.affixes.every(affix => catalog.affixes.has(affix.id) &&
        (!affix.skill || (catalog.skills.has(affix.skill) && !catalog.basics.has(affix.skill)))));
}

/** 解析已選定版本的資料副本。拒絕舊版、未來版本及損壞參照，原始資料留給遷移流程。 */
export function parseExpeditionRecord(input: unknown, catalog: ExpeditionCatalog): ExpeditionRecord | null {
  const parsed = record.safeParse(input);
  if (!parsed.success) return null;
  const { character, inventory, battle, settlements } = parsed.data;
  if (!validInventory(character, inventory, catalog) ||
      !isEligibleSelection(character.selection, catalog.skills, true) ||
      !Object.entries(character.talents).every(([job, nodes]) =>
        nodes !== undefined && Object.keys(nodes).every(id => catalog.talents.get(job)?.has(id))) ||
      new Set(settlements.map(s => s.runId)).size !== settlements.length ||
      settlements.some(s => s.characterId !== character.id || s.runId === battle?.id ||
        Object.keys(s.materials).some(id => !catalog.materials.has(id)))) return null;
  if (battle) {
    if (battle.skills.length > maxSkillSlotsForRank(combatRank(character))) return null;
    const pool = new Set(Object.keys(battle.weights));
    if (!catalog.stages.has(battle.stage) || !catalog.basics.has(battle.basic.id) ||
        pool.size !== catalog.skills.size || [...pool].some(id => !catalog.skills.has(id)) ||
        new Set(battle.skills.map(s => s.id)).size !== battle.skills.length ||
        battle.skills.some(s => !pool.has(s.id) || character.selection.banished.includes(s.id) ||
          Object.keys(s.upgrades).some(id => !catalog.upgrades.has(id))) ||
        new Set(battle.items.map(i => i.id)).size !== battle.items.length ||
        battle.items.some(i => !catalog.items.has(i.id)) ||
        new Set(battle.events.map(e => e.sequence)).size !== battle.events.length ||
        battle.events.some(e => e.atMs < battle.elapsedMs ||
          (battle.nextSequence !== undefined && e.sequence >= battle.nextSequence) ||
          (e.source === 'card' ? !catalog.cardSkills.has(e.skill) :
            e.source === 'talent' ? !pool.has(e.skill) :
            !(e.source === 'original' && e.skill === battle.basic.id) && !battle.skills.some(s => s.id === e.skill)))) return null;
  }
  return parsed.data;
}
