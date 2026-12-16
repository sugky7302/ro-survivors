import type { BattlePickerChoice } from '../progression/picker-state';
import { BattlePickerChoiceKind } from '../progression/picker-state';
import type { DifficultyConfig } from '../difficulty/difficulty.types';
import { HUNT_CAPS } from '../difficulty/hunt-rewards';
import type { Hunt } from '../modes/expedition/hunt';

/** 每局詛咒祭壇出現的時間（秒）。最多三座，錯過就沒有。 */
export const ALTAR_SPAWN_SEC = [120, 360, 600] as const;
/** 每接受一個詛咒，經驗與裝備倍率增加的比例（與誓約合算，受同一組上限）。 */
export const ALTAR_REWARD_STEP = 0.1;
/** 一次提供幾個詛咒讓玩家選擇。 */
export const ALTAR_OFFER_COUNT = 3;
/** 「不接受」選項的編號。 */
export const ALTAR_DECLINE_ID = 'altar:none';

/** 詛咒只動敵人或回復，不動卡片；承傷提高不算減傷，不違反減傷只來自裝備的規則。 */
export interface AltarCurse {
  readonly id: string;
  readonly icon: string;
  /** 敵人移速倍率。 */
  readonly speed?: number;
  /** 敵人血量倍率（只影響之後出現的敵人）。 */
  readonly hp?: number;
  /** 敵人數量倍率。 */
  readonly count?: number;
  /** 你受到的傷害倍率。 */
  readonly damageTaken?: number;
  /** 所有回復量倍率。 */
  readonly healing?: number;
}

export const ALTAR_CURSES: readonly AltarCurse[] = [
  { id: 'frenzy', icon: '1550', speed: 1.15 },
  { id: 'armored', icon: '2301', hp: 1.2 },
  { id: 'swarm', icon: '5013', count: 1.25 },
  { id: 'fragile', icon: '506', damageTaken: 1.15 },
  { id: 'drought', icon: '501', healing: 0.6 },
];

const BY_ID = new Map(ALTAR_CURSES.map((curse) => [curse.id, curse]));

/** 過濾存檔中的詛咒編號，只留已知且不重複的項目。 */
export function sanitizeCurses(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((id): id is string => typeof id === 'string' && BY_ID.has(id)))];
}

function product(ids: readonly string[], pick: (curse: AltarCurse) => number | undefined): number {
  return ids.reduce((mult, id) => mult * (pick(BY_ID.get(id)!) ?? 1), 1);
}

/** 疊加詛咒後的敵人強度。只給刷怪與移動使用，獎勵仍以原難度計算。 */
export function curseDifficulty(base: DifficultyConfig, ids: readonly string[]): DifficultyConfig {
  if (!ids.length) return base;
  return {
    ...base,
    speed: base.speed * product(ids, (c) => c.speed),
    hp: base.hp * product(ids, (c) => c.hp),
    count: base.count * product(ids, (c) => c.count),
  };
}

/** 玩家承傷倍率。 */
export function curseDamageTakenMult(ids: readonly string[]): number {
  return ids.length ? product(ids, (c) => c.damageTaken) : 1;
}

/** 回復量倍率。 */
export function curseHealingMult(ids: readonly string[]): number {
  return ids.length ? product(ids, (c) => c.healing) : 1;
}

/** 已接受的詛咒帶來的獎勵加成（0.1、0.2、0.3）。 */
export function altarRewardBonus(ids: readonly string[]): number {
  return ids.length * ALTAR_REWARD_STEP;
}

/**
 * 把祭壇加成併入既有倍率，並受同一個上限約束。
 * 已達上限的倍率不會被調低。
 */
export function boostReward(value: number, bonus: number, cap: number): number {
  if (bonus <= 0 || value >= cap) return value;
  return Math.min(cap, value * (1 + bonus));
}

/** 從尚未接受的詛咒中抽出供選擇的幾個。 */
export function rollAltarOffer(taken: readonly string[], rng: () => number): string[] {
  const pool = ALTAR_CURSES.map((curse) => curse.id).filter((id) => !taken.includes(id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, ALTAR_OFFER_COUNT);
}

/** 轉成選卡畫面使用的選項，最後多一張「不接受」。 */
export function altarChoices(offer: readonly string[]): BattlePickerChoice[] {
  const cards: BattlePickerChoice[] = offer.map((id) => ({
    id: `altar:${id}`,
    kind: BattlePickerChoiceKind.Zeny,
    targetId: id,
    rarity: 3,
    titleKey: `battle.altar.curse.${id}.title`,
    descriptionKey: `battle.altar.curse.${id}.desc`,
    subKey: 'battle.altar.reward',
    icon: BY_ID.get(id)?.icon ?? '506',
  }));
  cards.push({
    id: ALTAR_DECLINE_ID,
    kind: BattlePickerChoiceKind.Zeny,
    targetId: 'none',
    rarity: 0,
    titleKey: 'battle.altar.decline.title',
    descriptionKey: 'battle.altar.decline.desc',
    icon: '506',
  });
  return cards;
}

/** 把祭壇加成併入狩獵獎勵，各項沿用誓約的同一組上限。沒有加成時原樣回傳。 */
export function huntWithAltarBonus(hunt: Hunt | undefined, bonus: number): Hunt | undefined {
  if (!hunt || bonus <= 0) return hunt;
  const { rewards } = hunt;
  return {
    ...hunt,
    rewards: {
      ...rewards,
      exp: boostReward(rewards.exp, bonus, HUNT_CAPS.exp),
      gear: boostReward(rewards.gear, bonus, HUNT_CAPS.gear),
      jewel: boostReward(rewards.jewel, bonus, HUNT_CAPS.jewel),
      card: boostReward(rewards.card, bonus, HUNT_CAPS.card),
    },
  };
}
