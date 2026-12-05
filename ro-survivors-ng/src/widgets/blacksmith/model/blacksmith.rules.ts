/**
 * 鐵匠精煉純規則（單機本機結算）：檢查礦石、扣礦、呼叫 attemptRefine、失敗時爆裝並一併銷毀已插卡片。
 */

import type { AccountStash, EquipmentReference, GearInstance } from '@entities/account-stash';
import type { Character } from '@entities/character';
import {
  MAX_REFINE_LEVEL,
  attemptRefine,
  formatItemDisplayName,
  getEquipmentById,
  getRefineKind,
  getRefineOreId,
  getRefineSuccessRate,
  getSafeRefineLevel,
  type GearAffix,
  type RefineKind,
  type RefineOreId,
} from '@entities/item';

export interface BlacksmithRefinePreview {
  readonly kind: RefineKind;
  readonly currentLevel: number;
  readonly nextLevel: number;
  readonly maxLevel: number;
  readonly safeLevel: number;
  readonly successRate: number;
  readonly oreId: RefineOreId;
  readonly oreOwned: number;
  readonly canBreak: boolean;
  readonly canRefine: boolean;
}

export interface BlacksmithRefineOutcome {
  readonly attempted: boolean;
  readonly success: boolean;
  readonly destroyed: boolean;
  readonly itemName: string;
  readonly previousRefine: number;
  readonly newRefine: number;
  readonly destroyedCards: readonly number[];
  readonly character: Character;
  readonly stash: AccountStash;
}

/** 檢查單件裝備是否允許進入鐵匠精煉清單 */
export function isRefinableGear(gear: GearInstance, characterId: string): boolean {
  if (gear.owner && gear.owner !== characterId) return false;
  if (gear.unid) return false;
  const def = getEquipmentById(gear.itemId);
  return getRefineKind(def) !== null;
}

/** 產生單件裝備的精煉預覽資訊 */
export function getBlacksmithRefinePreview(
  gear: GearInstance,
  stash: AccountStash,
): BlacksmithRefinePreview | null {
  const def = getEquipmentById(gear.itemId);
  const kind = getRefineKind(def);
  if (!kind) return null;
  const currentLevel = gear.refine ?? 0;
  const nextLevel = Math.min(MAX_REFINE_LEVEL, currentLevel + 1);
  const safeLevel = getSafeRefineLevel();
  const successRate = currentLevel >= MAX_REFINE_LEVEL ? 0 : getRefineSuccessRate(nextLevel);
  const oreId = getRefineOreId(kind, nextLevel);
  const oreOwned = stash.materials[oreId] ?? 0;
  return {
    kind,
    currentLevel,
    nextLevel,
    maxLevel: MAX_REFINE_LEVEL,
    safeLevel,
    successRate,
    oreId,
    oreOwned,
    canBreak: currentLevel < MAX_REFINE_LEVEL && nextLevel > safeLevel,
    canRefine: currentLevel < MAX_REFINE_LEVEL && oreOwned > 0,
  };
}

/**
 * 執行一次本機精煉（純函式不可變）：
 * - 消耗 1 顆對應礦石；
 * - 成功時 `refine + 1`；
 * - 失敗時摧毀裝備與其上已鑲嵌的卡片（不退回 `stash.cards`，對齊原作 `E.cards=E.cards.map(()=>null),J5(t,E.uid)`），並清除穿戴欄位引用。
 */
export function performLocalRefine(
  character: Character,
  stash: AccountStash,
  uid: string,
  otherCharacters: readonly EquipmentReference[] = [],
  rng: () => number = Math.random,
): BlacksmithRefineOutcome {
  const gear = stash.inventory.find((g) => g.uid === uid);
  const noop: BlacksmithRefineOutcome = {
    attempted: false,
    success: false,
    destroyed: false,
    itemName: '',
    previousRefine: 0,
    newRefine: 0,
    destroyedCards: [],
    character,
    stash,
  };
  if (!gear || !isRefinableGear(gear, character.id)) return noop;
  if (otherCharacters.some((c) => c.id !== character.id && Object.values(c.equipped).includes(uid))) {
    return noop;
  }

  const preview = getBlacksmithRefinePreview(gear, stash);
  if (!preview || !preview.canRefine) return noop;

  const itemName = formatItemDisplayName({
    itemId: gear.itemId,
    refine: gear.refine,
    affixes: gear.affixes as readonly GearAffix[] | undefined,
  });

  // 消耗 1 顆礦石
  const nextMaterials: Record<number, number> = { ...stash.materials };
  const remainingOre = (nextMaterials[preview.oreId] ?? 0) - 1;
  if (remainingOre > 0) {
    nextMaterials[preview.oreId] = remainingOre;
  } else {
    delete nextMaterials[preview.oreId];
  }

  const attempt = attemptRefine(
    {
      uid: gear.uid,
      itemId: gear.itemId,
      quality: gear.quality,
      tier: gear.tier,
      ilvl: gear.ilvl,
      refine: gear.refine,
      cards: gear.cards,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
      jewels: gear.jewels as readonly (string | null)[] | undefined,
    },
    rng,
  );

  if (attempt.success) {
    const nextStash: AccountStash = {
      ...stash,
      materials: nextMaterials,
      inventory: stash.inventory.map((g) =>
        g.uid === uid ? { ...g, refine: attempt.toLevel } : g,
      ),
    };
    return {
      attempted: true,
      success: true,
      destroyed: false,
      itemName,
      previousRefine: preview.currentLevel,
      newRefine: attempt.toLevel,
      destroyedCards: [],
      character,
      stash: nextStash,
    };
  }

  // 失敗爆裝：移除裝備、清除穿戴引用，已鑲嵌卡片隨裝備一併銷毀（不退回 stash.cards）
  const destroyedCards: number[] = gear.cards.filter(
    (cardId): cardId is number => cardId !== null && cardId > 0,
  );

  const nextEquipped: Record<string, string> = {};
  for (const [slot, equippedUid] of Object.entries(character.equipped)) {
    if (equippedUid !== uid) nextEquipped[slot] = equippedUid;
  }

  return {
    attempted: true,
    success: false,
    destroyed: true,
    itemName,
    previousRefine: preview.currentLevel,
    newRefine: 0,
    destroyedCards,
    character: { ...character, equipped: nextEquipped },
    stash: {
      ...stash,
      materials: nextMaterials,
      inventory: stash.inventory.filter((g) => g.uid !== uid),
    },
  };
}
