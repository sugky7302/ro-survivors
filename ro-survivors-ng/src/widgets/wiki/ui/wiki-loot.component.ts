import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ACHIEVEMENT_PERKS } from '@entities/achievement';
import {
  DEFAULT_DIFFICULTY, DIFFICULTY_SLIDERS, calculateBaseRewardMult, normalizeDifficulty, type DifficultySliderKey,
} from '@entities/difficulty';
import {
  RARITIES, REFINE_ORE_IDS, REFINE_SUCCESS_RATES, WEAPON_BASE_DAMAGE_RANGE, getRefineMultiplier,
  getRefineOreId, getRefineSuccessRate,
} from '@entities/item';
import { chestCost, chestItemsByGroup, chestItemEffectRange } from '@entities/run-item';
import { AssetManifestService, resolveAssetUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService, formatLocale } from '@shared/lib/i18n';
import { gearAffixes, gearSlots, runRhythm } from './wiki-loot.data';

const GEAR_DROP_OVERVIEW = 'El equipo cae de los monstruos (los drops de RO de cada uno) y es de la cuenta: lo comparten todos tus personajes. Al morir no se pierde nada de lo que ya llevabas. {0} Los monstruos normales y las élites sueltan como mucho {1} piezas por partida con la dificultad más baja y hasta {2} con todo al máximo; cada jefe, una como mucho, aparte.';
const GEAR_PICKUP = 'Durante la partida, lo que suelta un monstruo cae al suelo: la pieza, con el haz de su calidad, o la carta. Se recoge sola al acercarte, desde bastante lejos y sin que la partida se pare, y te dice qué es. Aunque no la recojas, ya es tuya. Si la partida no se puede cobrar al terminar (se cierra el juego o se corta la conexión), lo suyo entra en tu cuenta cuando vuelves a entrar. En grupo, cada uno ve y recoge la suya, y al final se reparte todo.';

const DIFFICULTY_NAMES: Record<DifficultySliderKey, string> = {
  count: 'Número de enemigos', damage: 'Daño de los enemigos', hp: 'Vida de los enemigos',
  speed: 'Velocidad de los enemigos', events: 'Número de eventos',
};

const ITEM_GROUPS = [
  { slot: 'potion', title: 'Poción' },
  { slot: 'elixir', title: 'Elixir' },
  { slot: 'blessing', title: 'Bendición' },
  { slot: 'dish', title: 'Plato' },
] as const;

@Component({
  selector: 'ro-wiki-loot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  templateUrl: './wiki-loot.component.html',
  styleUrl: './wiki-loot.component.css',
})
export class WikiLootComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  readonly section = input.required<'run' | 'gear'>();
  protected readonly difficultyRangeKey = 'wiki-difficulty\u0004Rango';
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
    slot, title, items: chestItemsByGroup(slot),
  }));
  protected readonly perks = ACHIEVEMENT_PERKS;
  // 原作 Ew 集合目前為空。僅對紀錄者提供開關的特權顯示提示。
  protected readonly toggleablePerks: ReadonlySet<string> = new Set();
  protected readonly perkIcons = { reroll: '🎲', reroll_card: '🔄', banish: '🚫', banish_up: '🃏', focus: '🎯' };
  protected readonly rarity = RARITIES;
  protected readonly tierArgs = { 0: WEAPON_BASE_DAMAGE_RANGE[0], 1: WEAPON_BASE_DAMAGE_RANGE[1] };
  protected readonly refineRows = REFINE_SUCCESS_RATES.map((_, index) => {
    const level = index + 1;
    const weaponOre = getRefineOreId('weapon', level);
    const ore = weaponOre === REFINE_ORE_IDS.phracon ? 'Phracon'
      : weaponOre === REFINE_ORE_IDS.emveretarcon ? 'Emveretarcon'
      : 'Oridecon (armas) · Elunium (resto)';
    return { level, ore, rate: getRefineSuccessRate(level), total: getRefineMultiplier(level) };
  });
  protected readonly difficulties = DIFFICULTY_SLIDERS.map((slider) => ({
    ...slider, name: DIFFICULTY_NAMES[slider.key],
    loot: calculateBaseRewardMult(normalizeDifficulty({ ...DEFAULT_DIFFICULTY, [slider.key]: slider.soloMax })) - 1,
  }));
  protected readonly autoArgs = computed(() => ({
    0: this.i18n.translate('Auto skills'), 1: this.i18n.translate('Auto cofres'),
  }));

  /** 以介面語系顯示道具的效果範圍。 */
  protected formatEffects(effects: Parameters<typeof chestItemEffectRange>[0]): string {
    return chestItemEffectRange(effects, (key, args) => this.i18n.translate(key, args), this.i18n.locale());
  }

  protected asset(path: string): string {
    return resolveAssetUrl(path, this.assets.base());
  }

  protected number(value: number, digits = 0): string {
    return value.toLocaleString(formatLocale(this.i18n.locale(), 'interface'), { maximumFractionDigits: digits });
  }

  protected perkArgs(uses: number) {
    const use = this.i18n.translate(uses === 1 ? 'uso' : 'usos');
    return { 0: uses, 1: use };
  }
}
