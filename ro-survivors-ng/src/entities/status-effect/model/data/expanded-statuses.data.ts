/**
 * E3 擴充異常狀態靜態定義表。
 * 來源：RO 官方異常狀態規則（核對 roidv.com 台版名稱與特徵、iRO Wiki / rAthena status.cpp 抗性與免疫機制；2026-12-07）。
 *
 * 範圍原則（見 docs/content-expansion/PLAN.md E3 盤點）：
 * - sleep / curse / silence：玩家對怪物與怪物對玩家雙向於原作皆完全不存在。
 * - stun / freeze / petrify / poison / blind / bleed：玩家對怪物方向原作已實作，
 *   僅怪物對玩家方向屬於原作完全沒有的擴充內容，以 `expandedDirections` 明確區隔。
 *
 * 注意：依 scripts/check-data-localization.mjs 規範，本資料檔內字串字面值不得包含 CJK 字元。
 */

import type { ExpandedStatusDefinition, ExpandedStatusId } from '../status-effect';

/** 達到 100% 抗性所需的等效素質總分（對齊 RO Classic 100 點滿抗基準）。 */
export const STATUS_RESISTANCE_CAP_STAT = 100;

/** 持續傷害結算間隔（秒），對齊原作 DoT 0.5 秒結算週期。 */
export const STATUS_DOT_INTERVAL_SEC = 0.5;

/** 各擴充異常狀態對應的語系鍵（西班牙文鍵，由 `shared/lib/i18n/data/expansion.ts` 提供多語翻譯）。 */
export const STATUS_LABEL_KEYS: Readonly<Record<ExpandedStatusId, string>> = {
  stun: 'Aturdido',
  freeze: 'Congelado',
  petrify: 'Petrificado',
  sleep: 'Dormido',
  poison: 'Envenenado',
  curse: 'Maldito',
  silence: 'Silenciado',
  blind: 'Cegado',
  bleed: 'Sangrando',
};

const RO_STATUS_SOURCE = 'RO status rules (roidv.com / iRO Wiki / rAthena status.cpp, 2026-12-07)';

const BOSS_TIERS = ['mini', 'mvp'] as const;
const BOTH_DIRECTIONS = ['player_to_monster', 'monster_to_player'] as const;
const MONSTER_TO_PLAYER_ONLY = ['monster_to_player'] as const;

export const EXPANDED_STATUS_CATALOG: Readonly<Record<ExpandedStatusId, ExpandedStatusDefinition>> = {
  // 睡眠（RO 原時長 30 s → 本遊戲 4.0 s；INT + LUK/3 抗性；受擊驚醒與暴擊易傷）
  sleep: {
    id: 'sleep',
    name: 'Sleep',
    category: 'hard_cc',
    expanded: true,
    expandedDirections: BOTH_DIRECTIONS,
    baseDurationSec: 4.0,
    stackable: false,
    maxStacks: 1,
    immuneTiers: BOSS_TIERS,
    immuneElements: ['undead'],
    immuneRaces: ['undead'],
    chanceResistanceWeights: { int: 1, luk: 1 / 3 },
    durationResistanceWeights: { int: 1, luk: 1 / 3 },
    modifiers: {
      incapacitated: true,
      fleeMult: 0,
      wakeOnDamage: true,
      incomingCritBonus: 0.5,
    },
    source: RO_STATUS_SOURCE,
  },

  // 詛咒（RO 原時長 30 s → 本遊戲 6.0 s；LUK 抗觸發、VIT 縮短時長；LUK 歸 0、ATK -25%、移速 -40%）
  curse: {
    id: 'curse',
    name: 'Curse',
    category: 'debuff',
    expanded: true,
    expandedDirections: BOTH_DIRECTIONS,
    baseDurationSec: 6.0,
    stackable: false,
    maxStacks: 1,
    immuneTiers: BOSS_TIERS,
    immuneElements: ['undead'],
    immuneRaces: ['undead'],
    chanceResistanceWeights: { luk: 1 },
    durationResistanceWeights: { vit: 1 },
    modifiers: {
      lukOverride: 0,
      atkMult: 0.75,
      moveSpeedMult: 0.6,
    },
    source: RO_STATUS_SOURCE,
  },

  // 沉默（RO 原時長 30 s → 本遊戲 4.0 s；INT + LUK/3 抗性；封鎖主動技能）
  silence: {
    id: 'silence',
    name: 'Silence',
    category: 'control',
    expanded: true,
    expandedDirections: BOTH_DIRECTIONS,
    baseDurationSec: 4.0,
    stackable: false,
    maxStacks: 1,
    immuneTiers: BOSS_TIERS,
    immuneElements: [],
    immuneRaces: [],
    chanceResistanceWeights: { int: 1, luk: 1 / 3 },
    durationResistanceWeights: { int: 1, luk: 1 / 3 },
    modifiers: {
      cannotCastSkills: true,
    },
    source: RO_STATUS_SOURCE,
  },

  // 暈眩（僅怪→玩家為擴充；RO 原時長 5 s → 本遊戲 1.5 s；VIT + LUK/3 抗性）
  stun: {
    id: 'stun',
    name: 'Stun',
    category: 'hard_cc',
    expanded: true,
    expandedDirections: MONSTER_TO_PLAYER_ONLY,
    baseDurationSec: 1.5,
    stackable: false,
    maxStacks: 1,
    immuneTiers: BOSS_TIERS,
    immuneElements: [],
    immuneRaces: [],
    chanceResistanceWeights: { vit: 1, luk: 1 / 3 },
    durationResistanceWeights: { vit: 1, luk: 1 / 3 },
    modifiers: {
      incapacitated: true,
      fleeMult: 0,
    },
    source: RO_STATUS_SOURCE,
  },

  // 冰凍（RO 原時長 12 s → 本遊戲 2.0 s；MDEF 缺省由 INT 代理 + LUK/3 抗性；對玩家轉水 1／DEF -50%／受擊解；對怪物定身且受擊不解除、頭目與不死免疫）
  freeze: {
    id: 'freeze',
    name: 'Freeze',
    category: 'hard_cc',
    expanded: true,
    expandedDirections: BOTH_DIRECTIONS,
    baseDurationSec: 2.0,
    stackable: false,
    maxStacks: 1,
    immuneTiers: BOSS_TIERS,
    immuneElements: ['undead'],
    immuneRaces: ['undead'],
    chanceResistanceWeights: { mdefOrInt: 1, luk: 1 / 3 },
    durationResistanceWeights: { mdefOrInt: 1, luk: 1 / 3 },
    modifiers: {
      incapacitated: true,
      fleeMult: 0,
      defMult: 0.5,
      wakeOnDamage: true,
      elementOverride: 'water',
    },
    source: RO_STATUS_SOURCE,
  },

  // 石化（僅怪→玩家為擴充；RO 原時長 20 s → 本遊戲 2.5 s；MDEF 缺省由 INT 代理 + LUK/3；轉地 1、DEF -50%、每 0.5 s 扣 0.5% MaxHP、下限 25% 不致死）
  petrify: {
    id: 'petrify',
    name: 'Stone Curse',
    category: 'hard_cc',
    expanded: true,
    expandedDirections: MONSTER_TO_PLAYER_ONLY,
    baseDurationSec: 2.5,
    stackable: false,
    maxStacks: 1,
    immuneTiers: BOSS_TIERS,
    immuneElements: ['undead'],
    immuneRaces: ['undead'],
    chanceResistanceWeights: { mdefOrInt: 1, luk: 1 / 3 },
    durationResistanceWeights: { mdefOrInt: 1, luk: 1 / 3 },
    dot: {
      intervalSec: STATUS_DOT_INTERVAL_SEC,
      maxHpRatioPerTick: 0.005,
      minDamage: 1,
      minHpFloorRatio: 0.25,
      lethal: false,
    },
    modifiers: {
      incapacitated: true,
      defMult: 0.5,
      wakeOnDamage: true,
      elementOverride: 'earth',
    },
    source: RO_STATUS_SOURCE,
  },

  // 中毒（僅怪→玩家為擴充；RO 原時長 60 s → 本遊戲 6.0 s；VIT + LUK/3；DEF -25%、禁回血、每 0.5 s 扣 1.5% MaxHP、保留 >= 25% HP）
  poison: {
    id: 'poison',
    name: 'Poison',
    category: 'dot',
    expanded: true,
    expandedDirections: MONSTER_TO_PLAYER_ONLY,
    baseDurationSec: 6.0,
    stackable: false,
    maxStacks: 1,
    immuneTiers: BOSS_TIERS,
    immuneElements: ['undead', 'poison'],
    immuneRaces: ['undead'],
    chanceResistanceWeights: { vit: 1, luk: 1 / 3 },
    durationResistanceWeights: { vit: 1, luk: 1 / 3 },
    dot: {
      intervalSec: STATUS_DOT_INTERVAL_SEC,
      maxHpRatioPerTick: 0.015,
      minDamage: 1,
      minHpFloorRatio: 0.25,
      lethal: false,
    },
    modifiers: {
      defMult: 0.75,
      blockNaturalRegen: true,
    },
    source: RO_STATUS_SOURCE,
  },

  // 黑暗（僅怪→玩家為擴充；RO 原時長 30 s → 本遊戲 5.0 s；(VIT+INT)/2 + LUK/3；HIT -25%、FLEE -25%、視野 0.6x）
  blind: {
    id: 'blind',
    name: 'Blind',
    category: 'debuff',
    expanded: true,
    expandedDirections: MONSTER_TO_PLAYER_ONLY,
    baseDurationSec: 5.0,
    stackable: false,
    maxStacks: 1,
    immuneTiers: BOSS_TIERS,
    immuneElements: [],
    immuneRaces: [],
    chanceResistanceWeights: { vit: 0.5, int: 0.5, luk: 1 / 3 },
    durationResistanceWeights: { vit: 0.5, int: 0.5, luk: 1 / 3 },
    modifiers: {
      hitMult: 0.75,
      fleeMult: 0.75,
      visionScale: 0.6,
    },
    source: RO_STATUS_SOURCE,
  },

  // 出血（僅怪→玩家為擴充；RO 原時長 120 s → 本遊戲 8.0 s；(VIT+AGI)/2 + LUK/3；禁回血、每 0.5 s 扣 1.0% MaxHP、可致死）
  bleed: {
    id: 'bleed',
    name: 'Bleeding',
    category: 'dot',
    expanded: true,
    expandedDirections: MONSTER_TO_PLAYER_ONLY,
    baseDurationSec: 8.0,
    stackable: false,
    maxStacks: 1,
    immuneTiers: BOSS_TIERS,
    immuneElements: ['undead'],
    immuneRaces: ['undead'],
    chanceResistanceWeights: { vit: 0.5, agi: 0.5, luk: 1 / 3 },
    durationResistanceWeights: { vit: 0.5, agi: 0.5, luk: 1 / 3 },
    dot: {
      intervalSec: STATUS_DOT_INTERVAL_SEC,
      maxHpRatioPerTick: 0.01,
      minDamage: 1,
      minHpFloorRatio: 0,
      lethal: true,
    },
    modifiers: {
      blockNaturalRegen: true,
    },
    source: RO_STATUS_SOURCE,
  },
};
