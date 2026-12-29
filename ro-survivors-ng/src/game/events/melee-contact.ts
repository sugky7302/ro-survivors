import type { BattleEvent } from './battle-event';

/** 一次近戰施放的呈現資料。只在當下的事件物件之間傳遞，不影響快照或模擬順序。 */
export interface MeleeContact {
  /** 每次連刺只由第一個實際命中分出兩道槍影。 */
  tridentPierceSpent?: true;
  readonly contacts: Map<number, MeleeContactTarget>;
  readonly events: BattleEvent[];
  readonly fallbackSound?: Extract<BattleEvent, { type: 'sfx' }>;
  /** 火藥狂擊使用施放身分防止多目標重複引爆。只有實際扣血才消耗資格。 */
  gunpowderBash?: 'ready' | 'spent';
}

/** 已實際扣血的目標，供 Renderer 延後閃白與致死畫面。 */
export interface MeleeContactTarget {
  readonly defeated: boolean;
}

/** 以施放事件身分連結實際命中資料，舊事件與重播格式維持相容。 */
export const meleeContacts = new WeakMap<BattleEvent, MeleeContact>();

/** 由接觸影格接管的舊回饋。模擬器仍照原順序交付它們給紀錄及基準。 */
export const legacyMeleeFeedback = new WeakSet<BattleEvent>();

/** 保留原事件供模擬器交付，並將該效果排入實際接觸。 */
export function atMeleeContact<T extends BattleEvent>(event: T, contact: MeleeContact | undefined): T {
  if (contact) {
    legacyMeleeFeedback.add(event);
    contact.events.push(event);
  }
  return event;
}

/** 提供實際命中目標，讓畫面在擊退後仍能對同一隻怪物閃白。 */
export const meleeDamageTargets = new WeakMap<BattleEvent, number>();

/** 死亡聲從死亡畫面當幀才送播，避免與預排命中聲一起提早起音。 */
export const meleeDeathSounds = new WeakSet<BattleEvent>();
