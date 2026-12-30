import { firstRunTrial } from '@web/adapters/storage';
import { canRaiseStat, remainingStatPoints } from '@game/characters';
import { battlePortraitUrl } from '@web/adapters/battle';
import { bindTownMouse } from './town-mouse';
import { ChatLog } from '@web/adapters/chat-log';
import { ChatLogComponent } from '@web/ui/chat-log';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  Injector,
  NgZone,
  OnDestroy,
  ViewChild,
  afterNextRender,
  inject,
  input,
  computed,
  effect,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { GameLoop } from '@web/adapters/game-session';
import { InputRouter } from '@web/adapters/input';
import { fetchAssetManifest, type AssetManifest } from '@web/adapters/assets';
import {
  hasEquippedForgeChoice, type ApplyPresetContext, type ApplyPresetResult,
} from '@game/equipment';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective, RoWindowComponent, type NpcShortcutRequest } from '@web/ui/controls';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { patchProgressValues, progressRevision, readProgressValue } from '@web/adapters/save-game';
import {
  PET_STORAGE_KEY, parsePetCollection, petSpriteId, ACCOUNT_STASH_STORAGE_KEY, type AccountStash,
  COSMETICS_STORAGE_KEY, parseCosmeticCollection, wornCosmetics, type CosmeticCollection,
} from '@game/inventory';
import {
  consumeFestivalIncense, getStageById, getSpecialStageById, getStageDisplayName, STAGES, bestTowerRecordForCharacter,
  createTowerProgress, readTowerProgress, resetTowerUpgrades, towerMaximumFloor, upgradeTower,
  MS008_PRIZE_UNLOCK, resumeBlock, resumeFailureMessageKey, ResumeBlockReason, type ResumeBlock,
  type StoryRewardChoice, PLAZA_NPCS, TRAINING_GROUND_NPC_ID, PLAZA_START, SOUTH_GATE, SOUTH_GATE_NPCS,
  southGateWalkGrid, canSkipStory, computeClickPath, computeClickTarget, plazaRoToWorld,
  PLAZA_MOVE_RADIUS, TownEngine, type PlazaPoint, NPC_INTERACTION_DISTANCE,
} from '@game/stages';
import { getJob, type JobId } from '@game/jobs';
import {
  type ProgressKey, BOSS_TREE_RULES, RunReturnHub, bossSnapshotCompatibility, resolveRunReturnHub,
} from '@game';
import { PlayerPreferencesRepository, resolveFpsLimit } from '@web/adapters/player-settings';
import { readLocalTowerReplays, removeOutdatedTowerReplays } from '@web/adapters/storage/tower';
import { RunProgress } from '@web/adapters/run-progress';
import { StoryRewardComponent } from '@web/ui/run-progress';
import { computeCharacterGearScore, preserveStageGearAccess } from '@web/ui/inspect-gear';
import { buildPaperdollLook } from '@web/adapters/manage-cosmetics';
import { MenuAudio } from '@web/adapters/settings';
import { injectLegacyZenyNotice } from '@web/ui/save-transfer';
import { CHARACTER_STORAGE_KEY, hasHunterFalcon, normalizeCharacter, type Character } from '@game/characters';
import { CharacterRepository } from '@web/adapters/character';
import { readAccountStash } from '@web/adapters/account-stash';
import {
  PLAZA_CAMERA, applyPlazaZoomFactor, createPlazaCamera, rotateMoveByYaw, stepPlazaCamera,
  type PlazaCameraState,
} from '@renderer';
import { resolvePlazaShortcut } from '../model/plaza-shortcuts';
import { advanceClickPath, MOUSE_FOLLOW_INTERVAL, stepMouseFollow, isWalkableCell, type WalkGrid } from '@engine';
import { PlazaScene, directionFromMove } from '@web/adapters/plaza';
import { PlazaHudComponent } from './plaza-hud.component';
import { ArmoryDialogComponent } from './armory-dialog.component';
import { BlacksmithDialogComponent } from '../dialogs/blacksmith';
import { hasUnreadMail, MailboxDialogComponent } from '../dialogs/mailbox';
import { WIKI_TRANSLATION_DOMAINS, WikiDialogComponent, type WikiJobKey, type WikiVisit } from '@web/ui/wiki';
import { StageSelectDialogComponent, type StageLaunchEvent } from '../dialogs/stage-select';
import { TowerkeeperComponent } from '../dialogs/towerkeeper';
import { CharacterPanelComponent, type CharacterPanelChangeEvent } from '../dialogs/character-panel';
import { LoadoutPresetsDialogComponent } from '@web/ui/loadout-presets';
import { OptionsComponent } from '@web/ui/options';

import { NpcShopComponent } from '../dialogs/npc-shop';
import { PetKeeperComponent } from '../dialogs/petkeeper';
import { CosmeticsComponent } from '../dialogs/cosmetics';
import { AchievementsComponent } from '../dialogs/achievements';
import { warmAssets, stopWarmup } from '@web/adapters/pwa';

const TownWindow = {
  Smith: 'smith',
  Wiki: 'wiki',
  Stages: 'stages',
  Tower: 'tower',
  Shop: 'shop',
  Petkeeper: 'petkeeper',
  Cosmetics: 'cosmetics',
  Achievements: 'achievements',
  Armory: 'armory',
  Presets: 'presets',
  Character: 'character',
  Options: 'options',
  Mailbox: 'mailbox',
  Suspended: 'suspended',
  SkipStory: 'skip-story',
} as const;

/** 廣場可開啟的 NPC 視窗及角色與遊戲設定視窗。 */
type TownWindow = (typeof TownWindow)[keyof typeof TownWindow];

const NPC_WINDOWS = {
  smith: TownWindow.Smith, librarian: TownWindow.Wiki,
  captain: TownWindow.Stages, tower: TownWindow.Tower, vendor: TownWindow.Shop, petkeeper: TownWindow.Petkeeper,
  stylist: TownWindow.Cosmetics, chronicle: TownWindow.Achievements, armory: TownWindow.Armory, kafra: TownWindow.Presets,
  postman: TownWindow.Mailbox,
} as const;

/** 暫存服務視窗的來源視窗與操作位置，只在當次城鎮導覽使用。 */
interface NpcShortcutVisit {
  readonly window: (typeof NPC_WINDOWS)[NpcShortcutRequest['id']];
  readonly trigger: HTMLButtonElement;
  readonly dialogs: readonly HTMLDialogElement[];
  readonly scrollPositions: readonly { element: HTMLElement; top: number; left: number }[];
}

const PLAYER_SPEED = 320;

/** 普隆德拉廣場頁面（路由 'town'）。 */
/** 廣場載入失敗的翻譯 key。 */
const LOAD_FAILED_KEY = 'plaza.town.loadFailed';

@Component({
  selector: 'app-town',
  imports: [
    ChatLogComponent, PlazaHudComponent,
    ArmoryDialogComponent,
    BlacksmithDialogComponent,
    MailboxDialogComponent,
    WikiDialogComponent,
    StageSelectDialogComponent,
    TowerkeeperComponent,
    CharacterPanelComponent,
    LoadoutPresetsDialogComponent,
    OptionsComponent, NpcShopComponent, PetKeeperComponent, CosmeticsComponent, AchievementsComponent,
    RoWindowComponent, RoButtonDirective, StoryRewardComponent, TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="town-root">
      <canvas #battleCanvas class="town-canvas" [style.visibility]="sceneVisible() ? null : 'hidden'"></canvas>
      @if (!sceneVisible() && !error()) {
        <div class="town-loading" role="status">{{ (southGate() ? 'plaza.town.enteringSouthGate' : 'plaza.town.entering') | translate }}</div>
      }
      <plaza-hud
        [npcs]="plazaNpcs()"
        [southGate]="southGate()"
        [alertNpcIds]="alertNpcIds()"
        [character]="activeCharacter()"
        [portraitUrl]="portraitUrl()"
        [nearNpcId]="nearNpcId()"
        [promptLabel]="promptLabel()"
        (interact)="interactNpc($event)"
        (characterPanel)="openCharacterPanel()"
        (switchCharacter)="goCharacters()"
        (travel)="travelBetweenHubs()"
        (options)="openOptions()"
      />
      @if (sceneVisible()) {
        <ro-chat-log (command)="chat.system('chat.command.battleOnly')"
          (composerFocus)="focusTownChat()" />
      }
      @if (error()) {
        <button type="button" class="town-error" (click)="retryLoad()">{{ error()! | translate }}</button>
      }
    </div>

    @if (activeCharacter(); as character) {
      @if (sceneVisible() && trialUpgrade(); as offer) {
        <ro-window class="trial-upgrade" [windowTitle]="'global.trial.raise' | translate">
          <p>{{ 'global.trial.cost' | translate: offer.preview }}</p>
          <div class="resume-actions">
            <button roButton type="button" (click)="closeUpgrade()">{{ 'global.cancel' | translate }}</button>
            <button roButton type="button" variant="primary" (click)="applyUpgrade()">{{ 'global.trial.apply' | translate }}</button>
          </div>
        </ro-window>
      }
      <dialog #dialog class="town-dialog" (cancel)="closeWindow($event)"
        [attr.aria-label]="activeWindow() === 'tower' ? ('tower.keeper.endlessTower' | translate) : null">
        @switch (activeWindow()) {
          @case ('smith') {
            <ro-blacksmith-dialog
              [character]="character" [stash]="stash()" [otherCharacters]="otherCharacters()"
              (refined)="saveChange($event)" (stashChanged)="saveChange($event)"
              (reloadRequested)="reloadWorkshopState()" (closed)="closeWindow()" />
          }
          @case ('armory') {
            <ro-armory-dialog [character]="character" [stash]="stash()"
              (purchased)="onArmoryPurchased($event.stash)" (closed)="closeWindow()" />
          }
          @case ('wiki') {
            <ro-wiki-dialog [initialVisit]="wikiVisit()" [canOpenCharacter]="true"
              [availableNpcIds]="availableNpcIds()" (npcServiceRequested)="openNpcShortcut($event)"
              (characterJob)="openJobFromWiki($event)" (closed)="closeWindow()" />
          }
          @case ('stages') {
            <ro-stage-select-dialog [stash]="stash()" [claimed]="specialPrizeClaimed()" [cosmetics]="cosmetics()" (offeringsChanged)="saveChange($event)"
              [towerAvailable]="!southGate()" [towerEligible]="towerEligible()" [initialStageId]="towerStageHint()"
              [character]="character" [gearScore]="gearScore()" [otherCharacters]="otherCharacters()"
              [launchNotice]="expeditionLaunchNotice()" (noticeDismissed)="expeditionLaunchNotice.set(null)"
              (loadoutChanged)="saveChange({ character: $event })"
              (serviceRequested)="openWorldService($event)" (launched)="launchStage($event)" (storySkipped)="openSkipStory($event.storyId)" (closed)="closeWindow()" />
          }
          @case ('tower') {
            <towerkeeper
              [progress]="towerProgress()"
              [kafra]="stash().kafra"
              [eligible]="towerEligible()"
              [maxFloor]="towerMaxFloor()"
              [bestRecord]="towerBestRecord()"
              [replays]="towerReplays()"
              (enterTower)="enterTower($event)"
              (requestUpgrade)="buyTowerUpgrade($event)"
              (reset)="resetTower()"
              (replay)="watchTowerReplay($event)"
              (viewJob)="openTowerJob()"
              (viewStage)="openTowerStage($event)"
              (close)="closeWindow()"
            />
          }
          @case ('character') {
            <ro-character-panel
              [character]="character" [stash]="stash()" [otherCharacters]="otherCharacters()"
              [activeTab]="towerJobHint() ? 'talents' : 'equip'"
              [cosmeticsCollection]="cosmetics()" [petCollection]="pets()"
              [activeTab]="restoredCharacterJob() ? 'talents' : 'equip'" [initialTalentJob]="restoredCharacterJob()"
              [canBrowseJob]="true" (browseJob)="openWikiFromJob($event)"
              [availableNpcIds]="availableNpcIds()" (npcServiceRequested)="openNpcShortcut($event)"
              (stateChanged)="saveChange($event)" (closed)="closeWindow()" />
          }
          @case ('presets') {
            <ro-loadout-presets-dialog
              [character]="character"
              [stash]="stash()"
              [wornCosmetics]="wornFor(character)"
              [applyContext]="presetContext()"
              (applied)="onPresetApplied($event)"
              (closed)="closeWindow()"
            />
          }
          @case ('mailbox') { <ro-mailbox-dialog (closed)="closeWindow()" /> }
          @case ('skip-story') {
            @if (skipStoryId(); as storyId) {
              <ro-story-reward [character]="character" [stageId]="storyId" [canCancel]="true"
                (chosen)="skipStory($event)" (cancelled)="openStageWindow()" />
            }
          }
          @case ('suspended') {
            @if (suspended(); as snapshot) {
              <ro-window class="suspended-window" [windowTitle]="'plaza.town.suspendedTitle' | translate" [closable]="true"
                [closeLabel]="'global.close' | translate" (closed)="closeWindow()">
                <p [innerHTML]="'plaza.town.suspendedMessage' | translate: {
                  stage: stageName(snapshot.stage), t: runTime(snapshot.time), lv: snapshot.level ?? 1
                }"></p>
                @if (abandonConfirm()) {
                  <p class="resume-warning" role="alert" [innerHTML]="'plaza.town.abandonConfirm' | translate: {
                    stage: stageName(snapshot.stage), t: runTime(snapshot.time)
                  }"></p>
                  <div class="resume-actions">
                    <button roButton type="button" data-resume-action="cancel" (click)="cancelAbandon()">{{ 'global.cancel' | translate }}</button>
                    <button roButton type="button" class="resume-danger" (click)="abandonRun()">
                      {{ 'plaza.town.abandonConfirmAction' | translate }}
                    </button>
                  </div>
                } @else {
                  @if (resumeBlocked(); as blocked) {
                    <p class="resume-block" role="alert">{{ blocked.messageKey | translate }}</p>
                    @if (oldBossSnapshot()) {
                      <p>{{ (snapshot.cheat ? 'plaza.town.abandonOldCheat'
                        : 'plaza.town.resolveOldBossRun') | translate }}</p>
                    }
                  }
                  <div class="resume-actions">
                    <button roButton type="button" variant="primary" [disabled]="!!resumeBlocked()"
                      (click)="resumeRun()">{{ 'plaza.town.resume' | translate }}</button>
                    @if (!oldBossSnapshot() || !snapshot.cheat) {
                      <button roButton type="button" (click)="discardRun()">
                        {{ (oldBossSnapshot() ? 'plaza.town.settleOldBossRun' : 'plaza.town.discard') | translate }}
                      </button>
                    }
                    <button roButton type="button" class="resume-danger" data-resume-action="abandon" (click)="askAbandon()">{{ 'plaza.town.abandon' | translate }}</button>
                  </div>
                }
              </ro-window>
            }
          }
        }
      </dialog>
      @if (wikiJobOverlay(); as destination) {
        <dialog #wikiOverlay class="town-wiki-visit" (cancel)="closeJobWiki($event)">
          <ro-wiki-dialog initialSection="jobs" [initialJob]="destination.key" [initialVisit]="wikiVisit()"
            [availableNpcIds]="availableNpcIds()" (npcServiceRequested)="openNpcShortcut($event)"
            [returnCharacterJob]="destination.id" [canReturn]="true" (closed)="closeJobWiki()" />
        </dialog>
      }
      @if (characterJobOverlay(); as selectedJob) {
        <dialog #characterOverlay class="town-dialog" (cancel)="closeWikiCharacter($event)">
          <ro-character-panel [character]="character" [stash]="stash()" [otherCharacters]="otherCharacters()"
            [cosmeticsCollection]="cosmetics()" [petCollection]="pets()" activeTab="talents"
            [availableNpcIds]="availableNpcIds()" (npcServiceRequested)="openNpcShortcut($event)"
            [initialTalentJob]="selectedJob" (stateChanged)="saveChange($event)" (closed)="closeWikiCharacter()" />
        </dialog>
      }
      @switch (npcShortcut()?.window ?? activeWindow()) {
        @case ('shop') { <ro-npc-shop [characterId]="character.id" (closed)="closeWindow()" /> }
        @case ('petkeeper') { <ro-petkeeper (closed)="closeNpcService()" /> }
        @case ('cosmetics') { <ro-cosmetics [characterId]="character.id" (closed)="closeWindow()" /> }
        @case ('achievements') { <ro-achievements (closed)="closeNpcService()" /> }
        @case ('options') { <app-options (closed)="closeWindow()" /> }
      }
      @if (notice(); as message) {
        <aside class="town-notice" role="status">
          <p>{{ message.title | translate }}</p>
          @if (message.exp !== undefined) {
            <p [innerHTML]="'plaza.town.discardRewards' | translate: { exp: message.exp, job: message.job ?? 0 }"></p>
          }
          <button roButton type="button" (click)="notice.set(null)">{{ 'global.close' | translate }}</button>
        </aside>
      }
    }
  `,
  styles: [
    `
      :host { display: block; width: 100%; height: 100%; }
      .town-root { position: relative; width: 100%; height: 100%; overflow: hidden; background: var(--ro-menu-backdrop); }
      .town-loading { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; color: #fff; font-size: var(--fs-lg, 18px); }
      ro-chat-log { --chat-bottom: 18px; }
      @media (max-width: 720px), (max-height: 500px) {
        /* 行動版的角色操作列與互動提示都固定在畫面下緣。 */
        ro-chat-log { --chat-bottom: calc(100px + env(safe-area-inset-bottom)); }
      }
      .town-canvas { width: 100%; height: 100%; display: block; }
      .town-dialog { background: transparent; border: 0; color: inherit; padding: 0; max-width: min(96vw, 1080px); max-height: 94dvh; overflow: auto; }
      /* 廣場視窗統一縮放內容與提示。百科使用自己的介面比例。 */
      .town-dialog:not(:has(> ro-wiki-dialog)) {
        zoom: var(--ui);
        --ro-tooltip-zoom: 1;
        max-width: calc((100vw - 16px) / var(--ui));
        max-height: calc((100dvh - 16px) / var(--ui));
      }
      .town-dialog:has(> towerkeeper) { overflow: hidden; }
      dialog.town-dialog[open]:has(> ro-character-panel) {
        margin: 0;
        width: 100%;
        height: 100%;
        max-width: none;
        max-height: none;
        overflow: hidden;
        outline: none;
      }
      .trial-upgrade {
        position: fixed; z-index: 80; top: 25%; left: 50%; transform: translateX(-50%);
        width: min(340px, calc(100vw - 32px)); background: #f5fbff; color: #214b73; border-radius: 8px;
      }
      .trial-upgrade p { padding: 4px 12px; }
      .trial-upgrade .resume-actions { padding: 0 12px 12px; }
      .town-dialog::backdrop { background: rgb(0 0 0 / 36%); }
      .suspended-window { width: min(485px, calc((100vw - 24px) / var(--ui, 1))); }
      .resume-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: end; }
      .resume-warning {
        padding: 9px 11px; border-radius: 9px; border: 1px solid light-dark(#e4a2a2, var(--ro-border));
        background: light-dark(#fff0f0, var(--ro-warm-panel));
        color: light-dark(#8e2734, var(--danger));
      }
      .resume-danger {
        color: light-dark(#8e2734, var(--danger));
        background: light-dark(#fff0f0, var(--ro-warm-panel));
        border-color: light-dark(#e4a2a2, var(--ro-border));
      }
      .resume-block { margin: 0 0 8px; padding: 8px 10px; border: 1px solid #c9a13a; border-radius: 10px; background: light-dark(#fdf6e3, var(--ro-warm-panel)); color: light-dark(#7a5a10, #f2cb8d); }
      .town-notice { position: absolute; z-index: 10; bottom: 64px; right: 10px; max-width: 360px; padding: 12px; background: var(--ro-panel); color: var(--ro-text); border-radius: 7px; }
      .town-error { position: absolute; inset: 0; display: grid; place-items: center; color: #fff; background: rgba(0, 0, 0, 0.55); border: 0; font: inherit; cursor: pointer; }
    `,
  ],
})
/** 呈現廣場場景，並以同一個視窗入口管理角色與 NPC 介面。 */
export class TownComponent implements AfterViewInit, OnDestroy {
  @ViewChild('battleCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild(PlazaHudComponent) private hudRef?: PlazaHudComponent;

  readonly southGate = input(false);
  protected readonly plazaNpcs = computed(() => this.southGate() ? SOUTH_GATE_NPCS : PLAZA_NPCS);
  /** 頭上顯示驚嘆號的 NPC。開關視窗時重新讀取郵差的已讀狀態。 */
  protected readonly alertNpcIds = computed<readonly string[]>(() =>
    this.activeWindow() !== 'mailbox' && hasUnreadMail(this.storage) ? ['postman'] : []);
  /** 此存檔是否已領取特殊副本（Ms008）獎品；已領取時選單卡片顯示為已通關。 */
  protected readonly specialPrizeClaimed = computed(() => this.stash().unlocks.includes(MS008_PRIZE_UNLOCK));
  protected readonly nearNpcId = signal<string | undefined>(undefined);
  /** 靠近 NPC 時的互動翻譯 key。 */
  protected readonly promptLabel = signal('plaza.hud.interact');
  protected readonly error = signal<string | undefined>(undefined);
  @ViewChild('dialog') private dialogRef?: ElementRef<HTMLDialogElement>;
  private readonly wikiOverlay = viewChild<ElementRef<HTMLDialogElement>>('wikiOverlay');
  private readonly characterOverlay = viewChild<ElementRef<HTMLDialogElement>>('characterOverlay');

  private readonly zone = inject(NgZone);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly characters = inject(CharacterRepository);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly runs = inject(RunProgress);
  private readonly audio = inject(MenuAudio);
  @ViewChild(ChatLogComponent) private chatPanel?: ChatLogComponent;
  protected readonly chat = inject(ChatLog);
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly fpsLimit = computed(() => resolveFpsLimit(this.preferences.preferences()));
  private readonly characterId = this.route.snapshot.queryParamMap.get('characterId') ?? this.characters.activeId();
  private readonly workshopRevision = signal(0);
  private readonly storedRoster = computed(() => {
    this.workshopRevision();
    progressRevision();
    return this.characters.read();
  });
  protected readonly stash = computed(() => readAccountStash(this.storage, this.storedRoster()));
  private readonly roster = computed(() => preserveStageGearAccess(this.storage, this.storedRoster(), this.stash()));
  protected readonly activeCharacter = computed(() => {
    const character = this.roster().find(({ id }) => id === this.characterId);
    return character ? normalizeCharacter(character) : undefined;
  });
  protected readonly otherCharacters = computed(() => this.roster()
    .filter(({ id }) => id !== this.characterId).map(normalizeCharacter));
  protected readonly cosmetics = computed(() => {
    progressRevision();
    return parseCosmeticCollection(readProgressValue(this.storage, COSMETICS_STORAGE_KEY));
  });
  protected readonly pets = computed(() => {
    progressRevision();
    return parsePetCollection(readProgressValue(this.storage, PET_STORAGE_KEY));
  });
  protected readonly presetContext = computed<ApplyPresetContext>(() => ({
    otherCharacters: this.otherCharacters(),
    ownedPets: new Set(Object.keys(this.pets().pets)),
  }));
  protected readonly gearScore = computed(() => {
    const character = this.activeCharacter();
    return character ? computeCharacterGearScore(character, this.stash()) : 0;
  });
  protected readonly towerProgress = computed(() => {
    const character = this.activeCharacter();
    return readTowerProgress(character?.['endless']) ?? createTowerProgress();
  });
  protected readonly towerEligible = computed(() => {
    const character = this.activeCharacter();
    if (!character) return false;
    const job = getJob(character.promotion ?? character.job) ?? getJob(character.job);
    return Boolean(character.promotion) || (job?.rank ?? 1) >= 2;
  });
  protected readonly towerMaxFloor = computed(() => {
    const character = this.activeCharacter();
    if (!character) return 0;
    return towerMaximumFloor({
      advanced: this.towerEligible(),
      defeatedMvpIds: character.mvpsDefeated ?? [],
    });
  });
  private readonly allTowerReplays = computed(() => {
    progressRevision();
    return readLocalTowerReplays(this.storage);
  });
  protected readonly towerReplays = computed(() => {
    const id = this.activeCharacter()?.id;
    if (!id) return [];
    return this.allTowerReplays()
      .filter((entry) => entry.characterId === id)
      .map((entry) => ({ id: entry.id, floor: entry.floorReached, score: entry.score, startedAt: entry.startedAt }));
  });
  protected readonly towerBestRecord = computed(() => {
    const id = this.activeCharacter()?.id;
    return id ? bestTowerRecordForCharacter(this.allTowerReplays(), id) : undefined;
  });
  protected readonly skipStoryId = signal<string | null>(null);
  protected readonly activeWindow = signal<TownWindow | null>(null);
  protected readonly availableNpcIds = computed(() => new Set(this.plazaNpcs().map(({ id }) => id)));
  protected readonly npcShortcut = signal<NpcShortcutVisit | null>(null);
  private readonly navigationState = this.router.currentNavigation()?.extras.state;
  protected readonly wikiVisit = signal(this.navigationState?.['wikiVisit'] as WikiVisit | undefined);
  protected readonly restoredCharacterJob = signal(this.navigationState?.['wikiCharacterJob'] as JobId | undefined);
  protected readonly wikiJobOverlay = signal<{ key: WikiJobKey; id: JobId } | null>(null);
  protected readonly characterJobOverlay = signal<JobId | null>(null);
  protected readonly towerStageHint = signal<string | null>(null);
  protected readonly towerJobHint = signal(false);
  protected readonly sceneVisible = signal(false);
  protected readonly suspended = signal<ReturnType<RunProgress['read']>>(null);
  /** 本機續玩資料是否存在但無法驗證；供續玩提示說明原因。 */
  private readonly suspendedUnreadable = signal(false);
  /** 續玩提示是否已進入「放棄續玩」二次確認。 */
  protected readonly abandonConfirm = signal(false);
  protected readonly oldBossSnapshot = computed(() => this.resumeBlocked()?.reason === ResumeBlockReason.BossVersionExpired);
  /** 回傳停用續玩的原因，供提示及按鈕共用。 */
  protected readonly resumeBlocked = computed<ResumeBlock | null>(() => {
    const snapshot = this.suspended();
    return resumeBlock({
      hasSnapshot: Boolean(snapshot),
      unreadable: this.suspendedUnreadable(),
      stage: snapshot?.stage,
      bossCompatibility: snapshot ? bossSnapshotCompatibility(snapshot) : undefined,
      expandedContent: this.preferences.preferences().expandedContent,
    });
  });
  /** 新局若被詞條保護攔下，在遠征視窗內提供提示。 */
  protected readonly expeditionLaunchNotice = signal<string | null>(null);
  protected readonly notice = signal<{ title: string; exp?: number; job?: number } | null>(null);
  /** 查找續玩提示中的關卡名稱。未知的舊存檔保留既有顯示名稱。 */
  protected stageName(id: string): string {
    const stageId = id || 'prontera';
    const known = getSpecialStageById(stageId)
      || getStageById(stageId, true)
      || STAGES.some(({ story }) => story === stageId);
    return known ? this.i18n.t(`plaza.town.stage.${localeKeySegment(stageId)}`) : getStageDisplayName(stageId);
  }
  private readonly manifest = signal<AssetManifest | null>(null);
  /** 廣場與 NPC 提示使用的翻譯服務。 */
  private readonly i18n = inject(TranslateService);
  private destroyed = false;
  private readonly walkGridLoad = new AbortController();
  private pendingLaunch?: { stageId: string; extra: Record<string, number> };
  private lastConfirm = false;

  /** 清理本機舊重播，並處理戰鬥頁退回的續玩請求。 */
  constructor() {
    const showLegacyZenyNotice = injectLegacyZenyNotice();
    showLegacyZenyNotice();
    removeOutdatedTowerReplays(this.storage, BOSS_TREE_RULES);
    const resumeFailure = this.route.snapshot.queryParamMap.get('resumeFailed');
    const failureKey = resumeFailureMessageKey(resumeFailure);
    if (failureKey) this.notice.set({ title: failureKey });
    if (resumeFailure === ResumeBlockReason.BossVersionExpired) {
      // 等待原生對話框進入 DOM，讓玩家回到據點時可直接處理舊局。
      afterNextRender(() => {
        if (this.activeWindow() || !this.characterId) return;
        const snapshot = this.runs.read(this.characterId);
        if (snapshot && bossSnapshotCompatibility(snapshot) === 'expired') {
          this.notice.set(null);
          this.suspended.set(snapshot);
          this.openWindow('suspended');
        }
      });
    }
    effect(() => {
      const fpsLimit = this.fpsLimit();
      this.loop?.setFpsLimit(fpsLimit);
    });
    effect(() => {
      const manifest = this.manifest();
      const character = this.activeCharacter();
      if (!this.scene || !manifest || !character) return;
      void this.loadLook(this.scene, manifest, character);
    });
  }

  private scene: PlazaScene | null = null;
  private engine: TownEngine | null = null;
  private input: InputRouter | null = null;
  private loop: GameLoop | null = null;
  private readonly cameraCleanups: Array<() => void> = [];
  private player = { x: 0, y: 0 };
  private camera: PlazaCameraState = createPlazaCamera();
  private lastTime = 0;
  private moving = false;
  private facing = { x: 0, y: -1 };
  private walkGrid: WalkGrid | null = null;
  private clickPath: PlazaPoint[] | null = null;
  private clickTalkToId: string | null = null;
  private mouseX = 0;
  private mouseY = 0;
  private mouseHold = false;
  private mouseFollowAccum = 0;

  /** 載入目前據點並在角色與地形就緒後啟動輸入及場景。 */
  async ngAfterViewInit(): Promise<void> {
    const character = this.activeCharacter();
    if (!character) {
      void this.router.navigate(['/characters']);
      return;
    }
    if (this.characters.activeId() !== character.id) this.characters.select(character.id);

    let manifest: AssetManifest;
    try {
      manifest = await fetchAssetManifest();
    } catch {
      if (!this.destroyed) this.error.set(LOAD_FAILED_KEY);
      return;
    }
    if (this.destroyed) return;
    const canvas = this.canvasRef.nativeElement;
    const southGate = this.southGate() ? SOUTH_GATE : undefined;
    const worldWidth = southGate?.worldWidth ?? 4096;
    const worldHeight = southGate?.worldHeight ?? 4096;
    const start = southGate?.start ?? plazaRoToWorld(PLAZA_START.roX, PLAZA_START.roZ);
    this.player = { x: start.x, y: start.y };

    try {
      const scene = this.createScene(canvas, manifest);
      this.scene = scene;
      warmAssets(manifest, [southGate?.mapId ?? 'prontera_plaza', 'sunken', ...STAGES.flatMap(({ map }) => map ? [map] : [])]);
      this.scene.resize(canvas.clientWidth || 1280, canvas.clientHeight || 800);
      this.engine = new TownEngine(worldWidth, worldHeight, this.plazaNpcs(), (x, y) =>
        southGate && this.walkGrid ? isWalkableCell(this.walkGrid, x, y) : this.scene?.terrainWalkable(x, y) ?? true,
      southGate?.movement);
      await Promise.all([
        scene.ready,
        this.loadLook(scene, manifest, character),
        this.i18n.preloadDomains([
          ...WIKI_TRANSLATION_DOMAINS, 'global', 'talent', 'tower', 'chat',
        ]),
      ]);
      if (this.destroyed || this.scene !== scene) return;
      await this.snapWalkGrid();
      if (this.destroyed || this.scene !== scene) return;
      scene.render(this.player, this.camera, this.playerPose(), this.walkGrid);
      this.manifest.set(manifest);
      this.sceneVisible.set(true);
      if (this.wikiVisit()) {
        const job = this.restoredCharacterJob();
        this.openWindow(job ? TownWindow.Character : TownWindow.Wiki);
        if (job) this.openWikiFromJob(job);
      }
      if (southGate) this.audio.useTrack('field');
    } catch {
      this.scene?.dispose();
      this.scene = null;
      this.engine = null;
      if (!this.destroyed) this.error.set(LOAD_FAILED_KEY);
      return;
    }

    this.input = new InputRouter(canvas, { gamepadEnabled: true });
    if (!this.isDialogOpen()) this.input.attach();
    this.bindResize(canvas);
    this.bindMouseClick(canvas);

    this.zone.runOutsideAngular(() => {
      this.loop = new GameLoop({
        fixedStepMs: 1000 / 30,
        onUpdate: () => this.step(),
        onRender: () => this.render(),
      });
      this.loop.setFpsLimit(this.fpsLimit());
      this.loop.start();
    });
  }

  protected readonly portraitUrl = signal('');
  private portraitRevision = 0;

  /** 同步場景與頭像的外觀。頭像失敗時保留姓名縮寫，不阻擋場景載入。 */
  private loadLook(scene: PlazaScene, manifest: AssetManifest, character: Character): Promise<void> {
    const parts = buildPaperdollLook(manifest, character, this.stash().inventory, wornCosmetics(this.cosmetics(), character.id));
    const revision = ++this.portraitRevision;
    void battlePortraitUrl(manifest, character.look, parts).then((url) => {
      // 裝備切換可能比素材載入快，只接受目前場景最後一次請求。
      if (!this.destroyed && this.scene === scene && revision === this.portraitRevision) {
        this.portraitUrl.set(url);
      }
    });
    const pet = character.pet ? petSpriteId(this.pets(), character.pet) : undefined;
    return scene.setPlayerLook(character.look, parts, pet, hasHunterFalcon(character));
  }

  /** 兩座據點共用場景渲染器與角色圖層。 */
  private createScene(canvas: HTMLCanvasElement, manifest: AssetManifest): PlazaScene {
    return new PlazaScene(canvas, manifest, this.plazaNpcs(), this.southGate() ? SOUTH_GATE : undefined);
  }

  /** 原作 `Gt.fail` 的「按此重試」：重新載入頁面。 */
  protected retryLoad(): void {
    window.location.reload();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.walkGridLoad.abort();
    stopWarmup();
    for (const cleanup of this.cameraCleanups) cleanup();
    this.cameraCleanups.length = 0;
    this.loop?.stop();
    this.input?.detach();
    this.scene?.dispose();
    this.loop = null;
    this.input = null;
    this.scene = null;
    this.engine = null;
    const dialog = this.dialogRef?.nativeElement;
    if (dialog?.open) dialog.close();
    this.activeWindow.set(null);
    this.pendingLaunch = undefined;
  }

  /** 將目前的鍵盤與點擊移動交還聊天。 */
  protected focusTownChat(): void {
    this.input?.clearKeyboard();
    this.clickPath = null;
    this.clickTalkToId = null;
  }

  /** 只在沒有覆蓋層時執行廣場快捷鍵，讓原生對話框接收關閉請求。 */
  @HostListener('window:keydown', ['$event'])
  protected onWindowKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing || (event.target instanceof Element && event.target.closest('[data-chat-panel]'))) return;
    if (event.key === 'Escape' && event.repeat) {
      event.preventDefault();
      return;
    }
    const dialogOpen = this.isDialogOpen();
    if (event.key === 'Escape' && !dialogOpen && this.notice()) {
      event.preventDefault();
      this.notice.set(null);
      return;
    }
    if (!dialogOpen && this.chatPanel && event.key === 'Enter' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      this.chatPanel.focusComposer();
      return;
    }
    const action = resolvePlazaShortcut({
      key: event.key,
      repeat: event.repeat,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      target: event.target,
      dialogOpen,
      hasNearNpc: Boolean(this.nearNpcId()),
    });
    if (!action) return;
    event.preventDefault();
    if (action === 'character') this.openCharacterPanel();
    else if (action === 'switch') this.goCharacters();
    else if (action === 'options') this.openOptions();
    else if (action === 'interact') {
      const nearId = this.nearNpcId();
      if (nearId) {
        this.interactNpc(nearId);
      }
    }
  }

  /** 只開啟目前據點提供的 NPC 服務。 */
  protected interactNpc(npcId: string): void {
    if (this.activeWindow() || !this.availableNpcIds().has(npcId)) return;
    if (npcId === TRAINING_GROUND_NPC_ID) {
      void this.router.navigate(['/training-ground'], { queryParams: { characterId: this.characterId } });
      return;
    }
    if (!Object.hasOwn(NPC_WINDOWS, npcId)) return;
    this.openWindow(NPC_WINDOWS[npcId as keyof typeof NPC_WINDOWS]);
  }

  /** 只從目前開啟的城鎮角色或百科視窗進入此據點提供的服務。 */
  protected openNpcShortcut({ id, trigger }: NpcShortcutRequest): void {
    const active = this.activeWindow();
    if ((active !== TownWindow.Wiki && active !== TownWindow.Character) || this.npcShortcut()
      || !this.activeCharacter() || !this.availableNpcIds().has(id)) return;
    const dialogs = [this.dialogRef, this.wikiOverlay(), this.characterOverlay()]
      .map((ref) => ref?.nativeElement)
      .filter((dialog): dialog is HTMLDialogElement => Boolean(dialog?.open));
    const source = trigger.closest('dialog');
    if (!source || source !== dialogs.at(-1)) return;

    // 關閉原生視窗會保留 Angular 元件狀態，但重開時瀏覽器可能捲動至預設焦點。
    const scrollPositions: NpcShortcutVisit['scrollPositions'][number][] = [];
    for (let element = trigger.parentElement; element && source.contains(element); element = element.parentElement) {
      scrollPositions.push({ element, top: element.scrollTop, left: element.scrollLeft });
    }
    for (const dialog of [...dialogs].reverse()) dialog.close();
    this.npcShortcut.set({ window: NPC_WINDOWS[id], trigger, dialogs, scrollPositions });
  }

  /** 關閉服務後恢復來源視窗。從廣場 NPC 進入時回到城鎮。 */
  protected closeNpcService(): void {
    const visit = this.npcShortcut();
    if (!visit) {
      this.closeWindow();
      return;
    }
    this.npcShortcut.set(null);
    afterNextRender(() => {
      if (!visit.dialogs.every((dialog) => dialog.isConnected)) return;
      for (const dialog of visit.dialogs) dialog.showModal();
      visit.trigger.focus({ preventScroll: true });
      for (const { element, left, top } of visit.scrollPositions) {
        element.scrollLeft = left;
        element.scrollTop = top;
      }
    }, { injector: this.injector });
  }

  /** 世界地圖只轉到目前據點提供的服務。入場、消耗及選層仍由原視窗檢查。 */
  protected openWorldService(id: string): void {
    if (this.activeWindow() !== TownWindow.Stages || !this.availableNpcIds().has(id)) return;
    if (id === 'tower') this.openWindow(NPC_WINDOWS[id]);
  }

  /** 在角色面板上開啟百科，保持原分頁、篩選、捲動位置及焦點。 */
  protected openWikiFromJob(id: JobId): void {
    const key = id === 'bard' && this.activeCharacter()?.look.gender === 'f' ? 'dancer' : id;
    this.wikiJobOverlay.set({ id, key });
    afterNextRender(() => this.wikiOverlay()?.nativeElement.showModal(), { injector: this.injector });
  }

  /** 關閉職業查詢，讓原角色面板恢復操作。 */
  protected closeJobWiki(event?: Event): void {
    event?.preventDefault();
    this.wikiOverlay()?.nativeElement.close();
    this.wikiJobOverlay.set(null);
    this.wikiVisit.set(undefined);
  }

  /** 從圖書館開啟角色職業分頁，非所屬職業時預選現職。 */
  protected openJobFromWiki(id: JobId): void {
    this.characterJobOverlay.set(id);
    afterNextRender(() => this.characterOverlay()?.nativeElement.showModal(), { injector: this.injector });
  }

  /** 關閉圖書館上的角色面板，保留百科原有查詢和捲動位置。 */
  protected closeWikiCharacter(event?: Event): void {
    event?.preventDefault();
    this.characterOverlay()?.nativeElement.close();
    this.characterJobOverlay.set(null);
  }

  protected openCharacterPanel(): void {
    this.openWindow('character');
  }

  protected openOptions(): void {
    this.openWindow('options');
  }

  /** 清除當次捷徑，避免下次找鐵匠時覆蓋已保存的分頁。 */
  protected closeWindow(event?: Event): void {
    event?.preventDefault();
    this.dialogRef?.nativeElement.close();
    this.activeWindow.set(null);
    this.npcShortcut.set(null);
    this.wikiVisit.set(undefined);
    this.restoredCharacterJob.set(undefined);
    this.towerStageHint.set(null);
    this.towerJobHint.set(false);
    this.abandonConfirm.set(false);
    this.suspendedUnreadable.set(false);
    this.input?.attach();
    this.pendingLaunch = undefined;
    this.expeditionLaunchNotice.set(null);
  }

  protected goCharacters(): void {
    void this.router.navigate(['/characters']);
  }

  /** 沿用目前角色前往另一座據點。南門的離開按鈕返回中心廣場。 */
  protected travelBetweenHubs(): void {
    void this.router.navigate(['/town'], {
      queryParams: { characterId: this.characterId, ...(!this.southGate() && { hub: RunReturnHub.SouthGate }) },
    });
  }

  protected onArmoryPurchased(stash: AccountStash): void {
    this.audio.playUi();
    this.saveChange({ stash });
  }

  /** 返回工坊時重讀角色與倉庫，即使玩家沒有在商店成交也適用。 */
  protected reloadWorkshopState(): void {
    this.workshopRevision.update((value) => value + 1);
  }

  protected readonly trialUpgrade = computed(() => {
    const c = this.activeCharacter();
    if (!c || firstRunTrial?.rewardFor() !== c.id) return null;
    const before = c.stats.vit;
    const stats = { ...c.stats };
    while (stats.vit < before + 10 && canRaiseStat(c.level, stats, 'vit')) stats.vit++;
    if (stats.vit === before) return null;
    const cost = remainingStatPoints(c.level, c.stats) - remainingStatPoints(c.level, stats);
    return { character: { ...c, stats }, preview: { cost, before, after: stats.vit, delta: stats.vit - before } };
  });

  /** 略過預覽，不扣點也不更動角色。 */
  protected closeUpgrade(): void {
    firstRunTrial?.rewardFor.set('');
  }

  /** 依最新可用點數套用預覽，透過城鎮既有存檔流程寫入。 */
  protected applyUpgrade(): void {
    const offer = this.trialUpgrade();
    if (!offer) return;
    this.saveChange({ character: offer.character });
    if (this.activeCharacter()?.stats.vit !== offer.preview.after) return;
    this.closeUpgrade();
    this.notice.set({ title: 'global.trial.done' });
  }

  /** 同時保存角色及倉庫。 */
  protected saveChange(change: Partial<CharacterPanelChangeEvent> & { cosmetics?: CosmeticCollection }): void {
    const values = new Map<ProgressKey, unknown>();
    const roster = this.roster();
    const updated = roster.map((entry) => change.character?.id === entry.id ? change.character : entry);
    if (updated.some((entry, index) => entry !== roster[index])) values.set(CHARACTER_STORAGE_KEY, updated);
    if (change.stash) values.set(ACCOUNT_STASH_STORAGE_KEY, change.stash);
    if (change.cosmetics) values.set(COSMETICS_STORAGE_KEY, change.cosmetics);
    if (change.wornCosmetics && this.characterId) {
      const collection = this.cosmetics();
      values.set(COSMETICS_STORAGE_KEY, { ...collection, worn: { ...collection.worn, [this.characterId]: change.wornCosmetics } });
    }
    try {
      patchProgressValues(this.storage, values);
    } catch {
      this.notice.set({ title: 'global.saveChangesFailed' });
    }
  }

  protected onPresetApplied(result: ApplyPresetResult): void {
    this.saveChange({
      character: result.character,
      stash: result.stash,
      wornCosmetics: result.wornCosmetics,
    });
  }

  protected wornFor(character: Character): ReturnType<typeof wornCosmetics> {
    return wornCosmetics(this.cosmetics(), character.id);
  }

  protected openSkipStory(id: string): void {
    if (!this.characterId || !canSkipStory(this.roster(), this.characterId, id)) return;
    this.skipStoryId.set(id);
    this.openWindow('skip-story');
  }

  protected openStageWindow(): void {
    this.openWindow('stages');
  }

  protected skipStory(choice: StoryRewardChoice): void {
    const stage = this.skipStoryId();
    if (!stage || !this.characterId || !canSkipStory(this.roster(), this.characterId, stage)) return;
    try {
      this.runs.skipStory(this.characterId, stage, choice);
      this.openStageWindow();
    } catch {
      this.notice.set({ title: 'global.saveChangesFailed' });
    }
  }

  /** 確認遠征後交給既有續玩與入場保護，重試時清除舊提示。 */
  protected launchStage(event: StageLaunchEvent): void {
    this.expeditionLaunchNotice.set(null);
    this.launch(event.stageId, event.isStory, event.useIncense);
  }

  /** 從塔守護者前往角色的職業頁，保留正常二轉流程。 */
  protected openTowerJob(): void {
    this.towerJobHint.set(true);
    this.openCharacterPanel();
    this.focusDialogControl('ro-character-panel [role="tab"][aria-selected="true"]');
  }

  /** 從塔守護者查看下一區的對應關卡，由玩家決定是否出發。 */
  protected openTowerStage(stageId: string): void {
    this.towerStageHint.set(stageId);
    this.openStageWindow();
    this.focusDialogControl('ro-world-map .pin[aria-pressed="true"]');
  }

  /** 等候對話框內容更新，再將焦點移到可操作的目標。 */
  private focusDialogControl(selector: string): void {
    afterNextRender(() => {
      this.dialogRef?.nativeElement.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    }, { injector: this.injector });
  }

  /** 再次檢查資格與選層範圍，再進入共用的出發流程。 */
  protected enterTower(floor: number): void {
    if (!this.characterId || !this.towerEligible() || this.towerMaxFloor() <= 0) return;
    const clamped = Math.max(1, Math.min(this.towerMaxFloor(), Math.trunc(floor)));
    this.offerRunOrEnter('endless', { floor: clamped });
  }

  protected watchTowerReplay(replayId: string): void {
    if (!this.characterId || !replayId) return;
    this.closeWindow();
    void this.router.navigate(['/battle'], {
      queryParams: { stageId: 'endless', characterId: this.characterId, replayId },
    });
  }

  protected buyTowerUpgrade(upgradeId: string): void {
    const character = this.activeCharacter();
    if (!character) return;
    const res = upgradeTower(this.towerProgress(), upgradeId);
    if (res.errorKey) return;
    this.saveChange({ character: { ...character, endless: res.progress } });
  }

  /** 以目前進度與卡普拉餘額重新驗證重置，並一起儲存角色與帳戶。 */
  protected resetTower(): void {
    const character = this.activeCharacter();
    if (!character) return;
    const stash = this.stash();
    const res = resetTowerUpgrades(this.towerProgress(), stash.kafra);
    if (res.errorKey) return;
    this.saveChange({
      character: { ...character, endless: res.progress },
      stash: { ...stash, kafra: res.kafra },
    });
  }

  protected launch(stageId: string, story = false, incense = false): void {
    if (!this.characterId) return;
    const extra = { ...(story && { story: 1 }), ...(incense && { incense: 1 }) };
    this.offerRunOrEnter(stageId, extra);
  }

  /** 提供尚未結束的正常或作弊局續玩，再接受新場次。 */
  private offerRunOrEnter(stageId: string, extra: Record<string, number>): void {
    if (!this.characterId) return;
    const read = this.runs.inspect(this.characterId);
    if (read.state === 'invalid') {
      // 有續玩資料但讀不回來：先清除並告知玩家，這次不直接覆蓋成新的一局。
      this.runs.clearUnreadable(this.characterId);
      this.closeWindow();
      this.notice.set({ title: 'plaza.town.resumeUnreadable' });
      return;
    }
    if (read.snapshot) {
      this.pendingLaunch = { stageId, extra };
      this.suspended.set(read.snapshot);
      this.suspendedUnreadable.set(false);
      this.abandonConfirm.set(false);
      this.openWindow('suspended');
      return;
    }
    this.enterBattle(stageId, extra);
  }

  protected canResumeStage(stageId: string): boolean {
    return this.preferences.preferences().expandedContent || !getStageById(stageId, true)?.expanded;
  }

  protected resumeRun(): void {
    const blocked = this.resumeBlocked();
    if (blocked) {
      // 直接按到停用的按鈕或程式呼叫時，仍要把原因顯示出來。
      this.notice.set({ title: blocked.messageKey });
      return;
    }
    const snapshot = this.suspended();
    if (!snapshot) return;
    // 新制裝備等待選詞時不能入場：先關閉續玩提示，否則提示會被上層對話框蓋住。
    if (hasEquippedForgeChoice(this.stash().inventory, this.activeCharacter()?.equipped ?? {})) {
      void this.i18n.preloadDomains(['equipment']);
      this.closeWindow();
      this.notice.set({ title: 'equipment.forge.battleBlocked' });
      return;
    }
    this.enterBattle(snapshot.stage, { resume: 1 });
  }

  /** 進入「放棄續玩」的二次確認，避免誤觸直接刪除快照。 */
  protected askAbandon(): void {
    this.abandonConfirm.set(true);
    this.focusDialogControl('[data-resume-action="cancel"]');
  }

  /** 取消放棄續玩，回到續玩提示的主要動作。 */
  protected cancelAbandon(): void {
    this.abandonConfirm.set(false);
    this.focusDialogControl('[data-resume-action="abandon"]');
  }

  /**
   * 放棄未完成的續玩：刪除續玩快照，不結算、不發獎勵。
   * 若是在出征前因續玩提示被攔下，放棄後直接前往剛才選擇的關卡。
   */
  protected abandonRun(): void {
    if (!this.characterId) return;
    try {
      this.runs.abandon(this.characterId);
      this.suspended.set(null);
      this.abandonConfirm.set(false);
      const requested = this.pendingLaunch;
      this.pendingLaunch = undefined;
      if (requested) {
        this.enterBattle(requested.stageId, requested.extra);
        return;
      }
      this.openWindow('stages');
      this.notice.set({ title: 'plaza.town.runAbandoned' });
    } catch {
      this.notice.set({ title: 'global.saveChangesFailed' });
    }
  }

  /** 結算已保存的進度後，回到選關或繼續先前選擇的出征。 */
  protected discardRun(): void {
    if (!this.characterId) return;
    try {
      const snapshot = this.runs.discard(this.characterId);
      this.suspended.set(null);
      const requested = this.pendingLaunch;
      this.pendingLaunch = undefined;
      if (requested) {
        this.enterBattle(requested.stageId, requested.extra);
        return;
      }
      this.openWindow('stages');
      if (snapshot?.cheat) this.chat.system('chat.summary.cheated');
      else if (snapshot) this.notice.set({ title: 'plaza.town.runDiscarded', exp: snapshot.charExp.base ?? 0, job: snapshot.charExp.job ?? 0 });
    } catch {
      this.notice.set({ title: 'global.saveChangesFailed' });
    }
  }

  protected runTime(seconds: number): string {
    const whole = Math.floor(seconds);
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
  }

  /** 選定已支付的裝備詞條後，才能帶該裝備進入戰鬥。 */
  private enterBattle(stageId: string, extra: Record<string, number>): void {
    if (hasEquippedForgeChoice(this.stash().inventory, this.activeCharacter()?.equipped ?? {})) {
      void this.i18n.preloadDomains(['equipment']);
      if (this.activeWindow() === TownWindow.Stages) {
        this.expeditionLaunchNotice.set('equipment.forge.battleBlocked');
        this.focusDialogControl('.expedition-alert');
      } else {
        if (this.activeWindow() === TownWindow.Suspended) this.closeWindow();
        this.notice.set({ title: 'equipment.forge.battleBlocked' });
      }
      return;
    }
    let queryExtra = extra;
    if ((stageId === 'louyang' || stageId === 'snow_festival') && extra['incense'] === 1) {
      const consumed = consumeFestivalIncense(this.stash(), stageId);
      if (consumed.ok) {
        try {
          patchProgressValues(this.storage, new Map([[ACCOUNT_STASH_STORAGE_KEY, consumed.stash]]));
        } catch {
          this.notice.set({ title: 'global.saveChangesFailed' });
          return;
        }
      } else {
        const { incense: _unused, ...rest } = extra;
        queryExtra = rest;
      }
    }
    this.closeWindow();
    const returnHub = this.southGate() ? resolveRunReturnHub(stageId, RunReturnHub.SouthGate) : undefined;
    void this.router.navigate(['/battle'], {
      queryParams: { stageId, characterId: this.characterId, ...queryExtra, ...(returnHub && { returnHub }) },
    });
  }

  /** 啟用目前的廣場視窗，並在離開捷徑目標時清除預選。 */
  private openWindow(window: TownWindow): void {
    if (window !== 'stages') this.towerStageHint.set(null);
    if (window !== 'character') this.towerJobHint.set(false);
    this.activeWindow.set(window);
    this.mouseHold = false;
    this.input?.detach();
    const dialog = this.dialogRef?.nativeElement;
    if (!dialog || dialog.open) return;
    if (window === 'shop' || window === 'petkeeper' || window === 'cosmetics' || window === 'achievements' || window === 'options') return;
    dialog.showModal();
  }

  private isDialogOpen(): boolean {
    if (this.activeWindow() !== null) return true;
    return Boolean(document.querySelector('dialog[open], .overlay:not(.hidden)'));
  }

  private bindResize(canvas: HTMLCanvasElement): void {
    const onResize = (): void => {
      this.scene?.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
    };
    window.addEventListener('resize', onResize);
    this.cameraCleanups.push(() => {
      window.removeEventListener('resize', onResize);
    });
  }

  /** 按下時立即移動，長按後由場景步進控制取點頻率。 */
  private bindMouseClick(canvas: HTMLCanvasElement): void {
    this.cameraCleanups.push(bindTownMouse(canvas, {
      blocked: () => this.isDialogOpen(),
      point: (x, y) => {
        this.mouseX = x;
        this.mouseY = y;
      },
      press: () => {
        this.mouseHold = true;
        this.mouseFollowAccum = 0;
        this.pickToMove();
      },
      release: () => { this.mouseHold = false; },
    }));
  }

  /** 依目前滑鼠位置拾取地面點並 moveTo。 */
  private pickToMove(): void {
    const ground = this.scene?.pickGround(this.mouseX, this.mouseY);
    if (ground) this.moveTo(ground.x, ground.y);
  }

  /** 原作廣場 `moveTo`：點地面走過去、點 NPC（<60px）走過去交談。 */
  private moveTo(x: number, y: number): void {
    if (this.isDialogOpen() || !this.engine) return;
    const { target, talkToId } = computeClickTarget({
      click: { x, y },
      player: this.player,
      npcs: this.engine.npcWorlds,
      center: this.engine.centerPoint,
      radius: this.southGate() ? SOUTH_GATE.movement.radius : PLAZA_MOVE_RADIUS,
      npcTalkDistance: NPC_INTERACTION_DISTANCE,
      grid: this.walkGrid,
    });
    this.clickPath = computeClickPath(this.walkGrid, this.player, target);
    this.clickTalkToId = this.clickPath ? talkToId : null;
  }

  /** 吸附角色及 NPC 到目前據點連通的行走網格。 */
  private async snapWalkGrid(): Promise<void> {
    if (!this.engine) return;
    let grid: WalkGrid;
    if (this.southGate()) {
      const source = this.scene?.walkGrid();
      if (!source) throw new Error('南門地圖缺少碰撞網格。');
      grid = southGateWalkGrid(source);
    } else {
      const response = await fetch('assets/maps/prontera_plaza/walk.bin', { signal: this.walkGridLoad.signal });
      if (!response.ok) return;
      const mask = new Uint8Array(await response.arrayBuffer());
      if (!this.engine) return;
      grid = { width: 128, height: 128, cellSize: 32, mask };
    }
    this.walkGrid = grid;
    this.engine.snapToWalkable(grid);
    this.scene?.syncNpcPositions(this.engine.npcWorlds);
    const snapped = this.engine.snapPoint(grid, this.player.x, this.player.y);
    this.player = snapped;
  }

  private step(): void {
    const engine = this.engine;
    const scene = this.scene;
    const input = this.input;
    if (!engine || !scene || !input) return;

    const now = performance.now();
    const dtSec = this.lastTime ? Math.min(0.1, (now - this.lastTime) / 1000) : 0.016;
    this.lastTime = now;

    const intent = input.readIntent();
    const confirm = intent.confirm && !this.lastConfirm;
    this.lastConfirm = intent.confirm;
    if (this.activeWindow()) {
      this.moving = false;
      this.camera = stepPlazaCamera(this.camera, dtSec);
      return;
    }
    if (this.mouseHold) {
      const follow = stepMouseFollow(this.mouseFollowAccum, dtSec, MOUSE_FOLLOW_INTERVAL);
      this.mouseFollowAccum = follow.accum;
      if (follow.refire) this.pickToMove();
    }
    const worldMove = rotateMoveByYaw(intent.move.x, intent.move.y, this.camera.yaw);
    if (worldMove.x !== 0 || worldMove.y !== 0) {
      // 鍵盤／搖桿取消點擊移動（原作 h>0||f>0 → movePath=null, talkTo=null）。
      this.clickPath = null;
      this.clickTalkToId = null;
      this.moving = true;
      this.facing = worldMove;
      this.player = engine.step(this.player, worldMove, PLAYER_SPEED, dtSec);
    } else if (this.clickPath) {
      const advanced = advanceClickPath(this.player, this.clickPath);
      this.clickPath = advanced.waypoints;
      if (advanced.arrived) {
        const talkTo = this.clickTalkToId;
        this.clickPath = null;
        this.clickTalkToId = null;
        this.moving = false;
        if (talkTo) {
          this.zone.run(() => {
            this.interactNpc(talkTo);
          });
        }
      } else {
        const waypoint = this.clickPath[0];
        const dx = waypoint.x - this.player.x;
        const dy = waypoint.y - this.player.y;
        const dist = Math.hypot(dx, dy) || 1;
        const move = { x: dx / dist, y: dy / dist };
        this.moving = true;
        this.facing = move;
        this.player = engine.step(this.player, move, PLAYER_SPEED, dtSec);
      }
    } else {
      this.moving = false;
    }
    const axisYaw = intent.camera.rotateAxis * dtSec * PLAZA_CAMERA.yawKeySpeed;
    const deltaYaw = intent.camera.rotateDelta;
    if (axisYaw !== 0 || deltaYaw !== 0) {
      this.camera = { ...this.camera, targetYaw: this.camera.targetYaw + axisYaw + deltaYaw };
    }
    if (intent.camera.zoomLog !== 0 || intent.camera.zoomAxis !== 0) {
      const zoomLog = intent.camera.zoomLog + intent.camera.zoomAxis * dtSec * PLAZA_CAMERA.zoomKeySpeed;
      this.camera = {
        ...this.camera,
        targetZoom: applyPlazaZoomFactor(this.camera.targetZoom, Math.exp(zoomLog)),
      };
    }
    this.camera = stepPlazaCamera(this.camera, dtSec);

    const near = engine.nearNpc(this.player);
    const nearId = near?.id;
    if (nearId !== this.nearNpcId()) {
      this.zone.run(() => {
        this.nearNpcId.set(nearId);
        this.promptLabel.set(this.plazaNpcs().find((npc) => npc.id === nearId)?.actionKey ?? 'plaza.hud.interact');
      });
    }
    if (confirm && nearId) {
      this.zone.run(() => {
        this.interactNpc(nearId);
      });
    }
  }

  /** 畫出玩家、寵物與 NPC，並同步畫面上的名牌位置。 */
  private render(): void {
    const scene = this.scene;
    if (!scene) return;
    scene.render(this.player, this.camera, this.playerPose(), this.walkGrid);
    const labels = scene.projectLabels(this.player);
    this.hudRef?.updateLabelPositions(labels.npcs, labels.player);
  }

  /** 提供廣場畫面的角色動作與世界方向。 */
  private playerPose() {
    return {
      moving: this.moving, direction: directionFromMove(this.facing.x, this.facing.y, this.camera.yaw),
    };
  }
}
