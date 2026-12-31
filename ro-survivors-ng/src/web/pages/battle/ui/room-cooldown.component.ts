import { ChangeDetectionStrategy, Component, computed, input, signal, type OnChanges } from '@angular/core';
import type { BattleState } from '@game';

/** 使用單一畫格內的公開技能槽，不在介面維護第二份計時器。 */
type Skill = BattleState['player']['skills'][number];

/** 取出實際剩餘的個人冷卻。搜尋目標的重試延遲與詠唱都不屬於冷卻。 */
function remaining(skill?: Skill): number {
  if (!skill || skill.retrying || (skill.castingMs ?? 0) > 0) return 0;
  return skill.cooldownMs > 0 && skill.maxCooldownMs > 0 ? skill.cooldownMs : 0;
}

/** 覆蓋技能圖示。個人與共用冷卻都只依戰況取樣，暫停時維持最後一幀。 */
@Component({
  selector: 'app-room-cooldown',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './room-cooldown.component.css',
  template: `
    @if (seconds(); as value) {
      <em [style.--elapsed]="elapsed()">{{ value }}</em>
    }
    @if (line(); as fraction) {
      <span class="gcd" [style.--remaining]="fraction" aria-hidden="true"></span>
    }
  `,
  host: {
    '[class.ready-a]': "pulse() === 'a'",
    '[class.ready-b]': "pulse() === 'b'",
    '(animationend)': 'pulse.set(null)',
  },
})
export class RoomCooldownComponent implements OnChanges {
  readonly skill = input<Skill>();
  readonly gcdMs = input(0);
  readonly gcdTotalMs = input(0);

  protected readonly pulse = signal<'a' | 'b' | null>(null);
  private previous?: Skill;
  private readonly left = computed(() => remaining(this.skill()));
  protected readonly elapsed = computed(() => {
    const total = this.skill()?.maxCooldownMs ?? 0;
    return (total > 0 ? Math.max(0, 1 - this.left() / total) : 0) + 'turn';
  });
  protected readonly seconds = computed(() => {
    const ms = this.left();
    if (!ms) return '';
    // 先以毫秒四捨五入，避免 150ms 落到 0.1。真正就緒前不顯示 0.0。
    return ms > 1000 ? String(Math.ceil(ms / 1000)) : (Math.max(1, Math.round(ms / 100)) / 10).toFixed(1);
  });
  protected readonly line = computed(() => {
    const ms = this.gcdMs();
    const total = this.gcdTotalMs();
    return this.skill() && ms > 0 && total > 0 ? Math.min(1, ms / total) : 0;
  });

  /** 只為同一技能從冷卻轉為就緒的畫格亮框。瞬發技可能在同一步完成並重新開始冷卻。 */
  ngOnChanges(): void {
    const previous = this.previous;
    const current = this.skill();
    this.previous = current;
    if (!previous || !current || previous.id !== current.id || (current.casts ?? 0) < (previous.casts ?? 0)) {
      this.pulse.set(null);
      return;
    }
    const recast = previous.casts !== undefined && current.casts !== undefined && current.casts > previous.casts;
    if (remaining(previous) > 0 && (!this.left() || recast)) {
      // 連續兩次就緒可能短於亮框時間。輪替動畫名稱，同步重播父按鈕的圖示動畫。
      this.pulse.update(active => active === 'a' ? 'b' : 'a');
    }
  }
}
