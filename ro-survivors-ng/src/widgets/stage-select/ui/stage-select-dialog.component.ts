/**
 * 遠征關卡選擇視窗（#stages / Expediciones）。
 * 整合 12 個關卡清單、橫幅預覽、解鎖檢核標籤、怪物／Mini／MVP 資訊卡、NEW 未讀標記、
 * 故事入口與跨角色跳過故事，以及內嵌難度設定面板（DifficultyPanelComponent）。
 */

import {
  ChangeDetectionStrategy,
  Component,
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
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoExpeditionWindowComponent, RoSpritePreviewComponent } from '@shared/ui';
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
  private readonly selectedMonsterId = signal<string | null>(null);
  private readonly detail = viewChild<ElementRef<HTMLElement>>('detail');
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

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
    this.selectedMonsterId.set(null);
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

  protected readonly selectedMonster = computed(() => {
    const id = this.selectedMonsterId();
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
      tags.push(`HP ${definition.hp.toLocaleString(t('es-ES'))}`);
      if ('ranged' in definition && definition.ranged) {
        tags.push(t('A distancia'));
      }
      if ('speed' in definition && !definition.speed) {
        tags.push(t('No se mueve'));
      }
    }
    return { id, definition, tags, loot: stageLoot(id, this.expandedContent.enabled()) };
  });

  protected selectMonster(id: string): void {
    this.selectedMonsterId.update((selected) => selected === id ? null : id);
  }

  protected stateKey(row: StageRowVm): string {
    if (!row.stage.map) return 'Próximamente';
    if (!row.unlock.unlocked) return 'Bloqueado';
    return row.unlock.cleared ? 'Superado' : 'Disponible';
  }

  protected monsterSprite(id: string): string {
    return this.monsterDefinition(id)?.sprite ?? getStageEncounters(this.expandedContent.enabled())[id]?.monsterAlias ?? id;
  }

  protected monsterName(id: string, expanded?: true): string {
    const name = this.monsterDefinition(id)?.name ?? id;
    return expanded ? this.i18n.translate(name) : name;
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

  onLaunch(isStory: boolean): void {
    const row = this.selectedRow();
    if (!row || !row.unlock.unlocked || row.unlock.closed) return;
    if (isStory ? !(row.stage.story || row.stage.storyOnly) : !this.canStartNormal()) return;
    if (!isStory) {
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
