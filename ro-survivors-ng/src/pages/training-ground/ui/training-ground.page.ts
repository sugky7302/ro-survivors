import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { getJob, jobTranslationKey } from '@entities/job';
import { CHEAT_USAGE, parseCheatCommand } from '@features/cheat-commands';
import { TrainingToolsComponent, type TrainingIntent } from '@features/training-tools';
import { TranslatePipe } from '@shared/lib/i18n';
import { readPracticeConfig } from '../api/read-practice-config';
import { practiceStats, type PracticeConfig } from '../model/practice-config';
import { trainingPageOptions } from '../model/training-page-options';

/** 顯示訓練角色複本並承接工具意圖的路由外殼。 */
@Component({
  selector: 'ro-training-ground-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TrainingToolsComponent, TranslatePipe],
  templateUrl: './training-ground.page.html',
  styleUrl: './training-ground.page.scss',
})
export class TrainingGroundPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly loadError = signal('');
  protected readonly config = this.load();
  protected readonly preview = this.config && practiceStats(this.config);
  protected readonly toolsView = this.config && trainingPageOptions(this.config);
  protected readonly status = signal<{ readonly key: string; readonly args?: Record<string, string> } | null>(null);

  /** 讀取角色複本。沒有有效角色時回角色選擇。 */
  private load(): PracticeConfig | undefined {
    try {
      const config = readPracticeConfig(this.route.snapshot.queryParamMap.get('characterId'));
      if (!config) void this.router.navigate(['/characters'], { replaceUrl: true });
      return config;
    } catch {
      this.loadError.set('training.errors.loadFailed');
      return undefined;
    }
  }

  /** 使用現行職業顯示名稱與性別變體。 */
  protected jobName(config: PracticeConfig): string {
    const { character } = config;
    const job = getJob(character.promotion ?? character.job);
    return job ? jobTranslationKey(job, character.look.gender === 'f' ? 'femaleName' : 'name') : character.job;
  }

  /** 回報意圖已送達外殼。等待戰場介面接上後才提交。 */
  protected onIntent(_intent: TrainingIntent): void {
    this.status.set({ key: 'training.status.pendingIntent' });
  }

  /** 沿用現有作弊指令語法。沒有配置預設首領時提示指定首領。 */
  protected onCommand(event: SubmitEvent, text: string): void {
    event.preventDefault();
    if (!text.trimStart().startsWith('/')) {
      this.status.set({ key: 'training.errors.invalidCommand' });
      return;
    }
    const result = parseCheatCommand(text, true);
    if (result.kind === 'command' && result.command.kind === 'boss') {
      this.status.set({ key: 'training.errors.bossNeedsId', args: { command: '/spawn <id> 1 boss' } });
    } else if (result.kind === 'command') {
      this.status.set({ key: 'training.status.pendingIntent' });
    } else if (result.kind === 'help') {
      this.status.set({ key: 'training.errors.commandUsage', args: { command: Object.values(CHEAT_USAGE).join(' · ') } });
    } else if (result.kind === 'usage') {
      this.status.set({ key: 'training.errors.commandUsage', args: { command: result.usage } });
    } else {
      this.status.set({ key: 'training.errors.invalidCommand' });
    }
  }
}
