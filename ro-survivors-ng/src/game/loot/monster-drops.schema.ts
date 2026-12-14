import { getCardById, getExpandedCardById } from '../cards/card.rules';
import { getEquipmentById } from '../equipment/equipment.rules';
import { getWorldEntry } from '../stages/world-map.catalog';
import { WorldEntryMode } from '../stages/world-map.constants';
import { HuntDropKind } from './hunt-drops.constants';
import { z } from 'zod';

const id = z.string().min(1);
const itemId = z.number().int().positive();
const gearDrop = z.strictObject({
  id: itemId,
  rate: z.number().nonnegative(),
}).readonly();

/** 怪物可掉落的裝備與掉落率。 */
export type MonsterGearDropEntry = z.infer<typeof gearDrop>;

const source = { since: z.literal(2).optional(), entries: z.array(id).min(1), monster: id };
const roll = { chance: z.number().positive().max(1), boost: z.boolean() };
const huntDrop = z.discriminatedUnion('kind', [
  z.strictObject({ ...source, ...roll, kind: z.literal(HuntDropKind.Card), id: itemId }),
  z.strictObject({ ...source, kind: z.literal(HuntDropKind.Gear), id: itemId, rate: z.number().positive().optional() }),
  z.strictObject({ ...source, ...roll, kind: z.literal(HuntDropKind.Jewel), id: z.enum(['o', 'b']) }),
]);

/** 區域追加裝備可指定來源權重。未指定權重的裝備沿用原表並限制掉落入口。 */
export type HuntDrop = z.infer<typeof huntDrop>;

/** 驗證怪物共用來源、基礎掉落與依單局版本追加的裝備。 */
export default z.strictObject({
  $schema: z.literal('./monster-drops.schema.json'),
  $source: z.string().min(1),
  huntDrops: z.array(huntDrop),
  dropAliases: z.record(id, id).readonly(),
  gearDrops: z.record(id, z.array(gearDrop).readonly()).readonly(),
  cardDrops: z.record(id, itemId).readonly(),
  standaloneWeaponDrops: z.record(id, z.array(gearDrop).readonly()).readonly(),
}).superRefine(({ huntDrops, gearDrops, cardDrops }, ctx) => {
  const items = new Set<string>();
  const cards = new Set<string>();
  for (const row of huntDrops) {
    // 卡片與指定掉率的裝備可由不同魔物各自擲骰。同一入口的同種魔物仍僅能指定一張卡。
    const localGear = row.kind === 'gear' && row.rate !== undefined;
    const key = row.kind + '/' + row.id + (localGear || row.kind === 'card' ? '/' + row.monster : '');
    const invalid = items.has(key) || new Set(row.entries).size !== row.entries.length ||
      row.entries.some(entryId => {
        const entry = getWorldEntry(entryId, true);
        const stage = entry?.gate;
        if (entry?.mode !== WorldEntryMode.Hunt || !stage ||
            ![...stage.monsters, ...stage.minis.map(m => m.id), stage.mvp.id].includes(row.monster)) return true;
        if (row.since === 2 && !stage.huntEncounter && !stage.huntDropVersion) return true;
        if (row.kind !== 'card') return false;
        const slot = entryId + '/' + row.monster;
        if (cards.has(slot)) return true;
        cards.add(slot);
        return !(getCardById(row.id) || (stage.expanded && getExpandedCardById(row.id))) ||
          (cardDrops[row.monster] !== undefined && cardDrops[row.monster] !== row.id);
      }) ||
      (row.kind === 'gear' && (!getEquipmentById(row.id) || !localGear && !gearDrops[row.monster]?.some(item => item.id === row.id && item.rate > 0)));
    if (invalid) ctx.addIssue({ code: 'custom', message: '重複、矛盾或無法取得的狩獵來源 ' + key });
    items.add(key);
  }
});
