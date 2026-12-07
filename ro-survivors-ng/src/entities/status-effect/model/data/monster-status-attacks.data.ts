/**
 * E3 一般怪物攻擊附帶異常狀態對照表（僅限 `tier === 'normal'` 的 141 種目錄內怪物）。
 *
 * 設計原則：
 * - 每個怪物最多對應一種 RO 代表性異常狀態；不涵蓋任何 Mini / MVP 頭目（避免與頭目招式疊加）。
 * - 觸發機率壓在 6%–10%（5%–10% 區間）：彈幕生存模式同屏怪數高、接觸頻率遠高於 RO MMORPG，
 *   偏低機率搭配玩家素質抗性與硬控後 2 秒免疫期，可凸顯 RO 怪物特色且不致連續控場致死。
 * - 依 scripts/check-data-localization.mjs 規範，資料檔內字串字面值不得包含 CJK 字元。
 */

import type { MonsterStatusAttack } from '../status-effect';

/** 硬控（暈眩／冰凍／石化／睡眠）解除或結束後，對同一種硬控的短暫免疫秒數。 */
export const HARD_CC_IMMUNITY_SEC = 2.0;

export const MONSTER_STATUS_ATTACK_LIST: readonly MonsterStatusAttack[] = [
  // 中毒（Poison）
  { monsterId: 'poison_spore', statusId: 'poison', chance: 0.1, source: 'RO mob_skill_db: NPC_POISONATTACK' },
  { monsterId: 'argiope', statusId: 'poison', chance: 0.1, source: 'RO mob_skill_db: NPC_POISONATTACK' },
  { monsterId: 'argiope_spawn', statusId: 'poison', chance: 0.06, source: 'RO Argiope brood: NPC_POISONATTACK' },
  { monsterId: 'argos', statusId: 'poison', chance: 0.08, source: 'RO mob_skill_db: NPC_POISONATTACK' },
  { monsterId: 'poporing', statusId: 'poison', chance: 0.07, source: 'RO mob_skill_db: NPC_POISONATTACK' },
  { monsterId: 'snake', statusId: 'poison', chance: 0.07, source: 'RO Boa mob_skill_db: NPC_POISONATTACK' },
  { monsterId: 'cramp', statusId: 'poison', chance: 0.06, source: 'RO mob_skill_db: NPC_POISONATTACK' },

  // 冰凍（Freeze）
  { monsterId: 'marina', statusId: 'freeze', chance: 0.08, source: 'RO mob_skill_db: MG_FROSTDIVER' },
  { monsterId: 'marse', statusId: 'freeze', chance: 0.08, source: 'RO mob_skill_db: MG_FROSTDIVER' },
  { monsterId: 'vadon', statusId: 'freeze', chance: 0.06, source: 'RO Byalan water monster frost proc' },
  { monsterId: 'merman', statusId: 'freeze', chance: 0.07, source: 'RO Byalan water monster frost proc' },

  // 石化（Petrify / Stone Curse）
  { monsterId: 'obeaune', statusId: 'petrify', chance: 0.07, source: 'RO mob_skill_db: MG_STONECURSE' },
  { monsterId: 'stone_shooter', statusId: 'petrify', chance: 0.06, source: 'RO Stone Shooter stone barrage trait' },

  // 睡眠（Sleep）
  { monsterId: 'elder_willow', statusId: 'sleep', chance: 0.08, source: 'RO mob_skill_db: NPC_SLEEPATTACK' },
  { monsterId: 'plankton', statusId: 'sleep', chance: 0.07, source: 'RO mob_skill_db: NPC_SLEEPATTACK' },
  { monsterId: 'worm_tail', statusId: 'sleep', chance: 0.06, source: 'RO mob_skill_db: NPC_SLEEPATTACK' },

  // 暈眩（Stun）
  { monsterId: 'skeleton', statusId: 'stun', chance: 0.08, source: 'RO mob_skill_db: NPC_STUNATTACK' },
  { monsterId: 'skel_soldier', statusId: 'stun', chance: 0.08, source: 'RO mob_skill_db: SM_BASH / stun' },
  { monsterId: 'orc_skeleton', statusId: 'stun', chance: 0.07, source: 'RO mob_skill_db: NPC_STUNATTACK' },
  { monsterId: 'pirate_skel', statusId: 'stun', chance: 0.07, source: 'RO mob_skill_db: SM_BASH / stun' },
  { monsterId: 'bigfoot', statusId: 'stun', chance: 0.08, source: 'RO mob_skill_db: NPC_STUNATTACK' },
  { monsterId: 'iron_fist', statusId: 'stun', chance: 0.08, source: 'RO mob_skill_db: NPC_STUNATTACK' },

  // 詛咒（Curse）
  { monsterId: 'whisper', statusId: 'curse', chance: 0.09, source: 'RO mob_skill_db: NPC_CURSEATTACK' },
  { monsterId: 'zombie', statusId: 'curse', chance: 0.07, source: 'RO mob_skill_db: NPC_CURSEATTACK' },
  { monsterId: 'munak', statusId: 'curse', chance: 0.08, source: 'RO mob_skill_db: NPC_CURSEATTACK' },
  { monsterId: 'bon_gun', statusId: 'curse', chance: 0.08, source: 'RO mob_skill_db: NPC_CURSEATTACK' },

  // 沉默（Silence）
  { monsterId: 'sohee', statusId: 'silence', chance: 0.08, source: 'RO mob_skill_db: NPC_SILENCEATTACK' },
  { monsterId: 'phen', statusId: 'silence', chance: 0.07, source: 'RO mob_skill_db: NPC_SILENCEATTACK' },
  { monsterId: 'dokebi', statusId: 'silence', chance: 0.07, source: 'RO mob_skill_db: NPC_SILENCEATTACK' },

  // 黑暗（Blind）
  { monsterId: 'familiar', statusId: 'blind', chance: 0.08, source: 'RO mob_skill_db: NPC_BLINDATTACK' },
  { monsterId: 'drainliar', statusId: 'blind', chance: 0.08, source: 'RO mob_skill_db: NPC_BLINDATTACK' },
  { monsterId: 'horong', statusId: 'blind', chance: 0.07, source: 'RO mob_skill_db: NPC_BLINDATTACK' },
  { monsterId: 'ink_serpent', statusId: 'blind', chance: 0.08, source: 'RO ink-blind serpent attack trait' },

  // 出血（Bleeding）
  { monsterId: 'wolf', statusId: 'bleed', chance: 0.07, source: 'RO Wolf laceration / NPC_BLEEDING' },
  { monsterId: 'the_paper', statusId: 'bleed', chance: 0.08, source: 'RO mob_skill_db: NPC_BLEEDING' },
  { monsterId: 'kobold', statusId: 'bleed', chance: 0.07, source: 'RO Kobold axe bleed / NPC_BLEEDING' },
  { monsterId: 'skel_archer', statusId: 'bleed', chance: 0.07, source: 'RO Archer Skeleton arrow / NPC_BLEEDING' },
];

export const MONSTER_STATUS_ATTACKS: Readonly<Record<string, MonsterStatusAttack>> = Object.fromEntries(
  MONSTER_STATUS_ATTACK_LIST.map((entry) => [entry.monsterId, entry]),
);
