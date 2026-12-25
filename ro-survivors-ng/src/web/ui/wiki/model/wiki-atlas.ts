import { characterTalents, getJobSkillPool, getSkill, jobSkillIds, talentCost, talentRarity } from '@game/skills';
import { CARD_CATALOG, EXPANDED_CARD_CATALOG } from '@game/items';
import { COLLECTION_EQUIPMENT_IDS, EQUIPMENT_CATALOG, isRelicItem } from '@game/equipment';
import { getFirstJobs, getJob, getSecondJobs, jobTranslationKey, type JobId } from '@game/jobs';
import {
  ELEMENT_LABEL_KEYS, elementMultiplier, getMonster, MONSTER_ELEMENTS, getMonsterAttributes, RACE_LABEL_KEYS, SIZE_LABEL_KEYS,
} from '@game/monsters';
import {
  getSpecialDungeonStage, getWorldEntryForStage, listSpecialDungeonBosses, listStages, SPECIAL_DUNGEONS,
  FESTIVAL_RECIPES, getStageEncounters, huntPool,
} from '@game/stages';
import { PET_CATALOG } from '@game/inventory';
import { stageTranslationKey } from '@web/ui/stage';
import { localeKeySegment } from '@web/adapters/locale';
import { normalizeWikiQuery, type WikiSectionId } from './wiki.catalog';

/** 魔物圖鑑的一列。屬性缺漏時對應欄位為空。 */
export interface BestiaryEntry {
  readonly id: string;
  readonly nameKey: string;
  readonly boss: boolean;
  readonly elementKey?: string;
  readonly elementLevel?: number;
  /** 傷害倍率大於 1 的攻擊屬性。 */
  readonly weakKeys?: readonly string[];
  readonly raceKey?: string;
  readonly sizeKey?: string;
  readonly stageKeys: readonly string[];
}

/** 一個活動或特殊副本，以及它的魔物。 */
export interface EventAtlasEntry {
  readonly id: string;
  readonly nameKey: string;
  readonly special: boolean;
  readonly monsterKeys: readonly string[];
  readonly bossKeys: readonly string[];
}

/** 一個職業的天賦清單。說明取滿級文字。 */
export interface TalentAtlasGroup {
  readonly jobId: JobId;
  readonly jobKey: string;
  readonly talents: readonly {
    readonly id: string;
    readonly nameKey: string;
    readonly descriptionKey: string;
    readonly maxRank: number;
    readonly cost: number;
    readonly rarity: number;
    readonly icon?: string;
  }[];
}

/** 取得魔物名稱鍵。缺少定義時沿用識別碼。 */
const monsterNameKey = (id: string): string => getMonster(id)?.name ?? id;

/** 列出每個關卡與特殊副本會出現的魔物。新增的關卡資料會自動列入。 */
export function listBestiary(expanded: boolean): readonly BestiaryEntry[] {
  const found = new Map<string, { boss: boolean; stageKeys: Set<string> }>();
  const add = (id: string, stageKey: string, boss: boolean) => {
    const entry = found.get(id) ?? { boss: false, stageKeys: new Set<string>() };
    entry.boss ||= boss;
    entry.stageKeys.add(stageKey);
    found.set(id, entry);
  };
  for (const listed of listStages(expanded)) {
    if (!listed.map) continue;
    const stage = getWorldEntryForStage(listed.id, expanded)?.gate ?? listed;
    const key = stageTranslationKey(listed.id);
    for (const id of stage.monsters) add(id, key, false);
    for (const { id } of [...stage.minis, stage.mvp]) add(id, key, true);
  }
  for (const dungeon of SPECIAL_DUNGEONS) {
    for (const id of getSpecialDungeonStage(dungeon)?.monsters ?? []) add(id, dungeon.nameKey, false);
    for (const { id } of listSpecialDungeonBosses(dungeon)) add(id, dungeon.nameKey, true);
  }
  return [...found].map(([id, { boss, stageKeys }]) => {
    const attributes = getMonsterAttributes(id);
    return {
      id, boss, nameKey: monsterNameKey(id), stageKeys: [...stageKeys],
      ...(attributes && {
        elementKey: ELEMENT_LABEL_KEYS[attributes.element], elementLevel: attributes.elementLevel,
        weakKeys: MONSTER_ELEMENTS
          .filter(attack => elementMultiplier(attack, attributes.element, attributes.elementLevel) > 1)
          .map(attack => ELEMENT_LABEL_KEYS[attack]),
        raceKey: RACE_LABEL_KEYS[attributes.race], sizeKey: SIZE_LABEL_KEYS[attributes.size],
      }),
    };
  });
}

/** 列出季節活動關卡與特殊副本。 */
export function listEventAtlas(expanded: boolean): readonly EventAtlasEntry[] {
  const seasons = listStages(expanded).filter(stage => stage.season).map((stage): EventAtlasEntry => ({
    id: stage.id, nameKey: stageTranslationKey(stage.id), special: false,
    monsterKeys: stage.monsters.map(monsterNameKey),
    bossKeys: [...stage.minis, stage.mvp].map(({ id }) => monsterNameKey(id)),
  }));
  const specials = SPECIAL_DUNGEONS.map((dungeon): EventAtlasEntry => ({
    id: dungeon.id, nameKey: dungeon.nameKey, special: true,
    monsterKeys: (getSpecialDungeonStage(dungeon)?.monsters ?? []).map(monsterNameKey),
    bossKeys: listSpecialDungeonBosses(dungeon).map(({ id }) => monsterNameKey(id)),
  }));
  return [...seasons, ...specials];
}

/** 依職業列出目前可抽到的天賦。進階專精路線依角色而定，不在此列出。 */
export function listTalentAtlas(): readonly TalentAtlasGroup[] {
  const jobs = getFirstJobs().flatMap(job => [job, ...getSecondJobs(job.id)]);
  return jobs.map(job => ({
    jobId: job.id,
    jobKey: jobTranslationKey(job),
    talents: characterTalents(job.id).map(node => ({
      id: node.id, nameKey: node.nameKey, maxRank: node.maxRank,
      descriptionKey: node.descriptionKeys[node.maxRank - 1]!,
      cost: talentCost(node), rarity: talentRarity(node), icon: node.icon,
    })),
  })).filter(group => group.talents.length > 0);
}

/** 百科用同一識別值切換職業與女性別名。實際技能與天賦仍讀取正式職業 ID。 */
export type WikiJobKey = JobId | 'dancer';

/** 依來源分組列出職業技能，優先保留前職與本職原有分類。 */
export function wikiJobSkills(jobId: JobId) {
  const job = getJob(jobId);
  if (!job) return [];
  const entries = new Map<string, 'inherited' | 'own' | 'talent'>();
  if (job.base) {
    for (const id of jobSkillIds(job.base)) entries.set(id, 'inherited');
  }
  for (const id of [job.start, ...getJobSkillPool(job.id)]) {
    if (!entries.has(id)) entries.set(id, 'own');
  }
  for (const id of jobSkillIds(job.id)) {
    if (!entries.has(id)) entries.set(id, 'talent');
  }
  const grouped = [...entries];
  const ordered = job.base && grouped.length
    ? [grouped[0], ...grouped.slice(1).filter(([, source]) => source !== 'inherited'),
      ...grouped.slice(1).filter(([, source]) => source === 'inherited')]
    : grouped;
  return ordered.flatMap(([id, source]) => {
    const skill = getSkill(id);
    return skill ? [{ skill, source }] : [];
  });
}

/** 跨章節搜尋的一筆結果。 */
export interface WikiSearchEntry {
  readonly section: WikiSectionId;
  readonly nameKey: string;
  readonly entryId?: string;
  readonly jobKey?: WikiJobKey;
}

/** 由遊戲資料建立可搜尋的條目。保留各結果的條目及職業識別值供定位。 */
export function buildWikiSearchIndex(expanded: boolean): readonly WikiSearchEntry[] {
  const jobs = getFirstJobs().flatMap(job => [job, ...getSecondJobs(job.id)]);
  const rows: WikiSearchEntry[] = [
    ...jobs.flatMap(job => [
      { section: 'jobs' as const, nameKey: job.nameKey, jobKey: job.id, entryId: job.id },
      ...(job.femaleNameKey ? [{
        section: 'jobs' as const, nameKey: job.femaleNameKey, jobKey: 'dancer' as const, entryId: 'dancer',
      }] : []),
    ]),
    ...jobs.flatMap(job => wikiJobSkills(job.id).map(({ skill, source }) => ({
      section: 'skills' as const, nameKey: `skill.${localeKeySegment(skill.id)}.name`,
      jobKey: job.id, entryId: skill.id, source,
    })).filter(({ source }) => source !== 'inherited')),
    ...listTalentAtlas().flatMap(group => group.talents.map(({ id, nameKey }) => ({
      section: 'talents' as const, nameKey, entryId: id, jobKey: group.jobId,
    }))),
    ...listBestiary(expanded).map(({ id, nameKey }) => ({ section: 'monsters' as const, nameKey, entryId: id })),
    ...listStages(expanded).filter(stage => !stage.season)
      .map(stage => ({ section: 'stages' as const, nameKey: stageTranslationKey(stage.id), entryId: stage.id })),
    ...listEventAtlas(expanded).map(({ id, nameKey }) => ({ section: 'events' as const, nameKey, entryId: id })),
    ...([false, true] as const).flatMap(collection => wikiReferenceEquipmentIds(expanded, collection).map(id => {
      const item = EQUIPMENT_CATALOG[id];
      return {
        section: collection ? 'collection' as const : 'equip' as const,
        nameKey: item.englishName ?? item.name, entryId: String(id),
      };
    })),
    ...[...Object.values(CARD_CATALOG)
      .filter(card => getWikiCardDrops(expanded).has(card.id) || card.bonuses.some(bonus => bonus.trigger)),
      ...(expanded ? Object.values(EXPANDED_CARD_CATALOG) : [])]
      .map(card => ({ section: 'cards' as const, nameKey: card.englishName ?? card.name, entryId: String(card.id) })),
    ...PET_CATALOG.filter(pet => !pet.secret).map(pet => ({
      section: 'pets' as const, nameKey: getMonster(pet.id)?.name ?? pet.id, entryId: pet.id,
    })),
  ];
  return [...new Map(rows.map(row => [[row.section, row.jobKey, row.entryId, row.nameKey].join('|'), row])).values()];
}

/** 回傳名稱包含全部關鍵字的條目。空白查詢沒有結果。 */
export function searchWikiEntries(
  index: readonly WikiSearchEntry[], query: string, translate: (key: string) => string, limit = 40,
): readonly (WikiSearchEntry & { readonly title: string })[] {
  const tokens = normalizeWikiQuery(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const hits: (WikiSearchEntry & { title: string })[] = [];
  for (const entry of index) {
    const title = translate(entry.nameKey);
    const haystack = normalizeWikiQuery(title);
    if (tokens.every(token => haystack.includes(token))) hits.push({ ...entry, title });
    if (hits.length === limit) break;
  }
  return hits;
}

/** 參考圖鑑與搜尋索引共用的關卡掉落來源。 */
export interface DropEntry {
  readonly stageIndex: number;
  readonly mob: string | null;
  readonly boss: boolean;
}

/** 使用目前狩獵波次與首領的實際掉落表，略過僅供舊存檔還原的名單。 */
function indexHuntDrops(
  stageId: string, stageIndex: number, expanded: boolean, kind: 'gear' | 'card',
  add: (id: number, source: DropEntry) => void,
): void {
  const entry = getWorldEntryForStage(stageId, expanded);
  if (!entry?.gate) return;
  const { monsters, minis, mvp } = entry.gate;
  const bosses = new Set([...minis.map(m => m.id), mvp.id]);
  for (const mob of new Set([...monsters, ...bosses])) {
    const source = { stageIndex, mob, boss: bosses.has(mob) };
    const pool = huntPool(entry.entryId, mob, expanded);
    if (kind === 'gear') {
      for (const item of pool.equipment) add(item.id, source);
    } else if (pool.cardId) add(pool.cardId, source);
  }
}

/** 建立裝備掉落索引（對齊原作 `eK()`；擴充開啟時納入擴充關卡與頭目掉寶）。 */
function buildEquipmentDropIndex(expanded: boolean): ReadonlyMap<number, readonly DropEntry[]> {
  const index = new Map<number, DropEntry[]>();
  const encounters = getStageEncounters(expanded);
  const add = (itemId: number, entry: DropEntry) => {
    const def = EQUIPMENT_CATALOG[itemId];
    if (!def || def.starter || isRelicItem(itemId)) return;
    let list = index.get(itemId);
    if (!list) {
      list = [];
      index.set(itemId, list);
    }
    if (!list.some((x) => x.stageIndex === entry.stageIndex && x.mob === entry.mob)) {
      list.push(entry);
    }
  };

  listStages(expanded).forEach((stage, stageIndex) => {
    if (!stage.map) return;
    if (stage.huntEncounter) return indexHuntDrops(stage.id, stageIndex, expanded, 'gear', add);
    for (const mobId of stage.monsters) {
      for (const itemId of encounters[mobId]?.gear ?? []) {
        add(itemId, { stageIndex, mob: mobId, boss: false });
      }
    }
    for (const bossId of [...stage.minis.map((m) => m.id), stage.mvp.id]) {
      for (const itemId of encounters[bossId]?.gear ?? []) {
        add(itemId, { stageIndex, mob: bossId, boss: true });
      }
    }
    if (stage.reward) {
      add(stage.reward, { stageIndex, mob: null, boss: false });
    }
  });

  return index;
}

/** 建立卡片掉落索引（對齊原作 `sK()`；擴充開啟時納入擴充關卡與頭目掉寶）。 */
function buildCardDropIndex(expanded: boolean): ReadonlyMap<number, readonly DropEntry[]> {
  const index = new Map<number, DropEntry[]>();
  const encounters = getStageEncounters(expanded);
  const add = (cardId: number, entry: DropEntry) => {
    if (!CARD_CATALOG[cardId] && !(expanded && EXPANDED_CARD_CATALOG[cardId])) return;
    let list = index.get(cardId);
    if (!list) {
      list = [];
      index.set(cardId, list);
    }
    if (!list.some((x) => x.stageIndex === entry.stageIndex && x.mob === entry.mob)) {
      list.push(entry);
    }
  };

  listStages(expanded).forEach((stage, stageIndex) => {
    if (!stage.map) return;
    if (stage.huntEncounter) return indexHuntDrops(stage.id, stageIndex, expanded, 'card', add);
    if (stage.season) {
      for (const mobId of stage.monsters) {
        const cardId = encounters[mobId]?.card;
        if (cardId) add(cardId, { stageIndex, mob: mobId, boss: false });
      }
      for (const { sources } of FESTIVAL_RECIPES) {
        for (const { id: mob, cardId } of sources) {
          if (cardId) add(cardId, { stageIndex, mob, boss: true });
        }
      }
      return;
    }
    for (const mobId of stage.monsters) {
      const cardId = encounters[mobId]?.card;
      if (cardId) add(cardId, { stageIndex, mob: mobId, boss: false });
    }
    for (const bossId of [...stage.minis.map((m) => m.id), stage.mvp.id]) {
      const cardId = encounters[bossId]?.card;
      if (cardId) add(cardId, { stageIndex, mob: bossId, boss: true });
    }
  });

  return index;
}

const EQUIP_DROP_INDEX_BASE = buildEquipmentDropIndex(false);
const EQUIP_DROP_INDEX_EXPANDED = buildEquipmentDropIndex(true);
const CARD_DROP_INDEX_BASE = buildCardDropIndex(false);
const CARD_DROP_INDEX_EXPANDED = buildCardDropIndex(true);

/** 依擴充設定回傳裝備實際掉落來源。 */
export function getWikiEquipDrops(expanded: boolean): ReadonlyMap<number, readonly DropEntry[]> {
  return expanded ? EQUIP_DROP_INDEX_EXPANDED : EQUIP_DROP_INDEX_BASE;
}

/** 依擴充設定回傳卡片實際掉落來源。 */
export function getWikiCardDrops(expanded: boolean): ReadonlyMap<number, readonly DropEntry[]> {
  return expanded ? CARD_DROP_INDEX_EXPANDED : CARD_DROP_INDEX_BASE;
}

/** 只回傳圖鑑可顯示的裝備，收藏品與掉落品保持互斥。 */
export function wikiReferenceEquipmentIds(expanded: boolean, collection: boolean): readonly number[] {
  const drops = getWikiEquipDrops(expanded);
  return collection
    ? COLLECTION_EQUIPMENT_IDS.filter(id => EQUIPMENT_CATALOG[id] && !drops.has(id) && !EQUIPMENT_CATALOG[id].starter)
    : [...drops.keys()];
}
