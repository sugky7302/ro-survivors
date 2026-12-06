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
    <div id="hud" class="hud" data-testid="battle-hud">
      <div id="basic-info" class="basic-info">
        <div class="hud-portrait" aria-hidden="true">
          @if (view().portraitUrl; as portrait) {
            <img id="hud-portrait" class="hud-portrait-img" [src]="portrait" alt="" />
          } @else {
            <span class="hud-initial">{{ initial() }}</span>
          }
          <span class="hud-lv" data-testid="hud-level">Lv <b id="lv">{{ view().level }}</b></span>
        </div>
        <div class="hud-bars">
          <div id="hud-name" class="hud-name"><span data-testid="hud-name">{{ view().playerName }}</span> <small>{{ view().jobLabel | translate }}</small></div>
          <div class="bar hp" data-testid="hud-hp" [class.low]="hpPct() < 25">
            <div [style.width.%]="hpPct()" [style.--hp-l]="hpLightness() + '%'"></div>
            <span class="hp-text" data-testid="hud-hp-text">{{ hpText() }}</span>
          </div>
          <div class="hud-exp">
            <span>EXP</span>
            <div class="bar exp" data-testid="hud-exp"><div [style.width.%]="expPct()"></div></div>
            <span>{{ expText() }}</span>
          </div>
        </div>
      </div>

      <div id="timer-box" class="timer-box" data-testid="hud-timer">
        @let time = clock();
        <div id="timer" class="timer" [class.mvp]="time.mvp" [class.loot]="time.urgent"
          [title]="time.label | translate">{{ time.text }}</div>
        <div class="hud-chips">
          <span class="chip" id="kills" data-testid="hud-kills">☠ {{ view().kills }}</span>
          <span class="chip" id="zeny" data-testid="hud-zeny">
            @if (view().zenyIcon; as zIcon) {
              <img id="zeny-icon" [src]="zIcon" alt="" />
            }
            <span id="zeny-text">{{ view().zeny ?? 0 }} z</span>
            @if (view().chestCost != null) {
              <small id="chest-cost">{{ 'cofre {n} z' | translate: { n: view().chestCost! } }}</small>
            }
          </span>
        </div>
        @if (view().weatherLabel; as weather) {
          <div id="weather" data-testid="hud-weather">{{ weather }}</div>
        }
        @if (view().banking) {
          <button type="button" id="bank-btn" class="ro-btn small bank-btn" data-testid="hud-bank" [disabled]="view().bankCount === 0" (click)="bank.emit()">
            {{ 'Subidas' | translate }} <b>{{ view().bankCount }}</b> <kbd class="desktop-only">B</kbd>
          </button>
        }
      </div>

      @if (view().playerBar; as pb) {
        <div id="player-bar" class="player-bar" data-testid="hud-player-bar"
          [style.left.px]="pb.x" [style.top.px]="pb.y"
          [style.transform]="'translate(-50%, 0) scale(' + pb.scale + ')'">
          <div class="pb-fill" [class.low]="pb.hpRatio < 0.25" [style.width.%]="pb.hpRatio * 100"></div>
        </div>
      }

      @if (bossRows().length) {
        <div id="boss-bar" class="boss-bar" data-testid="hud-boss-bar">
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

      <div id="skillbar" class="skillbar" data-testid="hud-skillbar">
        @for (skill of view().skills; track skill.id) {
          <div class="skill-slot" [class.basic]="skill.isBasic" [class.passive]="skill.isPassive"
            [class.ready]="isSkillReady(skill)" [title]="skill.nameKey | translate" [attr.data-testid]="'cd-' + skill.id">
            @if (skill.icon) {
              <img [src]="skill.icon" [alt]="skill.nameKey | translate" />
            } @else {
              <b class="skill-name">{{ skill.nameKey | translate }}</b>
            }
            @if (!skill.isPassive) {
              <i class="cd" [style.--p]="cdProgress(skill)"></i>
              @if (skill.cooldownMs >= 950) {
                <span class="cdt">{{ cdSeconds(skill) }}</span>
              }
            }
            @if (skill.level != null) {
              <span class="lvl">{{ skill.level }}</span>
            }
          </div>
          @if (skill.isBasic) {
            <div class="slot-sep" aria-hidden="true"></div>
          }
        }
        @for (idx of emptySkillSlots(); track idx) {
          <div class="skill-slot empty" data-testid="skill-empty" [title]="'Hueco libre' | translate"><span>+</span></div>
        }
      </div>

      @let fixedSlots = visibleRunItemSlots();
      @if (fixedSlots) {
        @if (fixedSlots.length) {
          <div id="runitems" class="runitems" data-testid="hud-runitems">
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
            <button type="button" id="run-stats-btn" class="run-stats-btn" data-testid="hud-run-stats"
              [title]="('Estadísticas de la partida' | translate) + ' (C)'"
              [attr.aria-label]="'Estadísticas de la partida' | translate"
              (click)="runStats.emit()">
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="2" y="3" width="12" height="2" rx="1"/><rect x="2" y="7" width="9" height="2" rx="1"/><rect x="2" y="11" width="11" height="2" rx="1"/></svg>
            </button>
          </div>
        }
      } @else if ((view().runItems?.length ?? 0) > 0) {
        <div id="runitems" class="runitems" data-testid="hud-runitems">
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
        <div id="minimap" class="minimap ro-window" data-testid="hud-minimap">
          <div class="ro-title">
            <span id="minimap-name" data-testid="minimap-name">{{ mm.areaName }}</span>
            <span id="minimap-coords" data-testid="minimap-coords"> ({{ mm.coordX }}, {{ mm.coordY }})</span>
          </div>
          <canvas #minimapCanvas class="mm-canvas"></canvas>
          <button type="button" id="dps-toggle" class="ro-btn small" data-testid="hud-dps-toggle"
            [class.on]="view().dpsOpen"
            [title]="('Daño de la partida' | translate) + ' (K)'"
            [attr.aria-label]="'Daño de la partida' | translate"
            (click)="toggleDps.emit()">
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><rect x="2" y="8" width="3" height="6" rx="1"/><rect x="6.5" y="3" width="3" height="11" rx="1"/><rect x="11" y="6" width="3" height="8" rx="1"/></svg>
          </button>
          <div class="mm-zoom">
            <button type="button" class="ro-btn small" data-zoom="out" (click)="zoom(-1)">−</button>
            <button type="button" class="ro-btn small" data-zoom="in" (click)="zoom(1)">+</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .hud { position: absolute; inset: 0; pointer-events: none; color: #fff; font-family: inherit; }
      @media (min-width: 1280px) and (min-height: 760px) { .hud { --ui: 1.15; } }
      @media (min-width: 1600px) and (min-height: 880px) { .hud { --ui: 1.35; } }
      @media (min-width: 2200px) and (min-height: 1200px) { .hud { --ui: 1.55; } }
      @media (min-width: 2800px) and (min-height: 1500px) { .hud { --ui: 1.85; } }
      .hud > *:not(.player-bar) { zoom: var(--ui); }
      .hud-bars, .timer, .chip, .skillbar { background: var(--hud-panel); border: 1px solid var(--ro-border); box-shadow: var(--hud-shadow); }
      .basic-info { position: absolute; left: 12px; top: 12px; width: 310px; display: flex; align-items: center; }
      .hud-portrait { position: relative; z-index: 1; flex: none; width: 72px; height: 72px; border-radius: 50%;
        background: radial-gradient(circle at 50% 35%, #fff, #dfe7f8 55%, #b3c6ec); border: 2px solid var(--ro-blue-1);
        box-shadow: 0 0 0 2px #fff, 0 3px 8px #0006, inset 0 -6px 12px #3a559a40; display: grid; place-items: center; }
      .hud-portrait-img { display: block; width: 100%; height: 100%; border-radius: 50%; image-rendering: pixelated; }
      .hud-initial { font-size: 30px; font-weight: 900; color: #2f4a8a; }
      .hud-lv { position: absolute; left: 50%; bottom: -7px; transform: translate(-50%); white-space: nowrap; padding: 1px 8px;
        border-radius: 9px; font-size: var(--fs-xs); font-weight: 800; color: #fff;
        background: linear-gradient(#8fb0ee, #4d6fbf); border: 1px solid #2f4a8a; text-shadow: 1px 1px 0 #1d2d57;
        box-shadow: 0 0 0 1px #fff, 0 2px 4px #00000059; }
      .hud-lv b { font-size: var(--fs-md); font-weight: 900; }
      .hud-bars { flex: 1; min-width: 0; padding: 0 10px 7px 46px; margin-left: -36px; border-left: none; border-radius: 0 12px 12px 0; overflow: hidden; }
      .hud-name { margin: 0 -10px 0 -46px; padding: 3px 10px 3px 46px; background: var(--ro-title);
        border-bottom: 1px solid #2f4a8a; color: #fff; font-weight: 800; font-size: var(--fs-md);
        text-shadow: 1px 1px 0 #1d2d57; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .hud-name small { color: #e3ecff; font-size: var(--fs-sm); font-weight: 700; margin-left: 4px; }
      .bar { position: relative; background: rgb(0 0 0 / 35%); overflow: hidden; }
      .bar > div { position: absolute; inset: 0; }
      .bar.hp { height: 16px; margin-top: 6px; border-radius: 8px; }
      .bar.hp > div { background: linear-gradient(90deg, hsl(216 75% calc(var(--hp-l) - 10%)), hsl(212 85% var(--hp-l)) 70%, hsl(206 95% calc(var(--hp-l) + 14%))); }
      .bar.hp.low > div { animation: hp-low 0.7s ease-in-out infinite alternate; }
      @keyframes hp-low { to { filter: brightness(1.35); } }
      .hp-text { position: absolute; inset: 0; display: grid; place-items: center; font-size: 11px; font-weight: 900; text-shadow: 0 1px 0 #000; }
      .hud-exp { display: flex; align-items: center; gap: 5px; margin-top: 4px; color: var(--ro-blue-2); font-size: var(--fs-xs); font-weight: 900; }
      .hud-exp .bar { flex: 1; height: 7px; border-radius: 4px; }
      .bar.exp > div { background: linear-gradient(90deg, #2465d6, #3ea2f2 70%, #8ee0ff); }
      .hud-exp span:last-child { min-width: 36px; text-align: right; color: var(--ro-text); font-variant-numeric: tabular-nums; }
      .timer-box { position: absolute; top: 10px; left: 50%; transform: translate(-50%); display: flex; flex-direction: column; align-items: center; gap: 5px; color: var(--ro-text); }
      .timer { font-size: var(--fs-2xl); font-weight: 900; letter-spacing: 1px; line-height: 1.15; padding: 1px 20px; border-radius: 16px;
        font-variant-numeric: tabular-nums; color: var(--ro-blue-3); text-shadow: 0 1px 0 #fff; }
      .timer.mvp, .timer.loot { color: #c0392b; }
      .timer.loot { animation: loot-tick 1s ease-in-out infinite; }
      @keyframes loot-tick { 50% { transform: scale(1.08); } }
      @media (prefers-reduced-motion: reduce) { .timer.loot { animation: none; } }
      #weather { font-size: var(--fs-sm); font-weight: 700; color: #d8e2ff; text-shadow: var(--outline); }
      .player-bar { position: absolute; width: 52px; height: 7px; padding: 1px; box-sizing: border-box;
        background: rgb(16 19 28 / 85%); transform-origin: center top; zoom: 1 !important; }
      .pb-fill { position: relative; height: 100%; background: #2fd04a; }
      .pb-fill.low { background: #e8402c; }
      .pb-fill::after { content: ''; position: absolute; inset: 0 0 auto 0; height: 2px; background: rgb(255 255 255 / 35%); }
      .boss-bar { position: absolute; top: 106px; left: 50%; transform: translateX(-50%); width: min(440px, calc(100% - 24px)); text-align: center; display: flex; flex-direction: column; gap: 6px; }
      .boss-name { display: inline-flex; align-items: center; gap: 8px; padding: 3px 12px 4px; margin-bottom: 4px; font-size: var(--fs-lg); font-weight: 900; text-shadow: 1px 1px 0 #1d2d57, var(--outline); }
      .mvp-tag { padding: 0 6px; border-radius: 5px; font-size: var(--fs-xs); background: linear-gradient(#ff6a5a, #b3142a); text-shadow: 0 1px 0 #5a0010; }
      .boss-segs { display: flex; }
      .bar.boss { flex: 1; height: 14px; border-radius: 8px; box-shadow: 0 0 0 2px #fff9, 0 2px 8px #0006, inset 0 1px 2px #0008; }
      .bar.boss > div { background: linear-gradient(90deg, #7e0f20, #d7303e 60%, #ff7a52); }
      .mini .mvp-tag { background: linear-gradient(#ffb15a, #d0620e); }
      .mini .bar.boss { height: 10px; }
      .mini .bar.boss > div { background: linear-gradient(90deg, #8a3a06, #e5781c 60%, #ffb35a); }
      .boss-more { font-size: var(--fs-xs); color: var(--ro-muted); }
      .hud-chips { display: flex; gap: 5px; }
      .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; border-radius: 12px; white-space: nowrap;
        font-size: var(--fs-md); font-weight: 800; font-variant-numeric: tabular-nums; color: var(--ro-text); }
      #zeny { color: var(--ro-blue-2); }
      #zeny img { width: 14px; height: 14px; image-rendering: pixelated; }
      #zeny small { color: var(--ro-muted); font-size: var(--fs-xs); font-weight: 700; margin-left: 2px; padding-left: 6px; border-left: 1px solid var(--ro-line); }
      .bank-btn { pointer-events: auto; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; font-variant-numeric: tabular-nums; margin: 0; }
      .bank-btn b { min-width: 1.2em; text-align: center; }
      .skillbar { position: absolute; left: 50%; bottom: 12px; transform: translate(-50%); display: flex; align-items: center; gap: 6px; padding: 6px; border-radius: 16px; pointer-events: auto; }
      .skill-slot { position: relative; width: 46px; height: 46px; flex: none; overflow: hidden; display: flex; align-items: center; justify-content: center;
        background: var(--ro-slot); border: 1px solid var(--ro-slot-border); border-radius: 12px; box-shadow: inset 0 1px #fff, 0 1px 2px #0003; }
      .skill-slot.ready { box-shadow: inset 0 0 0 1px #8fd0ff, 0 0 6px #8fd0ffb3, 0 1px 2px #0003; }
      .skill-slot.basic { border-color: var(--ro-blue-2); background: linear-gradient(#f3f7ff, #d3e0f8); border-radius: 50%; }
      .skill-slot.passive { border-color: #6fa8cf; background: linear-gradient(#f4faff, #dbecf8); }
      .skill-slot.empty { background: #ffffff80; border: 1px dashed #a9b4d2; box-shadow: none; }
      .skill-slot.empty span { color: #a9b4d2; font-size: 18px; font-weight: 800; }
      .slot-sep { width: 1px; align-self: stretch; margin: 4px 2px; background: linear-gradient(transparent, var(--ro-slot-border), transparent); }
      .skill-slot img { display: block; width: 32px; height: 32px; image-rendering: pixelated; }
      .skill-name { display: grid; place-items: center; height: 100%; font-size: 9px; color: var(--ro-text); }
      .skill-slot .cd { position: absolute; inset: 0; pointer-events: none; background: conic-gradient(transparent calc((1 - var(--p, 0)) * 360deg), #0a0e1e9e 0); }
      .skill-slot.ready .cd { display: none; }
      .skill-slot .cdt { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; color: #fff; font-weight: 900; font-size: 14px; text-shadow: 0 1px 0 #000; }
      .skill-slot .lvl { position: absolute; right: 2px; bottom: 2px; min-width: 13px; padding: 0 3px; border-radius: 6px; text-align: center;
        font-size: var(--fs-xs); font-weight: 900; line-height: 13px; color: #fff; background: #3b5598e6; box-shadow: 0 0 0 1px #fff; }
      .minimap { position: absolute; right: 12px; top: 12px; width: 160px; pointer-events: auto; border-radius: 10px; box-shadow: 0 0 0 2px #ffffff59, 0 3px 10px #0006; overflow: hidden; background: #10141f; }
      .minimap .ro-title { background: var(--ro-title); font-size: var(--fs-xs); font-weight: 800; padding: 3px 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #fff; text-shadow: 1px 1px 0 #1d2d57; }
      .minimap .ro-title::before { display: none; }
      #minimap-coords { font-weight: 700; color: #e3ecff; }
      .mm-canvas { display: block; width: 100%; height: auto; aspect-ratio: 1; image-rendering: pixelated; background: #10141f; }
      .mm-zoom { position: absolute; right: 4px; bottom: 4px; display: flex; gap: 3px; }
      #dps-toggle { position: absolute; left: 4px; bottom: 4px; pointer-events: auto; }
      #dps-toggle svg { display: block; margin: auto; fill: currentColor; }
      #dps-toggle.on { border-color: var(--ro-blue-1); color: var(--ro-blue-2); }
      .mm-zoom .ro-btn, #dps-toggle { margin: 0; padding: 0; width: 22px; height: 22px; line-height: 1; font-size: 14px; border-radius: 7px; box-shadow: 0 1px 2px #0000004d; opacity: .9; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
      .runitems { position: absolute; left: 50%; bottom: 86px; transform: translate(-50%); display: flex; gap: 4px; pointer-events: auto; }
      .run-slot, .run-stats-btn { position: relative; box-sizing: border-box; width: 32px; height: 32px; border-radius: 9px; display: flex; align-items: center; justify-content: center;
        padding: 0; background: var(--ro-slot); border: 1px solid var(--ro-slot-border); box-shadow: inset 0 1px #fff; }
      .run-slot.empty { background: #ffffff80; border: 1px dashed #a9b4d2; box-shadow: none; }
      .run-slot.empty span { color: #a9b4d2; font-size: 15px; font-weight: 800; }
      .run-slot.r1 { border-color: #3cc25c; } .run-slot.r2 { border-color: #4a82e6; } .run-slot.r3 { border-color: #a050e0; }
      .run-slot.r4 { border-color: #f08a20; box-shadow: inset 0 1px #fff, 0 0 6px #f08a208c; }
      .run-slot.r5 { border-color: #e0394f; box-shadow: inset 0 1px #fff, 0 0 6px #e0394f8c; }
      .run-slot.empty.pending { cursor: pointer; border: 1px solid #a07ae0; background: #f3ecff; box-shadow: 0 0 6px #a07ae0b3; }
      .run-slot.pending span { color: #7a4fd0; font-size: 17px; font-weight: 900; }
      .run-slot.locked span { font-size: 13px; filter: grayscale(1); opacity: .6; }
      .run-slot img { width: 24px; height: 24px; image-rendering: pixelated; }
      .run-slot .lvl { position: absolute; right: 1px; bottom: 0; font-size: 11px; font-weight: 900; color: #fff; text-shadow: 0 1px 0 #000; }
      .run-stats-btn { margin-left: 4px; cursor: pointer; color: var(--ro-blue-2); background: linear-gradient(#f3f7ff, #d3e0f8); border-color: var(--ro-blue-1); }
      .run-stats-btn svg { display: block; fill: currentColor; }
      @media (max-width: 720px), (max-height: 500px) {
        .basic-info { width: 222px; left: 8px; top: 8px; }
        .hud-portrait { width: 58px; height: 58px; }
        .hud-lv { padding: 0 6px; bottom: -6px; }
        .hud-lv b { font-size: var(--fs-xs); }
        .hud-bars { padding: 0 8px 4px 37px; margin-left: -29px; }
        .hud-name { font-size: var(--fs-sm); margin: 0 -8px 0 -37px; padding: 2px 8px 2px 37px; }
        .hud-name small { font-size: var(--fs-xs); }
        .bar.hp { height: 14px; }
        .hud-exp { margin-top: 3px; }
        .minimap { top: max(8px, env(safe-area-inset-top)); right: max(10px, env(safe-area-inset-right)); width: 112px; }
        .minimap .ro-title { padding: 2px 6px; }
        .mm-zoom .ro-btn { width: 20px; height: 20px; font-size: 13px; }
        #dps-toggle { display: none; }
        .timer-box { top: calc(max(8px, env(safe-area-inset-top)) + 136px); right: max(10px, env(safe-area-inset-right)); left: auto; width: 112px; transform: none; align-items: stretch; gap: 4px; }
        .timer { text-align: center; padding: 0; font-size: var(--fs-xl); }
        .hud-chips { flex-direction: column; align-items: stretch; gap: 3px; }
        .hud-chips .chip { justify-content: center; text-align: center; }
        #zeny { display: grid; grid-template-columns: auto auto; justify-content: center; align-items: center; column-gap: 4px; }
        #zeny #chest-cost { grid-column: 1 / -1; text-align: center; margin-left: 0; padding-left: 0; border-left: none; }
        #weather { text-align: center; font-size: var(--fs-xs); line-height: 1.2; }
        .runitems { bottom: 72px; gap: 3px; }
        .run-slot, .run-stats-btn { width: 28px; height: 28px; border-radius: 8px; }
        .run-slot img { width: 20px; height: 20px; }
      }
      @media (max-width: 440px) {
        .basic-info { width: calc(100vw - 140px); min-width: 168px; }
        .hud-bars { padding-right: 6px; }
        .hud-exp span:last-child { min-width: 28px; }
      }
    `,
  ],
})
export class BattleHudComponent {
  readonly view = input.required<BattleHudView>();
  /** 按下累積升級按鈕（原作 `pressBank`）。 */
  readonly bank = output<void>();
  readonly pickDeity = output<void>();
  /** 點擊小地圖左下 DPS 切換鈕（原作 `#dps-toggle`）。 */
  readonly toggleDps = output<void>();
  /** 點擊局內道具列右側統計鈕（原作 `#run-stats-btn`）。 */
  readonly runStats = output<void>();

  /** 底部技能列未填滿的空格索引（原作 `_C()` 補齊至 `maxSkills` 的 `+` 格）。 */
  protected readonly emptySkillSlots = computed(() => {
    const v = this.view();
    const max = v.maxSkills ?? 4;
    const nonBasicCount = v.skills.filter((s) => !s.isBasic).length;
    return Array.from({ length: Math.max(0, max - nonBasicCount) }, (_, i) => i);
  });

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

  /** 原作 `cdFraction() === 0`：基本攻擊於無目標 150ms 重試期視為就緒，避免圖示出現半片冷卻陰影。 */
  protected isSkillReady(skill: { isBasic?: boolean; cooldownMs: number }): boolean {
    return skill.cooldownMs <= 0 || (Boolean(skill.isBasic) && skill.cooldownMs <= 150);
  }

  protected cdProgress(skill: { isBasic?: boolean; cooldownMs: number; maxCooldownMs: number }): number {
    if (this.isSkillReady(skill)) return 0;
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
