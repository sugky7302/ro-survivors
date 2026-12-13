import type { BattleMonsterState } from '@game/presentation';
import type { BattleRenderServices } from '../scene/battle-render-services';

/** 血條的原作配色與尺寸，尺寸以原始 HUD 像素表示。 */
export interface MonsterHpStyle {
  readonly color: string;
  readonly width: number;
  readonly height: number;
  readonly skull?: true;
  readonly below?: true;
}

/** 怪物腳底在 HUD 的投影，scale 為未限制的每世界單位像素數。 */
export interface MonsterHpAnchor {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

/** 在當前影格有精靈的怪物，包含生命值和精靈目前的世界高度。 */
export interface MonsterHpSample {
  readonly monster: BattleMonsterState;
  readonly anchor: MonsterHpAnchor | null;
  readonly style: MonsterHpStyle;
  readonly height: number;
}

/** 綁定怪物血條的畫面依賴。各場景分別建立及釋放實例。 */
export function bindMonsterHpOverlay(services: BattleRenderServices) {
  const { MonsterTier } = services;

  const ELITE: MonsterHpStyle = { color: '#ffc83c', width: 46, height: 5 };
  const MINI: MonsterHpStyle = { color: '#ff9a2e', width: 66, height: 8, skull: true };
  const MVP: MonsterHpStyle = { color: '#ff3b3b', width: 84, height: 9, skull: true };
  const T3: MonsterHpStyle = { ...MINI, color: '#b98cff', below: true };
  const TRACK = '#10131c';
  const WHITE = '#ffffff';

  /** 依活著的怪物類型選擇血條。滿血也顯示，普通怪物略過。 */
  function monsterHpStyle(
    monster: Pick<BattleMonsterState, 'hp' | 'tier' | 'elite' | 'isT3Unit'>,
  ): MonsterHpStyle | undefined {
    if (monster.hp <= 0 || (!monster.elite && monster.tier === MonsterTier.Normal)) return undefined;
    if (monster.isT3Unit) return T3;
    if (monster.tier === MonsterTier.Mvp) return MVP;
    return monster.tier === MonsterTier.Mini ? MINI : ELITE;
  }

  /** 追蹤存活期間最高影格及上一個已顯示的生命比例。 */
  interface MonsterHpHistory {
    top: number;
    fraction: number;
  }

  /** 在 3D 畫面上繪製怪物血條，避免受地形深度測試影響。 */
  class MonsterHpOverlay {
    private readonly history = new Map<number, MonsterHpHistory>();
    private readonly ctx: CanvasRenderingContext2D | null;

    /** 使用專供血條的透明畫布。呼叫者須維持與場景相同的 CSS 尺寸。 */
    constructor(private readonly canvas: HTMLCanvasElement) {
      this.ctx = canvas.getContext('2d');
    }

    /** 回報疊層是否可用，供場景選擇暴擊浮字的繪製路徑。 */
    get available(): boolean {
      return this.ctx !== null;
    }

    /** 更新血條。傳入的浮字繪圖在所有血條與標記完成後執行。 */
    render(
      width: number, height: number, pixelWidth: number, pixelHeight: number, samples: readonly MonsterHpSample[],
      drawNumbers?: (ctx: CanvasRenderingContext2D) => void,
    ): void {
      const ctx = this.ctx;
      if (!ctx) return;
      if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
      if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
      ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const seen = new Set<number>();
      const simple: Array<() => void> = [];
      const marked: Array<() => void> = [];
      for (const { monster, anchor, style, height: spriteHeight } of samples) {
        const entry = this.history.get(monster.id) ?? { top: 0, fraction: -1 };
        const fraction = monster.hp / monster.maxHp;
        if (Math.abs(fraction - entry.fraction) > 0.002) entry.fraction = fraction;
        entry.top = Math.max(entry.top, spriteHeight);
        this.history.set(monster.id, entry);
        seen.add(monster.id);
        if (!anchor) continue;

        const x = Math.round(anchor.x);
        const y = Math.round(anchor.y + (style.below ? 14 : -entry.top - 10) * anchor.scale);
        const scale = Math.max(0.8, Math.min(2.2, anchor.scale));
        const opacity = monster.bossOpacity ?? 1;
        if (opacity <= 0 || x < -125 || x > width + 125 || y < -30 || y > height + 30) continue;
        (style.skull ? marked : simple).push(() => {
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(scale, scale);
          drawMonsterHp(ctx, style, entry.fraction, opacity);
          ctx.restore();
        });
      }

      for (const id of this.history.keys()) if (!seen.has(id)) this.history.delete(id);
      for (const draw of simple) draw();
      for (const draw of marked) draw();
      drawNumbers?.(ctx);
    }
  }

  /** 繪製血條外框與填色，並維持原作各圖層的透明度。 */
  function drawMonsterHp(ctx: CanvasRenderingContext2D, style: MonsterHpStyle, fraction: number, opacity: number): void {
    const { width, height, color } = style;
    const filled = width * fraction;
    const left = -width / 2 + (style.skull ? 10 : 0);
    if (style.skull) {
      ctx.globalAlpha = opacity * 0.95;
      rounded(ctx, WHITE, left - 3, -3, width + 6, height + 6, 5);
      ctx.globalAlpha = opacity * 0.9;
      rounded(ctx, TRACK, left - 1, -1, width + 2, height + 2, 3);
      ctx.globalAlpha = opacity;
      rounded(ctx, color, left, 0, filled, height, 2);
      ctx.globalAlpha = opacity * 0.4;
      ctx.fillStyle = WHITE;
      ctx.fillRect(left + 1, 1, Math.max(0, filled - 2), height * 0.35);
      ctx.globalAlpha = opacity;
      drawSkull(ctx, left - 11, height / 2, color);
    } else {
      ctx.globalAlpha = opacity * 0.85;
      ctx.fillStyle = TRACK;
      ctx.fillRect(left - 1, -1, width + 2, height + 2);
      ctx.globalAlpha = opacity;
      ctx.fillStyle = color;
      ctx.fillRect(left, 0, filled, height);
      ctx.globalAlpha = opacity * 0.35;
      ctx.fillStyle = WHITE;
      ctx.fillRect(left, 0, filled, 2);
    }
  }

  /** 繪製小頭目、MVP 與第三階壓力怪物共用的骷髏標記。 */
  function drawSkull(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
    circle(ctx, WHITE, x, y, 10);
    circle(ctx, color, x, y, 8.2);
    circle(ctx, WHITE, x, y - 1.2, 4.6);
    rounded(ctx, WHITE, x - 3, y + 1.5, 6, 3.8, 1);
    circle(ctx, color, x - 1.8, y - 1.2, 1.4);
    circle(ctx, color, x + 1.8, y - 1.2, 1.4);
    rounded(ctx, color, x - 0.5, y + 2.6, 1, 2.7, 0.5);
  }

  /** 以目前的不透明度填滿圓形。 */
  function circle(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, radius: number): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 以目前的不透明度填滿圓角矩形。 */
  function rounded(
    ctx: CanvasRenderingContext2D, color: string, x: number, y: number, width: number, height: number, radius: number,
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  }

  return { monsterHpStyle, MonsterHpOverlay };
}
