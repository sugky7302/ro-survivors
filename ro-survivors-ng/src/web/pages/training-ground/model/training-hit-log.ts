import type { BattleEvent } from '@game';
import { ACTIVE_SKILL_SPECS } from '@game/skills';

/** 僅保存本次訓練局的命中，避免保留包含怪物和場景參照的事件批次。 */
type TrainingHit = Extract<BattleEvent, { type: 'training_hit' }>;

const originKeys = {
  normal: 'training.history.normal',
  echo: 'training.history.echo',
  auto: 'training.history.auto',
  card: 'training.history.card',
  talent: 'training.history.talent',
} as const;

/** 依照訓練場乘區標題的順序顯示，最終數值直接採用戰鬥結算結果。 */
function trainingHitRow(hit: TrainingHit) {
  const f = hit.factors;
  return {
    at: (hit.atMs / 1000).toFixed(3),
    origin: originKeys[hit.trigger],
    name: ACTIVE_SKILL_SPECS[hit.skillId]?.name ?? hit.skillId,
    factors: [f.base, f.additive, f.independent, f.critical, f.elemental, f.specialized, f.mitigation]
      .map(value => Number(value.toFixed(3))).join(' × '),
    sources: hit.sources && Object.entries(hit.sources).map(([key, value]) => {
      const additive = ['mastery', 'ghost', 'overflow', 'increased'].includes(key);
      return {
        label: 'training.history.' + key,
        value: additive ? (value >= 0 ? '+' : '') + Number((value * 100).toFixed(2)) + '%' : '×' + Number(value.toFixed(4)),
      };
    }),
    damage: hit.damage,
  };
}

/** 收集兩次 HUD 更新之間的事件。只在取樣時格式化最新三十筆，避免每次命中都更新畫面。 */
export class TrainingHitLog {
  private readonly pending: TrainingHit[] = [];
  private rows: readonly ReturnType<typeof trainingHitRow>[] = [];

  /** 依模擬順序接收原始命中。與傷害無關的場景、音效及浮字事件一律略過。 */
  collect(events: readonly BattleEvent[]): void {
    for (const event of events) {
      if (event.type !== 'training_hit') continue;
      if (this.pending.length === 30) this.pending.shift();
      this.pending.push(event);
    }
  }

  /** 最新命中列在最前面。未收到新事件時沿用原陣列。 */
  sample() {
    if (this.pending.length) {
      this.rows = [...this.pending.reverse().map(trainingHitRow), ...this.rows.slice(0, 30 - this.pending.length)];
      this.pending.length = 0;
    }
    return this.rows;
  }

  /** 一併清空尚未取樣的事件，避免舊紀錄在下一次更新時重現。 */
  clear(): void {
    this.pending.length = 0;
    this.rows = [];
  }
}
