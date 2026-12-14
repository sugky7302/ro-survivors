/** 寶箱選卡的欄位組裝（共用 buildRunItemHudView 的道具格，加上各欄位的 vals）。 */
import type { AssetManifest } from '@web/adapters/assets';
import type { PickerChestSlotsView } from '@web/ui/level-up-picker';
import type { BattleRunItemSlotEntry, BattleRunItemSlotId } from '@game/stages';
import { buildRunItemHudView, type RunItemHudInput } from '@web/ui/arena-panels';

/** 共用戰鬥 HUD 的可見格數，避免選卡時出現幽靈空格。 */
export function buildChestSlots(
  input: RunItemHudInput & { readonly runItemSlots?: Readonly<Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>>> },
  manifest: AssetManifest | null,
): PickerChestSlotsView {
  const bundle = buildRunItemHudView(input, manifest);
  const capacity = bundle.runItemMaxSlots;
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
