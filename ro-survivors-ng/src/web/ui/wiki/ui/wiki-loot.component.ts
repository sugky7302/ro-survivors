import { RoItemIconDirective } from '@web/ui/controls';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ACHIEVEMENT_PERKS } from '@game/inventory';
import {
  DEFAULT_DIFFICULTY, DIFFICULTY_SLIDERS, calculateBaseRewardMult, normalizeDifficulty,
  type DifficultySliderKey,
} from '@game/stages';
import {
  REFINE_ORE_IDS, REFINE_SUCCESS_RATES, getRefineMultiplier, getRefineOreId, getRefineSuccessRate,
} from '@game/equipment';
import { ELIXIR_DESCRIPTIONS, EXPEDITION_ITEM_BY_ID, itemIncrement, sumRunItemPoints, type ChestItemEffect, WEAPON_BASE_DAMAGE_RANGE, chestCost, chestItemsByGroup } from '@game/items';
import { formatRunItemEffectText, formatRunItemEffectValue } from '@web/ui/run-item';
import { AssetManifestService, resolveAssetUrl } from '@web/adapters/assets';
import { TranslatePipe, TranslateService, formatLocale, localeKeySegment } from '@web/adapters/locale';
import { gearAffixes, gearSlots, runRhythm } from '../model/wiki-loot';

const GEAR_DROP_OVERVIEW = 'wiki.guide.gearDropsFromMonstersEachOneSRoDropsAndBelong';
const GEAR_PICKUP = 'wiki.guide.duringTheRunWhatAMonsterDropsFallsOnTheGround';

const DIFFICULTY_NAMES: Record<DifficultySliderKey, string> = {
  count: 'wiki.guide.numberOfEnemies', damage: 'wiki.guide.enemyDamage', hp: 'wiki.guide.enemyHealth',
  speed: 'wiki.guide.enemySpeed', events: 'wiki.guide.numberOfEvents',
};

const ITEM_GROUPS = [
  { slot: 'potion', title: 'wiki.guide.potion' },
  { slot: 'elixir', title: 'wiki.guide.elixir' },
  { slot: 'blessing', title: 'wiki.guide.blessing' },
  { slot: 'dish', title: 'wiki.guide.dish' },
] as const;

/** 呈現百科中的掉落與裝備資料。 */
@Component({
  selector: 'ro-wiki-loot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoItemIconDirective, TranslatePipe],
  templateUrl: './wiki-loot.component.html',
  styleUrl: './wiki-loot.component.css',
})
export class WikiLootComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  readonly section = input.required<'run' | 'gear'>();
  protected readonly difficultyRangeKey = 'wiki.guide.range';
  protected readonly gearSlots = gearSlots;
  protected readonly gearAffixes = gearAffixes;
  protected readonly gearDropOverview = computed(() => {
    // 第一個插值是撿取說明，後面的句子只適用線上掉落上限。
    const [intro] = this.i18n.translate(GEAR_DROP_OVERVIEW).split('{0}', 1);
    return intro + this.i18n.translate(GEAR_PICKUP);
  });
  protected readonly runRhythm = runRhythm;
  protected readonly costs = [1, 2, 3, 5, 10, 15, 20].map((number) => ({
    number, cost: chestCost(number - 1),
  }));
  protected readonly itemGroups = ITEM_GROUPS.map(({ slot, title }) => ({
    slot, title, items: slot === 'elixir' ? ELIXIR_DESCRIPTIONS :
      chestItemsByGroup(slot).filter(item => EXPEDITION_ITEM_BY_ID.has(item.id)),
  }));
  protected readonly perks = ACHIEVEMENT_PERKS;
  // 原作 Ew 集合目前為空。僅對紀錄者提供開關的特權顯示提示。
  protected readonly toggleablePerks: ReadonlySet<string> = new Set();
  protected readonly perkIcons = { reroll: '🎲', reroll_card: '🔄', banish: '🚫', banish_up: '🃏', focus: '🎯' };
  protected readonly keySegment = localeKeySegment;
  protected readonly tierArgs = { 0: WEAPON_BASE_DAMAGE_RANGE[0], 1: WEAPON_BASE_DAMAGE_RANGE[1] };
  protected readonly refineRows = REFINE_SUCCESS_RATES.map((_, index) => {
    const level = index + 1;
    const weaponOre = getRefineOreId('weapon', level);
    const ore = weaponOre === REFINE_ORE_IDS.phracon ? 'wiki.guide.phracon'
      : weaponOre === REFINE_ORE_IDS.emveretarcon ? 'wiki.guide.emveretarcon'
      : 'wiki.guide.orideconWeaponsEluniumOthers';
    return { level, ore, rate: getRefineSuccessRate(level), total: getRefineMultiplier(level) };
  });
  protected readonly difficulties = DIFFICULTY_SLIDERS.map((slider) => ({
    ...slider, name: DIFFICULTY_NAMES[slider.key],
    loot: calculateBaseRewardMult(normalizeDifficulty({ ...DEFAULT_DIFFICULTY, [slider.key]: slider.soloMax })) - 1,
  }));
  protected readonly autoArgs = computed(() => ({
    0: this.i18n.translate('wiki.guide.autoSkills'), 1: this.i18n.translate('wiki.guide.autoChests'),
  }));

  /** 依正式選卡增量列出五種品質，傳說同時顯示兩種可能結果。 */
  protected formatEffects(id: string, effects: readonly ChestItemEffect[]): string {
    const spec = EXPEDITION_ITEM_BY_ID.get(id);
    if (!spec) return '';
    return effects.map(effect => {
      if (effect.kind === 'halfSlowAndCurse') return this.i18n.translate('global.runItemEffect.halfSlowAndCurse.text');
      const values = [0, 1, 2, 3, 4].map(rarity => {
        const rolls = rarity === 4 ? [0, 0.5] : [0];
        const points = rolls.map(draw => {
          const value = itemIncrement(spec, rarity, () => draw);
          const amount = sumRunItemPoints([value], effect.scale, effect.kind) * (effect.min < 0 ? -1 : 1);
          return formatRunItemEffectValue(effect, amount, this.i18n.locale());
        });
        return [...new Set(points)].join(' ∣ ');
      });
      return formatRunItemEffectText(effect, (key, args) => this.i18n.translate(key, args), values.join(' / '));
    }).join(' · ');
  }

  protected asset(path: string): string {
    return resolveAssetUrl(path, this.assets.base());
  }

  protected number(value: number, digits = 0): string {
    return value.toLocaleString(formatLocale(this.i18n.locale(), 'interface'), { maximumFractionDigits: digits });
  }

  protected perkArgs(uses: number) {
    const use = this.i18n.translate(uses === 1 ? 'wiki.guide.uso' : 'wiki.guide.usos');
    return { 0: uses, 1: use };
  }
}
