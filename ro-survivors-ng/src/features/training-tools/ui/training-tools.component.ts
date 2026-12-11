import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { PRIMARY_STATS } from '@entities/character';
import { getRarityByIndex } from '@entities/item';
import {
  ELEMENT_LABEL_KEYS, MONSTER_ELEMENTS, MONSTER_RACES, MONSTER_SIZES, RACE_LABEL_KEYS, SIZE_LABEL_KEYS,
} from '@entities/monster';
import { TranslatePipe } from '@shared/lib/i18n';
import {
  DEFAULT_DUMMY_SETUP, MAX_TRAINING_DUMMIES, MAX_TRAINING_VALUE, validateTrainingIntent,
  type TrainingErrorKey, type TrainingIntent, type TrainingToolsView,
} from '../model/training-tools';

/** 將表單中的非空白數值轉成驗證器接受的數字。 */
function readNumber(form: FormData, key: string): number {
  const raw = form.get(key);
  return typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
}

/** 產生訓練意圖的表單。執行與狀態更新由頁面處理。 */
@Component({
  selector: 'ro-training-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  templateUrl: './training-tools.component.html',
  styleUrl: './training-tools.component.scss',
})
export class TrainingToolsComponent {
  readonly view = input.required<TrainingToolsView>();
  readonly intent = output<TrainingIntent>();

  protected readonly defaultDummy = DEFAULT_DUMMY_SETUP;
  protected readonly maxDummies = MAX_TRAINING_DUMMIES;
  protected readonly maxValue = MAX_TRAINING_VALUE;
  protected readonly elements = MONSTER_ELEMENTS;
  protected readonly races = MONSTER_RACES;
  protected readonly sizes = MONSTER_SIZES;
  protected readonly elementLabels = ELEMENT_LABEL_KEYS;
  protected readonly raceLabels = RACE_LABEL_KEYS;
  protected readonly sizeLabels = SIZE_LABEL_KEYS;
  protected readonly stats = PRIMARY_STATS;
  protected readonly qualities = [0, 1, 2, 3, 4].map((id) => ({ id, name: getRarityByIndex(id).name }));
  protected readonly skillId = signal('');
  protected readonly talentId = signal('');
  protected readonly skillMax = computed(() => this.view().skillOptions.find(({ id }) => id === this.skillId())?.maxRank
    ?? this.view().skillOptions[0]?.maxRank ?? 1);
  protected readonly talentMax = computed(() => this.view().talentOptions.find(({ id }) => id === this.talentId())?.maxRank
    ?? this.view().talentOptions[0]?.maxRank ?? 0);
  protected readonly errors = signal<Readonly<Record<string, TrainingErrorKey | undefined>>>({});

  /** 依提交按鈕收集表單欄位，驗證後發出一筆意圖。 */
  protected submit(event: SubmitEvent, section: string, defaultType: TrainingIntent['type']): void {
    event.preventDefault();
    if (!(event.currentTarget instanceof HTMLFormElement)) return;
    const form = new FormData(event.currentTarget);
    const type = event.submitter instanceof HTMLButtonElement ? event.submitter.value : defaultType;
    const result = validateTrainingIntent({
      type,
      count: readNumber(form, 'count'),
      setup: {
        hp: readNumber(form, 'hp'), defense: readNumber(form, 'defense'), magicDefense: readNumber(form, 'magicDefense'),
        element: form.get('element'), race: form.get('race'), size: form.get('size'),
      },
      level: readNumber(form, 'level'),
      skillId: form.get('skillId'),
      talentId: form.get('talentId'),
      rank: readNumber(form, 'rank'),
      stat: form.get('stat'),
      value: readNumber(form, 'value'),
      itemId: form.get('itemId'),
      quality: readNumber(form, 'quality'),
      instanceId: form.get('instanceId'),
    }, this.view());
    this.errors.update((errors) => ({ ...errors, [section]: result.ok ? undefined : result.key }));
    if (result.ok) this.intent.emit(result.intent);
  }
}
