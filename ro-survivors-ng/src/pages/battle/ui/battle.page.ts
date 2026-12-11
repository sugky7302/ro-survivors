import { BattleArenaCanvasComponent, type BattleArenaSession } from '@widgets/battle-arena';
import { pageDamageNumberOptions } from '../lib/damage-numbers/page-damage-number-options';
import { buildIncomingDamageView } from '../model/incoming-damage-view';
import {
  battleChestCost,
  type BattleEndlessState,
  type BattleEvent,
  type BattleInitConfig,
  BattlePhase,
  type BattlePickerChoice,
  BattlePickerChoiceKind,
  type BattlePickerState,
  BattlePickupKind,
  type BattleSimulator,
  type BattleSkillDamageEntry,
  type BattleSkillTooltipStats,
  type BattleState,
  type BattleSummary,
  formatAttackSpeedTotal,
  formatCriticalYield,
  formatDoubleCastYield,
  getActiveSkillSpec,
  hasAutoChestChoice,
  pickerChoiceFlags,
  SKILL_DEITY_RULE,
  type StoryController,
} from '@widgets/battle-arena';
import { readProgressValue } from '@entities/save-game';
import { ChatLog } from '@entities/chat-log';
import type { CheatCommand } from '@features/cheat-commands';
import { ChatLogComponent } from '@widgets/chat-log';
import { battleChatSkill, recordBattleChat } from '../model/battle-chat-log';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  composePaperdollLayers,
  resolveManifestItemIconUrl,
  resolveManifestIconUrl,
  type AssetManifest,
  type PaperdollEquipmentLook,
} from '@shared/lib/assets';
import { CharacterRepository, type Character, type CharacterLook, BASE_LEVEL_CAP, JOB_LEVEL_CAP, baseExperienceToNext, characterJob, jobExperienceToNext, normalizeCharacter, overflowCriticalMultiplier, overflowOutcomes, statBudget } from '@entities/character';
import { ACHIEVEMENT_STORAGE_KEY, activeAchievementPerks, completedAchievements, normalizeAchievements, type AchievementProgress } from '@entities/achievement';
import type { DifficultyPace } from '@entities/difficulty';
import { getRarityByIndex } from '@entities/item';
import { getMonster, MonsterTier } from '@entities/monster';
import { getJob, getStartSkill } from '@entities/job';
import { petSpriteId } from '@entities/pet';
import { BOSS_TREE_RULES, bossSnapshotCompatibility, canCaptureRun, resolveRunReturnHub, type RunSnapshotV1 } from '@entities/run-session';
import {
  formatSkillTooltipStats,
  getSkill,
  getSkillCountUnit,
  getSkillTags,
  SkillType,
  type SkillTooltipData,
  type SkillTooltipRow,
} from '@entities/skill';
import {
  findLocalTowerReplay,
  removeOutdatedTowerReplays,
  nextTowerSpeed,
  readTowerSpeed,
  saveLocalTowerReplay,
  writeTowerSpeed,
  type LocalTowerReplay,
  type TowerDemoSpeed,
  type TowerSpeed,
} from '@entities/tower';
import { DifficultyRepository } from '@features/difficulty';
import { RunProgress, StoryRewardComponent, storyPromotions, storyWeaponIds, type StoryRewardChoice } from '@features/run-progress';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { formatLocale, TranslatePipe, TranslateService, type TranslationArgs, type Translator } from '@shared/lib/i18n';
import { OverlayService, RoWindowComponent, RoButtonDirective } from '@shared/ui';
import { OptionsComponent } from '@widgets/options';
import { CELL_SIZE } from '@shared/lib/world-renderer';
import { battleConfig, battleRewards } from '../model/battle-entry';
import {
  buildDropRevealItemView,
  buildHudBosses,
  buildRunItemHudView,
  buildSummaryDps,
  buildSummaryLootItems,
  resolveBattleAreaName,
} from '../model/battle-view-builders';
import { buildGearEffectBadges } from '../model/gear-effects/gear-effect-hud';
import { buildPlayerStatusHud } from '../model/player-status-hud';
import { buildChestSlots } from '../model/progression/chest-slots.rules';
import { buildPickerSkillSlots, pickerProgressLevel, resolvePickerCardIcon } from '../model/progression/picker-view.rules';
import { minimapGridCoord, minimapFindArea, minimapAreaCoord, SUNKEN_STORY_AREAS } from '../model/minimap.rules';
import type { BattleScene } from '@widgets/battle-arena';
import { loadBattlePaperdollAppearance } from '@widgets/battle-arena';
import { nextBattleSpeed, readCompactDrops, writeCompactDrops, type BattleShortcutToggle } from '../model/battle-shortcuts';
import { BattleShortcutsComponent } from './battle-shortcuts.component';
import { DemoBarComponent } from './demo-bar.component';
import { LevelUpPickerComponent, type PickerChoiceView, type PickerView } from '@widgets/level-up-picker';
import {
  BattleStatWindowComponent, type BattleAttackSpeedRowView, type BattleStatRowView, type BattleStatWindowView,
} from '@widgets/battle-stat-window';
import { BattleHudComponent, type BattleHudView } from '@widgets/battle-hud';
import {
  DropRevealComponent,
  type DropRevealItemView,
  type DropRevealView,
} from '@widgets/drop-reveal';
import { DpsMeterComponent, buildDpsViewFromEntries, type DpsView } from '@widgets/dps-meter';
import { PauseSummaryComponent, type PauseSummaryView } from '@widgets/pause-summary';
import { PlayerPreferencesRepository } from '@entities/player-settings';
import { formatSkillTooltipUpgrades } from '../model/progression/upgrade-text';
import { pickerSkillEffects } from '../model/progression/picker-effect-rows';
import {
  dpsMemoryValue,
  dpsToggleNext,
  newRunSettleId,
  shouldAutoPause,
  shouldUpdateDps,
  towerContinueQueryParams,
  towerHudScoreText,
} from '../model/index';
import { PASSIVE_SKILL_SPECS } from '@entities/skill';

/** 面板在一般關卡顯示本局速度及自動選取狀態。 */
interface BattleShortcutView {
  readonly speed: DifficultyPace;
  readonly autoPick: boolean;
  readonly autoChest: boolean;
  readonly autoDeity: boolean;
  readonly dead: boolean;
}
/** HUD 更新間隔（ms）。原作每幀比對後更新 DOM；這裡以 10 Hz 節流 signals。 */
const HUD_INTERVAL_MS = 100;
/** 角色資訊視窗開啟時重算分項的間隔（毫秒）。 */
const STAT_VIEW_INTERVAL_MS = 500;
/** DPS 面板開關的本機鍵，原作 `px="ro-survivors.dps-open"`。 */
const DPS_OPEN_KEY = 'ro-survivors.dps-open';

/** 戰鬥頁面（路由 'battle'，由 t24 登記）。 */
@Component({
  selector: 'app-battle',
  imports: [BattleArenaCanvasComponent, ChatLogComponent, LevelUpPickerComponent, BattleHudComponent, DropRevealComponent, DpsMeterComponent, PauseSummaryComponent, OptionsComponent, RoWindowComponent, RoButtonDirective, StoryRewardComponent, DemoBarComponent, BattleShortcutsComponent, TranslatePipe, BattleStatWindowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="battle-root">
      <battle-arena-canvas />
      @if (!sceneVisible() && !error()) {
        <div class="battle-loading" role="status">{{ 'battle.loading' | translate }}</div>
      }
      @if (touchDevice()) {
        <button
          type="button"
          class="tc-btn tc-pause"
          data-nosound="touch-ui"
          [attr.aria-label]="'battle.pause.title' | translate"
          (click)="touchPause()"
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/>
            <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/>
          </svg>
        </button>
      }
      <battle-hud #hud class="battle-hud" [class.dps-open]="showDps()" [view]="hudView()" (bank)="pressBank()" (pickDeity)="pickDeity()" (toggleDps)="toggleDps()" (toggleStats)="toggleStatsWindow()">
        @if (sceneVisible() && shortcutView(); as shortcuts) {
          <battle-shortcuts battleHudControls [speed]="shortcuts.speed" [toggles]="shortcutToggles()"
            [disabled]="shortcuts.dead" (speedChanged)="cycleBattleSpeed()" (toggled)="toggleBattleShortcut($event)" />
        }
        @if (showDps()) {
          <dps-meter battleHudDps class="dps-meter" [view]="dpsView()" />
        }
        <!-- 使用者 2026-12-08：角色資訊視窗（左上角血量面板下方的小按鈕或快捷鍵 C 開關）。 -->
        @if (statView(); as stats) {
          <battle-stat-window battleHudStats class="battle-stats-panel" [view]="stats" (close)="closeStatsWindow()" />
        }
      </battle-hud>
      @if (sceneVisible() && !activeReplay()) {
        <ro-chat-log class="in-battle" (command)="applyChatCommand($event)"
          (composerFocus)="focusBattleChat()" />
      }
      <div class="battle-announcements">
        <div id="announce" role="status" [class.show]="hordeAnnouncement()"
          [attr.aria-hidden]="hordeAnnouncement() ? null : 'true'">
          {{ 'battle.ui.hordeSurrounded' | translate }}
        </div>
        <div id="chest-cost-notice" role="status" [class.show]="chestCostNotice()">
          @if (chestCostNotice(); as amounts) {
            {{ 'battle.chest.insufficientZeny' | translate: amounts }}
          }
        </div>
      </div>
      @if (endlessView(); as tower) {
        <aside id="endless-hud" class="endless-hud">
          <div class="eh-row">
            <strong>{{ 'battle.ui.floorN' | translate: { n: tower.floor } }}</strong>
            <span class="eh-time">{{ formatClock(tower.timeLeftMs) }}</span>
            <span class="eh-score">{{ towerScoreText(tower) }}</span>
            @if (!activeReplay()) {
              <button
                type="button"
                id="speed-btn"
                class="eh-speed"
                [class.on]="towerSpeed() > 1"
                (click)="cycleTowerSpeed()"
              >
                ×{{ towerSpeed() }}
              </button>
            }
          </div>
          @if (!tower.isMvpFloor && tower.quota > 0) {
            <div class="eh-quota">
              <div class="eh-bar"><i [style.width.%]="quotaPct(tower)"></i></div>
              <span>{{ tower.floorScore }} / {{ tower.quota }}</span>
            </div>
          }
          @if (tower.announcementKey) {
            <div class="eh-announce">{{ tower.announcementKey | translate: towerAnnouncementArgs(tower.announcementArgs) }}</div>
          }
        </aside>
        @if (tower.combo >= 2) {
          <aside id="endless-combo" class="endless-combo">
            <b>{{ tower.combo }}</b>
            <span>×{{ tower.comboMult.toFixed(1) }}</span>
          </aside>
        }
      }
      @if (activeReplay(); as demo) {
        <battle-demo-bar
          [replay]="demo"
          [tick]="replayTick()"
          [totalTicks]="demo.totalTicks"
          [playing]="replayPlaying()"
          [speed]="replaySpeed()"
          (togglePlay)="toggleReplayPlay()"
          (seek)="seekReplay($event)"
          (speedChange)="setReplaySpeed($event)"
          (exit)="backToTown()"
        />
      }
      @if (quest(); as objective) {
        <aside class="story-quest">
          <strong>{{ objective.key | translate: { n: objective.n, time: objective.time, mvp: translateMonsterName(objective.mvp) } }}</strong>
          @if (objective.arrow) { <span aria-hidden="true">{{ objective.arrow }}</span> }
          @if (objective.charge > 0) { <progress [value]="objective.charge" max="1"></progress> }
        </aside>
      }
      @if (dialogue(); as line) {
        <div class="story-overlay">
          <ro-window [windowTitle]="line[0] | translate">
            <p>{{ line[1] | translate }}</p>
            <button roButton type="button" (click)="advanceStory()">{{ 'battle.pause.resume' | translate }}</button>
          </ro-window>
        </div>
      }
      @if (reward(); as current) {
        <div class="story-overlay">
          <ro-story-reward [character]="current.character" [stageId]="current.stage" (chosen)="chooseStoryReward($event)" />
        </div>
      }
      @if (pickerWarmupView(); as p) {
        <div class="picker-overlay pk-warmup" aria-hidden="true">
          <level-up-picker [picker]="p" />
        </div>
      }
      @if (pickerView(); as p) {
        <div class="picker-overlay">
          <level-up-picker
            [picker]="p"
            (choose)="choosePicker($event)"
            (reroll)="rerollPicker()"
            (rerollCard)="rerollCardPicker($event)"
            (banish)="banishPicker($event)"
            (banishUpgrade)="banishUpgradePicker($event)"
            (focus)="focusPicker($event)"
            (autoSelectSkills)="autoSelectSkills()"
            (autoSelectChests)="autoSelectChests()"
            (autoSelectDeity)="autoSelectDeity(true)"
            (deitySlot)="pickDeity()"
          />
        </div>
      }
      <app-drop-reveal
        [view]="dropRevealView()"
        (dismissed)="onDropRevealDismissed($event)"
      />
      <pause-summary
        [phase]="phase()"
        [summary]="summary()"
        [pausedLoot]="pausedLoot()"
        [canSuspend]="canSuspend()"
        [endless]="stageId === 'endless'"
        [floorMode]="floorMode()"
        [saveUsed]="towerSaveUsed()"
        (suspend)="suspendRun()"
        (resume)="resume()"
        (openOptions)="openOptions()"
        (abort)="abortRun()"
        (confirm)="confirmSummary()"
        (continueFloor)="continueTowerFloor($event)"
      />
      @if (showOptions()) { <app-options (closed)="closeOptions()" /> }
      @if (error(); as message) {
        <div class="battle-error">
          <p role="alert">{{ message | translate }}</p>
          @if (failedSettlement()) {
            <button roButton type="button" (click)="retrySettlement()">{{ 'battle.retry' | translate }}</button>
          } @else {
            <button roButton type="button" (click)="retryLoad()">{{ 'battle.retry' | translate }}</button>
          }
          <button roButton type="button" (click)="backToTown()">{{ 'battle.returnToTown' | translate }}</button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host { display: block; width: 100%; height: 100%; }
      .battle-root { position: relative; width: 100%; height: 100%; overflow: hidden; background: var(--ro-menu-backdrop); }
      .battle-loading { position: absolute; inset: 0; z-index: 54; display: grid; place-items: center; color: #fff; font-size: var(--fs-lg, 18px); }
      .tc-btn { pointer-events: auto; touch-action: none; -webkit-user-select: none; user-select: none; width: 46px; height: 46px; border-radius: 50%; padding: 0; display: flex; align-items: center; justify-content: center; color: var(--ro-blue-3, #9dc2ff); line-height: 0; background: var(--hud-panel, rgba(18, 22, 42, 0.86)); border: 1px solid var(--ro-border, rgba(154, 185, 255, 0.45)); box-shadow: var(--hud-shadow, 0 2px 8px rgba(0, 0, 0, 0.35)); opacity: 0.88; transition: transform 0.08s; cursor: pointer; }
      .tc-btn.down { transform: scale(0.92); color: #fff; background: linear-gradient(#8fb0ee, #4d6fbf); }
      .tc-btn svg { display: block; flex: none; }
      .tc-pause { position: absolute; top: max(12px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); z-index: 60; }
      .battle-hud { position: absolute; inset: 0; color: #fff; pointer-events: none; display: block; }
      .battle-announcements {
        position: absolute;
        /* 公告共用上方起點，兩則同時出現時由版面配置保留間距。 */
        inset-block-start: 19%;
        inset-inline: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-inline: 12px;
        text-align: center;
        pointer-events: none;
      }
      #announce {
        font-size: var(--fs-3xl);
        font-weight: 900;
        letter-spacing: 1px;
        line-height: 1.2;
        color: #fff;
        background: linear-gradient(#fff, #dbe7ff 50%, #8fb0ee);
        background-clip: text;
        -webkit-text-fill-color: transparent;
        filter: drop-shadow(0 2px 0 #1d2d57) drop-shadow(0 0 10px rgb(0 0 0 / 85%));
        opacity: 0;
        transform: scale(.9);
        transition: opacity .4s, transform .4s cubic-bezier(.2, 1.6, .4, 1);
      }
      #announce:not(.show) { position: absolute; visibility: hidden; }
      #announce.show { opacity: 1; transform: none; }
      #chest-cost-notice { position: absolute; }
      #chest-cost-notice.show {
        position: static;
        align-self: center;
        max-inline-size: 100%;
        padding-block: 4px;
        padding-inline: clamp(12px, 4vw, 36px);
        color: var(--ro-shortage);
        background: linear-gradient(90deg, transparent, light-dark(#f8f9fd, var(--ro-surface)) 12%, light-dark(#f8f9fd, var(--ro-surface)) 88%, transparent);
        font-size: var(--fs-2xl);
        font-weight: 800;
        line-height: 1.25;
        overflow-wrap: anywhere;
      }
      @media (max-width: 720px), (max-height: 500px) {
        .battle-announcements { inset-block-start: 18%; }
        #announce, #chest-cost-notice.show { font-size: var(--fs-xl); }
      }
      @media (prefers-reduced-motion: reduce) {
        #announce { transition: none; }
      }
      .dps-meter { min-inline-size: 0; pointer-events: auto; }
      @media (max-width: 520px) and (orientation: portrait) {
        /* 較矮的直式視窗保留上方 HUD 及底部技能列，聊天內容在各自的區域捲動。 */
        .in-battle { --chat-scroll-limit: max(44px, calc(100dvh - max(455px, 61dvh) - 183px)); }
      }
      .battle-error { position: absolute; inset: 0; display: grid; place-items: center; color: #fff; background: rgba(0, 0, 0, 0.55); }
      .story-quest { position: absolute; top: 44px; left: 8px; color: #fff; background: rgb(0 0 0 / 70%); padding: 6px 10px; border-radius: 4px; }
      .story-quest span { margin-inline-start: 8px; }
      .story-quest progress { display: block; margin-top: 6px; }
      .story-overlay { position: absolute; z-index: 55; inset: 0; display: grid; align-items: end; justify-items: center; padding: 20px; background: rgb(0 0 0 / 25%); }
      .story-overlay ro-window { width: min(520px, 100%); }
      .picker-overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, 0.45); }
      /* 暖身副本以全透明方式完成版面、繪製與素材解碼，不顯示也不接收互動。 */
      .picker-overlay.pk-warmup { opacity: 0; pointer-events: none; }
      .endless-hud { position: absolute; top: 46px; left: 50%; transform: translateX(-50%); z-index: 30; min-width: 300px; padding: 8px 12px; border-radius: 10px; background: rgba(18, 22, 42, 0.86); border: 1px solid light-dark(rgba(154, 185, 255, 0.45), color-mix(in srgb, var(--ro-border) 45%, transparent)); color: #eef3ff; display: flex; flex-direction: column; gap: 6px; font-size: var(--fs-xs, 12px); }
      .eh-row { display: flex; align-items: center; gap: 10px; justify-content: space-between; }
      .eh-time, .eh-score { font-variant-numeric: tabular-nums; }
      .eh-speed { padding: 2px 8px; border-radius: 999px; border: 1px solid light-dark(rgba(180, 200, 240, 0.45), color-mix(in srgb, var(--ro-border) 45%, transparent)); background: light-dark(rgba(255, 255, 255, 0.14), color-mix(in srgb, var(--ro-surface) 14%, transparent)); color: #fff; font-weight: 800; cursor: pointer; }
      .eh-speed.on { background: #e29b2a; border-color: light-dark(#ffe08a, var(--ro-line)); color: #1b1200; }
      .eh-quota { display: flex; align-items: center; gap: 8px; }
      .eh-bar { flex: 1; height: 8px; border-radius: 999px; background: light-dark(rgba(255, 255, 255, 0.18), color-mix(in srgb, var(--ro-surface) 18%, transparent)); overflow: hidden; }
      .eh-bar i { display: block; height: 100%; background: linear-gradient(90deg, #56b3ff, #ffd66b); }
      .eh-announce { text-align: center; color: #ffe08a; font-weight: 700; }
      .endless-combo { position: absolute; top: 120px; right: 16px; z-index: 30; padding: 6px 12px; border-radius: 10px; background: rgba(48, 20, 48, 0.85); border: 1px solid light-dark(#ff9ed2, var(--ro-border)); color: #fff; display: flex; align-items: baseline; gap: 6px; }
      .endless-combo b { font-size: 20px; }
    /* 使用者 2026-12-08：角色資訊視窗固定在左上角血量／經驗面板下方，不遮住其他必要 HUD。 */
    .battle-stats-panel {
      position: absolute;
      left: 12px;
      top: 120px;
      z-index: 3;
      pointer-events: auto;
    }
    `,
  ],
})
export class BattlePage implements AfterViewInit, OnDestroy {

  @ViewChild(BattleArenaCanvasComponent, { static: true }) private canvasHost!: BattleArenaCanvasComponent;
  private arena: BattleArenaSession | null = null;

  /** 正式頁透過掛載讀取目前戰況供各視窗使用。 */
  private get state(): BattleState | null { return this.arena?.state ?? null; }

  /** 操作模擬器後發佈新的戰況。 */
  private set state(value: BattleState | null) { if (this.arena) this.arena.state = value; }

  /** 取得已掛載的模擬器，供選卡和正式局結算操作使用。 */
  private get simulator(): BattleSimulator | null { return this.arena?.simulator ?? null; }

  /** 取得劇情目標和選擇獎勵所需的控制器。 */
  private get story(): StoryController | undefined { return this.arena?.story; }

  /** HUD 與掉落介面共用場景已載入的素材索引。 */
  private get manifest(): AssetManifest | null { return this.arena?.manifest ?? null; }

  /** 與耗用物品及塔的結算共用入場設定。 */
  private get baseInitConfig(): BattleInitConfig | null { return this.arena?.baseInitConfig ?? null; }

  /** 取得目前畫布的螢幕座標投影。 */
  private get scene(): BattleScene | null { return this.arena?.scene ?? null; }

  /** 取得素材索引用於場景和小地圖的 ID。 */
  private get mapId(): string { return this.arena?.mapId ?? ''; }

  /** 決定是否繪製頁面的載入覆層。 */
  protected sceneVisible(): boolean { return this.arena?.visible() ?? false; }

  protected readonly hudView = signal<BattleHudView>({ hp: 0, maxHp: 1, exp: 0, expNext: 1, level: 1, elapsedMs: 0, kills: 0, combo: 0, playerName: '', jobLabel: '', skills: [], banking: false, bankCount: 0, minimap: null });
  protected readonly dpsView = signal<DpsView>({ entries: [], totalDamage: 0 });
  protected readonly showDps = signal(false);
  protected readonly picker = signal<BattlePickerState | null>(null);
  /** 戰鬥閒置時預先建立的隱藏選單（暖身首次縮放版面與素材解碼）。 */
  protected readonly pickerWarmupView = signal<PickerView | null>(null);
  /** 暖身只排程一次，避免重複建立隱藏選單。 */
  private pickerWarmupScheduled = false;
  /** 暖身副本已建立並移除，供量測與測試確認。 */
  pickerWarmupDone = false;
  protected readonly summary = signal<PauseSummaryView | null>(null);
  protected readonly dropRevealView = signal<DropRevealView>({});
  private static readonly INITIAL_PHASE: BattlePhase = 'running';
  protected readonly phase = signal<BattlePhase>(BattlePage.INITIAL_PHASE);
  /** 以暫停時的戰利品帳本顯示本局已取得的道具。 */
  protected readonly pausedLoot = computed(() => {
    const loot = this.phase() === BattlePhase.Paused ? this.state?.loot : undefined;
    if (!loot) return null;
    return buildSummaryLootItems({
      lootGear: loot.gear, lootCards: loot.cards, lootEggs: loot.eggs, lootJewels: loot.jewels, runBalls: loot.balls,
    }, this.manifest, (key, args) => this.label(key, args), this.translate.locale(), this.character?.job);
  });
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly dialogue = signal<StoryController['dialogue']>(undefined);
  protected readonly quest = signal<(ReturnType<StoryController['objective']> & { arrow?: string }) | undefined>(undefined);
  protected readonly failedSettlement = signal(false);
  protected readonly canSuspend = signal(false);
  protected readonly reward = signal<{ character: Character; stage: string } | null>(null);
  protected readonly showOptions = signal(false);
  protected readonly touchDevice = signal(
    typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window),
  );
  protected readonly endlessView = signal<BattleEndlessState | null>(null);
  protected readonly hordeAnnouncement = signal(false);
  protected readonly chestCostNotice = signal<{ readonly have: number; readonly cost: number } | null>(null);
  /** 讀取目前塔樓倍速。 */
  protected towerSpeed(): TowerSpeed { return this.arena?.towerSpeed() ?? 1; }
  protected readonly shortcutView = signal<BattleShortcutView | null>(null, {
    equal: (a, b) => a?.speed === b?.speed && a?.autoPick === b?.autoPick
      && a?.autoChest === b?.autoChest && a?.autoDeity === b?.autoDeity && a?.dead === b?.dead,
  });
  private readonly compactDrops = signal(false);
  protected readonly shortcutToggles = computed(() => ({
    compact: this.compactDrops(),
    autoPick: this.shortcutView()?.autoPick ?? false,
    autoChest: this.shortcutView()?.autoChest ?? false,
    autoDeity: this.shortcutView()?.autoDeity ?? false,
  }));

  /** 取得展示列可播放的塔樓錄製資料。 */
  protected activeReplay(): LocalTowerReplay | null { return this.arena?.activeReplay() ?? null; }

  /** 回報已消費的塔樓錄製 tick。 */
  protected replayTick(): number { return this.arena?.replayTick() ?? 0; }

  /** 回報播放或暫停狀態。 */
  protected replayPlaying(): boolean { return this.arena?.replayPlaying() ?? true; }

  /** 回報展示列使用的回放倍速。 */
  protected replaySpeed(): TowerDemoSpeed { return this.arena?.replaySpeed() ?? 1; }

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly difficulty = inject(DifficultyRepository);
  private readonly runs = inject(RunProgress);
  private readonly characters = inject(CharacterRepository);
  @ViewChild(ChatLogComponent) private chatPanel?: ChatLogComponent;
  private readonly chat = inject(ChatLog);
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly translate = inject(TranslateService);

  /** 為技能、道具與既有續玩資料查詢目前語系的顯示文字。 */
  private label(source: string, args?: TranslationArgs): string {
    return this.translate.translate(source, args);
  }

  private readonly overlay = inject(OverlayService);
  private readonly lootToastIds: number[] = [];
  @ViewChild('hud') private hudRef?: BattleHudComponent;


  private stageId = '';
  private returnHub: ReturnType<typeof resolveRunReturnHub>;
  private portraitUrl = '';
  private towerFloorMode = false;
  private towerSaveUsedFlag = false;
  private lastHudAt = 0;
  private lastStatViewAt = 0;
  private hordeAnnouncementTimer?: ReturnType<typeof setTimeout>;
  private chestCostNoticeTimer?: ReturnType<typeof setTimeout>;
  private character?: Character;
  private rewardChoice?: StoryRewardChoice;
  private characterId?: string;
  private settled = false;
  private settlementAttempted = false;
  private runSettleId = newRunSettleId();
  private resumedStoryCheckpoint?: RunSnapshotV1;
  private destroyed = false;
  /** `?debug=events` 時把 `char_exp` 事件寫進 `window.__charExpLog`（只在除錯模式生效）。 */
  private debugEvents: boolean = false;
  private loadedOnce = false;
  private querySub: { unsubscribe(): void } | null = null;
  private lastDpsAt = 0;

  /** 讀取初始網址並在查詢條件改變時重建場次。 */
  async ngAfterViewInit(): Promise<void> {
    void this.startBattle();
    this.querySub = this.route.queryParamMap.subscribe((params) => {
      if (!this.loadedOnce) {
        this.loadedOnce = true;
        return;
      }
      void this.reloadBattle();
    });
  }

  /** 載入戰鬥場景與行走格，建立模擬器並在畫面就緒後啟動迴圈。 */
  private async startBattle(): Promise<void> {
    // 每局重新產生結算 ID（原作每局 settleId 唯一，避免第二層被當成重複結算）。
    this.runSettleId = newRunSettleId();
    this.resumedStoryCheckpoint = undefined;
    try {
      this.showDps.set(this.storage.read(DPS_OPEN_KEY) === '1');
    } catch {
      // 預設隱藏。
    }
    const query = this.route.snapshot.queryParamMap;
    const id = query.get('characterId') ?? this.characters.activeId();
    const roster = this.characters.read();
    const character = roster.find((entry) => entry.id === id);
    if (!character) {
      void this.router.navigate(['/characters']);
      return;
    }
    this.characterId = character.id;
    const stageId = query.get('stageId') ?? 'prontera';
    // 除錯模式：把每殺經驗寫進 window.__charExpLog 供 QA 讀取。
    this.debugEvents = query.get('debug') === 'events';
    this.stageId = stageId;
    this.returnHub = resolveRunReturnHub(stageId, query.get('returnHub'));
    this.compactDrops.set(readCompactDrops(this.storage));
    const replayId = query.get('replayId');
    if (replayId || stageId === 'endless') removeOutdatedTowerReplays(this.storage, BOSS_TREE_RULES);
    const replay = replayId ? findLocalTowerReplay(this.storage, replayId) : undefined;
    if (replay && replay.bossTreeRules !== BOSS_TREE_RULES) {
      if ((replay.bossTreeRules ?? 0) > BOSS_TREE_RULES) this.error.set('battle.loot.replayNeedsNewerVersion');
      else this.backToTown();
      return;
    }
    if ((replay?.affixPoolRules !== undefined && replay.affixPoolRules !== 1 && replay.affixPoolRules !== 2) ||
        (replay?.skillLevelAffixRules !== undefined &&
          (replay.skillLevelAffixRules !== 1 || replay.affixPoolRules === undefined))) {
      this.error.set('battle.loot.replayNeedsNewerVersion');
      return;
    }
    if (replayId && !replay) {
      this.backToTown();
      return;
    }
    const wantsResume = !replay && query.get('resume') === '1';
    const read = replay ? { state: 'empty' as const, snapshot: null } : this.runs.inspect(character.id);
    const snapshot = read.snapshot;
    // 續玩要求但本機資料讀不回來時，回廣場並帶上原因，不要静静重新開始。
    if (wantsResume && read.state !== 'ok') {
      this.backToTownWithResumeFailure(read.state === 'invalid' ? 'unreadable' : 'missing');
      return;
    }
    const requestedFloor = replay ? replay.startFloor : Number(query.get('floor')) || snapshot?.cheat?.towerFloor;
    const resume = !replay && wantsResume && snapshot?.stage === stageId;
    if (resume) {
      this.returnHub = resolveRunReturnHub(stageId, snapshot.returnHub);
      const compatibility = bossSnapshotCompatibility(snapshot);
      if (compatibility !== 'current') {
        this.backToTownWithResumeFailure(compatibility === 'expired' ? 'boss-expired' : 'boss-newer');
        return;
      }
    }
    this.towerFloorMode = stageId === 'endless' && requestedFloor !== undefined && requestedFloor > 1;
    this.towerSaveUsedFlag = stageId === 'endless' && resume;
    if (snapshot && !resume) {
      this.backToTown();
      return;
    }
    const config = battleConfig(
      this.storage, roster, character, stageId,
      this.difficulty.load(true), query.get('incense') === '1', resume, requestedFloor,
    );
    if (!config || (wantsResume && !resume)) {
      this.backToTownWithResumeFailure(wantsResume ? 'blocked' : null);
      return;
    }

    this.character = config.character;
    if (resume && config.isStory) this.resumedStoryCheckpoint = snapshot;
    if (resume && snapshot?.runId) this.runSettleId = snapshot.runId;
    const arena = this.canvasHost.createSession({
      config,
      ...(resume && snapshot && { snapshot }),
      ...(replay && { replay }),
      debugEvents: this.debugEvents,
      damageNumbers: pageDamageNumberOptions,
    }, {
      readOverlays: () => ({
        reward: this.reward() !== null,
        dropReveal: this.hasActiveDropReveal(),
        compactDrops: this.compactDrops(),
        options: this.showOptions(),
        picker: this.picker() !== null,
      }),
      requestPause: () => {
        if (this.state?.phase !== BattlePhase.Paused && this.statsOpen()) this.closeStatsWindow();
        else this.togglePause();
      },
      onState: () => this.syncState(),
      onStory: () => this.refreshStory(),
      waitForStoryReward: () => this.waitForStoryReward(),
      onBattleEvents: (events) => {
        recordBattleChat(this.chat, events, this.translate, this.manifest ?? undefined);
        this.chat.flush(performance.now());
      },
      onPresentationEvents: (state, events) => this.presentBattleEvents(state, events),
      onPaint: (state) => {
        // 冷卻弧每幀更新，其餘 HUD 維持原有節流。
        this.hudRef?.paintCooldowns(state.player.skills);
        this.throttleHud(state);
      },
      onCheckpoint: () => { this.checkpoint(); },
      onHide: () => this.saveOnHide(),
      onAppearance: (manifest, character, parts) => { void this.renderHudPortrait(manifest, character.look, parts); },
      prepareTranslations: () => this.translate.preloadDomains(['job', 'stage', 'festival', 'chat', 'attribute', 'npc', 'wiki']),
    });
    this.arena = arena;
    if (stageId === 'endless') arena.towerSpeed.set(readTowerSpeed(this.storage));
    try {
      await arena.mount();
      if (this.arena === arena && arena.visible()) this.schedulePickerWarmup();
    } catch {
      if (this.destroyed || this.arena !== arena) return;
      this.canvasHost.unmount();
      this.arena = null;
      this.error.set('battle.ui.theGameCouldNotLoadPressToTryAgain');
    }
  }

  /** 保存可續玩的局，並撤除路由與畫布宿主。 */
  ngOnDestroy(): void {
    this.destroyed = true;
    this.querySub?.unsubscribe();
    this.checkpoint();
    this.teardownBattle({ releaseContext: true });
  }

  /** 停止目前戰鬥並清除只屬於這一局的畫面與公告。 */
  private teardownBattle(options?: { readonly releaseContext?: boolean }): void {
    clearTimeout(this.hordeAnnouncementTimer);
    this.hordeAnnouncementTimer = undefined;
    this.hordeAnnouncement.set(false);
    clearTimeout(this.chestCostNoticeTimer);
    this.chestCostNoticeTimer = undefined;
    this.chestCostNotice.set(null);
    this.canvasHost.unmount(options);
    this.arena = null;
    this.chat.flush(performance.now(), true);
    this.shortcutView.set(null);
    for (const id of this.lootToastIds.splice(0)) this.overlay.dismissToast(id);

    // 每局狀態重置（第二層以後才不會因 settled=true 跳過結算）
    this.settled = false;
    this.settlementAttempted = false;
    this.lastDpsAt = 0;
    this.lastHudAt = 0;
    this.towerFloorMode = false;
    this.towerSaveUsedFlag = false;
    this.character = undefined;

    this.picker.set(null);
    this.summary.set(null);
    this.dropRevealView.set({});
    this.phase.set(BattlePage.INITIAL_PHASE);
    this.error.set(undefined);
    this.dialogue.set(undefined);
    this.quest.set(undefined);
    this.failedSettlement.set(false);
    this.canSuspend.set(false);
    this.reward.set(null);
    this.showOptions.set(false);
    this.endlessView.set(null);
    this.hudView.set({ hp: 0, maxHp: 1, exp: 0, expNext: 1, level: 1, elapsedMs: 0, kills: 0, combo: 0, playerName: '', jobLabel: '', skills: [], banking: false, bankCount: 0, minimap: null });
    this.dpsView.set({ entries: [], totalDamage: 0 });
  }

  private async reloadBattle(): Promise<void> {
    this.teardownBattle();
    void this.startBattle();
  }

  /** 依頁面偏好處理遮蔽頁籤。宿主負責註冊與釋放監聽。 */
  private saveOnHide(): void {
    if (document.hidden) {
      this.checkpoint();
      // autoPause：切換分頁時自動暫停（依玩家偏好）。
      if (shouldAutoPause(this.preferences.preferences().autoPause, this.state?.phase ?? '', Boolean(this.story?.dialogue), Boolean(this.state?.summary))) {
        this.togglePause();
      }
    }
  }

  /** 原作 `onKey` 與 `bankKey`：輸入框、按住重複與組合鍵都不處理。K 切換 DPS，B 開啟累積升級。 */
  @HostListener('window:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'INPUT' || target?.closest('[data-chat-panel]') || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.showOptions() || this.dialogue() || this.reward() || this.hasActiveDropReveal()) return;
    const key = event.key.toLowerCase();
    if (key === 'enter' && this.chatPanel && this.state?.phase === BattlePhase.Running && !this.statsOpen()) {
      event.preventDefault();
      this.chatPanel.focusComposer();
    } else if (key === 'k') {
      event.preventDefault();
      this.toggleDps();
    } else if (key === 'b') {
      event.preventDefault();
      this.pressBank();
    } else if (key === 'c') {
      // 使用者 2026-12-08：C 開關角色資訊視窗（與城鎮的角色視窗一致，戰鬥中原本沒有用到 C）。
      event.preventDefault();
      this.toggleStatsWindow();
    }
  }

  /** 交還鍵盤給聊天面板。先清除移動按鍵與滑鼠路徑。 */
  protected focusBattleChat(): void {
    this.arena?.clearMovement();
  }

  /** 執行局內命令並歸還戰鬥輸入。第一次作弊就覆寫舊的正常續玩快照。 */
  protected applyChatCommand(command: CheatCommand): void {
    if (!this.simulator || !this.state || this.state.summary || this.activeReplay()) {
      this.chat.system('chat.command.unavailable');
      return;
    }
    if (!this.preferences.preferences().cheatsEnabled) { this.chat.system('chat.command.disabled'); return; }
    const first = !this.state.cheat;
    const input = command.kind === 'item' && this.manifest?.items[command.id]
      ? { ...command, knownMaterial: true as const } : command;
    const error = this.simulator.applyCheat(input);
    if (error) { this.chat.system(error); return; }
    this.chatPanel?.endTyping();
    this.state = this.simulator.getState();
    if (this.state.phase === BattlePhase.Paused && !this.showOptions() && !this.story?.dialogue) {
      this.state = this.simulator.setPaused(false);
    }
    if (first) this.checkpoint();
    this.chat.system('chat.command.applied', { name: `/${command.kind}` });
    if (command.kind === 'item') {
      const name = this.manifest?.items[command.id]?.name;
      this.chat.system('chat.system.itemCount', { n: command.count, item: name ? this.label(`equipment.${command.id}.assetName`) : String(command.id) });
    }
    this.syncState();
    this.throttleHud(this.state);
  }

  /** 循環塔樓倍速並保存玩家偏好。 */
  protected cycleTowerSpeed(): void {
    const next = nextTowerSpeed(this.towerSpeed());
    this.arena?.towerSpeed.set(next);
    try {
      writeTowerSpeed(this.storage, next);
    } catch {
      // 忽略本機寫入錯誤。
    }
  }

  protected formatClock(ms: number): string {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  /** 原作 HUD 計分板：樓層模式顯示「Por pisos」，否則顯示分數。 */
  protected towerScoreText(tower: BattleEndlessState): string {
    const text = towerHudScoreText(tower.floorsNext, tower.score);
    return text === 'Por pisos' ? this.translate.translate('battle.ui.floorByFloor') : `${this.translate.translate('battle.ui.score')} ${text}`;
  }

  protected quotaPct(tower: BattleEndlessState): number {
    if (tower.quota <= 0) return 100;
    return Math.min(100, Math.max(0, (tower.floorScore / tower.quota) * 100));
  }


  /** 切換塔樓錄製播放。 */
  protected toggleReplayPlay(): void { this.arena?.toggleReplayPlay(); }

  /** 更新展示列的回放倍速。 */
  protected setReplaySpeed(speed: TowerDemoSpeed): void { this.arena?.setReplaySpeed(speed); }

  /** 將展示列拖曳轉為重播跳轉。 */
  protected seekReplay(targetTick: number): void { this.arena?.seekReplay(targetTick); }

  /** 將劇情視窗的確認交給戰場。 */
  protected advanceStory(): void { this.arena?.advanceStory(); }

  /** 正式局若有可領獎勵，先顯示選擇視窗。 */
  private waitForStoryReward(): boolean {
    const stage = this.state?.wave.stageId;
    const character = this.character;
    if (!stage || !character || !(storyPromotions(character, stage).length || storyWeaponIds(character, stage).length)) return false;
    this.reward.set({ stage, character });
    return true;
  }

  /** 選好職業或武器後，完成目前劇情。 */
  protected chooseStoryReward(choice: StoryRewardChoice): void {
    if (!this.simulator || !this.reward()) return;
    this.rewardChoice = choice;
    this.reward.set(null);
    this.state = this.simulator.completeStory();
    this.syncState();
  }

  /** 顯示故事目標的怪物譯名。 */
  protected translateMonsterName(name: string): string {
    return this.label(name);
  }

  /** 將無盡之塔公告中的頭目 ID 轉成目前語系的名稱。 */
  protected towerAnnouncementArgs(args?: TranslationArgs): TranslationArgs | undefined {
    const id = args?.['name'];
    if (typeof id !== 'string') return args;
    return { ...args, name: this.translateMonsterName(getMonster(id)?.name ?? id) };
  }

  /** 把劇情對話與目標轉成正式頁的顯示資料。 */
  private refreshStory(): void {
    if (!this.story || !this.state) return;
    this.dialogue.set(this.story.dialogue);
    const objective = this.story.objective(this.state.player);
    const target = objective.target;
    const player = this.state.player;
    const directions = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
    const angle = target ? Math.atan2(target.y - player.y, target.x - player.x) : undefined;
    this.quest.set({ ...objective, arrow: angle === undefined ? undefined : directions[(Math.round(angle / (Math.PI / 4)) + 8) % 8] });
  }

  /** 同步模擬狀態及介面，並在結算可用時保存結果。 */
  private syncState(): void {
    const state = this.state;
    if (!state) return;
    this.phase.set(state.phase);
    this.shortcutView.set(!state.endless && !this.story && !state.summary && !this.activeReplay()
      ? { speed: state.difficulty.pace ?? 1, autoPick: !!state.autoPick, autoChest: !!state.autoChest,
          autoDeity: !!state.autoDeity, dead: state.player.dead }
      : null);
    this.picker.set(this.activeReplay() ? null : state.pendingPicker);
    this.endlessView.set(state.endless ?? null);
    if (state.summary && !this.settlementAttempted && !this.activeReplay() && !this.hasActiveDropReveal()) {
      this.settlementAttempted = true;
      this.throttleHud(state, true);
      this.commitResults();
    }
    this.canSuspend.set(!this.activeReplay() && this.captureAllowed());
    this.arena?.syncBattleBgm(state);
  }

  /** 開啟已累積的升級選卡。 */
  protected pressBank(): void {
    const state = this.state;
    if (!this.simulator || !state || !state.player.bankMode || state.phase !== BattlePhase.Running || (state.player.bankedLevels + (state.player.bankedChests ?? 0)) === 0) return;
    this.state = this.simulator.openBankedPicker();
    this.syncState();
  }

  /** 原作 `df()` 的待選 Deity 格：點擊後開啟技能 Deity 選單（`Co.openSkillDeity()`）。 */
  protected pickDeity(): void {
    if (!this.simulator || this.state?.phase !== BattlePhase.Running) return;
    this.state = this.simulator.openSkillDeityPicker();
    this.syncState();
  }

  private captureAllowed(): boolean {
    if (this.activeReplay() || (this.stageId === 'endless' && !this.state?.cheat)) return false;
    const state = this.state;
    return !!state && !!this.characterId && canCaptureRun({
      characterId: this.characterId, stage: state.wave.stageId, state: state.phase,
      dead: state.player.dead, settled: this.settled || !!state.summary, story: !!this.story, cheated: !!state.cheat,
    });
  }

  private checkpoint(showError = false): boolean {
    if (!this.simulator || !this.characterId || !this.captureAllowed()) return false;
    try {
      this.runs.suspend(this.characterId, {
        ...this.simulator.toSnapshot(), runId: this.runSettleId, ...(this.returnHub && { returnHub: this.returnHub }),
      });
      return true;
    } catch {
      if (showError) this.error.set('battle.ui.couldnTSaveTheChanges');
      return false;
    }
  }

  /** 根據同一影格的事件顯示提示與戰利品。 */
  private presentBattleEvents(state: BattleState, events: readonly BattleEvent[]): void {
    const pendingReveals: DropRevealItemView[] = [];
    const story = this.story;
    for (const event of events) {
      if (event.type === 'loot_message' && !this.activeReplay()) {
        this.showLootToast(this.label(event.key, event.args));
      }
      if (event.type === 'chest_insufficient_zeny' && !this.activeReplay()) {
        this.showChestCostNotice(event.have, event.cost);
      }
      if (event.type === 'horde_announce') this.showHordeAnnouncement(event.durationMs);
      if (event.type === 'drop_reveal' && !this.activeReplay()) {
        const gear = event.kind === 'gear' ? state.loot.gear.find(({ uid }) => uid === event.id) : undefined;
        const item = buildDropRevealItemView(
          event, this.manifest, (key, args) => this.label(key, args), this.translate.locale(), gear, this.character?.job,
        );
        if (!story && !state.endless && this.compactDrops()) this.showCompactDrop(item);
        else pendingReveals.push(item);
      }
    }
    if (pendingReveals.length > 0) {
      this.enqueueDropReveals(pendingReveals);
    }
  }

  /** 每次發佈 HUD 時以同一個戰鬥狀態更新 DPS。事件可立即發佈。 */
  private throttleHud(state: BattleState, immediate = false): void {
    const now = performance.now();
    if (!immediate && now - this.lastHudAt < HUD_INTERVAL_MS) return;
    this.lastHudAt = now;
    this.refreshStory();
    this.hudView.set(this.buildHudView(state));
    // 角色資訊視窗開啟時每 500 ms 重算一次分項（戰鬥中數值會變）。
    if (this.statsOpen() && now - this.lastStatViewAt >= STAT_VIEW_INTERVAL_MS) {
      this.lastStatViewAt = now;
      this.statView.set(this.buildStatView());
    }
    // 計時換秒時也更新 DPS，避免在兩次定期更新之間使用不同秒數。
    const elapsedSec = state.wave.elapsedMs / 1000;
    const clockChanged = Math.floor(elapsedSec) !== Math.floor(this.dpsView().elapsedSec ?? -1);
    if (this.showDps() && (immediate || clockChanged || shouldUpdateDps(true, now, this.lastDpsAt))) {
      this.lastDpsAt = now;
      this.dpsView.set(this.buildDpsView(state.damageLog, elapsedSec));
    }
  }

  /** 顯示目前金額與開箱價格。再次觸發時沿用同一列並重啟顯示時間。 */
  private showChestCostNotice(have: number, cost: number): void {
    clearTimeout(this.chestCostNoticeTimer);
    this.chestCostNotice.set({ have, cost });
    this.chestCostNoticeTimer = setTimeout(() => this.chestCostNotice.set(null), 2700);
  }

  private showHordeAnnouncement(durationMs: number): void {
    clearTimeout(this.hordeAnnouncementTimer);
    this.hordeAnnouncement.set(true);
    this.hordeAnnouncementTimer = setTimeout(() => this.hordeAnnouncement.set(false), durationMs);
  }

  /** 由 getState() 建立 battle-hud view。 */
  private buildHudView(state: BattleState): BattleHudView {
    const player = state.player;
    const runItemHud = buildRunItemHudView(
      {
        runItemSlots: player.runItemSlots,
        runItems: player.runItems,
        level: player.level,
        isEndless: this.stageId === 'endless',
        needsSkillDeity: player.needsSkillDeity,
        translate: (key, args) => this.label(key, args),
        locale: this.translate.locale(),
        skillCooldowns: player.skills,
      },
      this.manifest,
    );
    return {
      hp: player.hp,
      maxHp: player.maxHp,
      exp: player.exp,
      expNext: player.expNext,
      level: player.level,
      elapsedMs: state.wave.elapsedMs,
      mvpEnrageAtMs: state.wave.mvpEnrageAtMs,
      lootUntilMs: state.wave.lootUntilMs,
      bosses: buildHudBosses(state.wave.activeBossIds, state.monsters),
      gearEffects: buildGearEffectBadges(state.gearEffectIds ?? [], state.gearEffectState, state.gearEffectRules),
      playerStatuses: buildPlayerStatusHud(
        player, (key, args) => this.label(key, args), state.soulCharge, state.soulChargeAgeMs,
      ),
      kills: state.wave.kills,
      zeny: state.loot.zeny,
      chestCost: battleChestCost(state.wave.stageId, state.loot.chestsOpened, player.stats.chestDiscount),
      zenyIcon: this.arena?.zenyIconUrl ?? '',
      portraitUrl: this.portraitUrl,
      weatherLabel: this.resolveWeatherLabel(state.wave.elapsedMs),
      maxSkills: 4,
      dpsOpen: this.showDps(),
      playerBar: this.buildPlayerWorldBar(state),
      combo: state.combo.count,
      playerName: player.name,
      jobLabel: getJob(player.promotionId ?? player.jobId)?.nameKey ?? player.jobId,
      banking: player.bankMode,
      statsOpen: this.statsOpen(),
      bankCount: player.bankedLevels + (player.bankedChests ?? 0),
      skills: player.skills.map<BattleHudView['skills'][number]>((slot) => {
        const spec = getActiveSkillSpec(slot.id);
        const icon = slot.isBasic
          ? this.basicAttackIcon(player)
          : (spec && this.manifest ? (resolveManifestIconUrl(this.manifest, spec.icon) ?? '') : '');
        const level = slot.gearLevel;
        const levelFormula = level
          ? [level.run, ...(level.shared ? [level.shared] : []), level.gear].join('+') + '=' + level.effective
          : undefined;
        return {
          id: slot.id,
          nameKey: spec?.name ?? slot.id,
          icon,
          cooldownMs: slot.cooldownMs,
          maxCooldownMs: slot.maxCooldownMs,
          isBasic: slot.isBasic,
          level: slot.level,
          ...(levelFormula && { levelFormula }),
          ...(slot.id === 'soul_strike' && (state.soulCharge ?? 0) > 0
            ? { soulCharge: state.soulCharge! } : {}),
          tooltip: {
            id: slot.id, nameKey: spec?.name ?? slot.id, icon, level: slot.level, type: spec?.type,
            tags: getSkillTags(slot.id),
            ...this.buildSkillTooltipDetails(slot, spec?.type),
          },
        };
      }).concat(Object.entries(player.passives).map(([id, level]) => {
        const skill = getSkill(id);
        const icon = (skill && this.manifest && resolveManifestIconUrl(this.manifest, skill.icon)) || '';
        return { id, nameKey: skill?.name ?? id, icon, level, isPassive: true, cooldownMs: 0, maxCooldownMs: 0 };
      })),
      minimap: this.buildMinimapView(state),
      runItemSlotViews: runItemHud.slots,
      runItems: runItemHud.runItems,
      runItemSlots: runItemHud.runItemSlots,
      runItemMaxSlots: runItemHud.runItemMaxSlots,
    };
  }

  /** 讓戰鬥技能欄與升級選單顯示相同的本局數值及強化。 */
  private buildSkillTooltipDetails(
    slot: BattleState['player']['skills'][number], type?: SkillType,
  ): Pick<SkillTooltipData, 'rows' | 'upgrades'> {
    return {
      rows: this.buildSkillTooltipRows(slot.id),
      upgrades: formatSkillTooltipUpgrades(
        slot.history, slot.mods.dmg, type === SkillType.Orbit ? 'orbitSpeed' : 'projSpeed',
        getSkillCountUnit(slot.id), (key, args) => this.label(key, args),
      ),
    };
  }

  /** 依目前語系格式化戰鬥模擬器提供的技能數值。 */
  private buildSkillTooltipRows(id: string): SkillTooltipRow[] {
    const info = this.simulator?.getSkillTooltipStats(id);
    if (!info) return [];
    const locale = formatLocale(this.translate.locale(), 'interface');
    const format = (n: number, digits = 0) => n.toLocaleString(locale, { maximumFractionDigits: digits });
    const percent = (value: number) => format(value * 100) + '%';
    const signedPct = (value: number) => (value >= 0 ? '+' : '−') + percent(Math.abs(value));
    const seconds = (value: number) => format(value, 2) + ' s';
    const rows: SkillTooltipRow[] = [];
    if (info.gearLevel) {
      const { run, shared, gear, effective, capped } = info.gearLevel;
      rows.push({
        label: 'battle.skillLevel.label',
        value: this.label(shared ? 'battle.skillLevel.sharedSummary' : 'battle.skillLevel.summary', { run, shared, gear, effective }),
      });
      if (capped) rows.push({ label: 'battle.skillLevel.label', value: this.label('battle.skillLevel.capped') });
    }
    if (info.damagePerHit > 0) rows.push({ label: 'battle.ui.damagePerHit', value: '~' + format(info.damagePerHit, 0) });
    rows.push({ label: 'battle.damage.totalDamage', value: signedPct(info.damageBonus) });
    const cdReduction = info.baseCooldownMs > 0 ? info.cooldownMs / info.baseCooldownMs - 1 : 0;
    rows.push({
      label: 'battle.ui.cooldown',
      value: seconds(info.cooldownMs / 1000) + (cdReduction < -0.005 ? ' (' + signedPct(cdReduction) + ')' : ''),
    });
    if (info.castSeconds > 0) rows.push({ label: 'battle.ui.cast', value: seconds(info.castSeconds) });
    rows.push(...formatSkillTooltipStats(info.detail, this.translate.locale(),
      (key, args) => this.label(key, args)));
    const metadata = getSkill(id);
    for (const effect of metadata?.effects ?? []) {
      const current = info.effects.find(({ key }) => key === effect.key)?.value ?? effect.base;
      const value = effect.fmt === 's' ? seconds(current) : effect.fmt === 'pct' ? percent(current) : format(current);
      rows.push({ label: effect.label, value });
    }
    if (info.overflow) {
      // 普攻提示沿用角色資訊的 ASPD 格式（有溢出才補普攻倍率）。
      const basic = id.startsWith('atk_');
      rows.push(...this.buildOverflowRows(
        info.overflow, locale, basic ? 'battle.overflow.basicCritical' : 'battle.overflow.criticalYield',
        basic ? this.attackSpeedTotalText() : undefined,
      ));
    }
    return rows;
  }

  /**
   * 供角色資訊與技能提示顯示各階收益。機率依倍率由低到高排列。
   * 普攻提示可另外傳入已格式化的攻擊速度。
   */
  private buildOverflowRows(
    overflow: NonNullable<BattleSkillTooltipStats['overflow']>,
    locale: string,
    criticalLabel: string,
    attackSpeed?: string,
  ): SkillTooltipRow[] {
    return [
      { label: criticalLabel, value: formatCriticalYield(overflow.critChance, overflow.critMultiplier, locale) },
      ...(attackSpeed === undefined ? [] : [{ label: 'battle.stats.attackSpeed', value: attackSpeed }]),
      {
        label: 'battle.overflow.multicastYield',
        value: overflow.doubleChance === undefined
          ? this.translate.translate('battle.overflow.unavailable')
          : formatDoubleCastYield(overflow.doubleChance, locale),
      },
    ];
  }

  /** 原作 `dS.label()` / `uS()` / `iH()`：原野關卡顯示時段與天氣（如「早晨 · 晴朗」）。 */
  private resolveWeatherLabel(elapsedMs: number): string {
    const mapId = this.mapId;
    const outdoor = /_fild\d/.test(mapId) || mapId === 'prontera_field' || mapId === 'payon_field' || mapId === 'festival';
    if (!outdoor) return '';
    const phase = (0.3 + elapsedMs / 1000 / 300) % 1;
    const periodKey = phase < 0.21 || phase >= 0.86
      ? 'battle.ui.night'
      : phase < 0.3
        ? 'battle.ui.dawn'
        : phase < 0.45
          ? 'battle.ui.morning'
          : phase < 0.62
            ? 'battle.ui.midday'
            : phase < 0.73
              ? 'battle.ui.afternoon'
              : 'battle.ui.dusk';
    return `${this.label(periodKey)} · ${this.translate.translate('battle.ui.clear')}`;
  }

  /** 原作 `placePlayerBar()`：將角色腳下座標投影至螢幕以顯示綠色血條。 */
  private buildPlayerWorldBar(state: BattleState): BattleHudView['playerBar'] {
    const player = state.player;
    if (player.dead || !this.scene || this.story?.frame?.camera) return null;
    const projected = this.scene.projectPlayerFeet(player.x, player.y);
    if (!projected) return null;
    const hpRatio = player.maxHp > 0 ? Math.max(0, Math.min(1, player.hp / player.maxHp)) : 0;
    return { ...projected, hpRatio };
  }

  /**
   * 原作 `jC()`：開戰時將角色 idle 正面紙娃娃畫至 96×96 離屏畫布並存為頭像資料網址，
   * 僅渲染一次，避免每幀重繪。
   */
  private async renderHudPortrait(
    manifest: AssetManifest,
    look: CharacterLook,
    parts: PaperdollEquipmentLook,
  ): Promise<void> {
    try {
      const appearance = await loadBattlePaperdollAppearance(manifest, look, parts);
      if (this.destroyed || !appearance) return;
      const layers = composePaperdollLayers(appearance.body, appearance.head, appearance.equipment, 'idle', 0, 0);
      if (layers.length === 0) return;
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, 96, 96);
      ctx.imageSmoothingEnabled = false;
      const scale = 2.2;
      const headLayer = layers.find((layer) => layer.role === 'head');
      const headFrame = headLayer ? headLayer.asset.data.frames[headLayer.entry[0]] : undefined;
      const headCenterX = headLayer && headFrame
        ? headLayer.dx - (headFrame[4] ?? 0) + (headFrame[2] ?? 0) / 2
        : 0;
      const headCenterY = headLayer && headFrame
        ? headLayer.dy - (headFrame[5] ?? 0) + (headFrame[3] ?? 0) / 2
        : -70;
      const anchorX = 96 / 2 - headCenterX * scale;
      const anchorY = 96 * 0.44 - headCenterY * scale;
      for (const layer of layers) {
        const frame = layer.asset.data.frames[layer.entry[0]];
        if (!frame) continue;
        const [sx = 0, sy = 0, w = 0, h = 0, ox = 0, oy = 0] = frame;
        if (w <= 0 || h <= 0) continue;
        ctx.drawImage(
          layer.asset.image,
          sx,
          sy,
          w,
          h,
          Math.round(anchorX + (layer.dx - ox) * scale),
          Math.round(anchorY + (layer.dy - oy) * scale),
          Math.round(w * scale),
          Math.round(h * scale),
        );
      }
      const url = canvas.toDataURL();
      if (this.destroyed || !url) return;
      this.portraitUrl = url;
      if (this.state) {
        this.hudView.set(this.buildHudView(this.state));
      }
    } catch {
      // 頭像載入失敗時維持退回字母圓。
    }
  }

  /** 原作 `nl()`：基本攻擊使用武器物品圖示，空手使用職業起始技能圖示。 */
  private basicAttackIcon(player: BattleState['player']): string {
    const manifest = this.manifest;
    if (!manifest) return '';
    if (player.weaponItemId) {
      return resolveManifestItemIconUrl(manifest, player.weaponItemId) ?? '';
    }
    const startSkillId = getStartSkill(player.jobId);
    const startSpec = startSkillId ? getActiveSkillSpec(startSkillId) : undefined;
    return startSpec ? (resolveManifestIconUrl(manifest, startSpec.icon) ?? '') : '';
  }

  /** 依 lR 建立小地圖 view：底圖、寶箱、Boss（紅／橘）與玩家。 */
  private buildMinimapView(state: BattleState): BattleHudView['minimap'] {
    const bounds = state.mapBounds;
    if (!bounds.width || !bounds.height) return null;
    const dots = state.monsters
      .filter((monster) => monster.tier !== MonsterTier.Normal)
      .map((monster) => ({ x: monster.x, y: monster.y, kind: monster.tier as 'mvp' | 'mini' }));
    const chests = state.pickups
      .filter((pickup) => pickup.kind === BattlePickupKind.Chest)
      .map((pickup) => ({ x: pickup.x, y: pickup.y }));
    const { l, c } = minimapGridCoord(state.player.x, state.player.y, CELL_SIZE);
    // 原作 mapAreas：sunken_story 依所在區域給相對座標與區域名稱；其餘用整張地圖。
    const area = this.stageId === 'sunken_story' ? minimapFindArea(l, c, SUNKEN_STORY_AREAS) : undefined;
    const coord = minimapAreaCoord(l, c, area ?? { x0: 0, y1: (bounds.height * 2) / CELL_SIZE });
    return {
      width: bounds.width,
      height: bounds.height,
      playerX: state.player.x,
      playerY: state.player.y,
      facingX: state.player.facingX,
      facingY: state.player.facingY,
      imageUrl: this.arena?.minimapUrl ?? '',
      areaName: area
        ? this.label(area.name)
        : resolveBattleAreaName(this.stageId, this.mapId, (key) => this.label(key)),
      coordX: coord.x,
      coordY: coord.y,
      dots,
      chests,
    };
  }

  /** 由 getState() 的 damageLog 建立 dps-meter view（原作 buildDpsViewFromEntries，含 elapsedSec、maxHit、sinceSec）。 */
  private buildDpsView(entries: readonly BattleSkillDamageEntry[], elapsedSec: number): DpsView {
    return buildDpsViewFromEntries(
      entries.map((entry) => ({
        skillKey: getActiveSkillSpec(entry.skillId)?.name ?? entry.skillId,
        damage: entry.totalDamage,
        sinceSec: entry.sinceSec,
        maxHit: entry.maxHit,
      })),
      elapsedSec,
    );
  }

  protected readonly statsOpen = signal(false);
  protected readonly statView = signal<BattleStatWindowView | null>(null);

  /** 開關左下角的角色資訊視窗；開啟時才向模擬器要一次最新分項。 */
  protected toggleStatsWindow(): void {
    const next = !this.statsOpen();
    this.statsOpen.set(next);
    this.statView.set(next ? this.buildStatView() : null);
  }

  /** 關閉角色資訊視窗（右上角 ×、Esc 或再按一次 C）。 */
  protected closeStatsWindow(): void {
    this.statsOpen.set(false);
    this.statView.set(null);
  }

  /**
   * 向模擬器索取四欄分項並轉成視窗資料。
   * 數值全部來自戰鬥實際使用的結算結果，這裡只做整數與百分比換算。
   */
  private buildStatView(): BattleStatWindowView | null {
    const state = this.state;
    const simulator = this.simulator;
    if (!state || !simulator) return null;
    const rows = simulator.statBreakdown().map<BattleStatRowView>((row) => ({
      key: row.key, base: row.base, gear: row.gear, run: row.run, total: row.total, unit: row.unit,
    }));
    const basic = state.player.skills.find((slot) => slot.isBasic);
    const overflow = state.overflowRules && basic ? simulator.getSkillTooltipStats(basic.id)?.overflow : undefined;
    const job = getJob(state.player.promotionId ?? state.player.jobId);
    const attackSpeed = this.buildAttackSpeedRow(simulator);
    return {
      rows,
      ...(attackSpeed && { attackSpeed }),
      ...(overflow && { metrics: this.buildOverflowRows(
        overflow, formatLocale(this.translate.locale(), 'interface'), 'battle.overflow.basicCritical',
      ) }),
      characterName: state.player.name,
      jobLabel: job ? this.translate.t(job.statWindowNameKey) : state.player.jobId,
      level: state.player.level,
    };
  }

  /**
   * 組出攻擊速度（ASPD）四欄顯示值。
   *
   * 總計與角色自帶顯示「ASPD（每秒次數）」，裝備與局內欄顯示 ASPD 差值；
   * 差值由各階段的實際普攻間隔換算，四捨五入誤差留在局內欄。
   */
  private buildAttackSpeedRow(simulator: BattleSimulator): BattleAttackSpeedRowView | null {
    const breakdown = simulator.attackSpeedBreakdown();
    if (!breakdown) return null;
    return this.attackSpeedRowView(breakdown);
  }

  /** 以目前戰鬥值組出「ASPD（每秒次數） | 普攻 Nx」的總計文字；沒有普攻時回傳 undefined。 */
  private attackSpeedTotalText(): string | undefined {
    const breakdown = this.simulator?.attackSpeedBreakdown();
    return breakdown ? this.attackSpeedRowView(breakdown).total : undefined;
  }

  /** 把攻擊速度分項換成顯示文字（角色資訊視窗與普攻提示共用）。 */
  private attackSpeedRowView(breakdown: NonNullable<ReturnType<BattleSimulator['attackSpeedBreakdown']>>): BattleAttackSpeedRowView {
    const locale = formatLocale(this.translate.locale(), 'interface');
    // 每秒次數最多一位小數；普攻溢出倍率沿用既有數字格式（最多兩位小數）。
    const rate = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    const multiplier = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    const value = (aspd: number, attacksPerSecond: number) => this.translate.translate('battle.stats.attackSpeedValue', {
      aspd,
      rate: rate.format(attacksPerSecond),
    });
    const delta = (change: number) => (change > 0 ? '+' : change < 0 ? '−' : '') + Math.abs(change);
    const { row, baseAttacksPerSecond, attacksPerSecond, overflowDamageMultiplier } = breakdown;
    const total = value(row.total, attacksPerSecond);
    return {
      base: value(row.base, baseAttacksPerSecond),
      gear: delta(row.gear),
      gearNegative: row.gear < 0,
      run: delta(row.run),
      runNegative: row.run < 0,
      total: formatAttackSpeedTotal(total, overflowDamageMultiplier,
        (key, args) => this.translate.translate(key, args), (value) => multiplier.format(value)),
    };
  }

  /** K 鍵切換 DPS 面板，並記住狀態（原作 `toggle`）。 */
  protected toggleDps(): void {
    const next = dpsToggleNext(this.showDps());
    this.showDps.set(next);
    if (next && this.state) this.throttleHud(this.state, true);
    try {
      this.storage.write(DPS_OPEN_KEY, dpsMemoryValue(next));
    } catch {
      // 記憶失敗不影響本局切換。
    }
  }

  /** 戰鬥閒置時預先建立一次隱藏選單，暖身首次開啟的縮放版面與素材解碼。 */
  private schedulePickerWarmup(): void {
    if (this.pickerWarmupScheduled || typeof requestIdleCallback !== 'function') return;
    this.pickerWarmupScheduled = true;
    requestIdleCallback(() => {
      if (this.destroyed || this.picker()) return;
      const view = this.buildWarmupPickerView();
      if (!view) return;
      this.pickerWarmupView.set(view);
      // 保留一瞬間讓 Angular 建立 DOM、觸發縮放版面與圖示／光暈紋理載入，再移除隱藏副本。
      setTimeout(() => {
        this.pickerWarmupView.set(null);
        this.pickerWarmupDone = true;
      }, 400);
    }, { timeout: 2500 });
  }

  /** 組出與正式選卡相近的暖身 view，觸發卡片縮放版面、光暈遮罩與技能圖示載入。 */
  private buildWarmupPickerView(): PickerView | null {
    const manifest = this.manifest;
    if (!manifest) return null;
    const translateFn: Translator = (key, args) => this.label(key, args);
    const warmupSkills = ['sight', 'firebolt', 'frost_diver']
      .map((id) => getSkill(id))
      .filter((skill): skill is NonNullable<typeof skill> => Boolean(skill));
    const choices: PickerChoiceView[] = warmupSkills.slice(0, 3).map((skill, index) => {
      const icon = resolveManifestIconUrl(manifest, skill.icon) ?? '';
      const choice: BattlePickerChoice = {
        id: 'new:' + skill.id,
        kind: BattlePickerChoiceKind.NewSkill,
        targetId: skill.id,
        titleKey: skill.name,
        descriptionKey: skill.desc ?? skill.name,
        icon,
        rarity: 2 + index,
      };
      const effectRows = pickerSkillEffects(choice, translateFn, this.translate.locale()).effectRows;
      const lines = effectRows.length ? [] : [this.label(skill.desc ?? skill.name)];
      return { ...choice, lines, effectRows };
    });
    if (choices.length === 0) return null;
    return {
      source: 'level',
      level: 2,
      choices,
      rerollsLeft: 0,
      banishesLeft: 0,
      focusesLeft: 0,
    };
  }

  /** 組出 level-up-picker 的 view：基本攻擊有武器時補上武器物品圖示，並以目前語系翻譯說明行。 */
  protected pickerView(): PickerView | null {
    const p = this.picker();
    if (!p) return null;
    const player = this.state?.player;
    const manifest = this.manifest;
    const translateFn: Translator = (key, args) => this.label(key, args);
    const choices = p.choices.map((choice) => {
      const skill = choice.kind === BattlePickerChoiceKind.UpgradeSkill || choice.kind === BattlePickerChoiceKind.Deity
        ? player?.skills.find((s) => s.id === choice.targetId) : undefined;
      const flags = pickerChoiceFlags(choice, skill);
      const descriptionArgs = choice.kind === BattlePickerChoiceKind.RunItem
        ? { ...choice.descriptionArgs, value: choice.descriptionArgs?.['value'] ?? choice.amount ?? 0.1 }
        : choice.descriptionArgs;
      return {
        id: choice.id,
        titleKey: choice.titleKey,
        descriptionKey: choice.descriptionKey,
        descriptionArgs,
        icon: resolvePickerCardIcon(choice, manifest, player),
        badgeKey: choice.badgeKey,
        freshKey: choice.freshKey,
        subKey: choice.subKey,
        ...pickerSkillEffects(choice, translateFn, this.translate.locale(), this.simulator?.previewPickerChoice(choice)),
        rarity: choice.rarity,
        focused: choice.focused,
        ...flags,
      };
    });

    // 欄位狀態（原作 pickerView：普攻放 basic，其餘已學技能依本局欄位順序放 learned）
    let skillSlots: PickerView['skillSlots'];
    let level = p.level;
    if (player) {
      const jobRank = getJob(player.promotionId ?? player.jobId)?.rank ?? 1;
      const sources = [
        ...player.skills.map((slot) => ({ id: slot.id, isBasic: slot.isBasic, level: slot.level })),
        ...Object.entries(player.passives).map(([id, passiveLevel]) => ({ id, isBasic: false, level: passiveLevel })),
      ];
      skillSlots = buildPickerSkillSlots(sources, jobRank, (slot) => {
        const active = getActiveSkillSpec(slot.id);
        const passive = PASSIVE_SKILL_SPECS[slot.id];
        const activeSlot = player.skills.find((skill) => skill.id === slot.id);
        const iconId = active?.icon ?? passive?.icon;
        return {
          nameKey: active?.name ?? passive?.name ?? slot.id,
          icon: slot.isBasic
            ? this.basicAttackIcon(player)
            : (iconId && manifest ? (resolveManifestIconUrl(manifest, iconId) ?? '') : ''),
          ...(passive ? { isPassive: true } : {}),
          ...(active && activeSlot ? this.buildSkillTooltipDetails(activeSlot, active.type) : {}),
        };
      });
      level = pickerProgressLevel(player.level, player.pendingLevelUps);
    }

    // 本局初始 perk 次數（activeAchievementPerks）
    const achievementProgress = this.baseInitConfig?.achievementProgress;
    const perkLimits = achievementProgress
      ? activeAchievementPerks(achievementProgress)
      : undefined;

    // 寶箱模式傳入 chestSlots（共用 buildRunItemHudView 的欄位加 vals）
    let chestSlots: PickerView['chestSlots'];
    if (player && (p.source === 'chest' || p.choices.some((choice) => choice.kind === BattlePickerChoiceKind.RunItem))) {
      chestSlots = buildChestSlots(
        {
          runItemSlots: player.runItemSlots,
          level: player.level,
          isEndless: this.stageId === 'endless',
          needsSkillDeity: player.needsSkillDeity,
          translate: (key, args) => this.label(key, args),
          locale: this.translate.locale(),
          skillCooldowns: player.skills,
        },
        manifest,
      );
    }

    return {
      ...p,
      choices,
      isTower: this.stageId === 'endless',
      deityRankInterval: p.choices.some((choice) => choice.kind === BattlePickerChoiceKind.Deity)
        ? SKILL_DEITY_RULE.every : undefined,
      canAutoSelectChests: p.source === 'chest' && player
        ? hasAutoChestChoice(p.choices, player.runItemSlots)
        : false,
      ...(level !== undefined ? { level } : {}),
      ...(skillSlots ? { skillSlots } : {}),
      ...(chestSlots ? { chestSlots } : {}),
      ...(perkLimits ? { perkLimits } : {}),
    } as PickerView;
  }

  /** 將玩家選擇交給模擬器。塔內的手動選擇另保留供重播。 */
  protected choosePicker(index: number): void {
    if (!this.simulator) return;
    this.arena?.recordChoice(index);
    const before = this.state?.player.skills;
    this.state = this.simulator.choosePickerOption(index);
    if (before && !this.activeReplay()) {
      for (const skill of this.state.player.skills) {
        if (!before.some(entry => entry.id === skill.id)) {
          this.chat.system('chat.system.skill', { skill: battleChatSkill(this.translate, skill.id) });
        }
      }
    }
    this.picker.set(this.state.pendingPicker);
  }

  /** 切換暫停。進入暫停時先發佈停止步進當下的 HUD 與 DPS。 */
  protected togglePause(): void {
    if (!this.simulator || !this.state || this.story?.dialogue || this.state.summary) return;
    const wasPaused = this.state.phase === BattlePhase.Paused;
    this.state = this.simulator.setPaused(!wasPaused);
    if (!wasPaused && this.state.phase === BattlePhase.Paused) this.throttleHud(this.state, true);
    this.phase.set(this.state.phase);
  }

  /** 觸控暫停鈕（原作 tc-pause → ro-pause → 暫停）。 */
  protected touchPause(): void {
    this.togglePause();
  }

  protected resume(): void {
    this.togglePause();
  }

  /** 開啟設定並暫停畫布的輸入收集。 */
  protected openOptions(): void {
    this.arena?.setInputEnabled(false);
    this.showOptions.set(true);
  }

  /** 關閉設定。若戰利品視窗仍在使用，等其關閉後恢復輸入。 */
  protected closeOptions(): void {
    this.showOptions.set(false);
    if (!this.hasActiveDropReveal()) {
      this.arena?.setInputEnabled(true);
    }
  }

  protected hasActiveDropReveal(): boolean {
    return (this.dropRevealView().queue?.length ?? 0) > 0;
  }

  /** 以稀有度提示確認已取得的物品，每局同時至多顯示四筆。 */
  private showCompactDrop(item: DropRevealItemView): void {
    this.showLootToast(item.name ?? this.label(item.nameKey), getRarityByIndex(item.quality).cls);
  }

  /** 顯示原作戰利品提示，同時保留至多四筆並在離開戰鬥時清除。 */
  private showLootToast(text: string, tone?: ReturnType<typeof getRarityByIndex>['cls']): void {
    const id = this.overlay.showToast({ text, tone, durationMs: 2700 });
    this.lootToastIds.push(id);
    if (this.lootToastIds.length > 4) this.overlay.dismissToast(this.lootToastIds.shift()!);
  }

  /** 在待看的戰利品後加入同一影格的展示，並暫停輸入。 */
  private enqueueDropReveals(items: readonly DropRevealItemView[]): void {
    if (items.length === 0) return;
    const wasEmpty = !this.hasActiveDropReveal();
    this.dropRevealView.update(({ queue = [] }) => ({ queue: [...queue, ...items] }));
    if (wasEmpty) {
      this.arena?.setInputEnabled(false);
    }
  }

  /** 移除已確認的戰利品，依目前面板或結算狀態恢復場次。 */
  protected onDropRevealDismissed(id: DropRevealItemView['id']): void {
    this.dropRevealView.update(({ queue = [] }) => ({
      queue: queue.filter((item) => item.id !== id),
    }));
    if (this.hasActiveDropReveal()) return;
    if (!this.showOptions() && !this.state?.summary) {
      this.arena?.setInputEnabled(true);
    }
    if (this.state?.summary) {
      this.syncState();
    }
  }

  protected abortRun(): void {
    if (!this.simulator) return;
    this.simulator.abort();
    this.state = this.simulator.getState();
    this.syncState();
  }

  protected confirmSummary(): void {
    if (this.settled) this.backToTown();
    else if (this.commitResults()) this.backToTown();
  }

  /** 原作 go-floor-next：結算存檔後以同角色、floor=n 重新進入樓層模式。 */
  protected continueTowerFloor(floor: number): void {
    if (!this.settled && !this.commitResults()) return;
    if (!this.characterId) return;
    void this.router.navigate(['/battle'], {
      queryParams: towerContinueQueryParams(this.characterId, floor),
    });
  }

  protected rerollPicker(): void {
    if (!this.simulator) return;
    this.state = this.simulator.rerollPicker();
    this.picker.set(this.state.pendingPicker);
  }

  protected banishPicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.banishPickerOption(index);
    this.picker.set(this.state.pendingPicker);
  }

  protected rerollCardPicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.rerollCard(index);
    this.picker.set(this.state.pendingPicker);
  }

  protected banishUpgradePicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.banishUpgrade(index);
    this.picker.set(this.state.pendingPicker);
  }

  protected focusPicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.focusPickerOption(index);
    this.picker.set(this.state.pendingPicker);
  }

  /** 循環一般戰鬥倍速，並寫入本局難度快照。 */
  protected cycleBattleSpeed(): void {
    const shortcuts = this.shortcutView();
    if (!this.simulator || !shortcuts || shortcuts.dead) return;
    this.state = this.simulator.setBattleSpeed(nextBattleSpeed(shortcuts.speed));
    this.syncState();
    this.checkpoint();
  }

  /** 切換指定的自動操作。啟用時也處理已開啟且相容的選單。 */
  protected toggleBattleShortcut(toggle: BattleShortcutToggle): void {
    const shortcuts = this.shortcutView();
    if (!shortcuts || shortcuts.dead) return;
    switch (toggle) {
      case 'compact':
        this.compactDrops.update((value) => !value);
        writeCompactDrops(this.storage, this.compactDrops());
        this.checkpoint();
        break;
      case 'autoPick': this.autoSelectSkills(!shortcuts.autoPick); break;
      case 'autoChest': this.autoSelectChests(!shortcuts.autoChest); break;
      case 'autoDeity': this.autoSelectDeity(!shortcuts.autoDeity); break;
    }
  }

  /** 讓選卡視窗與快捷面板使用同一個自動選卡設定。 */
  protected autoSelectSkills(value = true): void {
    if (!this.simulator) return;
    this.state = this.simulator.setAutoSelectSkills(value);
    this.syncState();
    this.checkpoint();
  }

  /** 讓選卡視窗與快捷面板使用同一個自動寶箱設定。 */
  protected autoSelectChests(value = true): void {
    if (!this.simulator) return;
    this.state = this.simulator.setAutoSelectChests(value);
    this.syncState();
    this.checkpoint();
  }

  /** 切換本局的神祇自動選擇並保存續玩快照。 */
  protected autoSelectDeity(value: boolean): void {
    if (!this.simulator) return;
    this.state = this.simulator.setAutoSelectDeity(value);
    this.syncState();
    this.checkpoint();
  }

  protected floorMode(): boolean {
    return this.towerFloorMode;
  }

  protected towerSaveUsed(): boolean {
    return this.towerSaveUsedFlag;
  }

  /** 使用結算後的角色進度顯示職業名稱、等級與經驗條。 */
  private toSummaryView(s: BattleSummary | null, convertedKafra?: number): PauseSummaryView | null {
    if (!s) return null;
    const { items: lootItems, cards: lootCards } = buildSummaryLootItems(
      s, this.manifest, (key, args) => this.label(key, args), this.translate.locale(), this.character?.job,
    );
    const { dps, totalDamage } = buildSummaryDps(s.damageBySkill, s.elapsedMs);

    // 升級結果：以結算前後的角色差值計算（與 settleCharacterRun 同一份結算，避免兩份邏輯）。
    const before = this.character;
    const after = before ? this.characters.read().find((c) => c.id === before.id) : undefined;
    const current = after ?? before;
    const oldLevel = before?.level ?? 1;
    const jobChanged = before !== undefined && current?.job !== before.job;
    const oldJobLevel = jobChanged ? 1 : (before?.jobLevel ?? 1);
    const newLevel = after?.level ?? oldLevel;
    const newJobLevel = after?.jobLevel ?? oldJobLevel;
    const jobId = current?.promotion ?? current?.job;
    const job = jobId && jobId !== 'novice' ? getJob(jobId) : undefined;
    const jobName = jobId
      ? this.label((current?.look.gender === 'f' ? job?.femaleNameKey : undefined) ?? job?.nameKey ?? jobId)
      : '';
    const rank = current ? (characterJob(current.job)?.rank ?? 1) : 1;
    const locksJobExperience = Boolean(current?.promotion) && rank === 1;
    const baseCap = BASE_LEVEL_CAP;
    const jobCap = JOB_LEVEL_CAP[rank];
    const isBaseMax = newLevel >= baseCap;
    const isJobMax = !locksJobExperience && newJobLevel >= jobCap;
    let jobExpGained = s.jobExpGained;
    let jobExpNotice: PauseSummaryView['jobExpNotice'];
    if (jobChanged) {
      jobExpGained = 0;
      jobExpNotice = { key: 'battle.summary.jobExpPromotion' };
    } else if (locksJobExperience) {
      jobExpGained = 0;
      jobExpNotice = { key: 'battle.summary.jobExpLegacy' };
    } else if (oldJobLevel >= jobCap) {
      jobExpGained = 0;
      jobExpNotice = { key: 'battle.summary.jobExpMax' };
    } else if (isJobMax && before) {
      // 職業滿級後，結算只顯示實際用於升級的經驗。
      jobExpGained = -before.jobExp;
      for (let level = oldJobLevel; level < jobCap; level++) jobExpGained += jobExperienceToNext(level);
      jobExpGained = Math.round(jobExpGained);
    } else if (s.zeroJobExpStageCap) {
      const { level, rank } = s.zeroJobExpStageCap;
      jobExpNotice = {
        key: rank === 2 ? 'battle.summary.jobExpSecondJobStageCap' : 'battle.summary.jobExpStageCap',
        args: { lv: level },
      };
    } else if (s.jobExpRoundedToZero) {
      jobExpNotice = { key: 'battle.summary.jobExpRounded' };
    }

    return {
      victory: s.victory,
      incomingDamage: s.incomingDamage && buildIncomingDamageView(s.incomingDamage, (key) => this.label(key)),
      cheatCommands: s.cheat?.commands,
      elapsedMs: s.elapsedMs,
      levelReached: s.levelReached,
      kills: s.kills,
      bossKills: s.bossKills,
      zenyEarned: s.zenyEarned,
      ...(!s.cheat && convertedKafra !== undefined && { convertedKafra }),
      jobName,
      hasExp: s.baseExpGained > 0 || s.jobExpGained > 0 || jobChanged || s.jobExpRoundedToZero === true,
      baseExpGained: s.baseExpGained,
      baseLevelsGained: newLevel - oldLevel,
      newBaseLevel: newLevel,
      statPointsGained: statBudget(newLevel) - statBudget(oldLevel),
      baseExpRatio: isBaseMax ? 1 : ((after?.exp ?? 0) / baseExperienceToNext(newLevel)),
      isBaseMaxLevel: isBaseMax,
      jobExpGained,
      ...(jobExpNotice && { jobExpNotice }),
      jobLevelsGained: newJobLevel - oldJobLevel,
      newJobLevel,
      talentPointsGained: newJobLevel - oldJobLevel,
      jobExpRatio: locksJobExperience ? 0 : (isJobMax ? 1 : ((after?.jobExp ?? 0) / jobExperienceToNext(newJobLevel))),
      isJobMaxLevel: isJobMax,
      lootItems,
      lootCards,
      dps,
      totalDamage,
      ...(s.endless ? {
        endless: {
          floorsNext: s.endless.floorsNext,
          score: s.endless.score,
          bestCombo: s.endless.bestCombo,
          startFloor: s.endless.startFloor,
          clearedFloors: s.endless.clearedFloors,
          pointsEarned: s.endless.pointsEarned,
          freePoints: (this.baseInitConfig?.towerProgress
            ? this.baseInitConfig.towerProgress.earned - this.baseInitConfig.towerProgress.spent
            : 0) + s.endless.pointsEarned,
        },
      } : {}),
    };
  }

  protected suspendRun(): void {
    if (!this.checkpoint(true)) return;
    this.settled = true;
    this.backToTown();
  }

  /** 結算、離開或存檔離開時，返回本局的出發據點。 */
  protected backToTown(): void {
    this.backToTownWithResumeFailure(null);
  }

  /**
   * 續玩失敗時回到廣場，並帶上失敗原因讓廣場顯示說明。
   * 沒有原因時等同一般返回，避免覆蓋其他流程既有的提示。
   */
  private backToTownWithResumeFailure(reason: 'unreadable' | 'missing' | 'blocked' | 'boss-expired' | 'boss-newer' | null): void {
    void this.router.navigate(['/town'], {
      queryParams: {
        characterId: this.characterId,
        ...(this.returnHub && { hub: this.returnHub }),
        ...(reason && { resumeFailed: reason }),
      },
    });
  }

  protected retryLoad(): void {
    window.location.reload();
  }

  protected retrySettlement(): void {
    this.commitResults();
  }

  /** 結算續玩的故事時，只消費本局讀取的快照。 */
  private shouldConsumeSnapshot(characterId: string): boolean {
    if (!this.story) return true;
    const checkpoint = this.resumedStoryCheckpoint;
    if (!checkpoint) return false;
    const current = this.runs.read(characterId);
    return current?.stage === checkpoint.stage && (checkpoint.runId
      ? current.runId === checkpoint.runId
      : current.runId === undefined && current.savedAt === checkpoint.savedAt && current.time === checkpoint.time);
  }

  /** 結算已完成的戰鬥，並在符合資格時保存本機塔樓重播。 */
  private commitResults(): boolean {
    const summary = this.state?.summary;
    if (!summary || !this.characterId || this.activeReplay()) return false;
    if (this.settled) return true;
    try {
      const savedAchievements = () => normalizeAchievements(
        readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined,
        this.characters.read().map(normalizeCharacter),
      );
      const achievementsBefore = summary.cheat ? [] : completedAchievements(savedAchievements());
      const convertedKafra = this.runs.settle(this.characterId, {
        ...battleRewards(summary, this.story?.finished ? summary.stageId : undefined),
        settleId: this.runSettleId,
        ...(this.state?.affixPoolRules && { affixPoolRules: this.state.affixPoolRules }),
        ...(this.state?.affixTierRules && { affixTierRules: 1 as const }),
        ...(this.state?.gearEffectRules && { gearEffectRules: this.state.gearEffectRules }),
        storyChoice: this.rewardChoice,
        cheated: !!summary.cheat,
      }, this.shouldConsumeSnapshot(this.characterId));
      if (!summary.cheat) {
        for (const achievement of completedAchievements(savedAchievements())) {
          if (!achievementsBefore.some(row => row.id === achievement.id)) {
            this.chat.system('chat.system.achievement', { name: this.label(achievement.name) });
          }
        }
        if (this.story?.finished) this.chat.system('chat.system.quest');
      }
      const replay = this.arena?.finishedReplay();
      if (replay) {
        try {
          saveLocalTowerReplay(this.storage, replay);
        } catch {
          // 本機重播儲存失敗不影響結算。
        }
      }
      this.settled = true;
      this.failedSettlement.set(false);
      this.error.set(undefined);
      // 結算視窗出現前關閉所有技能與品質提示，避免提示蓋在結算上。
      window.dispatchEvent(new Event('ro-close-tooltips'));
      this.summary.set(this.toSummaryView(summary, convertedKafra));
      return true;
    } catch {
      this.failedSettlement.set(true);
      this.error.set('battle.ui.couldnTSaveTheChanges');
      return false;
    }
  }
}
