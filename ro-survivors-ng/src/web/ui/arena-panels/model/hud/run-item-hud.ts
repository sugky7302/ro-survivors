import { RUN_ITEM_SPECS, EXPANDED_RUN_ITEM_SPECS } from '@game/items';
import { getRarityByIndex } from '@web/shared/rarity';
import { deityEffectTexts } from '@web/ui/skill';
import { type BattleRunItemSlotEntry, BattleRunItemSlotId, getActiveSkillSpec } from '@game/stages';
import { resolveManifestIconUrl, resolveManifestItemIconUrl, type AssetManifest } from '@web/adapters/assets';
import type { Locale, TranslationArgs, Translator } from '@web/adapters/locale';
import type { RunItemHudView } from '@web/ui/battle-hud';
import type { QualityTooltipContent } from '@web/ui/controls';
import { chestCardCopy, chestItemIcon, runItemTooltip } from '@web/ui/run-item';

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

export const RunItemSlotState = {
  Filled: 'filled',
  Empty: 'empty',
  Pending: 'pending',
  Locked: 'locked',
  Hidden: 'hidden',
} as const;

/** 原作 `df()` 的 5 種格子狀態。 */
export type RunItemSlotState = (typeof RunItemSlotState)[keyof typeof RunItemSlotState];

/** 單一固定格的完整 HUD view。 */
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

/** 提供組裝局內道具格及提示的玩家狀態。 */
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

  const filled = slots.filter((s) => s.state === RunItemSlotState.Filled);
  const runItems: RunItemHudView[] = filled.map((s) => ({
    id: s.nameKey,
    icon: s.icon,
    level: s.level,
    ...(s.tooltip ? { tooltip: s.tooltip } : {}),
  }));
  const visibleCount = slots.filter((s) => s.state !== RunItemSlotState.Hidden).length;

  return {
    slots,
    runItems,
    runItemSlots: filled.length,
    runItemMaxSlots: visibleCount,
  };
}
