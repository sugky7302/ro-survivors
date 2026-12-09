/**
 * 戰鬥頁面 HUD 局內道具列、頭目血條、小地圖區域名稱、稀有掉落揭曉與結算畫面戰利品／DPS 檢視組裝純函式。
 * 來源對齊：
 * - 局內道具 6 格固定槽位與狀態：`soul_linker-JI7_ZzFw.js` `uk` `@2566505`、`D0.level = 20`；`main-B5fPZH1M.js` `df()`、`Hi`、`Ue`
 * - 節慶轉蛋球物品 ID 與名稱鍵：`main-B5fPZH1M.js` `Fc = [25761, 25764, 25759]`、`Xs`
 * - 小地圖區域名稱：`main-B5fPZH1M.js` `Th(stageId)`
 * - 稀有掉落揭曉：`main-B5fPZH1M.js` `nextReveal()`
 */

import { MonsterTier } from '@entities/monster';
import type { GearInstance } from '@entities/account-stash';
import {
  CARD_FILTER_SLOTS,
  getCardArtworkId,
  getCardArtworkPath,
  getCardById,
  getExpandedCardById,
  isExpandedCard,
} from '@entities/card';
import {
  buildGearAffixLines,
  formatGearAffixLine,
  formatGearAffixValue,
  computeRefinedBaseStats,
  EQUIPMENT_SLOTS,
  formatItemDisplayName,
  translateItemAssetName,
  getEffectiveItemTier,
  getEquipmentById,
  getRarityByIndex,
  getRefineMultiplier,
  type GearAffix,
} from '@entities/item';
import { deityEffectTexts } from '@entities/skill';
import type { QualityTooltipContent } from '@shared/ui';
import {
  JEWEL_COLOR_META,
  JEWEL_FIXED_STAT_LABELS,
  JEWEL_UTILITY_LABELS,
  getJewelValue,
  parseJewelKey,
  JewelColor,
} from '@entities/jewel';
import { PET_CATALOG } from '@entities/pet';
import { FESTIVAL_BALL_CARD_SOURCES, getSpecialStageById, getStageById } from '@entities/stage';
import {
  resolveManifestCardImageUrl,
  resolveManifestIconUrl,
  resolveManifestItemIconUrl,
  type AssetManifest,
} from '@shared/lib/assets';
import { formatLocale, type Locale, type TranslationArgs, type Translator } from '@shared/lib/i18n';
import type { BossHudView, RunItemHudView } from '@widgets/battle-hud';
import type { DropRevealItemView } from '@widgets/drop-reveal';
import type { SummaryDpsView, SummaryLootItemView } from '@widgets/pause-summary';
import { QUALITY_EPIC } from './battle-constants';

import {
  type BattleEvent,
  type BattleMonsterState,
  type BattleRunItemSlotEntry,
  BattleRunItemSlotId,
  type BattleSkillDamageEntry,
  type BattleSummary,
} from './battle-state';
import { EXPANDED_RUN_ITEM_SPECS, chestCardCopy, chestItemIcon, runItemTooltip } from '@entities/run-item';
import { RUN_ITEM_SPECS } from './battle-tables';
import { getActiveSkillSpec } from './skill-executor';

/** 原作局內道具 6 個固定格定義（`soul_linker` `uk` / `main` `Hi`）。 */
export interface RunItemSlotMeta {
  readonly id: BattleRunItemSlotId;
  readonly nameKey: string;
}

export const RUN_ITEM_SLOTS: readonly RunItemSlotMeta[] = [
  { id: 'potion', nameKey: 'battle.ui.potion' },
  { id: 'elixir', nameKey: 'battle.ui.elixir' },
  { id: 'blessing', nameKey: 'battle.ui.blessing' },
  { id: 'dish', nameKey: 'battle.ui.dish' },
  { id: 'deity', nameKey: 'battle.ui.artifact' },
  { id: 'skill', nameKey: 'skill.picker.deity' },
] as const;

export const RUN_ITEM_SLOT_ORDER: readonly BattleRunItemSlotId[] = RUN_ITEM_SLOTS.map((s) => s.id);
export const RUN_ITEM_MAX_SLOTS = RUN_ITEM_SLOTS.length;

/** 原作技能 Deity 解鎖等級（`soul_linker` `D0.level = 20` / `main` `Hu.level`）。 */
export const SKILL_DEITY_UNLOCK_LEVEL = 20;

/** 原作 `df()` 的 5 種格子狀態。 */
export type RunItemSlotState = 'filled' | 'empty' | 'pending' | 'locked' | 'hidden';

/** 單一固定格的完整 HUD view（供未來 battle-hud 改版直接消費 6 格）。 */
export interface RunItemSlotView {
  readonly slot: BattleRunItemSlotId;
  /** 格子顯示／tooltip 名稱 key（已填為道具或技能鍵；空格為槽位名稱鍵；pending 為 'skill.picker.chooseDeity'；locked 為 'battle.ui.deityChosenOnReachingLvN'）。 */
  readonly nameKey: string;
  /** 翻譯參數（locked 狀態帶 `{ n: 20 }`）。 */
  readonly nameArgs?: TranslationArgs;
  /** 已填入的道具或技能 ID（未填為 null）。 */
  readonly itemId: string | null;
  /** 已解析圖示 URL（未填為空字串）。 */
  readonly icon: string;
  /** 品質索引 0..5（對齊 `Ue[s.quality]`；未填為 null）。 */
  readonly quality: number | null;
  /** 品質 CSS class（`r0`..`r5`；未填為空字串）。 */
  readonly qualityCls: string;
  /** 精煉／疊加等級（`Math.max(0, vals.length - 1)`；未填為 0）。 */
  readonly level: number;
  /** 格子狀態：`filled` | `empty` | `pending` | `locked` | `hidden`。 */
  readonly state: RunItemSlotState;
  readonly tooltip?: QualityTooltipContent;
}

/** `buildRunItemHudView` 輸出：同時提供 6 固定格 `slots` 與相容既有 `BattleHudView` 的欄位。 */
export interface RunItemHudBundle {
  readonly slots: readonly RunItemSlotView[];
  /** 相容既有 `BattleHudView.runItems`（僅含 `state === 'filled'`，待 `battle-hud` 改版消費 `slots`）。 */
  readonly runItems: readonly RunItemHudView[];
  readonly runItemSlots: number;
  readonly runItemMaxSlots: number;
}

export interface RunItemHudInput {
  readonly runItemSlots?: Readonly<Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>>>;
  /** 舊版以道具 ID 為鍵的相容輸入（未傳 `runItemSlots` 時自動依 `spec.slot` 收斂為一格一類）。 */
  readonly runItems?: Readonly<
    Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality?: number }>
  >;
  readonly level?: number;
  readonly isEndless?: boolean;
  readonly needsSkillDeity?: boolean;
  readonly translate?: Translator;
  readonly locale?: Locale;
  readonly skillCooldowns?: readonly { readonly id: string; readonly cooldownMs: number; readonly maxCooldownMs: number }[];

}

const AFFIX_PERCENT_STATS = new Set<string>([
  'crit',
  'pierce',
  'cd',
  'area',
  'spd',
  'flee',
  'discovery',
  'dmg',
  'cast',
  'exp',
  'zeny',
  'dodge',
]);

const AFFIX_LABEL_KEYS: Readonly<Record<string, string>> = {
  str: 'STR',
  agi: 'AGI',
  vit: 'VIT',
  int: 'INT',
  dex: 'DEX',
  luk: 'LUK',
  crit: 'equipment.affix.crit',
  pierce: 'equipment.affix.pierce',
  cd: 'equipment.affix.cd',
  area: 'skill.picker.types.area',
  hp: 'equipment.affix.hp',
  armor: 'equipment.affix.armor',
  spd: 'equipment.affix.spd',
  flee: 'equipment.affix.flee',
  discovery: 'equipment.affix.discovery',
  basic: 'skill.tooltip.basicAttack',
};

/** 翻譯戰鬥提示文字與插值參數。 */
export type TranslateFn = (key: string, args?: TranslationArgs) => string;

/** 依原作 `Th(stageId)` 解析小地圖顯示名稱並套用目前語系翻譯。 */
export function resolveBattleAreaName(
  stageId: string,
  mapId: string,
  translate: TranslateFn,
): string {
  const key = getStageById(stageId, true)?.name ?? getSpecialStageById(stageId)?.name ?? mapId;
  return translate(key);
}

/**
 * 由 `player.runItemSlots`（一格一類）組裝原作 `df()` 6 個固定格（`potion`/`elixir`/`blessing`/`dish`/`deity`/`skill`）。
 * 同時輸出相容既有 `BattleHudView` 的 `runItems` / `runItemSlots` / `runItemMaxSlots`。
 */
export function buildRunItemHudView(
  input: RunItemHudInput,
  manifest: AssetManifest | null,
): RunItemHudBundle {
  const slotMap = new Map<BattleRunItemSlotId, BattleRunItemSlotEntry>();
  if (input.runItemSlots) {
    for (const meta of RUN_ITEM_SLOTS) {
      const entry = input.runItemSlots[meta.id];
      if (entry && entry.vals.length > 0) {
        slotMap.set(meta.id, entry);
      }
    }
  } else if (input.runItems) {
    // 舊格式相容：同類道具只保留最後一筆，維持一格一類不變量。
    for (const [itemId, entry] of Object.entries(input.runItems)) {
      const spec = RUN_ITEM_SPECS[itemId] ?? EXPANDED_RUN_ITEM_SPECS[itemId];
      if (!spec || entry.vals.length === 0) continue;
      slotMap.set(spec.slot, {
        item: itemId,
        vals: entry.vals,
        quality: entry.quality ?? 0,
      });
    }
  }

  const level = input.level ?? 1;
  const isEndless = Boolean(input.isEndless);
  const deitySlot = slotMap.get('deity');
  const hasSkillDeity = Boolean(slotMap.has(BattleRunItemSlotId.Skill) || (deitySlot && !RUN_ITEM_SPECS[deitySlot.item]));
  const needsSkillDeity = Boolean(input.needsSkillDeity);

  const slots: RunItemSlotView[] = RUN_ITEM_SLOTS.map(({ id: slotId, nameKey: slotNameKey }) => {
    const entry = slotMap.get(slotId);
    if (entry) {
      const itemSpec = RUN_ITEM_SPECS[entry.item] ?? EXPANDED_RUN_ITEM_SPECS[entry.item];
      const skillSpec = itemSpec ? undefined : getActiveSkillSpec(entry.item);
      const icon = manifest
        ? itemSpec
          ? (resolveManifestItemIconUrl(manifest, itemSpec.icon) ?? '')
          : skillSpec
            ? (resolveManifestIconUrl(manifest, skillSpec.icon) ?? '')
            : ''
        : '';
      const rarity = getRarityByIndex(entry.quality);
      const nameKey = itemSpec?.name ?? skillSpec?.name ?? entry.item;
      const level = Math.max(0, entry.vals.length - 1);
      const t = input.translate;
      const isSkillDeity = Boolean(skillSpec) || slotId === BattleRunItemSlotId.Skill;
      const cooldown = isSkillDeity ? input.skillCooldowns?.find(({ id }) => id === entry.item) : undefined;
      const copy = t && !isSkillDeity ? chestCardCopy(entry.item, undefined, entry.vals, t, input.locale) : undefined;
      const tooltip = t && runItemTooltip({
        slot: isSkillDeity ? 'skill' : slotId,
        title: t('hud.runTooltip.itemTitle', { name: t(nameKey), level }),
        icon: chestItemIcon(entry.item, icon),
        quality: rarity.index,
        lines: isSkillDeity
          ? deityEffectTexts(entry.item, entry.vals.length, t)
          : copy?.lines ?? [],
        effectRows: copy?.effectRows,
        stacks: entry.vals.length,
        cooldown: cooldown && { currentMs: cooldown.cooldownMs, totalMs: cooldown.maxCooldownMs },
      }, t);
      return {
        slot: slotId,
        nameKey,
        itemId: entry.item,
        icon,
        quality: rarity.index,
        qualityCls: rarity.cls,
        level,
        state: 'filled',
        ...(tooltip ? { tooltip } : {}),
      };
    }

    if (slotId === BattleRunItemSlotId.Skill) {
      if (isEndless || hasSkillDeity) {
        return {
          slot: slotId,
          nameKey: slotNameKey,
          itemId: null,
          icon: '',
          quality: null,
          qualityCls: '',
          level: 0,
          state: 'hidden',
        };
      }
      if (needsSkillDeity) {
        return {
          slot: slotId,
          nameKey: 'skill.picker.chooseDeity',
          itemId: null,
          icon: '',
          quality: null,
          qualityCls: '',
          level: 0,
          state: 'pending',
        };
      }
      if (level < SKILL_DEITY_UNLOCK_LEVEL) {
        return {
          slot: slotId,
          nameKey: 'battle.ui.deityChosenOnReachingLvN',
          nameArgs: { n: SKILL_DEITY_UNLOCK_LEVEL },
          itemId: null,
          icon: '',
          quality: null,
          qualityCls: '',
          level: 0,
          state: 'locked',
        };
      }
    }

    return {
      slot: slotId,
      nameKey: slotNameKey,
      itemId: null,
      icon: '',
      quality: null,
      qualityCls: '',
      level: 0,
      state: 'empty',
    };
  });

  const filled = slots.filter((s) => s.state === 'filled');
  const runItems: RunItemHudView[] = filled.map((s) => ({
    id: s.nameKey,
    icon: s.icon,
    level: s.level,
    ...(s.tooltip ? { tooltip: s.tooltip } : {}),
  }));
  const visibleCount = slots.filter((s) => s.state !== 'hidden').length;

  return {
    slots,
    runItems,
    runItemSlots: filled.length,
    runItemMaxSlots: visibleCount,
  };
}

/** 依 `state.wave.activeBossIds` 對應 `state.monsters` 組裝 HUD 頭目血條（僅 `mini` / `mvp`，以實例 `id` 追蹤）。 */
export function buildHudBosses(
  activeBossIds: readonly number[],
  monsters: readonly BattleMonsterState[],
): readonly BossHudView[] {
  if (activeBossIds.length === 0 || monsters.length === 0) return [];
  const byId = new Map<number, BattleMonsterState>();
  for (const monster of monsters) {
    byId.set(monster.id, monster);
  }
  const bosses: BossHudView[] = [];
  for (const id of activeBossIds) {
    const monster = byId.get(id);
    if (!monster || (monster.tier !== MonsterTier.Mini && monster.tier !== MonsterTier.Mvp)) continue;
    bosses.push({
      id: monster.id,
      nameKey: monster.name,
      tier: monster.tier,
      hp: monster.hp,
      maxHp: monster.maxHp,
    });
  }
  return bosses;
}

type DropRevealEvent = Extract<BattleEvent, { type: 'drop_reveal' }>;

function isGearAffix(value: unknown): value is GearAffix {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as { stat?: unknown }).stat === 'string' &&
    typeof (value as { value?: unknown }).value === 'number'
  );
}

/** 使用共用精度格式化掉落揭曉的詞綴數值。 */
function formatAffixDetail(
  affix: GearAffix,
  translate: TranslateFn = (k) => k,
): { readonly key: string; readonly args?: TranslationArgs } {
  if (affix.stat === 'skill' && affix.skill) {
    const skillName = getActiveSkillSpec(affix.skill)?.name ?? affix.skill;
    const pct = Number(formatGearAffixValue(affix.value * 100));
    return { key: 'battle.ui.vStat', args: { v: pct, stat: translate(skillName) } };
  }
  const statKey = AFFIX_LABEL_KEYS[affix.stat] ?? affix.stat;
  if (AFFIX_PERCENT_STATS.has(affix.stat)) {
    const pct = Number(formatGearAffixValue(affix.value * 100));
    return { key: 'battle.ui.vStat', args: { v: pct, stat: translate(statKey) } };
  }
  const val = Number(formatGearAffixValue(affix.value));
  return { key: 'battle.ui.vStatX9973b0', args: { v: val, stat: translate(statKey) } };
}

/** 戰鬥頁使用已載入的主屬性名稱。其他詞綴使用裝備語系。 */
function translateBattleGear(translate: TranslateFn): TranslateFn {
  return (key, args) => translate(key.replace(/^attribute\.stat\./, 'battle.stats.'), args);
}

/** 由模擬器 `drop_reveal` 事件組裝 `DropRevealItemView`（供 `<app-drop-reveal>` 顯示）。 */
export function buildDropRevealItemView(
  event: DropRevealEvent,
  manifest: AssetManifest | null,
  translate: TranslateFn = (k) => k,
  locale: 'es' | 'en' | 'zh-TW' | 'pt-BR' | 'ja' = 'es',
): DropRevealItemView {
  if (event.kind === 'card') {
    const baseCard = getCardById(event.itemId);
    const expandedCard = baseCard ? undefined : getExpandedCardById(event.itemId);
    const card = baseCard ?? expandedCard;
    const nameKey = card?.name ?? manifest?.cards[String(event.itemId)]?.name ?? `#${event.itemId}`;
    const artUrl = expandedCard
      ? getCardArtworkPath(event.itemId)
      : manifest
        ? (resolveManifestCardImageUrl(manifest, getCardArtworkId(event.itemId)) ?? undefined)
        : undefined;
    const iconUrl = manifest
      ? (resolveManifestIconUrl(manifest, 'card') ?? undefined)
      : undefined;
    const details = [
      ...(card?.bonuses.map((bonus) => ({ key: bonus.text })) ?? []),
      ...(expandedCard?.attackModifiers ?? [])
        .filter((m): m is typeof m & { readonly text: string } => Boolean(m.text))
        .map((m) => ({ key: m.text })),
      ...(expandedCard?.defenseModifiers ?? [])
        .filter((m): m is typeof m & { readonly text: string } => Boolean(m.text))
        .map((m) => ({ key: m.text })),
    ];
    return {
      id: event.id,
      nameKey,
      name: card ? translate(nameKey) : nameKey,
      kind: 'card',
      quality: event.quality,
      ...(artUrl ? { artUrl } : {}),
      ...(iconUrl ? { iconUrl } : {}),
      ...(details.length ? { details } : {}),
    };
  }

  if (event.kind === 'egg') {
    const pet = PET_CATALOG.find((p) => p.egg === event.itemId);
    const nameKey = manifest?.items[String(event.itemId)]?.name ?? pet?.id ?? `#${event.itemId}`;
    const iconUrl = manifest
      ? (resolveManifestItemIconUrl(manifest, event.itemId) ?? undefined)
      : undefined;
    return {
      id: event.id,
      nameKey,
      name: translateItemAssetName(event.itemId, nameKey, translate),
      kind: 'egg',
      quality: event.quality,
      ...(iconUrl ? { iconUrl } : {}),
      details: [{ key: 'battle.ui.itHatchesWhenTheRunEndsTakeItAlongFromTheCharacterSPets' }],
    };
  }

  const equip = getEquipmentById(event.itemId);
  const nameKey = equip?.name ?? manifest?.items[String(event.itemId)]?.name ?? `#${event.itemId}`;
  const name = formatItemDisplayName(
    { itemId: event.itemId, affixes: event.affixes as readonly GearAffix[] | undefined },
    translate,
    locale,
  );
  const iconUrl = manifest
    ? (resolveManifestItemIconUrl(manifest, event.itemId) ?? undefined)
    : undefined;
  const details: { readonly key: string; readonly args?: TranslationArgs }[] = [];
  if (event.affixPoolRules === 1) {
    const lines = buildGearAffixLines(event, translateBattleGear(translate), (id) => getActiveSkillSpec(id)?.name ?? id);
    details.push(...lines.map((line) => ({ key: 'battle.loot.gearAffixLine', args: { text: formatGearAffixLine(line) } })));
  } else {
    for (const bonus of equip?.bonuses ?? []) details.push({ key: bonus.text });
    for (const affix of event.affixes ?? []) {
      if (isGearAffix(affix)) details.push(formatAffixDetail(affix, translate));
    }
  }

  return {
    id: event.id,
    nameKey,
    name,
    kind: 'gear',
    quality: event.quality,
    ...(iconUrl ? { iconUrl } : {}),
    ...(details.length ? { details } : {}),
  };
}

/** 顯示原作裝備提示的品質、部位、精煉、能力及插卡。 */
function buildGearLootDetails(
  gear: GearInstance,
  translate: TranslateFn,
  locale: Locale,
): Pick<SummaryLootItemView, 'subtitle' | 'details'> {
  const def = getEquipmentById(gear.itemId);
  const slot = EQUIPMENT_SLOTS.find((option) => option.gear === def?.slot);
  const rarity = translate(getRarityByIndex(gear.quality ?? 0).name);
  const subtitle = [
    rarity,
    def?.starter ? translate('battle.ui.starterGear') : `Tier ${getEffectiveItemTier(gear)}`,
    slot ? translate(slot.name) : '',
    def?.rare ? translate('battle.ui.rare') : '',
  ].filter(Boolean).join(' · ');
  const base = computeRefinedBaseStats(gear);
  const number = new Intl.NumberFormat(formatLocale(locale, 'interface'), { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(formatLocale(locale, 'interface'), { style: 'percent', maximumFractionDigits: 0 });
  const stats = [
    base.atk ? `+${number.format(base.atk)} ATK` : '',
    base.matk ? `+${number.format(base.matk)} MATK` : '',
    base.def ? `DEF ${number.format(base.def)}` : '',
  ].filter(Boolean).join(' · ');
  const refine = gear.refine ?? 0;
  const sockets = gear.cards ?? [];
  const cards = sockets.flatMap((id) => {
    if (id === null) return [];
    const card = getCardById(id) ?? getExpandedCardById(id);
    return [card ? translate(card.englishName ?? card.name) : `#${id}`];
  });
  const empty = sockets.length - cards.length;
  const details = [
    stats,
    refine > 0 ? translate('battle.loot.refineMultiplier', { n: refine, m: percent.format(getRefineMultiplier(refine)) }) : '',
    ...buildGearAffixLines(gear, translateBattleGear(translate), (id) => getActiveSkillSpec(id)?.name ?? id)
      .map(formatGearAffixLine),
    cards.length ? `${translate('battle.ui.cards')} · ${cards.join(', ')}` : '',
    empty > 0 ? translate('battle.ui.nFreeCardSockets', { n: empty }) : '',
  ].filter(Boolean);
  return { subtitle, details };
}

/** 由本局戰利品組裝暫停與結算畫面的圖示和提示。 */
export function buildSummaryLootItems(
  summary: Pick<BattleSummary, 'lootGear' | 'lootCards' | 'lootJewels' | 'runBalls' | 'lootEggs'>,
  manifest: AssetManifest | null,
  translate: TranslateFn,
  locale: Locale = 'es',
): { readonly items: readonly SummaryLootItemView[]; readonly cards: readonly SummaryLootItemView[] } {
  const items: SummaryLootItemView[] = [];
  const cards: SummaryLootItemView[] = [];

  for (const gear of summary.lootGear) {
    const visibleGear = { ...gear, affixes: gear.affixes?.filter(isGearAffix) };
    const title = formatItemDisplayName(visibleGear, translate, locale);
    items.push({
      icon: manifest ? (resolveManifestItemIconUrl(manifest, gear.itemId) ?? '') : '',
      title,
      quality: getRarityByIndex(gear.quality).index,
      ...buildGearLootDetails(visibleGear, translate, locale),
    });
  }

  for (const cardId of summary.lootCards) {
    const expanded = getExpandedCardById(cardId);
    const card = getCardById(cardId) ?? expanded;
    const rawName = card?.englishName ?? card?.name ?? manifest?.cards[String(cardId)]?.name ?? `#${cardId}`;
    const icon = isExpandedCard(cardId)
      ? getCardArtworkPath(cardId)
      : manifest
        ? (resolveManifestCardImageUrl(manifest, getCardArtworkId(cardId)) ??
          resolveManifestIconUrl(manifest, 'card') ??
          '')
        : '';
    const descriptions = [
      ...(card?.bonuses ?? []),
      ...(expanded?.attackModifiers ?? []),
      ...(expanded?.defenseModifiers ?? []),
      ...(expanded?.statusInflicts ?? []),
      ...(expanded?.statusOnHitTaken ?? []),
    ].flatMap((effect) => effect.text ? [translate(effect.text)] : []);
    const slot = CARD_FILTER_SLOTS.find((entry) => entry.id === card?.compound);
    cards.push({
      icon,
      title: card ? translate(rawName) : rawName,
      quality: QUALITY_EPIC,
      subtitle: slot ? `${translate('battle.ui.slotsInto')} · ${translate(slot.label)}` : translate('battle.ui.card'),
      details: [...new Set(descriptions)],
    });
  }

  for (const jewelKey of summary.lootJewels) {
    const parsed = parseJewelKey(jewelKey);
    if (!parsed) continue;
    const meta = JEWEL_COLOR_META[parsed.color];
    const effect = JEWEL_FIXED_STAT_LABELS[parsed.what as keyof typeof JEWEL_FIXED_STAT_LABELS] ??
      getActiveSkillSpec(parsed.what)?.name ?? parsed.what;
    const label = translate(effect);
    const utility = parsed.util ? translate(JEWEL_UTILITY_LABELS[parsed.util]) : '';
    const value = getJewelValue(parsed);
    const flat = parsed.color === JewelColor.Emerald || parsed.what === 'hp' || parsed.what === 'regen';
    const number = new Intl.NumberFormat(formatLocale(locale, 'interface'), {
      style: flat ? 'decimal' : 'percent', maximumFractionDigits: 0, signDisplay: 'always',
    });
    items.push({
      icon: manifest ? (resolveManifestIconUrl(manifest, meta.icon) ?? '') : '',
      title: `${translate(meta.name)} (${label})`,
      quality: parsed.quality,
      subtitle: translate(getRarityByIndex(parsed.quality).name),
      details: [`${number.format(value)} ${label}${utility ? ` · ${utility}` : ''}`],
    });
  }

  for (const ballIndex of summary.runBalls) {
    const ball = FESTIVAL_BALL_CARD_SOURCES.find((source) => source.ballIndex === ballIndex);
    if (!ball) continue;
    const names = ball.cardIds.map((id) => {
      const card = getCardById(id) ?? getExpandedCardById(id);
      return card ? translate(card.englishName ?? card.name) : `#${id}`;
    });
    items.push({
      icon: manifest ? (resolveManifestItemIconUrl(manifest, ball.itemId) ?? '') : '',
      title: translate(ball.nameKey),
      quality: 0,
      subtitle: translate('battle.ui.festival'),
      details: [translate('battle.ui.canDrop'), ...names],
    });
  }

  for (const eggId of summary.lootEggs) {
    const pet = PET_CATALOG.find((p) => p.egg === eggId);
    const rawName = manifest?.items[String(eggId)]?.name ?? pet?.id ?? `#${eggId}`;
    items.push({
      icon: manifest ? (resolveManifestItemIconUrl(manifest, eggId) ?? '') : '',
      title: translateItemAssetName(eggId, rawName, translate),
      quality: QUALITY_EPIC,
      subtitle: translate('battle.ui.petEgg'),
      details: [translate('battle.ui.itHatchesWhenTheRunEndsTakeItAlongFromTheCharacterSPets')],
    });
  }

  return { items, cards };
}

/** 由 `damageBySkill` 組裝結算畫面 DPS 摘要與總傷害。 */
export function buildSummaryDps(
  damageBySkill: readonly BattleSkillDamageEntry[],
  elapsedMs: number,
): { readonly dps: readonly SummaryDpsView[]; readonly totalDamage: number } {
  const totalDamage = damageBySkill.reduce((sum, entry) => sum + entry.totalDamage, 0);
  const timeSec = Math.max(1, elapsedMs / 1000);
  const dps: SummaryDpsView[] = damageBySkill.map((entry) => {
    const sinceSec = Math.max(0, timeSec - Math.max(0, entry.sinceSec));
    return {
      name: getActiveSkillSpec(entry.skillId)?.name ?? entry.skillId,
      damage: entry.totalDamage,
      dps: sinceSec > 0 ? entry.totalDamage / sinceSec : entry.totalDamage,
      ratio: totalDamage > 0 ? entry.totalDamage / totalDamage : 0,
    };
  });
  return { dps, totalDamage };
}
