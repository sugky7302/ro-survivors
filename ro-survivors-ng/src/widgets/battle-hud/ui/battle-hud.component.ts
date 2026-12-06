import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';
import type { BattleHudView, MinimapView } from '../model/battle-hud.view';

/** 原作小地圖縮放表 `hx=[1,2,4]`。 */
const MINIMAP_ZOOMS = [1, 2, 4] as const;
/** 原作 jx=6，超出時最後一列用於顯示其餘頭目數。 */
const MAX_BOSS_ROWS = 6;

/**
 * 戰鬥 HUD：生命、經驗、等級、時間、擊殺、連擊、技能冷卻與小地圖。
 * 外觀對齊原作 `main-hOcO6pzu.css` 的 #hud / #basic-info / #timer / #skillbar / #minimap，
 * 資料對齊 `main-B5fPZH1M.js` 的 HUD `update()` 與小地圖類別 `lR`。
 */
@Component({
  selector: 'battle-hud',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hud" data-testid="battle-hud">
      <div class="basic-info">
        <div class="hud-portrait" aria-hidden="true">
          <span class="hud-initial">{{ initial() }}</span>
          <span class="hud-lv" data-testid="hud-level">{{ view().level }}</span>
        </div>
        <div class="hud-bars">
          <div class="hud-name"><span data-testid="hud-name">{{ view().playerName }}</span> <small>{{ view().jobLabel | translate }}</small></div>
          <div class="bar hp" data-testid="hud-hp" [class.low]="hpPct() < 25">
            <div [style.width.%]="hpPct()" [style.--hp-l]="hpLightness() + '%'"></div>
            <span class="hp-text" data-testid="hud-hp-text">{{ hpText() }}</span>
          </div>
          <div class="hud-exp">
            <div class="bar exp" data-testid="hud-exp"><div [style.width.%]="expPct()"></div></div>
            <span>{{ expText() }}</span>
          </div>
        </div>
      </div>

      <div class="timer-box" data-testid="hud-timer">
        @let time = clock();
        <div class="timer" [class.mvp]="time.mvp" [class.loot]="time.urgent"
          [title]="time.label | translate">{{ time.text }}</div>
      </div>

      @if (bossRows().length) {
        <div class="boss-bar" data-testid="hud-boss-bar">
          @for (boss of bossRows(); track boss.id) {
            @let bossName = boss.nameKey | translate;
            <div class="boss-row" [class.mini]="boss.tier === 'mini'" [attr.data-boss]="boss.id">
              <div class="boss-name">
                <span class="mvp-tag">{{ (boss.tier === 'mvp' ? 'MVP' : 'Jefe') | translate }}</span>
                <span>{{ bossName }}</span>
              </div>
              <div class="boss-segs">
                <div class="bar boss" role="meter" [attr.aria-label]="bossName" aria-valuemin="0"
                  aria-valuemax="100" [attr.aria-valuenow]="boss.percent > 100 ? 100 : boss.percent">
                  <div [style.width.%]="boss.percent"></div>
                </div>
              </div>
            </div>
          }
          @if (hiddenBossCount(); as count) {
            <div class="boss-row mini boss-more">{{ '+{n} jefes más' | translate: { n: count } }}</div>
          }
        </div>
      }

      <div class="hud-chips">
        <span class="chip" data-testid="hud-kills">{{ 'Monstruos' | translate }} {{ view().kills }}</span>
        <span class="chip" data-testid="hud-combo">{{ 'Combo' | translate }} {{ view().combo }}</span>
      </div>

      @if (view().banking) {
        <button type="button" class="bank-btn" data-testid="hud-bank" [disabled]="view().bankCount === 0" (click)="bank.emit()">
          {{ 'Subidas' | translate }} <b>{{ view().bankCount }}</b> <kbd>B</kbd>
        </button>
      }

      <div class="skillbar" data-testid="hud-skillbar">
        @for (skill of view().skills; track skill.id) {
          <span class="skill-slot" [class.ready]="skill.cooldownMs <= 0" [title]="skill.nameKey | translate" [attr.data-testid]="'cd-' + skill.id">
            @if (skill.icon) {
              <img [src]="skill.icon" [alt]="skill.nameKey | translate" />
            } @else {
              <b class="skill-name">{{ skill.nameKey | translate }}</b>
            }
            <i class="cd" [style.--p]="cdProgress(skill)"></i>
            @if (skill.cooldownMs > 0) {
              <span class="cdt">{{ cdSeconds(skill) }}</span>
            }
          </span>
        }
      </div>

      @let fixedSlots = visibleRunItemSlots();
      @if (fixedSlots) {
        @if (fixedSlots.length) {
          <div class="runitems" data-testid="hud-runitems">
            @for (slot of fixedSlots; track slot.slot) {
              @let label = slot.nameKey | translate: slot.nameArgs;
              @switch (slot.state) {
                @case ('filled') {
                  <div class="run-slot" [class]="slot.qualityCls" [attr.data-item]="slot.slot"
                    [attr.data-slot]="slot.slot" [title]="label">
                    @if (slot.icon) { <img [src]="slot.icon" alt="" /> }
                    <span class="lvl">+{{ slot.level }}</span>
                  </div>
                }
                @case ('empty') {
                  <div class="run-slot empty" [attr.data-slot]="slot.slot" [title]="label"><span>+</span></div>
                }
                @case ('pending') {
                  <button class="run-slot empty pending" type="button" [attr.data-slot]="slot.slot"
                    [title]="label" [attr.aria-label]="label" (click)="pickDeity.emit()"><span>!</span></button>
                }
                @case ('locked') {
                  <div class="run-slot empty locked" [attr.data-slot]="slot.slot" [title]="label"><span>🔒</span></div>
                }
              }
            }
          </div>
        }
      } @else if ((view().runItems?.length ?? 0) > 0) {
        <div class="runitems" data-testid="hud-runitems">
          @for (item of view().runItems!; track item.id) {
            <div class="run-slot" [attr.data-item]="item.id" [title]="item.id | translate">
              <img [src]="item.icon" alt="" />
              @if (item.level > 0) {
                <span class="lvl">+{{ item.level }}</span>
              }
            </div>
          }
          @for (i of emptyRunSlots(); track i) {
            <div class="run-slot empty"><span>+</span></div>
          }
        </div>
      }

      @if (view().minimap; as mm) {
        <div class="minimap" data-testid="hud-minimap">
          <div class="ro-title"><span data-testid="minimap-name">{{ mm.areaName }}</span></div>
          <canvas #minimapCanvas class="mm-canvas"></canvas>
          <div class="minimap-coords" data-testid="minimap-coords">({{ mm.coordX }}, {{ mm.coordY }})</div>
          <div class="mm-zoom">
            <button type="button" data-zoom="out" (click)="zoom(-1)">−</button>
            <button type="button" data-zoom="in" (click)="zoom(1)">+</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .hud { position: absolute; inset: 0; pointer-events: none; color: #fff; font-family: inherit; }
      .basic-info { position: absolute; left: 12px; top: 12px; width: 310px; display: flex; align-items: center; }
      .hud-portrait { position: relative; z-index: 1; flex: none; width: 72px; height: 72px; border-radius: 50%;
        background: radial-gradient(circle at 50% 35%, #fff, #dfe7f8 55%, #b3c6ec); border: 2px solid #5b7fd4; box-shadow: 0 0 0 2px #00000040;
        display: grid; place-items: center; }
      .hud-initial { font-size: 30px; font-weight: 900; color: #2f4a8a; }
      .hud-lv { position: absolute; left: 50%; bottom: -7px; transform: translate(-50%); white-space: nowrap; padding: 1px 8px;
        border-radius: 999px; background: #2f4a8a; color: #fff; font-weight: 900; font-size: 13px; }
      .hud-bars { flex: 1; padding: 0 8px 4px 37px; margin-left: -29px; background: var(--hud-panel, rgb(10 16 32 / 72%)); border: 1px solid #5b7fd4; border-radius: 10px; }
      .hud-name { margin: 0 -10px 0 -46px; padding: 3px 10px 3px 46px; background: #2f4a8a; border-bottom: 1px solid #2f4a8a;
        color: #fff; font-weight: 800; font-size: 14px; text-shadow: 1px 1px 0 #1d2d57; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .hud-name small { color: #e3ecff; font-size: 12px; font-weight: 700; margin-left: 6px; }
      .bar { position: relative; background: rgb(0 0 0 / 35%); overflow: hidden; }
      .bar > div { position: absolute; inset: 0; }
      .bar.hp { height: 16px; margin-top: 6px; border-radius: 8px; }
      /* 原作 .bar.hp>div：--hp-l = round(22 + 0.4*k)%，k = hp% */
      .bar.hp > div { background: linear-gradient(90deg, hsl(216 75% calc(var(--hp-l) - 10%)), hsl(212 85% var(--hp-l)) 70%, hsl(206 95% calc(var(--hp-l) + 14%))); }
      .bar.hp.low > div { animation: hp-low 0.7s ease-in-out infinite alternate; }
      @keyframes hp-low { to { filter: brightness(1.35); } }
      .hp-text { position: absolute; inset: 0; display: grid; place-items: center; font-size: 11px; font-weight: 900; text-shadow: 0 1px 0 #000; }
      .hud-exp { display: flex; align-items: center; gap: 5px; margin-top: 4px; color: #4c8aff; font-size: 11px; font-weight: 900; }
      .hud-exp .bar { flex: 1; height: 7px; border-radius: 4px; }
      .bar.exp > div { background: linear-gradient(90deg, #2465d6, #3ea2f2 70%, #8ee0ff); }
      .hud-exp span:last-child { min-width: 36px; text-align: right; color: #e3ecff; font-variant-numeric: tabular-nums; }
      .timer-box { position: absolute; top: 10px; left: 50%; transform: translate(-50%); display: flex; flex-direction: column; align-items: center; gap: 5px; }
      .timer { font-size: 22px; font-weight: 900; letter-spacing: 1px; line-height: 1.15; padding: 1px 20px; border-radius: 16px;
        font-variant-numeric: tabular-nums; color: #4c8aff; background: var(--hud-panel, rgb(10 16 32 / 72%)); border: 1px solid #5b7fd4; }
      .timer.mvp, .timer.loot { color: #c0392b; }
      .timer.loot { animation: loot-tick 1s ease-in-out infinite; }
      @keyframes loot-tick { 50% { transform: scale(1.08); } }
      @media (prefers-reduced-motion: reduce) { .timer.loot { animation: none; } }
      .boss-bar { position: absolute; top: 106px; left: 50%; transform: translateX(-50%);
        width: min(440px, calc(100% - 24px)); text-align: center; display: flex; flex-direction: column; gap: 6px; }
      .boss-name { display: inline-flex; align-items: center; gap: 8px; padding: 3px 12px 4px;
        margin-bottom: 4px; font-size: var(--fs-lg, 16px); font-weight: 900; letter-spacing: .4px;
        text-shadow: 1px 1px 0 #1d2d57, var(--outline, 0 1px 2px #000); }
      .mvp-tag { padding: 0 6px; border-radius: 5px; font-size: var(--fs-xs, 11px);
        background: linear-gradient(#ff6a5a, #b3142a); text-shadow: 0 1px 0 #5a0010; }
      .boss-segs { display: flex; }
      .bar.boss { flex: 1; min-width: 0; height: 14px; border-radius: 8px;
        box-shadow: 0 0 0 2px #fff9, 0 2px 8px #0006, inset 0 1px 2px #0008; }
      .bar.boss > div { background: linear-gradient(90deg, #7e0f20, #d7303e 60%, #ff7a52); }
      .mini .mvp-tag { background: linear-gradient(#ffb15a, #d0620e); }
      .mini .bar.boss { height: 10px; }
      .mini .bar.boss > div { background: linear-gradient(90deg, #8a3a06, #e5781c 60%, #ffb35a); }
      .boss-more { font-size: var(--fs-xs, 11px); color: var(--ro-muted, #6b7ba8); }
      .hud-chips { position: absolute; left: 12px; top: 96px; display: flex; gap: 5px; }
      .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; border-radius: 12px; white-space: nowrap;
        font-size: 12px; font-weight: 800; font-variant-numeric: tabular-nums;
        background: var(--hud-panel, linear-gradient(180deg, rgba(250,251,255,.94), rgba(232,236,246,.92)));
        border: 1px solid var(--ro-border, #6b7ba8); color: var(--ro-text, #24304f);
        box-shadow: var(--hud-shadow, 0 2px 8px rgba(0,0,0,.35), inset 0 1px 0 #fff); }
      .bank-btn { position: absolute; left: 12px; top: 132px; pointer-events: auto; display: inline-flex; align-items: center; gap: 5px;
        white-space: nowrap; font-variant-numeric: tabular-nums; }
      .bank-btn b { min-width: 1.2em; text-align: center; }
      .skillbar { position: absolute; left: 50%; bottom: 12px; transform: translate(-50%); display: flex; align-items: center; gap: 6px;
        padding: 6px; border-radius: 16px; background: var(--hud-panel, rgb(10 16 32 / 72%)); border: 1px solid #5b7fd4; pointer-events: auto; }
      .skill-slot { position: relative; width: 34px; height: 34px; flex: none; overflow: hidden; border-radius: 8px; background: rgb(0 0 0 / 35%); }
      .skill-slot img { display: block; width: 24px; height: 24px; margin: 5px auto; image-rendering: pixelated; }
      .skill-name { display: grid; place-items: center; height: 100%; font-size: 9px; }
      /* 原作 .skill-slot .cd：conic-gradient 剩餘冷卻遮罩 */
      .skill-slot .cd { position: absolute; inset: 0; pointer-events: none;
        background: conic-gradient(transparent calc((1 - var(--p, 0)) * 360deg), #0a0e1e9e 0); }
      .skill-slot.ready .cd { display: none; }
      .skill-slot .cdt { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
        pointer-events: none; color: #fff; font-weight: 900; font-size: 14px; text-shadow: 0 1px 0 #000; }
      .minimap { position: absolute; right: 12px; top: 12px; width: 160px; pointer-events: auto; border-radius: 10px;
        box-shadow: 0 0 0 2px #ffffff59, 0 3px 10px #0006; overflow: hidden; background: #10141f; }
      .minimap .ro-title { font-size: 11px; font-weight: 800; padding: 3px 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #e3ecff; }
      .mm-canvas { display: block; width: 100%; height: auto; aspect-ratio: 1; image-rendering: pixelated; background: #10141f; }
      .minimap-coords { position: absolute; right: 4px; top: 22px; font-weight: 700; color: #e3ecff; font-size: 11px; text-shadow: 0 1px 0 #000; }
      .mm-zoom { position: absolute; right: 4px; bottom: 4px; display: flex; gap: 3px; }
      .mm-zoom button { width: 20px; height: 20px; line-height: 1; border: 1px solid #5b7fd4; border-radius: 5px; background: rgb(10 16 32 / 72%); color: #fff; cursor: pointer; }
      .runitems { position: absolute; left: 50%; bottom: 86px; transform: translate(-50%); display: flex; gap: 4px; pointer-events: auto; }
      .run-slot { position: relative; box-sizing: border-box; width: 32px; height: 32px; border-radius: 9px; display: flex; align-items: center; justify-content: center;
        padding: 0; background: var(--ro-slot, #eef2fa); border: 1px solid var(--ro-slot-border, #6b7ba8); box-shadow: inset 0 1px #fff; }
      .run-slot.empty { background: #ffffff80; border: 1px dashed #a9b4d2; box-shadow: none; }
      .run-slot.empty span { color: #a9b4d2; font-size: 15px; font-weight: 800; }
      .run-slot.r1 { border-color: #3cc25c; }
      .run-slot.r2 { border-color: #4a82e6; }
      .run-slot.r3 { border-color: #a050e0; }
      .run-slot.r4 { border-color: #f08a20; box-shadow: inset 0 1px #fff, 0 0 6px #f08a208c; }
      .run-slot.r5 { border-color: #e0394f; box-shadow: inset 0 1px #fff, 0 0 6px #e0394f8c; }
      .run-slot.empty.pending { cursor: pointer; border: 1px solid #a07ae0; background: #f3ecff; box-shadow: 0 0 6px #a07ae0b3; }
      .run-slot.pending span { color: #7a4fd0; font-size: 17px; font-weight: 900; }
      .run-slot.locked span { font-size: 13px; filter: grayscale(1); opacity: .6; }
      .run-slot img { width: 24px; height: 24px; image-rendering: pixelated; }
      .run-slot .lvl { position: absolute; right: 1px; bottom: 0; font-size: 11px; font-weight: 900; color: #fff; text-shadow: 0 1px 0 #000; }
      @media (max-width: 720px), (max-height: 500px) {
        .runitems { bottom: 72px; gap: 3px; }
        .run-slot { width: 28px; height: 28px; border-radius: 8px; }
        .run-slot img { width: 20px; height: 20px; }
      }
    `,
  ],
})
export class BattleHudComponent {
  readonly view = input.required<BattleHudView>();
  /** 按下累積升級按鈕（原作 `pressBank`）。 */
  readonly bank = output<void>();
  readonly pickDeity = output<void>();

  protected readonly visibleRunItemSlots = computed(() =>
    this.view().runItemSlotViews?.filter((slot) => slot.state !== 'hidden'),
  );

  protected readonly hiddenBossCount = computed(() => {
    const count = this.view().bosses?.length ?? 0;
    return count > MAX_BOSS_ROWS ? count - (MAX_BOSS_ROWS - 1) : 0;
  });

  /** 原作 bosses()/bossFills 依現有生命調整可見頭目的填條。 */
  protected readonly bossRows = computed(() => {
    const bosses = this.view().bosses ?? [];
    const visible = this.hiddenBossCount() ? bosses.slice(0, MAX_BOSS_ROWS - 1) : bosses;
    return visible.map((boss) => ({
      ...boss,
      percent: boss.maxHp > 0 ? Math.max(0, (boss.hp / boss.maxHp) * 100) : 0,
    }));
  });

  /** 原作 timer 優先顯示撿寶期限，其次顯示 MVP 期限。 */
  protected readonly clock = computed(() => {
    const { elapsedMs, mvpEnrageAtMs, lootUntilMs } = this.view();
    const deadline = lootUntilMs ?? mvpEnrageAtMs;
    const total = deadline == null
      ? Math.floor(elapsedMs / 1000)
      : Math.max(0, Math.ceil((deadline - elapsedMs) / 1000));
    const mvp = lootUntilMs == null && mvpEnrageAtMs != null;
    const urgent = lootUntilMs != null || (mvp && total <= 30);
    const label = lootUntilMs != null ? 'Tiempo para recoger el botín' : mvp ? 'Tiempo para vencer al MVP' : '';
    const minutes = String(Math.floor(total / 60)).padStart(2, '0');
    const seconds = String(total % 60).padStart(2, '0');
    return { text: `${minutes}:${seconds}`, mvp, urgent, label };
  });

  private readonly minimapCanvas = viewChild<ElementRef<HTMLCanvasElement>>('minimapCanvas');
  private zoomIndex = 0;
  private readonly minimapImage = new Image();
  private minimapImageUrl = '';

  constructor() {
    effect(() => {
      const mm = this.view().minimap;
      const canvas = this.minimapCanvas()?.nativeElement;
      if (mm && canvas) {
        if (mm.imageUrl && mm.imageUrl !== this.minimapImageUrl) {
          this.minimapImageUrl = mm.imageUrl;
          this.minimapImage.src = mm.imageUrl;
        }
        this.drawMinimap(canvas, mm);
      }
    });
  }

  protected initial(): string {
    const name = this.view().playerName.trim();
    return name ? name[0].toUpperCase() : '?';
  }

  /** 空槽位索引（原作 `df()` 的 `run-slot empty`）。 */
  protected emptyRunSlots(): number[] {
    const v = this.view();
    const filled = v.runItems?.length ?? 0;
    const max = v.runItemMaxSlots ?? 0;
    return Array.from({ length: Math.max(0, max - filled) }, (_, i) => i);
  }

  protected hpPct(): number {
    const v = this.view();
    return v.maxHp > 0 ? Math.max(0, Math.min(100, (v.hp / v.maxHp) * 100)) : 0;
  }

  /** 原作 `--hp-l = round(22 + 0.4*k)`，k = hp%。 */
  protected hpLightness(): number {
    return Math.round(22 + 0.4 * this.hpPct());
  }

  /** 原作 `hp-text = \`\${ceil(hp)} / \${max}\``。 */
  protected hpText(): string {
    const v = this.view();
    return `${Math.ceil(v.hp)} / ${v.maxHp}`;
  }

  protected expPct(): number {
    const v = this.view();
    return v.expNext > 0 ? Math.max(0, Math.min(100, (v.exp / v.expNext) * 100)) : 0;
  }

  /** 原作 `exp-text = (exp/expNext*100).toFixed(1)%`。 */
  protected expText(): string {
    const v = this.view();
    return v.expNext > 0 ? `${((v.exp / v.expNext) * 100).toFixed(1)}%` : '0.0%';
  }

  protected cdProgress(skill: { cooldownMs: number; maxCooldownMs: number }): number {
    return skill.maxCooldownMs > 0 ? Math.max(0, Math.min(1, skill.cooldownMs / skill.maxCooldownMs)) : 0;
  }

  protected cdSeconds(skill: { cooldownMs: number; maxCooldownMs: number }): string {
    return `${Math.ceil(skill.cooldownMs / 1000)}`;
  }

  /** 原作小地圖縮放按鈕（`hx=[1,2,4]`）。 */
  protected zoom(delta: number): void {
    this.zoomIndex = Math.max(0, Math.min(MINIMAP_ZOOMS.length - 1, this.zoomIndex + delta));
    const mm = this.view().minimap;
    const canvas = this.minimapCanvas()?.nativeElement;
    if (mm && canvas) this.drawMinimap(canvas, mm);
  }

  /** 依原作 lR 畫底圖、寶箱（#ffc83c）、Boss（紅／橘）、T3（紫）與玩家（白色三角形）。 */
  private drawMinimap(canvas: HTMLCanvasElement, mm: MinimapView): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.clientWidth || 160;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(size * dpr);
    if (canvas.width !== px) canvas.width = canvas.height = px;
    ctx.clearRect(0, 0, px, px);

    const zoom = MINIMAP_ZOOMS[this.zoomIndex] ?? 1;
    const view = (Math.min(mm.width, mm.height) || 1) / zoom;
    const tx = Math.max(0, Math.min(mm.playerX - view / 2, mm.width - view));
    const ty = Math.max(0, Math.min(mm.playerY - view / 2, mm.height - view));
    const toX = (x: number): number => ((x - tx) / view) * px;
    const toY = (y: number): number => ((y - ty) / view) * px;

    // 底圖（原作 e.map.minimap）
    if (this.minimapImage.complete && this.minimapImage.naturalWidth) {
      const iw = this.minimapImage.naturalWidth;
      const ih = this.minimapImage.naturalHeight;
      ctx.imageSmoothingEnabled = zoom === 1;
      ctx.drawImage(this.minimapImage, (tx / mm.width) * iw, (ty / mm.height) * ih, (view / mm.width) * iw, (view / mm.height) * ih, 0, 0, px, px);
    }

    // 寶箱（原作 #ffc83c 方塊）
    for (const chest of mm.chests) {
      const x = toX(chest.x);
      const y = toY(chest.y);
      const w = 6.5 * dpr;
      const h = 5 * dpr;
      ctx.fillStyle = '#ffc83c';
      ctx.strokeStyle = '#5a3a12';
      ctx.beginPath();
      ctx.rect(x - w / 2, y - h / 2, w, h);
      ctx.fill();
      ctx.stroke();
    }

    // Boss / T3
    ctx.lineWidth = 1.2 * dpr;
    ctx.strokeStyle = '#1d2d57';
    for (const dot of mm.dots) {
      const x = toX(dot.x);
      const y = toY(dot.y);
      const radius = dot.kind === 't3' ? 6 * dpr : 4 * dpr;
      ctx.fillStyle = dot.kind === 'mvp' ? '#ff2a2a' : dot.kind === 'mini' ? '#ff9a2e' : '#b06bff';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 玩家白色三角形
    const px2 = toX(mm.playerX);
    const py = toY(mm.playerY);
    const angle = Math.atan2(mm.facingY, mm.facingX);
    const a = 6 * dpr;
    ctx.save();
    ctx.translate(px2, py);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(a, 0);
    ctx.lineTo(-a * 0.7, -a * 0.65);
    ctx.lineTo(-a * 0.35, 0);
    ctx.lineTo(-a * 0.7, a * 0.65);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#c0182a';
    ctx.lineWidth = 1.5 * dpr;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
