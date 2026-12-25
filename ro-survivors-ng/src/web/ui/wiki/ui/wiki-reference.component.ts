import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  CARD_CATALOG, EXPANDED_CARD_CATALOG, getCardArtworkPath, getOriginalCardExpandedStatusInflicts,
  isExpandedCard, listExpandedCards, type CardCompoundSlot, EQUIPMENT_SLOTS, GearSlotKind,
} from '@game/items';
import { buildKeyedGearAffixLines, formatGearAffixLine, equipmentGroupId } from '@web/ui/item';
import { formatItemDisplayName, COLLECTION_EQUIPMENT_IDS, EQUIPMENT_CATALOG, isRelicItem } from '@game/equipment';
import { getFirstJobs, getSecondJobs, jobTranslationKey } from '@game/jobs';
import { getMonster } from '@game/monsters';
import { FESTIVAL_RECIPES, getStageEncounters, getWorldEntryForStage, huntPool, listStages } from '@game/stages';
import { stageTranslationKey } from '@web/ui/stage';
import { getJobLineage } from '@game/skills';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService, resolveAssetUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoGearIconComponent } from '@web/ui/controls';
import { WEAPON_TYPE_LABELS } from '../model/wiki-equipment-labels';
import { normalizeWikiQuery } from '../model/wiki.catalog';

interface DropEntry {
  readonly stageIndex: number;
  readonly mob: string | null;
  readonly boss: boolean;
}

const EQUIP_SLOT_ORDER: readonly GearSlotKind[] = [
  'weapon',
  'shield',
  'head_top',
  'head_mid',
  'head_low',
  'armor',
  'garment',
  'shoes',
  'acc',
];

const CARD_SLOT_TABS: readonly { readonly slot: CardCompoundSlot; readonly labelKey: string }[] = [
  { slot: 'weapon', labelKey: 'wiki.guide.weapon' },
  { slot: 'shield', labelKey: 'wiki.guide.shield' },
  { slot: 'headgear', labelKey: 'wiki.guide.headgear' },
  { slot: 'armor', labelKey: 'wiki.guide.armor' },
  { slot: 'garment', labelKey: 'wiki.guide.garment' },
  { slot: 'shoes', labelKey: 'wiki.guide.footgear' },
  { slot: 'accessory', labelKey: 'wiki.guide.accessory' },
];

const WEAPON_TYPE_ORDER = Object.keys(WEAPON_TYPE_LABELS);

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
const CONTROLLABLE_JOBS = getFirstJobs().flatMap((job) => [job, ...getSecondJobs(job.id)]);

function slotNameKey(slot: GearSlotKind): string {
  return EQUIPMENT_SLOTS.find((entry) => entry.gear === slot)?.name ?? slot;
}

/** 百科「各部位裝備（tK）」與「各部位卡片（nK）」參考目錄。 */
@Component({
  selector: 'ro-wiki-reference',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoGearIconComponent, TranslatePipe],
  templateUrl: './wiki-reference.component.html',
  styleUrl: './wiki-reference.component.css',
})
export class WikiReferenceComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly expandedContent = inject(ExpandedContentSetting);

  readonly section = input.required<'equip' | 'cards' | 'collection'>();
  readonly searchQuery = input<string>('');
  protected readonly normalizedQuery = computed(() => normalizeWikiQuery(this.searchQuery()));

  protected readonly selectedEquipSlot = signal<GearSlotKind>('weapon');
  protected readonly selectedCardSlot = signal<CardCompoundSlot>('weapon');

  protected readonly equipTabs = computed(() => {
    const query = this.normalizedQuery();
    const collection = this.section() === 'collection';
    return EQUIP_SLOT_ORDER.map((slot) => {
      const groups = this.buildEquipSlotGroups(slot, query, collection);
      return { slot, labelKey: slotNameKey(slot), count: groups.totalItems, groups: groups.sections };
    }).filter((tab) => tab.count > 0 || (!query && !collection));
  });

  protected readonly activeEquipTab = computed(() => {
    const tabs = this.equipTabs();
    return tabs.find((tab) => tab.slot === this.selectedEquipSlot()) ?? tabs[0] ?? null;
  });

  protected readonly cardTabs = computed(() => {
    const query = this.normalizedQuery();
    return CARD_SLOT_TABS.map(({ slot, labelKey }) => {
      const cards = this.buildCardSlotItems(slot, query);
      return { slot, labelKey, count: cards.length, cards };
    }).filter((tab) => tab.count > 0 || !query);
  });

  protected readonly activeCardTab = computed(() => {
    const tabs = this.cardTabs();
    return tabs.find((tab) => tab.slot === this.selectedCardSlot()) ?? tabs[0] ?? null;
  });

  protected readonly noMatches = computed(() =>
    !!this.normalizedQuery() && (this.section() === 'cards' ? !this.activeCardTab() : !this.activeEquipTab()),
  );


  protected cardArtUrl(cardId: number): string {
    const path = getCardArtworkPath(cardId);
    return isExpandedCard(cardId) ? path : resolveAssetUrl(path, this.assets.base());
  }

  /** 以部位與武器類型分組，可切換顯示收藏商店的專屬商品。 */
  private buildEquipSlotGroups(slot: GearSlotKind, query: string, collection: boolean) {
    const expanded = this.expandedContent.enabled();
    const stages = listStages(expanded);
    const equipDrops = expanded ? EQUIP_DROP_INDEX_EXPANDED : EQUIP_DROP_INDEX_BASE;
    const ids = (collection
      ? COLLECTION_EQUIPMENT_IDS.filter((id) => !equipDrops.has(id) && !EQUIPMENT_CATALOG[id]?.starter)
      : [...equipDrops.keys()])
      .filter((id) => EQUIPMENT_CATALOG[id]?.slot === slot)
      .sort((a, b) => a - b);

    // 依名稱與是否屬節慶分組（對齊原作 tK 同名合併，節慶版獨立顯示）。
    const byKey = new Map<string, number[]>();
    for (const id of ids) {
      const drops = equipDrops.get(id) ?? [];
      const isSeason = drops.length > 0 && drops.every((d) => Boolean(stages[d.stageIndex]?.season));
      const group = collection ? id : equipmentGroupId(id);
      const key = isSeason ? `${group}\0season` : String(group);
      const bucket = byKey.get(key);
      if (bucket) bucket.push(id);
      else byKey.set(key, [id]);
    }

    const cards = [...byKey.values()]
      .map((groupIds) => this.buildEquipCard(groupIds, expanded, collection))
      .filter((card) => {
        if (!query) return true;
        const hay = normalizeWikiQuery(`${card.displayName} ${card.englishName} ${slot} ${card.sourcesText} ${card.jobsText}`);
        return hay.includes(query);
      });

    if (slot === GearSlotKind.Weapon) {
      const wtypes = [...new Set(cards.map((c) => c.wtype))].sort((a, b) => {
        const ia = WEAPON_TYPE_ORDER.indexOf(a);
        const ib = WEAPON_TYPE_ORDER.indexOf(b);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
      return {
        totalItems: cards.length,
        sections: wtypes.map((wtype) => {
          const items = cards.filter((c) => c.wtype === wtype);
          const headingKey = (WEAPON_TYPE_LABELS as Readonly<Record<string, string>>)[wtype] ?? 'wiki.guide.other';
          return { key: wtype || 'other', headingKey, count: items.length, items };
        }),
      };
    }

    return {
      totalItems: cards.length,
      sections: [{ key: slot, headingKey: slotNameKey(slot), count: cards.length, items: cards }],
    };
  }

  /** 整理同名裝備的詞綴及各掉落關卡。 */
  private buildEquipCard(groupIds: readonly number[], expanded: boolean, collection: boolean) {
    const stages = listStages(expanded);
    const equipDrops = expanded ? EQUIP_DROP_INDEX_EXPANDED : EQUIP_DROP_INDEX_BASE;
    const firstId = groupIds[0];
    const def = EQUIPMENT_CATALOG[firstId];
    const allDrops = groupIds.flatMap((id) => equipDrops.get(id) ?? []);
    const isSeason = allDrops.length > 0 && allDrops.every((d) => Boolean(stages[d.stageIndex]?.season));
    const tiers = collection ? [1 as const] : [...new Set(allDrops.map((d) => stages[d.stageIndex].tier))].sort((a, b) => a - b);
    const t: TranslateService['translate'] = (key, args) => this.i18n.translate(key, args);

    const fixedLines = tiers
      .map((tier) => {
        const texts = [
          ...new Set(
            groupIds.flatMap((id) =>
              buildKeyedGearAffixLines({ itemId: id, tier, refine: 0 }, t,
                (skillId) => `skill.${localeKeySegment(skillId)}.name`)
                .filter((line) => line.source === 'fixed')
                .map(formatGearAffixLine),
            ),
          ),
        ];
        return texts.length ? { tier, showTier: tiers.length > 1, text: texts.join(' · ') } : null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    const stageIndices = [...new Set(allDrops.map((d) => d.stageIndex))].sort((a, b) => a - b);
    const stageDrops = stageIndices.map((stageIndex) => {
      const stage = stages[stageIndex];
      const names = [
        ...new Set(
          allDrops
            .filter((d) => d.stageIndex === stageIndex)
            .map((d) => this.formatDropSource(d)),
        ),
      ];
      return {
        stageId: stage.id,
        stageName: this.i18n.translate(stageTranslationKey(stage.id)),
        tier: stage.tier,
        sources: names.join(', '),
      };
    });

    const displayName = collection ? formatItemDisplayName({ itemId: firstId }, t, this.i18n.locale())
      : this.i18n.translate(def.englishName ?? def.name);
    const allowed = collection && def.jobs?.length
      ? CONTROLLABLE_JOBS.filter((job) => getJobLineage(job.id).some((id) => def.jobs!.includes(id)))
      : [];
    return {
      id: firstId,
      wtype: def.wtype ?? '',
      displayName,
      englishName: this.assets.manifest()?.items[firstId]?.name ?? displayName,
      isSeason,
      fixedLines,
      stageDrops,
      sourcesText: stageDrops.map((s) => `${s.stageName} ${s.sources}`).join(' '),
      jobsText: collection ? allowed.length
        ? allowed.map((job) => this.i18n.translate(jobTranslationKey(job))).join(' / ')
        : this.i18n.translate('wiki.guide.collectionAllJobs') : '',
    };
  }

  /** 依部位和搜尋字串列出原生及已啟用的擴充卡片。 */
  private buildCardSlotItems(slot: CardCompoundSlot, query: string) {
    const expanded = this.expandedContent.enabled();
    const stages = listStages(expanded);
    const cardDrops = expanded ? CARD_DROP_INDEX_EXPANDED : CARD_DROP_INDEX_BASE;
    const earliestStage = (cardId: number) =>
      Math.min(...(cardDrops.get(cardId) ?? []).map((d) => d.stageIndex));

    // 觸發卡可能已由匯入存檔取得。尚無本地掉落表時仍可查效用，來源保持空白。
    const ids = Object.values(CARD_CATALOG)
      .filter(card => card.compound === slot && (cardDrops.has(card.id) || card.bonuses.some(bonus => bonus.trigger)))
      .map(card => card.id)
      .sort((a, b) => earliestStage(a) - earliestStage(b) || CARD_CATALOG[a].name.localeCompare(CARD_CATALOG[b].name));

    const baseItems = ids.map((cardId) => {
      const card = CARD_CATALOG[cardId];
      const drops = cardDrops.get(cardId) ?? [];
      const stageIndices = [...new Set(drops.map((d) => d.stageIndex))].sort((a, b) => a - b);
      const stageDrops = stageIndices.map((stageIndex) => {
        const stage = stages[stageIndex];
        const entries = drops.filter((d) => d.stageIndex === stageIndex);
        return {
          stageId: stage.id,
          stageName: this.i18n.translate(stageTranslationKey(stage.id)),
          tier: stage.tier,
          sources: entries.map((d) => this.formatDropSource(d)).join(', '),
        };
      });
      const displayName = this.i18n.translate(card.englishName ?? card.name);
      const bonusText = card.bonuses.map(bonus => this.i18n.translate(bonus.text)).join(' · ');
      const expandedExtraText = getOriginalCardExpandedStatusInflicts(
        cardId,
        this.expandedContent.enabled(),
      )
        .map((m, index) => (m.text ? this.i18n.translate(`wiki.card.${cardId}.expandedStatus.${index}`) : ''))
        .filter(Boolean)
        .join(' · ');
      return {
        id: cardId,
        tier: card.tier,
        displayName,
        englishName: this.assets.manifest()?.cards[card.id]?.name ?? displayName,
        bonusText,
        expandedExtraText,
        stageDrops,
      };
    });

    const expandedItems = this.expandedContent.enabled()
      ? listExpandedCards()
          .filter((card) => card.compound === slot)
          .sort((a, b) => a.id - b.id)
          .map((card) => {
            const displayName = this.i18n.translate(card.englishName ?? card.name);
            const parts = [
              ...card.bonuses.map((_, index) => this.i18n.translate(`wiki.card.${card.id}.bonuses.${index}`)),
              ...(card.attackModifiers ?? []).map((m, index) => m.text ? this.i18n.translate(`wiki.card.${card.id}.attackModifiers.${index}`) : ''),
              ...(card.defenseModifiers ?? []).map((m, index) => m.text ? this.i18n.translate(`wiki.card.${card.id}.defenseModifiers.${index}`) : ''),
              ...(card.statusInflicts ?? []).map((m, index) => m.text ? this.i18n.translate(`wiki.card.${card.id}.statusInflicts.${index}`) : ''),
              ...(card.statusOnHitTaken ?? []).map((m, index) => m.text ? this.i18n.translate(`wiki.card.${card.id}.statusOnHitTaken.${index}`) : ''),
            ].filter(Boolean);
            const drops = cardDrops.get(card.id) ?? [];
            const stageIndices = [...new Set(drops.map((d) => d.stageIndex))].sort((a, b) => a - b);
            const stageDrops = stageIndices.map((stageIndex) => {
              const stage = stages[stageIndex];
              const entries = drops.filter((d) => d.stageIndex === stageIndex);
              return {
                stageId: stage.id,
                stageName: this.i18n.translate(stageTranslationKey(stage.id)),
                tier: stage.tier,
                sources: entries.map((d) => this.formatDropSource(d)).join(', '),
              };
            });
            return {
              id: card.id,
              tier: card.tier,
              displayName,
              englishName: this.assets.manifest()?.cards[card.id]?.name ?? displayName,
              bonusText: parts.join(' · '),
              expandedExtraText: '',
              stageDrops,
            };
          })
      : [];

    // 百科是圖鑑：仍列出全部卡片（含擴充卡片），只是不再標示「擴充」。
    return [...baseItems, ...expandedItems].filter((card) => {
      if (!query) return true;
      const hay = normalizeWikiQuery(
        `${card.displayName} ${card.englishName} ${card.bonusText} ${card.expandedExtraText} ${card.stageDrops.map((s) => s.sources).join(' ')}`,
      );
      return hay.includes(query);
    });
  }

  /** 顯示卡片和裝備資料中的節慶、怪物或關卡掉落來源。 */
  private formatDropSource(drop: DropEntry): string {
    if (drop.mob) {
      const encounter = getStageEncounters(this.expandedContent.enabled())[drop.mob];
      const mobName =
        getMonster(drop.mob)?.name ??
        (encounter?.monsterAlias ? getMonster(encounter.monsterAlias)?.name : undefined) ??
        encounter?.monster?.name ??
        drop.mob;
      return `${drop.boss ? '👑 ' : ''}${this.i18n.translate(mobName)}`;
    }
    return `🎁 ${this.i18n.translate('wiki.guide.stageReward')}`;
  }
}
