import { chainTrigger } from '../talents/rune-talents';
import type { TalentAllocationMap } from '../talents/talent.types';
import { createMulberry32 } from '@engine';
import { rollOverflow } from '../combat/combat-overflow';
import type { ExpeditionRecord } from '../saves/run-session';
import { compileSkillTags, matchesSkillTags, runtimeSkillTags } from '../skills/expedition-skill';
import { stepExpeditionClocks, type TimedSlot } from './expedition-timing';

/** 只操作已驗證且進入戰鬥的存檔副本，暫停時不推進。 */
type Battle = NonNullable<ExpeditionRecord['battle']>;
/** 事件的來源、觸發深度及同時到期的順序必須隨投射物保存。 */
export type ExpeditionEvent = Readonly<Battle['events'][number]>;

/** 由技能或卡片資料指定聯動，內冷以同一規則識別碼跨原招及複製共用。 */
export interface ExpeditionTrigger {
  readonly id: string;
  readonly source: 'card' | 'talent';
  readonly skill: string;
  readonly cardCooldownMs?: 250;
  readonly critical?: true;
}

const excluded = (['aura', 'movement', 'support'] as const).map(id => compileSkillTags([id]));

/** 計時器到期後由呼叫端選擇目標。回傳 false 表示沒有可用目標，不消耗亂數。 */
export interface ExpeditionActions {
  readonly release: (event: ExpeditionEvent) => boolean;
  readonly chance: (id: string) => number;
}

/** 以絕對毫秒排程。只在同一場戰鬥中使用，續玩時由存檔重新建立。 */
export class ExpeditionEvents {
  private readonly random;

  /** 重建亂數流與同時到期順序。接收可變的單局副本，不能與其他戰鬥共用。 */
  constructor(private readonly battle: Battle, private readonly talents: TalentAllocationMap = {}) {
    this.random = createMulberry32(battle.rng);
    battle.events.sort((a, b) => a.atMs - b.atMs || a.sequence - b.sequence);
    battle.nextSequence ??= battle.events.reduce((n, e) => Math.max(n, e.sequence + 1), 0);
    battle.triggerReadyAt ??= {};
  }

  /** 命中與施放共用存檔亂數流，每次消耗後同步可續玩的狀態。 */
  roll(): number {
    const value = this.random();
    this.battle.rng = this.random.capture!().state;
    return value;
  }

  /** 加入未到期事件，短佇列依時間插入，同時到期時保持加入順序。 */
  private enqueue(event: Omit<ExpeditionEvent, 'sequence'>): void {
    const events = this.battle.events;
    let index = events.length;
    while (index > 0 && events[index - 1].atMs > event.atMs) index--;
    events.splice(index, 0, { ...event, sequence: this.battle.nextSequence!++ });
  }

  /** 延遲傷害繼承原施放或複製的來源。不能用新的深度重新發動聯動。 */
  delayHit(parent: ExpeditionEvent, targetId: number, delayMs: number): void {
    if (!Number.isFinite(delayMs) || delayMs < 0 || parent.kind !== 'cast') throw new RangeError('無效的延遲命中。');
    this.enqueue({ ...parent, kind: 'hit', targetId, atMs: parent.atMs + delayMs });
  }

  /** 原招和複製都能觸發一次聯動。只在成功排入事件時開始計算內冷。 */
  trigger(parent: ExpeditionEvent, rule: ExpeditionTrigger): boolean {
    if (parent.depth !== 0) return false;
    const key = rule.source + ':' + rule.id;
    const ready = this.battle.triggerReadyAt!;
    if (parent.atMs < (ready[key] ?? 0)) return false;
    ready[key] = parent.atMs + (rule.source === 'card' ? rule.cardCooldownMs ?? 200 : 200);
    this.enqueue({ skill: rule.skill, atMs: parent.atMs, source: rule.source, depth: 1, kind: 'cast',
      ...(rule.critical && { critical: true as const }) });
    return true;
  }

  /** 使用入場時已驗證的天賦重建動態標籤，拔除鑰匙後的新局回復原屬性。 */
  tags(skill: string) {
    return runtimeSkillTags(skill, { shadowApocalypse: this.talents['wizard.shadow'] === 5 });
  }

  /** 只在成功追加隕石術時消耗十層破甲，觸發內冷與深度共用同一入口。 */
  shadowHit(parent: ExpeditionEvent, stacks: number): number {
    if (parent.kind !== 'hit' || parent.skill !== 'meteor_storm' || stacks < 10 ||
        this.talents['wizard.shadow'] !== 5) return stacks;
    return this.trigger(parent, { id: 'wizard.shadow', skill: 'meteor_storm', source: 'talent' })
      ? stacks - 10 : stacks;
  }

  /** 二刀連擊命中後依技能等級擲骰。未達門檻、深度或內冷不符時不推進亂數。 */
  chainHit(parent: ExpeditionEvent, learned: number, bonus: number): boolean {
    if (parent.kind !== 'hit' || parent.skill !== 'double_attack' || parent.depth !== 0 ||
        parent.atMs < (this.battle.triggerReadyAt!['talent:assassin.chain'] ?? 0)) return false;
    const { chance, critical } = chainTrigger(this.talents, learned, bonus);
    if (!chance) return false;
    const roll = this.roll();
    return roll < chance && this.trigger(parent, {
      id: 'assassin.chain', skill: 'sonic_blow', source: 'talent', critical: critical ? true : undefined,
    });
  }

  /** 消耗到期佇列。複製與聯動不經原始施放入口，不重抽複製或重置技能冷卻。 */
  private drain(until: number, actions: ExpeditionActions): void {
    const events = this.battle.events;
    while (events.length && events[0].atMs <= until + 1e-6) actions.release(events.shift()!);
  }

  /** 依照計時器和排隊事件的先後順序推進。只能在整步完成後保存戰鬥。 */
  step(slots: readonly TimedSlot[], dtMs: number, actions: ExpeditionActions): void {
    const start = this.battle.elapsedMs;
    stepExpeditionClocks(slots, dtMs, (slot, offset) => {
      const atMs = start + offset;
      this.drain(atMs, actions);
      const skill = slot.clock.id;
      const original: ExpeditionEvent = {
        skill, atMs, source: 'original', depth: 0, kind: 'cast', sequence: this.battle.nextSequence!++,
      };
      if (!actions.release(original)) return false;
      if (slot.basic) return true;
      const tags = this.tags(skill);
      if (excluded.some(mask => matchesSkillTags(tags, mask))) return true;
      const chance = actions.chance(skill);
      if (!(chance > 0)) return true;
      const repeats = rollOverflow(chance, this.roll(), 3);
      for (let i = 1; i <= repeats; i++) {
        this.enqueue({ skill, atMs: atMs + i * 60, source: 'copy', depth: 0, kind: 'cast' });
      }
      return true;
    });
    this.drain(start + dtMs, actions);
    this.battle.elapsedMs += dtMs;
  }
}
