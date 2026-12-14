import { getExpandedMonsterCardDrop, listExpandedGenericDropCards } from '../cards/card.rules';
import { gearDropRate } from '../combat/battle-constants';
import type { HuntRewards } from '../difficulty/hunt-rewards';
import { listWorldEntries } from '../stages/world-map.catalog';
import { WorldEntryMode } from '../stages/world-map.constants';
import { HUNT_DROPS as rows, MONSTER_CARD_DROPS } from './monster-drops.catalog';
import { getMonsterGearDrops } from './monster-drops.rules';
import type { HuntDrop } from './monster-drops.schema';
import type { HuntDropKind } from './hunt-drops.constants';

const cards = new Set(rows.filter(item => item.kind === 'card').map(item => item.id));
const gear = new Set(rows.filter(item => item.kind === 'gear' && item.rate === undefined).map(item => item.id));
const genericCards = listExpandedGenericDropCards().filter(item => !cards.has(item.id)).sort((a, b) => a.id - b.id);

/** 取得排除指定來源後的擴充隨機卡池。舊版單局仍使用原始卡池。 */
export function huntGenericCards(): readonly (typeof genericCards)[number][] {
  return genericCards;
}

/** 在抽取前排除其他入口的專屬品。以入口同時識別區域及樓層，保留原裝備表的擲骰順序。 */
function buildHuntPool(entryId: string, monster: string, expanded: boolean, version: 1 | 2) {
  const local = rows.filter(row => (row.since ?? 1) <= version && row.monster === monster && row.entries.includes(entryId));
  const card = local.find(row => row.kind === 'card');
  const common = MONSTER_CARD_DROPS[monster] ?? (expanded ? getExpandedMonsterCardDrop(monster) : undefined);
  const cardId = card?.id ?? (common && !cards.has(common) ? common : undefined);
  const equipment = getMonsterGearDrops(monster, true, expanded).filter(item =>
    !gear.has(item.id) || local.some(row => row.kind === 'gear' && row.id === item.id));
  for (const row of local) {
    if (row.kind === 'gear' && row.rate !== undefined) equipment.push({ id: row.id, rate: row.rate });
  }
  const jewels = local.filter(row => row.kind === 'jewel');
  return { card, cardId, equipment, jewels };
}

const cachedPools = new Map<string, ReturnType<typeof buildHuntPool>>();

/** 同一資料版本、入口及魔物只篩選一次，預覽與高密度擊殺共用唯讀結果。 */
export function huntPool(entryId: string, monster: string, expanded: boolean, version: 1 | 2 = 2) {
  const key = version + '/' + entryId + '/' + monster + '/' + Number(expanded);
  let result = cachedPools.get(key);
  if (!result) {
    result = buildHuntPool(entryId, monster, expanded, version);
    cachedPools.set(key, result);
  }
  return result;
}

/** 只列出該入口確實會套用的倍率。一般卡池沿用基礎倍率，固定掉率不受追加規則影響。 */
export function huntBenefits(entryId: string) {
  const local = rows.filter(row => row.entries.includes(entryId));
  const categories: (keyof Pick<HuntRewards, 'exp' | 'gear' | 'card' | 'jewel'>)[] = ['exp', 'gear'];
  if (local.some(row => row.kind === 'card' && row.boost)) categories.push('card');
  if (local.some(row => row.kind === 'jewel' && row.boost)) categories.push('jewel');
  return categories;
}

/** 普通魔物單件裝備的實際掉率。頭目使用整組機率與權重，不能以此作為預覽。 */
export function huntMobGearChance(rate: number, rewards: HuntRewards, lootFactor = 1): number {
  return Math.min(1, gearDropRate(rate, false, false) * rewards.gear * lootFactor * 2);
}

/** 以同一份機率設定產生預覽和擊殺判定。簡易模式保留普通怪掉卡減半及首領禁卡。 */
export function huntChance(
  item: Exclude<HuntDrop, { kind: 'gear' }>, rewards: HuntRewards, easy: boolean, boss: boolean, lootFactor = 1,
): number {
  const factor = item.kind === 'card' && easy ? (boss ? 0 : 0.5) : 1;
  return Math.min(1, item.chance * (item.boost ? rewards[item.kind] : 1) * factor * lootFactor);
}

/** 地圖上的可取得物品。共通來源保留魔物識別碼，區域來源另帶適用入口及機率。 */
export interface HuntSource {
  readonly stageId: string;
  readonly monster: string;
  readonly boss: boolean;
  readonly kind: HuntDropKind;
  readonly id: number | 'o' | 'b' | 'g';
  readonly regional?: HuntDrop;
  readonly gearRate?: number;
  readonly random?: boolean;
}

/** 反查以已啟用的狩獵入口為限。預覽沒有亂數來源，也不以角色資格隱藏尚未解鎖的入口。 */
export function listHuntSources(expanded: boolean): HuntSource[] {
  const result: HuntSource[] = [];
  for (const { entryId, stageId, gate, mode } of listWorldEntries(expanded)) {
    if (mode !== WorldEntryMode.Hunt || !gate) continue;
    const bosses = new Set([...gate.minis.map(m => m.id), gate.mvp.id]);
    for (const monster of new Set([...gate.monsters, ...bosses])) {
      const boss = bosses.has(monster);
      const base = { stageId, monster, boss };
      const pool = huntPool(entryId, monster, expanded);
      if (pool.cardId) result.push({ ...base, kind: 'card', id: pool.cardId, regional: pool.card });
      for (const { id, rate } of pool.equipment) {
        result.push({ ...base, kind: 'gear', id, gearRate: rate, regional: rows.find(row => row.kind === 'gear' && row.id === id && row.monster === monster && row.entries.includes(entryId)) });
      }
      for (const regional of pool.jewels) result.push({ ...base, kind: 'jewel', id: regional.id, regional });
      if (boss && gate.tier >= 3) result.push({ ...base, kind: 'jewel', id: 'g' });
      if (boss && expanded) {
        for (const { id } of genericCards) result.push({ ...base, kind: 'card', id, random: true });
      }
    }
  }
  return result;
}
