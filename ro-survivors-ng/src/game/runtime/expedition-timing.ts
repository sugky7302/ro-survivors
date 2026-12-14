import { RUN_SKILL_SLOTS } from '../combat/combat.constants';
import { weaponTiming, type WeaponTiming } from '../combat/attack-speed';
import type { CastModifiers, CastPhases } from '../combat/cast-time';
import type { ExpeditionRecord } from '../saves/run-session';
import {
  advanceExpeditionClock, expeditionTiming, resetExpeditionClock, type ExpeditionClock,
} from '../skills/skill-executor';

/** 只持有出征中的計時資料。角色屬性與裝備變更時重建時間明細，讀檔時沿用三段剩餘值。 */
export interface ExpeditionTimingInput {
  readonly weapon: WeaponTiming;
  readonly active: CastModifiers;
  readonly overrides?: Readonly<Record<string, Partial<CastModifiers>>>;
}

/** 將普攻及已學主動技能的計時器連結至存檔。攻速溢出只屬於普攻。 */
export interface TimedSlot {
  readonly clock: ExpeditionClock;
  readonly timing: CastPhases & { readonly intervalMs: number };
  readonly basic: boolean;
  readonly attackBonus: number;
}

/** 建立本局唯一計時序列。新局才初始化，續玩不重設已消耗的時間。 */
export function expeditionClocks(
  battle: NonNullable<ExpeditionRecord['battle']>, input: ExpeditionTimingInput, mode: 'new' | 'resume',
): TimedSlot[] {
  if (battle.skills.length > RUN_SKILL_SLOTS[3]) throw new RangeError('主動技能超過計時器容量。');
  const weapon = weaponTiming(input.weapon);
  const result: TimedSlot[] = [{ clock: battle.basic, timing: weapon, basic: true, attackBonus: weapon.bonus }];
  for (const clock of battle.skills) {
    const timing = expeditionTiming(clock.id, { ...input.active, ...input.overrides?.[clock.id] });
    result.push({ clock, timing, basic: false, attackBonus: 0 });
  }
  if (mode === 'new') for (const slot of result) resetExpeditionClock(slot.clock, slot.timing);
  return result;
}

/** 在同一時間軸逐次結算。相同時點先普攻再依學習順序施放，找不到目標只重試該格。 */
export function stepExpeditionClocks(
  slots: readonly TimedSlot[], dtMs: number, release: (slot: TimedSlot, offsetMs: number) => boolean,
): void {
  if (!Number.isFinite(dtMs) || dtMs < 0) throw new RangeError('計時步長必須為非負有限值。');
  let elapsed = 0;
  while (elapsed < dtMs) {
    let step = dtMs - elapsed;
    for (const { clock } of slots) {
      step = Math.min(step, (clock.retryMs ?? 0) + clock.castMs + clock.actionMs + clock.cooldownMs);
    }
    elapsed += step;
    for (const slot of slots) {
      if (advanceExpeditionClock(slot.clock, step) < 0) continue;
      if (release(slot, elapsed)) resetExpeditionClock(slot.clock, slot.timing);
      else slot.clock.retryMs = 150;
    }
  }
}
