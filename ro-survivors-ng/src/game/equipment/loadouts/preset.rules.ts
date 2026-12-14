import { previewExpedition, resolveExpedition } from './expedition-pool';
import { secondarySpecialization } from '../../characters/advancement';
/**
 * 角色配裝方案純規則：快照擷取（v9）、序列化長度檢查與套用還原（w9）。
 * 純函式不可變設計，完整支援跨未穿戴裝備借卡搬移與缺件容錯提醒。
 */

import { cardNameKey } from '../../cards/card-text';
import { getCardById, socketCard, unsocketCard } from '../../cards/card.rules';
import {
  PRIMARY_STATS, STAT_MAXIMUM, STAT_MINIMUM, remainingStatPoints,
} from '../../characters/character-growth.rules';
import {
  type Character, type CharacterStats, type PrimaryStat,
} from '../../characters/character.types';
import type { WornCosmetics } from '../../cosmetics/cosmetics.types';
import {
  canEquipInSlot, formatItemDisplayName, getEquipmentById, isTwoHandedWeapon,
} from '../equipment.rules';
import type { GearAffix } from '../equipment.types';
import { readForgeState } from '../forge.rules';
import { canJobEquipItem } from './job-equipment';
import {
  PRESET_MAX_BYTES, type ApplyPresetContext, type ApplyPresetResult, type LoadoutPresetData,
  type PresetWarning,
} from './preset.types';
import type { AccountStash, GearInstance } from '../../inventory/account-stash';
import { EquipmentSlotId } from '../../items/item-identifiers';
import { EQUIPMENT_SLOTS } from '../../items/rarity.catalog';
import { petDefinition } from '../../pets/pet.rules';
import { equippedRuneKeys, RUNE_TALENTS } from '../../talents/rune-talents';
import { reconcileRuneTalents, getJobLineage, getTalentById, sanitizeTalentAllocations } from '../../talents/talent.rules';
import { TALENT_JOB_META } from '../../talents/talents.catalog';

/** 擷取角色當前育成狀態為 v1 方案快照（對應 bundle v9） */
export function captureLoadoutPreset(
  character: Character,
  stash: AccountStash,
  worn: WornCosmetics = {},
): LoadoutPresetData {
  const equippedMap: Record<string, readonly [string, number]> = {};
  const cardsMap: Record<string, readonly (number | null)[]> = {};

  for (const slot of EQUIPMENT_SLOTS) {
    const uid = character.equipped[slot.id];
    if (!uid) continue;
    const gear = stash.inventory.find((item) => item.uid === uid);
    if (!gear) continue;
    equippedMap[slot.id] = [gear.uid, gear.itemId];
    if (gear.forge === undefined && gear.cards.length > 0) {
      cardsMap[gear.uid] = [...gear.cards];
    }
  }

  const talents: Record<string, number> = {};
  for (const [id, pts] of Object.entries(character.talents)) {
    if (pts > 0) talents[id] = pts;
  }

  const statsTuple = PRIMARY_STATS.map((stat) => character.stats[stat]) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];

  const wornEntries: Record<string, number> = {};
  for (const [slot, itemId] of Object.entries(worn)) {
    if (typeof itemId === 'number') wornEntries[slot] = itemId;
  }

  return {
    v: 1,
    ...(character.expedition && { expedition: { core: character.expedition.core, banished: [...character.expedition.banished] } }),
    j: character.promotion ?? character.job,
    s: statsTuple,
    t: talents,
    ...(secondarySpecialization(character) !== undefined ? { sp2: character.secondarySpec } : {}),
    ...(character.spec !== undefined ? { sp: character.spec } : {}),
    e: equippedMap,
    ...(Object.keys(cardsMap).length > 0 ? { c: cardsMap } : {}),
    d: character.look.cloth,
    p: character.pet ?? '',
    ...(Object.keys(wornEntries).length > 0 ? { w: wornEntries } : {}),
  };
}

/** 沿用舊版方案的 JSON 字串長度上限，以 UTF-16 碼元計算。 */
export function isPresetWithinByteLimit(data: LoadoutPresetData): boolean {
  return JSON.stringify(data).length <= PRESET_MAX_BYTES;
}

/**
 * 套用育成方案（對應 bundle w9 之純函式不可變實作）。
 * - 素質：檢查 1..99 範圍與剩餘點數 >= 0。
 * - 天賦：檢查同職業與二轉專精衝突；合法時逐點重放並回報無法配出的點數。
 * - 裝備：逐格檢查存在性、升階選詞、他角佔用、欄位、職業與雙手盾衝突。
 * - 卡片：先拔除不符卡片，再從卡片冊鑲入；不足時自動從本次卸下的舊裝備借卡搬移。
 * - 染料、寵物與外觀：驗證合法性與擁有狀態，缺件保留現狀並記錄提醒。
 */
export function applyLoadoutPreset(
  character: Character,
  stash: AccountStash,
  preset: LoadoutPresetData,
  context: ApplyPresetContext = {},
): ApplyPresetResult {
  const warnings: PresetWarning[] = [];
  const translateName = context.translateName ?? ((key: string) => key);
  const locale = context.locale ?? 'es';
  const translateKey = context.translateKey;
  /** 依匯入方案提供的翻譯方式產生警告中的裝備名稱。 */
  const gearName = (gear: GearInstance): string => formatItemDisplayName({
    itemId: gear.itemId,
    refine: gear.refine,
    affixes: gear.affixes as readonly GearAffix[] | undefined,
  }, translateKey ?? translateName, locale);
  let nextStats: CharacterStats = character.stats;
  let nextTalents: Record<string, number> = { ...character.talents };
  let nextSecondary = secondarySpecialization(character);
  let nextSpec: number | undefined = character.spec;
  let nextLook = character.look;
  let nextPet = character.pet;

  // 1. 素質驗證與還原
  const candidateStats = {} as Record<PrimaryStat, number>;
  PRIMARY_STATS.forEach((stat, idx) => {
    candidateStats[stat] = Math.round(Number(preset.s[idx]));
  });
  const statsValid =
    PRIMARY_STATS.every(
      (stat) =>
        Number.isFinite(candidateStats[stat]) &&
        candidateStats[stat] >= STAT_MINIMUM &&
        candidateStats[stat] <= STAT_MAXIMUM,
    ) && remainingStatPoints(character.level, candidateStats) >= 0;

  if (statsValid) {
    nextStats = candidateStats;
  } else {
    warnings.push({ key: 'npc.kafra.warning.invalidStats' });
  }

  // 2. 天賦與二轉專精驗證
  const job = character.promotion ?? character.job;
  const isSecondRank = (TALENT_JOB_META[job]?.rank ?? 1) >= 2;
  const legacyBaseJob = isSecondRank && preset.j === getJobLineage(job)[0] && preset.sp === undefined;
  if (preset.j !== job && !legacyBaseJob) {
    warnings.push({ key: 'npc.kafra.warning.otherJob' });
  } else if (
    isSecondRank &&
    character.spec !== undefined &&
    preset.sp !== undefined &&
    preset.sp !== character.spec
  ) {
    warnings.push({
      key: 'npc.kafra.warning.otherSpec',
    });
  } else {
    const effectiveSpec = character.spec ?? preset.sp;
    const profile = { ...character, spec: effectiveSpec, secondarySpec: nextSecondary ?? preset.sp2 };
    const rawEntries = Object.entries(preset.t ?? {}).filter(
      ([id, pts]) => !!getTalentById(id) && Number.isInteger(pts) && pts > 0,
    );
    const sanitized = sanitizeTalentAllocations(
      rawEntries,
      job,
      character.jobLevel,
      effectiveSpec, profile,
    );
    nextTalents = sanitized;
    for (const node of RUNE_TALENTS) {
      if (preset.t[node.id] === node.cost) nextTalents[node.id] = node.cost;
    }
    if (Object.keys(sanitized).some(id => getTalentById(id)?.job === job)) {
      nextSecondary = secondarySpecialization(profile);
    }
    if (
      isSecondRank &&
      character.spec === undefined &&
      preset.sp !== undefined &&
      Object.keys(sanitized).some((id) => getTalentById(id)?.job === job)
    ) {
      nextSpec = preset.sp;
    }
    const unplaced = rawEntries.reduce((sum, [id, pts]) => sum + pts - (sanitized[id] ?? 0), 0);
    if (unplaced > 0) {
      warnings.push({
        key: 'npc.kafra.warning.unspentTalents',
        args: { n: unplaced },
      });
    }
  }

  // 3. 裝備還原
  const previousEquippedUids = Object.values(character.equipped).filter(Boolean);
  const nextEquipped: Record<string, string> = {};
  const otherChars = (context.otherCharacters ?? []).filter((c) => c.id !== character.id);

  for (const slot of EQUIPMENT_SLOTS) {
    const pair = preset.e[slot.id];
    if (!pair) continue;
    const [uid, itemId] = pair;
    const gear = stash.inventory.find((item) => item.uid === uid);
    if (!gear) {
      const def = getEquipmentById(itemId);
      warnings.push({
        key: 'npc.kafra.warning.missingItem',
        args: { item: def && translateKey ? translateKey(`equipment.${itemId}.presetName`) : translateName(def?.name ?? `#${itemId}`) },
      });
      continue;
    }
    const holder = otherChars.find((c) => Object.values(c.equipped).includes(uid));
    if (holder) {
      warnings.push({
        key: 'npc.kafra.warning.wornByOther',
        args: { item: gearName(gear), char: holder.name },
      });
      continue;
    }
    const def = getEquipmentById(gear.itemId);
    const slotOk = canEquipInSlot(def, slot.id, job);
    const jobOk = canJobEquipItem(job, gear.itemId);
    const alreadyEquipped = Object.values(nextEquipped).includes(uid);
    if (!slotOk || !jobOk || alreadyEquipped || (gear.owner && gear.owner !== character.id) || readForgeState(gear)?.pending) {
      warnings.push({
        key: 'npc.kafra.warning.cannotEquip',
        args: { item: gearName(gear) },
      });
      continue;
    }
    // 雙手武器卸盾；盾牌與雙手武器互斥
    if (slot.id === EquipmentSlotId.Weapon && isTwoHandedWeapon(def)) {
      delete nextEquipped['shield'];
    }
    if (slot.id === EquipmentSlotId.Shield && nextEquipped['weapon']) {
      const equippedWep = stash.inventory.find((item) => item.uid === nextEquipped['weapon']);
      if (equippedWep && isTwoHandedWeapon(getEquipmentById(equippedWep.itemId))) {
        warnings.push({
          key: 'npc.kafra.warning.cannotEquip',
          args: { item: gearName(gear) },
        });
        continue;
      }
    }
    nextEquipped[slot.id] = uid;
  }

  // 4. 卡片智慧還原（含從本次卸下的舊裝備借卡）
  const presetCards = preset.c ?? {};
  const nextEquippedSet = new Set(Object.values(nextEquipped));
  const borrowCandidates = previousEquippedUids.filter((uid) => !nextEquippedSet.has(uid));

  const inventoryMap = new Map<string, GearInstance>(
    stash.inventory.map((gear) => [gear.uid, { ...gear, cards: [...gear.cards] }]),
  );
  let cardStock: Record<number, number> = { ...stash.cards };

  /** 只從本次卸下且不再需要該卡的孔位借卡，並同步更新卡冊。 */
  const tryBorrowCard = (cardId: number): boolean => {
    for (const donorUid of borrowCandidates) {
      const donor = inventoryMap.get(donorUid);
      if (!donor || donor.forge !== undefined) continue;
      const desired = presetCards[donorUid];
      const idx = donor.cards.findIndex(
        (cid, slotIdx) => cid === cardId && (desired?.[slotIdx] ?? null) !== cardId,
      );
      if (idx >= 0) {
        const res = unsocketCard(donor.cards, cardStock, idx);
        if (res.changed) {
          inventoryMap.set(donorUid, { ...donor, cards: res.slots });
          cardStock = res.stock;
          return true;
        }
      }
    }
    return false;
  };

  // 先拔除目標裝備上與方案不符的卡片
  for (const [uid, targetCards] of Object.entries(presetCards)) {
    const gear = inventoryMap.get(uid);
    if (!gear || gear.forge !== undefined || !nextEquippedSet.has(uid) || !Array.isArray(targetCards)) continue;
    let slots = gear.cards;
    for (let idx = 0; idx < slots.length; idx++) {
      if (slots[idx] !== null && slots[idx] !== (targetCards[idx] ?? null)) {
        const res = unsocketCard(slots, cardStock, idx);
        if (res.changed) {
          slots = res.slots;
          cardStock = res.stock;
        }
      }
    }
    inventoryMap.set(uid, { ...gear, cards: slots });
  }

  // 逐孔鑲嵌方案卡片（庫存不足時嘗試借卡）
  for (const [uid, targetCards] of Object.entries(presetCards)) {
    const gear = inventoryMap.get(uid);
    if (!gear || gear.forge !== undefined || !nextEquippedSet.has(uid) || !Array.isArray(targetCards)) continue;
    const def = getEquipmentById(gear.itemId);
    if (!def) continue;
    let slots = gear.cards;
    for (let idx = 0; idx < slots.length; idx++) {
      const wanted = targetCards[idx] ?? null;
      if (wanted === null || slots[idx] === wanted) continue;
      let res = socketCard(slots, cardStock, idx, wanted, def.slot);
      if (!res.changed && (cardStock[wanted] ?? 0) <= 0 && tryBorrowCard(wanted)) {
        res = socketCard(slots, cardStock, idx, wanted, def.slot);
      }
      if (res.changed) {
        slots = res.slots;
        cardStock = res.stock;
      } else {
        const cardDef = getCardById(wanted);
        warnings.push({
          key: 'npc.kafra.warning.missingCard',
          args: { card: cardDef && translateKey ? translateKey(cardNameKey(wanted)) : cardDef?.name ?? `#${wanted}` },
        });
      }
    }
    inventoryMap.set(uid, { ...gear, cards: slots });
  }

  // 5. 服裝染料
  if (Number.isInteger(preset.d) && preset.d !== character.look.cloth) {
    if (!context.isValidClothDye || context.isValidClothDye(preset.d)) {
      nextLook = { ...character.look, cloth: preset.d };
    } else {
      warnings.push({ key: 'npc.kafra.warning.dyeUnavailable' });
    }
  }

  // 6. 寵物
  if (preset.p) {
    const ownsPet = !context.ownedPets || context.ownedPets.has(preset.p);
    if (ownsPet) {
      nextPet = preset.p;
    } else {
      const pDef = petDefinition(preset.p);
      warnings.push({
        key: 'npc.kafra.warning.missingPet',
        args: { pet: pDef?.id ?? preset.p },
      });
    }
  } else {
    nextPet = undefined;
  }

  // 7. 外觀
  const wornCosmetics: WornCosmetics = { ...(preset.w ?? {}) };

  const nextCharacter: Character = {
    ...character,
    stats: nextStats,
    // 只在整套裝備已決定後計算資格，不因先卸下舊件而退點。
    talents: reconcileRuneTalents(job, character.jobLevel, nextTalents,
      equippedRuneKeys({ equipped: nextEquipped }, stash.inventory), character),
    equipped: nextEquipped,
    look: nextLook,
    secondarySpec: nextSecondary,
    ...(nextSpec !== undefined ? { spec: nextSpec } : { spec: undefined }),
    ...(nextPet !== undefined ? { pet: nextPet } : { pet: undefined }),
  };

  const nextStash: AccountStash = {
    ...stash,
    inventory: stash.inventory.map((gear) => inventoryMap.get(gear.uid) ?? gear),
    cards: cardStock,
  };

  const { core, banished } = resolveExpedition(
    previewExpedition(nextCharacter, nextStash).pool, context.banishUnlocked === true, preset.expedition,
  );
  return {
    character: { ...nextCharacter, expedition: { core, banished } },
    stash: nextStash,
    wornCosmetics,
    warnings,
  };
}
