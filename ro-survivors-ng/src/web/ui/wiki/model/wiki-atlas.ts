import { characterTalents } from '@game/skills';
import { CARD_CATALOG, EXPANDED_CARD_CATALOG } from '@game/items';
import { COLLECTION_EQUIPMENT_IDS, EQUIPMENT_CATALOG } from '@game/equipment';
import { getFirstJobs, getSecondJobs, jobTranslationKey } from '@game/jobs';
import {
  ELEMENT_LABEL_KEYS, elementMultiplier, getMonster, MONSTER_ELEMENTS, getMonsterAttributes, RACE_LABEL_KEYS, SIZE_LABEL_KEYS,
} from '@game/monsters';
import {
  getSpecialDungeonStage, getWorldEntryForStage, listSpecialDungeonBosses, listStages, SPECIAL_DUNGEONS,
} from '@game/stages';
import { PET_CATALOG } from '@game/inventory';
import { stageTranslationKey } from '@web/ui/stage';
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
  readonly jobKey: string;
  readonly talents: readonly {
    readonly id: string;
    readonly nameKey: string;
    readonly descriptionKey: string;
    readonly maxRank: number;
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
    jobKey: jobTranslationKey(job),
    talents: characterTalents(job.id).map(node => ({
      id: node.id, nameKey: node.nameKey, maxRank: node.maxRank,
      descriptionKey: node.descriptionKeys[node.maxRank - 1]!,
    })),
  })).filter(group => group.talents.length > 0);
}

/** 跨章節搜尋的一筆結果。 */
export interface WikiSearchEntry {
  readonly section: WikiSectionId;
  readonly nameKey: string;
}

/** 由遊戲資料建立可搜尋的條目。同一章節的同名條目只保留一筆。 */
export function buildWikiSearchIndex(expanded: boolean): readonly WikiSearchEntry[] {
  const rows: WikiSearchEntry[] = [
    ...listBestiary(expanded).map(({ nameKey }) => ({ section: 'monsters' as const, nameKey })),
    ...listTalentAtlas().flatMap(group => group.talents.map(({ nameKey }) => ({ section: 'talents' as const, nameKey }))),
    ...listStages(expanded).filter(stage => !stage.season)
      .map(stage => ({ section: 'stages' as const, nameKey: stageTranslationKey(stage.id) })),
    ...listEventAtlas(expanded).map(({ nameKey }) => ({ section: 'events' as const, nameKey })),
    ...Object.values(EQUIPMENT_CATALOG).filter(item => !item.starter).map(item => ({
      section: COLLECTION_EQUIPMENT_IDS.includes(item.id) ? 'collection' as const : 'equip' as const,
      nameKey: item.name,
    })),
    ...[...Object.values(CARD_CATALOG), ...(expanded ? Object.values(EXPANDED_CARD_CATALOG) : [])]
      .map(card => ({ section: 'cards' as const, nameKey: card.name })),
    ...PET_CATALOG.filter(pet => !pet.secret).map(pet => ({ section: 'pets' as const, nameKey: getMonster(pet.id)?.name ?? pet.id })),
  ];
  return [...new Map(rows.map(row => [row.section + '|' + row.nameKey, row])).values()];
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
