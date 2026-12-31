import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import type { Character } from '@game/characters';
import { resolveRoomSkills, roomBanishLimit, roomSkillPool } from '@game/equipment';
import {
  ACHIEVEMENT_STORAGE_KEY, buyRoomSlot, normalizeAchievements, roomSlotAccess,
  type AchievementProgress, type RoomSlots,
} from '@game/inventory';
import { ACTIVE_SKILL_SPECS } from '@game/skills';
import { HUNT_LEVELS, applyHuntLevel, clearTier3Modifiers, huntLevel } from '@game/stages';
import { AssetManifestService, resolveManifestIconUrl, resolveStageBannerUrl } from '@web/adapters/assets';
import { DifficultyRepository } from '@web/adapters/difficulty';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { patchProgressValues, progressRevision, readProgressValue } from '@web/adapters/save-game';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoItemIconDirective, RoWindowComponent } from '@web/ui/controls';
import type { StageLaunchEvent } from './stage-select-dialog.component';

/** 試玩隊長只從普隆德拉原野出發。試玩點數由隔離帳號共用，選擇即時回存角色。 */
@Component({
  selector: 'ro-room-captain',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RoButtonDirective, RoItemIconDirective, RoWindowComponent],
  templateUrl: './room-captain.component.html',
  styleUrl: './room-captain.component.css',
})
export class RoomCaptainComponent {
  readonly character = input.required<Character>();
  readonly launchNotice = input<string | null>(null);
  readonly loadoutChanged = output<Character>();
  readonly launched = output<StageLaunchEvent>();
  readonly closed = output<void>();
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly repository = inject(DifficultyRepository);
  private readonly assets = inject(AssetManifestService);
  protected readonly banner = computed(() => resolveStageBannerUrl('prontera', this.assets.base()));
  protected readonly levels = HUNT_LEVELS;
  protected readonly config = signal(clearTier3Modifiers(this.repository.load(true)));
  protected readonly level = computed(() => huntLevel(this.config()));
  protected readonly kinds = ['designated', 'banished'] as const;
  protected readonly error = signal(false);
  protected readonly pool = computed(() => roomSkillPool(this.character()));
  protected readonly skills = computed(() => {
    const manifest = this.assets.manifest();
    return this.pool().map(id => {
      const skill = ACTIVE_SKILL_SPECS[id];
      return { id, name: skill.name, icon: manifest && resolveManifestIconUrl(manifest, skill.icon) };
    });
  });
  protected readonly access = computed(() => {
    progressRevision();
    return roomSlotAccess(this.readProgress(), 'trial');
  });
  protected readonly banishLimit = computed(() => roomBanishLimit(this.pool().length));
  protected readonly plan = computed(() => {
    const saved = resolveRoomSkills(this.pool(), this.character().expedition);
    return {
      designated: saved.designated.slice(0, this.access().designated),
      banished: saved.banished.slice(0, this.access().banished),
    };
  });

  /** 隊長可在城鎮載入完成前開啟，需提前準備技能名稱與提示。 */
  constructor() {
    void inject(TranslateService).preloadDomains(['stage', 'skill', 'npc', 'global']);
  }

  /** 使用與成就視窗相同的進度來源，保留其他特權及歷史紀錄。 */
  private readProgress(): AchievementProgress {
    return normalizeAchievements(readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined);
  }

  /** 用最新格數驗證本次購買，避免重複扣點。 */
  protected unlock(kind: keyof RoomSlots, rank: number): void {
    try {
      const progress = this.readProgress();
      const updated = buyRoomSlot(progress, 'trial', kind, rank);
      if (updated !== progress) patchProgressValues(this.storage, new Map([[ACHIEVEMENT_STORAGE_KEY, updated]]));
      this.error.set(false);
    } catch {
      this.error.set(true);
    }
  }

  /** 已選技能可直接取消，剩餘指定會依原本順序往前遞補。 */
  protected canToggle(kind: keyof RoomSlots, id: string): boolean {
    const current = this.plan()[kind];
    if (current.includes(id)) return true;
    const opposite = kind === 'designated' ? 'banished' : 'designated';
    return !this.plan()[opposite].includes(id) && current.length < this.access()[kind] &&
      (kind !== 'banished' || current.length < this.banishLimit());
  }

  /** 每次調整只改動目前角色，保留原先的天賦預設並同步第一招核心。 */
  protected toggle(kind: keyof RoomSlots, id: string): void {
    if (!this.pool().includes(id) || !this.canToggle(kind, id)) return;
    const plan = this.plan();
    const selected = plan[kind];
    const next = { ...plan, [kind]: selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id] };
    const hero = this.character();
    this.loadoutChanged.emit({ ...hero, expedition: { ...hero.expedition, ...next, core: next.designated[0] ?? null } });
  }

  /** 切換試玩強度，沿用帳號的節奏與操作偏好。 */
  protected choose(level: (typeof HUNT_LEVELS)[number]): void {
    this.config.set(applyHuntLevel(this.config(), level));
  }

  /** 送入既有出發流程，保留城鎮的裝備與未完場次檢查。 */
  protected depart(): void {
    try {
      const difficulty = this.repository.save(this.config(), true);
      this.launched.emit({ stageId: 'prontera', difficulty, isStory: false });
    } catch {
      this.error.set(true);
    }
  }
}
