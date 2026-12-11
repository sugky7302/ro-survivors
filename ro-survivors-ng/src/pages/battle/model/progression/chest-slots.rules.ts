/** 寶箱選卡的欄位組裝（共用 buildRunItemHudView 的 6 固定格，加上各欄位的 vals）。 */
import type { AssetManifest } from '@shared/lib/assets';
import type { PickerChestSlotsView } from '@widgets/level-up-picker';
import type {
  BattleRunItemSlotEntry,
  BattleRunItemSlotId,
} from '@widgets/battle-arena';
import { buildRunItemHudView, type RunItemHudInput } from '../battle-view-builders';

/** 原作一般關卡顯示 6 格，無盡之塔顯示 5 格。 */
export function buildChestSlots(
  input: RunItemHudInput & { readonly runItemSlots?: Readonly<Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>>> },
  manifest: AssetManifest | null,
): PickerChestSlotsView {
  const bundle = buildRunItemHudView(input, manifest);
  const capacity = Boolean(input.isEndless) ? 5 : 6;
  const entries = bundle.slots.map((slot) => {
    const entry = input.runItemSlots?.[slot.slot];
    return {
      slot: slot.slot,
      state: slot.state,
      nameKey: slot.nameKey,
      ...(slot.nameArgs ? { nameArgs: slot.nameArgs } : {}),
      ...(slot.itemId !== null && slot.itemId !== undefined ? { itemId: slot.itemId } : {}),
      ...(slot.icon ? { icon: slot.icon } : {}),
      ...(slot.quality !== null && slot.quality !== undefined ? { quality: slot.quality } : {}),
      ...(slot.level !== undefined ? { level: slot.level } : {}),
      ...(entry ? { values: entry.vals } : {}),
      ...(slot.tooltip ? { tooltip: slot.tooltip } : {}),
    };
  });
  return { entries, capacity };
}
