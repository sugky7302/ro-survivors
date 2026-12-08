/**
 * 遠征關卡選擇視窗（#stages / Expediciones）。
 * 整合 12 個關卡清單、橫幅預覽、解鎖檢核標籤、怪物／Mini／MVP 資訊卡、NEW 未讀標記、
 * 故事入口與跨角色跳過故事，以及內嵌難度設定面板（DifficultyPanelComponent）。
 */

import { DOCUMENT } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { Character } from '@entities/character';
import { clearTier3Modifiers, DEFAULT_DIFFICULTY, TIER3_MODIFIER_MIN_STAGE_TIER, type DifficultyConfig } from '@entities/difficulty';
import { getCardArtworkId, getCardArtworkPath, getCardById, getExpandedCardById, isExpandedCard } from '@entities/card';
import { getEquipmentById } from '@entities/item';
import {
  ELEMENT_LABEL_KEYS,
  RACE_LABEL_KEYS,
  SIZE_LABEL_KEYS,
  getMonster,
  getMonsterAttributes,
  getOriginalElementResistance,
  getOriginalElementWeaknesses,
  getOriginalMonsterAttributes,
} from '@entities/monster';
import {
  listStages,
  getStageEncounters,
  evaluateStageUnlock,
  type StageDefinition,
  type StageUnlockStatus,
} from '@entities/stage';
import { DifficultyDialogComponent, DifficultyRepository } from '@features/difficulty';
import { ExpandedContentSetting } from '@features/settings';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@shared/lib/assets';
import { formatLocale, monsterNameKey, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoExpeditionWindowComponent, RoSpritePreviewComponent, placeRoTooltip } from '@shared/ui';
import { StagesSeenRepository } from '../api/stages-seen.repository';
import { applySkipStageStory, canSkipStageStory } from '../model/stage-select.rules';

export interface StageLaunchEvent {
  readonly stageId: string;
  readonly isStory: boolean;
  readonly difficulty: DifficultyConfig;
}

export interface StageStorySkippedEvent {
  readonly storyId: string;
  readonly character: Character;
}

interface StageRowVm {
  readonly index: number;
  readonly stage: StageDefinition;
  readonly unlock: StageUnlockStatus;
  readonly isNew: boolean;
}

/** 目前提示的怪物圖示及觸控點選狀態。 */
interface MonsterTooltip {
  readonly id: string;
  readonly anchor: HTMLElement;
  readonly pinned: boolean;
}

function stageLoot(id: string, expandedContent: boolean) {
  const encounter = getStageEncounters(expandedContent)[id];
  const equipment = (encounter?.gear ?? []).flatMap((itemId) => {
    const gear = getEquipmentById(itemId);
    return gear ? [{ key: gear.id, icon: gear.icon ?? `items/${gear.id}.png`, name: gear.englishName ?? gear.name, card: false }] : [];
  });
  const card = encounter?.card
    ? (getCardById(encounter.card) ?? (expandedContent ? getExpandedCardById(encounter.card) : undefined))
    : undefined;
  return card
    ? [
        ...equipment,
        {
          key: card.id,
          icon: isExpandedCard(card.id)
            ? `../${getCardArtworkPath(card.id)}`
            : `cards/${getCardArtworkId(card.id)}.png`,
          name: card.englishName ?? card.name,
          card: true,
        },
      ]
    : equipment;
}

/** 顯示遠征關卡與怪物提示，並確認出發難度。 */
@Component({
  selector: 'ro-stage-select-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoExpeditionWindowComponent, RoSpritePreviewComponent, RoButtonDirective, DifficultyDialogComponent, TranslatePipe],
  templateUrl: './stage-select-dialog.component.html',
  styleUrl: './stage-select-dialog.component.css',
})
export class StageSelectDialogComponent {
  private readonly diffRepo = inject(DifficultyRepository);
  private readonly seenRepo = inject(StagesSeenRepository);

  readonly character = input.required<Character>();
  readonly gearScore = input<number>(0);
  readonly otherCharacters = input<readonly Pick<Character, 'id' | 'stagesCleared' | 'promotion'>[]>([]);

  readonly launched = output<StageLaunchEvent>();
  readonly storySkipped = output<StageStorySkippedEvent>();
  readonly closed = output<void>();

  private readonly selectedStageId = signal('prontera');
  private readonly expandedContent = inject(ExpandedContentSetting);
  readonly seenStages = signal<readonly string[]>([]);
  readonly difficulty = signal<DifficultyConfig>({ ...DEFAULT_DIFFICULTY, pace: 1, bank: 0, easy: 0 });
  /** 目前顯示的怪物提示。 */
  protected readonly monsterTooltip = signal<MonsterTooltip | null>(null);
  /** 怪物提示容器，繪製後用於定位。 */
  private readonly tooltipPanel = viewChild<ElementRef<HTMLElement>>('monsterTooltipPanel');
  /** 提示移動到錨點與浮層之間時的關閉計時。 */
  private tooltipCloseTimer: ReturnType<typeof setTimeout> | undefined;
  /** 目前承接滑鼠停留的怪物圖示或提示。 */
  private hoveredTooltipElement: HTMLElement | null = null;
  /** 用來監聽提示外點擊和視窗移動的文件。 */
  private readonly document = inject(DOCUMENT);
  /** 選關視窗卸載時清理事件和計時。 */
  private readonly destroyRef = inject(DestroyRef);
  private readonly detail = viewChild<ElementRef<HTMLElement>>('detail');
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  /** 載入選關設定，並同步難度視窗與怪物提示。 */
  constructor() {
    this.difficulty.set(this.diffRepo.load(true));
    // 選關畫面本身在 top layer 的 <dialog> 裡，難度選單必須用 showModal() 才會疊在上面。
    effect(() => {
      const dialog = this.difficultyDialog()?.nativeElement;
      if (!dialog) return;
      // 測試環境（jsdom）沒有 showModal；沒有時仍以一般 <dialog> 渲染內容。
      if (this.difficultyOpen() && !dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
      if (!this.difficultyOpen() && dialog.open) dialog.close();
    });
    effect(() => {
      const charId = this.character().id;
      this.seenStages.set(this.seenRepo.readSeen(charId));
    });
    afterRenderEffect(() => {
      this.selectedMonster();
      this.layoutMonsterTooltip();
    });
    const controller = new AbortController();
    this.destroyRef.onDestroy(() => {
      controller.abort();
      clearTimeout(this.tooltipCloseTimer);
    });
    const { signal } = controller;
    const view = this.document.defaultView;
    this.document.addEventListener('keydown', this.onTooltipEscape, { capture: true, signal });
    this.document.addEventListener('pointerdown', this.onTooltipOutside, { capture: true, signal });
    this.document.addEventListener('scroll', this.layoutMonsterTooltip, { capture: true, signal });
    view?.addEventListener('resize', this.layoutMonsterTooltip, { signal });
    view?.visualViewport?.addEventListener('resize', this.layoutMonsterTooltip, { signal });
    view?.visualViewport?.addEventListener('scroll', this.layoutMonsterTooltip, { signal });
  }

  readonly stageRows = computed<readonly StageRowVm[]>(() => {
    const char = this.character();
    const gs = this.gearScore();
    const seen = new Set(this.seenStages());
    const expanded = this.expandedContent.enabled();
    return listStages(expanded).map((stage, index) => {
      const unlock = evaluateStageUnlock(
        {
          jobLevel: char.jobLevel,
          gearScore: gs,
          mvpsDefeated: char.mvpsDefeated,
          stagesCleared: char.stagesCleared,
          promotion: char.promotion,
        },
        index,
        expanded,
      )!;
      const isNew = unlock.unlocked && index > 0 && !seen.has(stage.id);
      return { index, stage, unlock, isNew };
    }).filter(({ stage }) => !stage.season);
  });

  readonly selectedRow = computed<StageRowVm | null>(
    () => this.stageRows().find(({ stage }) => stage.id === this.selectedStageId()) ?? this.stageRows()[0] ?? null,
  );

  readonly canSkipStory = computed(() => {
    const row = this.selectedRow();
    if (!row || !row.unlock.unlocked || row.unlock.closed) return false;
    return canSkipStageStory(row.stage.story ?? (row.stage.storyOnly ? row.stage.id : undefined), this.character(), this.otherCharacters());
  });

  readonly canStartNormal = computed(() => {
    const row = this.selectedRow();
    if (!row) return false;
    return !!row.stage.map && row.unlock.unlocked && row.unlock.storyOk && !row.unlock.closed && !row.stage.storyOnly;
  });

  /** 選取遠征關卡，已解鎖時將它標記為已讀。 */
  selectStage(index: number): void {
    const row = this.stageRows().find((entry) => entry.index === index);
    if (!row) return;
    this.selectedStageId.set(row.stage.id);
    this.closeMonsterTooltip();
    const scroll = this.detail()?.nativeElement.parentElement;
    if (scroll) scroll.scrollTop = 0;
    if (row.unlock.unlocked) {
      this.seenStages.set(this.seenRepo.markSeen(this.character().id, row.stage.id));
    }
  }

  bannerUrl(stageId: string): string {
    return resolveStageBannerUrl(stageId, this.assets.base());
  }

  onBannerError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img) img.style.display = 'none';
  }

  protected readonly bosses = computed(() => {
    const stage = this.selectedRow()?.stage;
    if (!stage) return [];
    return [
      ...stage.minis.map((boss) => ({ ...boss, mvp: false })),
      { ...stage.mvp, t: stage.mvp.t ?? stage.runLength, mvp: true },
    ];
  });

  protected readonly bossLoot = computed(() => {
    const expanded = this.expandedContent.enabled();
    const drops = this.bosses().flatMap(({ id }) => stageLoot(id, expanded));
    return [...new Map(drops.map((drop) => [drop.key, drop])).values()];
  });

  /** 依目前的關卡與語系準備怪物提示內容。 */
  protected readonly selectedMonster = computed(() => {
    const id = this.monsterTooltip()?.id;
    if (!id) return null;
    const definition = this.monsterDefinition(id);
    const attrs = this.selectedRow()?.stage.expanded
      ? getMonsterAttributes(id)
      : getOriginalMonsterAttributes(id);
    const weaknesses = attrs ? getOriginalElementWeaknesses(attrs.element) : [];
    const resistance = attrs ? getOriginalElementResistance(attrs.element) : null;
    const t = (key: string) => this.i18n.translate(key);
    const tags: string[] = [];
    if (attrs) {
      tags.push(`${t('Raza')}: ${t(RACE_LABEL_KEYS[attrs.race])}`);
      tags.push(`${t('Elemento')}: ${t(ELEMENT_LABEL_KEYS[attrs.element])}`);
      tags.push(`${t('Tamaño')}: ${t(SIZE_LABEL_KEYS[attrs.size])}`);
      if (weaknesses.length > 0) {
        tags.push(`${t('Débil a')}: ${weaknesses.map((el) => t(ELEMENT_LABEL_KEYS[el])).join(', ')}`);
      }
      if (resistance) {
        tags.push(`${t('Resiste')}: ${t(ELEMENT_LABEL_KEYS[resistance])}`);
      }
    }
    if (definition) {
      if ('ranged' in definition && definition.ranged) {
        tags.push(t('A distancia'));
      }
      if ('speed' in definition && !definition.speed) {
        tags.push(t('No se mueve'));
      }
    }
    return { id, definition, tags, locale: formatLocale(this.i18n.locale(), 'interface'), loot: stageLoot(id, this.expandedContent.enabled()) };
  });

  /** 滑鼠進入怪物圖示時顯示提示，觸控改由點選開啟。 */
  protected hoverMonster(event: PointerEvent, id: string): void {
    if (event.pointerType === 'touch') return;
    // 浮層關閉時瀏覽器會重新派送 pointerenter，只在游標移動時開啟。
    const anchor = event.currentTarget as HTMLElement;
    if (this.hoveredTooltipElement === anchor && this.monsterTooltip()?.anchor === anchor) return;
    this.hoveredTooltipElement = anchor;
    this.showMonsterTooltip(event, id);
  }

  /** 鍵盤焦點進入怪物圖示時顯示提示。 */
  protected focusMonster(event: FocusEvent, id: string): void {
    this.showMonsterTooltip(event, id);
  }

  /** 點選怪物圖示後保留提示，方便觸控查看內容。 */
  protected pinMonster(event: MouseEvent, id: string): void {
    this.showMonsterTooltip(event, id, (event as PointerEvent).pointerType === 'touch');
  }

  /** 滑鼠進入浮層後，保留提示供閱讀和捲動。 */
  protected hoverTooltip(event: PointerEvent): void {
    this.hoveredTooltipElement = event.currentTarget as HTMLElement;
    clearTimeout(this.tooltipCloseTimer);
  }

  /** 滑鼠離開圖示或浮層後，讓滑鼠有時間移到另一側。 */
  protected leaveTooltip(event: PointerEvent): void {
    if (this.hoveredTooltipElement !== event.currentTarget) return;
    this.hoveredTooltipElement = null;
    this.scheduleTooltipClose();
  }

  /** 焦點離開圖示時，關閉由焦點開啟的提示。 */
  protected blurMonster(): void {
    this.scheduleTooltipClose();
  }

  /** 設定提示錨點，並清除上一個提示的關閉計時。 */
  private showMonsterTooltip(event: Event, id: string, pinned = false): void {
    clearTimeout(this.tooltipCloseTimer);
    const anchor = event.currentTarget as HTMLElement;
    const previous = this.monsterTooltip();
    this.monsterTooltip.set({ id, anchor, pinned: pinned || (previous?.anchor === anchor && previous.pinned) });
  }

  /** 滑鼠與鍵盤焦點都離開時關閉未固定的提示。 */
  private scheduleTooltipClose(): void {
    clearTimeout(this.tooltipCloseTimer);
    this.tooltipCloseTimer = setTimeout(() => {
      const tooltip = this.monsterTooltip();
      if (tooltip && !tooltip.pinned && !this.hoveredTooltipElement &&
          !tooltip.anchor.matches(':focus-visible')) this.closeMonsterTooltip();
    }, 150);
  }

  /** 關閉提示並清除停留狀態。 */
  private closeMonsterTooltip(): void {
    clearTimeout(this.tooltipCloseTimer);
    this.hoveredTooltipElement = null;
    this.monsterTooltip.set(null);
  }

  /** Escape 先關閉怪物提示，保留選關視窗和焦點。 */
  private readonly onTooltipEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || !this.monsterTooltip()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.closeMonsterTooltip();
  };

  /** 點擊圖示與浮層之外時關閉提示。 */
  private readonly onTooltipOutside = (event: PointerEvent): void => {
    const tooltip = this.monsterTooltip();
    const target = event.target as Node | null;
    if (!tooltip || tooltip.anchor.contains(target) || this.tooltipPanel()?.nativeElement.contains(target)) return;
    this.closeMonsterTooltip();
  };

  /** 以提示實際縮放比例定位，限制範圍在可見視窗內。 */
  private readonly layoutMonsterTooltip = (): void => {
    const anchor = this.monsterTooltip()?.anchor;
    const panel = this.tooltipPanel()?.nativeElement;
    const view = this.document.defaultView;
    if (!anchor || !panel || !view) return;
    if (typeof panel.showPopover === 'function') {
      if (!panel.matches(':popover-open')) panel.showPopover();
    } else {
      panel.removeAttribute('popover');
    }
    const visible = view.visualViewport;
    const viewport = { width: visible?.width ?? view.innerWidth, height: visible?.height ?? view.innerHeight };
    const offsetLeft = visible?.offsetLeft ?? 0;
    const offsetTop = visible?.offsetTop ?? 0;
    const rect = anchor.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const scale = panel.offsetWidth > 0 ? box.width / panel.offsetWidth : 1;
    panel.style.maxWidth = Math.max(0, viewport.width - 16) / scale + 'px';
    panel.style.maxHeight = Math.max(0, viewport.height - 16) / scale + 'px';
    const trigger = { left: rect.left - offsetLeft, top: rect.top - offsetTop, bottom: rect.bottom - offsetTop, width: rect.width };
    const { left, top } = placeRoTooltip(trigger, panel.getBoundingClientRect(), viewport, scale, 'above');
    panel.style.left = left + offsetLeft / scale + 'px';
    panel.style.top = top + offsetTop / scale + 'px';
  };

  /** 依關卡頭目分類取用選關畫面的翻譯。 */
  protected bossType(mvp: boolean): string {
    return this.i18n.translate(mvp ? 'stage-boss\u0004MVP' : 'Minijefe');
  }

  protected stateKey(row: StageRowVm): string {
    if (!row.stage.map) return 'Próximamente';
    if (!row.unlock.unlocked) return 'Bloqueado';
    return row.unlock.cleared ? 'Superado' : 'Disponible';
  }

  protected monsterSprite(id: string): string {
    return this.monsterDefinition(id)?.sprite ?? getStageEncounters(this.expandedContent.enabled())[id]?.monsterAlias ?? id;
  }

  /** 顯示原生與擴充關卡共用的怪物譯名。 */
  protected monsterName(id: string): string {
    return this.i18n.translate(monsterNameKey(this.monsterDefinition(id)?.name ?? id));
  }

  private monsterDefinition(id: string) {
    const encounter = getStageEncounters(this.expandedContent.enabled())[id];
    const definition = getMonster(encounter?.monsterAlias ?? id) ?? encounter?.monster;
    const stage = this.selectedRow()?.stage;
    const stats = stage?.mvp.id === id ? stage.mvp.stats : stage?.minis.find((mini) => mini.id === id)?.stats;
    return definition && stats ? { ...definition, ...stats } : definition;
  }

  protected spawnTime(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  protected assetUrl(path: string): string {
    return resolveAssetUrl(path, this.assets.base());
  }

  protected itemName(name: string): string {
    return this.i18n.itemName(name);
  }

  onSkipStory(): void {
    if (!this.canSkipStory()) return;
    const stage = this.selectedRow()?.stage;
    const storyId = stage?.story ?? (stage?.storyOnly ? stage.id : undefined);
    if (!storyId) return;
    const updated = applySkipStageStory(this.character(), storyId);
    this.storySkipped.emit({ storyId, character: updated });
  }

  /** 使用者 2026-12-08：按「出發」先開難度選單；確認才進入戰鬥，取消留在選關畫面。 */
  protected readonly difficultyOpen = signal(false);
  private readonly difficultyDialog = viewChild<ElementRef<HTMLDialogElement>>('difficultyDialog');

  /** 依目前關卡的解鎖狀態開啟難度選單或開始故事。 */
  onLaunch(isStory: boolean): void {
    const row = this.selectedRow();
    if (!row || !row.unlock.unlocked || row.unlock.closed) return;
    if (isStory ? !(row.stage.story || row.stage.storyOnly) : !this.canStartNormal()) return;
    if (!isStory) {
      this.closeMonsterTooltip();
      this.difficultyOpen.set(true);
      return;
    }
    this.startStage(true);
  }

  /** 難度選單確認（「出發」）：儲存難度後進入戰鬥。 */
  protected confirmDifficulty(event?: Event): void {
    event?.preventDefault();
    if (!this.difficultyOpen()) return;
    this.difficultyOpen.set(false);
    this.startStage(false);
  }

  /** 難度選單取消（「取消」或 Esc）：留在選關畫面。 */
  protected cancelDifficulty(event?: Event): void {
    event?.preventDefault();
    this.difficultyOpen.set(false);
  }

  private startStage(isStory: boolean): void {
    const row = this.selectedRow();
    if (!row) return;
    const preferences = this.difficulty();
    const pending = row.stage.tier >= TIER3_MODIFIER_MIN_STAGE_TIER ? preferences : clearTier3Modifiers(preferences);
    const savedDiff = this.diffRepo.save(pending, true);
    this.difficulty.set(savedDiff);
    const stageId = isStory && row.stage.story ? row.stage.story : row.stage.id;
    this.launched.emit({ stageId, isStory, difficulty: savedDiff });
  }
}
