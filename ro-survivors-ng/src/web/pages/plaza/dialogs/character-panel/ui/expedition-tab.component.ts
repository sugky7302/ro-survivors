import { getRemainingTalentPoints, ACTIVE_SKILL_SPECS } from '@game/skills';
import { AssetManifestService, resolveManifestIconUrl } from '@web/adapters/assets';
import { timingRows } from '@web/ui/skill';
import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { expeditionTalents, validTalentLoadout, type Character } from '@game/characters';
import { previewExpedition, resolveExpedition, type ExpeditionSelection } from '@game/equipment';
import type { AccountStash } from '@game/inventory';
import { TranslatePipe, TranslateService, type TranslationArgs } from '@web/adapters/locale';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';

/** 編輯角色的出征草稿。父面板保存跨頁草稿，只有套用會提交。 */
@Component({
  selector: 'ro-expedition-tab',
  imports: [TranslatePipe, RoButtonDirective, RoItemIconDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expedition-tab.component.html',
  styleUrl: './expedition-tab.component.css',
})
export class ExpeditionTabComponent {
  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly unlocked = input.required<boolean>();
  readonly draft = model<ExpeditionSelection>();
  readonly apply = output<ExpeditionSelection>();
  readonly presets = output<void>();
  readonly timingOpen = signal(false);
  readonly options = computed(() => this.character().talentLoadouts?.map(item => ({
    name: item.name, valid: validTalentLoadout(this.character(), item),
  })) ?? []);
  readonly selected = computed(() => this.options().find(item =>
    item.valid && item.name === this.source()?.talentLoadout)?.name);
  readonly hero = computed(() => {
    const hero = this.character();
    return { ...hero, talents: expeditionTalents(hero, this.selected()) };
  });
  readonly pointsLeft = computed(() => {
    const hero = this.hero();
    const job = hero.promotion ?? hero.job;
    return getRemainingTalentPoints(job, hero.jobLevel, hero.talents, job, hero);
  });
  readonly preview = computed(() => previewExpedition(this.hero(), this.stash()));
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  readonly icons = computed(() => {
    const manifest = this.assets.manifest();
    return Object.fromEntries(this.preview().pool.map(({ id }) => [id,
      manifest && resolveManifestIconUrl(manifest, ACTIVE_SKILL_SPECS[id].icon)]));
  });
  readonly details = computed(() => {
    const { stats, basic, basicId, pool } = this.preview();
    this.i18n.locale();
    const t = (key: string, args?: TranslationArgs) => this.i18n.t(key, args);
    return [{ id: basicId, name: basic, rows: timingRows(basicId, true, stats, t) },
      ...pool.map(skill => ({ ...skill, rows: timingRows(skill.id, false, stats, t) }))];
  });
  readonly source = computed(() => this.draft() ?? this.character().expedition);
  readonly plan = computed(() => resolveExpedition(this.preview().pool, this.unlocked(), this.source()));
  readonly coreName = computed(() =>
    this.preview().pool.find(skill => skill.id === this.plan().core)?.name ?? 'character.expedition.none',
  );
  readonly banishPct = computed(() => {
    const { banished, limit } = this.plan();
    return limit > 0 ? Math.min(100, Math.round((banished.length / limit) * 100)) : 0;
  });
  readonly timingSummary = computed(() => {
    this.i18n.locale();
    return this.details()
      .slice(0, 3)
      .map((entry) => {
        const name = this.i18n.t(entry.name);
        const brief = entry.rows.slice(0, 2).map((row) => row.value).join(' / ');
        return brief ? `${name} ${brief}` : name;
      })
      .join(' · ');
  });
  readonly adjusted = computed(() => {
    const source = this.source();
    return source && (source.core !== this.plan().core || source.banished?.length !== this.plan().banished.length);
  });

  /** 切換配置只更新草稿，保留已選的核心與放逐清單。 */
  selectLoadout(name: string): void {
    const { core, banished } = this.plan();
    this.draft.set({ core, banished, ...(name && { talentLoadout: name }) });
  }

  /** 已放逐技能須先解除放逐，才能指定為核心。 */
  setCore(id: string): void {
    if (this.plan().banished.includes(id)) return;
    this.draft.set({ ...this.source(), core: id || null, banished: this.plan().banished });
  }

  /** 保留按鈕焦點，達上限時只允許解除放逐。 */
  toggle(id: string): void {
    const { core, banished, limit } = this.plan();
    if (!this.unlocked() || core === id) return;
    const remove = banished.includes(id);
    if (!remove && banished.length >= limit) return;
    this.draft.set({ ...this.source(), core, banished: remove ? banished.filter(value => value !== id) : [...banished, id] });
  }

  /** 清空草稿放逐清單，同時保留目前核心與天賦配置。 */
  resetBanished(): void {
    const { core } = this.plan();
    this.draft.set({ ...this.source(), core, banished: [] });
  }

  /** 同步計時預覽折疊狀態，更新展開／收合提示文字。 */
  onTimingToggle(event: Event): void {
    const el = event.target as HTMLDetailsElement | null;
    this.timingOpen.set(Boolean(el?.open));
  }

  /** 僅提交換裝後仍合法的識別碼。 */
  save(): void {
    const { core, banished } = this.plan();
    const talentLoadout = this.selected();
    this.apply.emit({ core, banished, ...(talentLoadout && { talentLoadout }) });
  }
}
