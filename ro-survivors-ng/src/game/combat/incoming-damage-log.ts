import {
  incomingDamageSnapshotSchema, type IncomingDamageSnapshot, type IncomingDamageSource,
} from '../saves/run-session/incoming-damage';

/** 本局實際扣血的加總。只有戰敗時才附上致死傷害。 */
export interface IncomingDamageSummary extends IncomingDamageSnapshot {
  readonly fatal?: Readonly<{ source: IncomingDamageSource; damage: number }>;
}

/** 使用來源種類、怪物及招式識別。同一種怪物的不同攻擊各自加總。 */
export function incomingDamageSourceKey(source: IncomingDamageSource): string {
  if ('monsterId' in source) return JSON.stringify([source.kind, source.monsterId, source.skillKey]);
  if ('statusId' in source) return JSON.stringify([source.kind, source.statusId]);
  return source.kind;
}

/** 記錄實際失去的 HP 並保存續玩前的排名資料。 */
export class IncomingDamageLog {
  private readonly rows = new Map<string, IncomingDamageSnapshot['rows'][number]>();
  private partial = false;
  private fatal: IncomingDamageSummary['fatal'];

  /** 開始新局時清除上一局的統計。 */
  reset(): void {
    this.rows.clear();
    this.partial = false;
    this.fatal = undefined;
  }

  /** 登記實際失去的 HP。護盾吸收及超過剩餘 HP 的部分不計入。 */
  record(source: IncomingDamageSource, damage: number): void {
    if (!Number.isFinite(damage) || damage <= 0) return;
    const key = incomingDamageSourceKey(source);
    this.rows.set(key, { source, damage: (this.rows.get(key)?.damage ?? 0) + damage });
  }

  /** 確定角色無法復活時才記下最後一擊。 */
  markFatal(source: IncomingDamageSource, damage: number): void {
    this.fatal = { source, damage };
  }

  /** 續玩時還原統計。舊快照或未知資料仍可續玩，並顯示統計範圍。 */
  restore(snapshot: unknown): void {
    this.reset();
    const restored = incomingDamageSnapshotSchema.safeParse(snapshot);
    this.partial = !restored.success || restored.data.partial;
    if (!restored.success) return;
    for (const { source, damage } of restored.data.rows) this.record(source, damage);
  }

  /** 續玩資料按登記順序複製。統一用實際傷害加總，不需重跑舊事件。 */
  snapshot(): IncomingDamageSnapshot {
    return { rows: [...this.rows.values()], partial: this.partial };
  }

  /** 依傷害由高到低排序。相同總量沿用首次受擊順序。 */
  summary(): IncomingDamageSummary {
    return { rows: [...this.rows.values()].sort((a, b) => b.damage - a.damage),
      partial: this.partial, fatal: this.fatal };
  }
}
