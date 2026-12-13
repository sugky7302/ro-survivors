import { ChangeDetectionStrategy, Component, computed, inject, input, model, signal } from '@angular/core';
import {
  AGI_HASTE_PER_POINT, AREA_CURVE, BASE_CRITICAL_CHANCE, BASE_CRITICAL_MULTIPLIER, BASE_LEVEL_CAP,
  CAST_DEX_DIVISOR, CAST_EXAMPLE_SECONDS, DEX_DOUBLE_CAST_PER_POINT, DIMINISH_PASSIVE_STATS,
  DIMINISH_SKILL_MODS, LUK_CRITICAL_PER_POINT, LUK_DOUBLE_CAST_PER_POINT, MAX_CHEST_DISCOUNT,
  MAX_DAMAGE_REDUCTION, MAX_FLEE_CHANCE, OVERLEVEL_EXP_FACTOR, POWER_CURVE_COEFFICIENT,
  POWER_CURVE_DIVISOR, POWER_CURVE_PROMOTION, PRIMARY_STATS, REACH_SPEED_CAP, STAT_MAXIMUM,
  basicAttackPower, combatPower, diminishCombatBonus, estimateIncomingHit, estimatePlayerHit, hasteFactor,
  overlevelExpMultiplier, remainingStatPoints, statBudget, statUpgradeCost,
} from '@game/characters';
import { DEF_FORMULA_CONSTANT, defToDamageReduction, rarityProbabilities } from '@game/equipment';
import { RARITIES } from '@web/shared/rarity';
import { getFirstJobs } from '@game/jobs';
import {
  BOSS_SKILL_MULTIPLIERS, BOSS_SPECIAL_MULTIPLIERS, CARD_MELEE_BASIC_TARGET_CAP, CARD_PROJECTILE_CAP,
  CARD_PULSE_CAP, CARD_TARGET_CAP, getJobSkillPool, getSkill, skillDamagePreview,
} from '@game/skills';
import { TranslatePipe, TranslateService, formatLocale, localeKeySegment } from '@web/adapters/locale';
import { evaluateWikiCalculator, type WikiCalcInput } from '../model/wiki.catalog';
import { WikiChartComponent, type WikiChart } from './wiki-chart.component';
import { damageChain, damageSources, statCards, survivalStates } from '../model/wiki-combat';
import { WikiSliderComponent, type WikiSlider } from './wiki-slider.component';

const Curve = {
  Haste: 'haste',
  Soft: 'soft',
  Def: 'def',
  Disc: 'disc',
  Exp: 'exp',
} as const;

/** 百科可切換檢視的數值曲線。 */
type Curve = (typeof Curve)[keyof typeof Curve];

const COLORS = { blue: '#3a5bb4', orange: '#df8426', green: '#33965f', violet: '#875ac5', sky: '#6aacdf' };
const AREA_BONUS = (n: number) => diminishCombatBonus(n / 100, AREA_CURVE) * 100;
const REACH_BONUS = (n: number) => diminishCombatBonus(n / 100, [0, REACH_SPEED_CAP]) * 100;
const POWER_CHART: WikiChart = {
  xMax: 300, yMax: Math.ceil(combatPower(300, 2) / 10) * 10, xLabel: 'wiki.guide.atkMatk', yPrefix: '×',
  series: [
    { label: 'wiki.guide.labelskills1stJob', color: COLORS.blue, value: (n) => combatPower(n, 1) },
    { label: 'wiki.guide.labelskills2ndJob', color: COLORS.orange, value: (n) => combatPower(n, 2) },
    { label: 'wiki.guide.labelbasico1stJob', color: COLORS.green, dashed: true, value: (n) => basicAttackPower(n, 1) },
  ],
};
const CURVE_CHARTS: Readonly<Record<Curve, WikiChart>> = {
  haste: { xMax: 300, yMax: 100, xLabel: 'wiki.guide.hastePoints', ySuffix: '%',
    series: [{ label: 'wiki.guide.remainingCooldown', color: COLORS.blue, value: (n) => hasteFactor(n / 100) * 100 }] },
  soft: { xMax: 400, yMax: 220, xLabel: 'wiki.guide.summedBonus', yPrefix: '+', ySuffix: '%',
    series: [
      { label: 'wiki.guide.areaX7c6cbc58', color: COLORS.blue, value: AREA_BONUS },
      { label: 'wiki.guide.reachAndSpeedXb0d180d5', color: COLORS.orange, value: REACH_BONUS },
      { label: 'wiki.guide.withoutCurve', color: COLORS.sky, dashed: true, value: (n) => n },
    ] },
  def: { xMax: 200, yMax: 80, xLabel: 'wiki.guide.gearDef', ySuffix: '%',
    series: [{ label: 'wiki.guide.damageRemoved', color: COLORS.green, value: (n) => defToDamageReduction(n) * 100 }] },
  disc: { xMax: 300, yMax: 40, xLabel: 'wiki.guide.discovery', ySuffix: '%',
    series: RARITIES.slice(2, 5).map(({ hex }, index) => ({
      label: `wiki.rarity.${index + 2}`, color: hex,
      value: (n) => rarityProbabilities(n / 100)[index + 2] * 100,
    })) },
  exp: { xMax: 8, yMax: 100, xLabel: 'wiki.guide.levelsAbove', ySuffix: '%',
    series: [{ label: 'wiki.guide.expGranted', color: COLORS.violet, value: (n) => overlevelExpMultiplier(10 + Math.round(n), 10) * 100 }] },
};

/** 呈現百科的戰鬥資料與素質試算內容。 */
@Component({
  selector: 'ro-wiki-combat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, WikiChartComponent, WikiSliderComponent],
  templateUrl: './wiki-combat.component.html',
  styleUrl: './wiki-combat.component.css',
})
export class WikiCombatComponent {
  private readonly i18n = inject(TranslateService);
  readonly section = input.required<'stats' | 'damage' | 'curves' | 'survival'>();
  readonly stats = model.required<WikiCalcInput>();
  protected readonly result = computed(() => evaluateWikiCalculator(this.stats()));
  protected readonly statCards = statCards;
  protected readonly damageChain = damageChain;
  protected readonly damageSources = damageSources;
  protected readonly survivalStates = survivalStates;
  protected readonly powerChart = POWER_CHART;
  protected readonly powerSamples = [0, 30, 60, 90, 120, 150, 180, 240, 300];
  protected readonly powerAt = signal<number | undefined>(undefined);
  protected readonly damageMarker = computed(() => this.powerAt() ?? Math.min(300, this.result().meleeAtk));
  protected readonly powerFormula = { divisor: POWER_CURVE_DIVISOR, coefficient: POWER_CURVE_COEFFICIENT, promotion: POWER_CURVE_PROMOTION };
  protected readonly defDivisor = DEF_FORMULA_CONSTANT;
  protected readonly castSeconds = CAST_EXAMPLE_SECONDS;
  protected readonly statSliders = [
    ...PRIMARY_STATS.map((key) => ({ key, id: 'wk-s-' + key, labelKey: `attribute.stat.${key}`, min: 1, max: STAT_MAXIMUM })),
    { key: 'gearAtk', id: 'wk-eqatk', labelKey: 'wiki.guide.gearAtk', min: 0, max: 400 },
    { key: 'gearMatk', id: 'wk-eqmatk', labelKey: 'wiki.guide.gearMatk', min: 0, max: 400 },
  ] as const;
  protected readonly statCosts = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 98].map((current) => ({
    current, cost: statUpgradeCost(current),
    spent: statBudget(1) - remainingStatPoints(1, { str: current + 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }),
  }));
  protected readonly budget = computed(() => ({ 0: this.number(statBudget(1)), 1: this.number(statBudget(BASE_LEVEL_CAP)) }));
  protected readonly build = computed(() => {
    const spent = statBudget(1) - remainingStatPoints(1, this.stats());
    let level = 1;
    while (level < BASE_LEVEL_CAP && statBudget(level) < spent) level++;
    return { args: { 0: this.number(spent), 1: level }, affordable: spent <= statBudget(level) };
  });
  protected readonly criticalStats = [
    ['wiki.guide.baseCrit', BASE_CRITICAL_CHANCE, ''],
    ['wiki.guide.perLukPoint', LUK_CRITICAL_PER_POINT, '+'],
    ['wiki.guide.baseCritDamage', BASE_CRITICAL_MULTIPLIER, '×'],
    ['wiki.guide.doubleCastPerDex', DEX_DOUBLE_CAST_PER_POINT, '+'],
    ['wiki.guide.doubleCastPerLuk', LUK_DOUBLE_CAST_PER_POINT, '+'],
  ] as const;
  protected readonly hitSkills = getFirstJobs().filter(({ tier }) => tier !== 'extended')
    .flatMap((job) => getJobSkillPool(job.id)).flatMap((id) => {
    const preview = skillDamagePreview(id);
    const skill = getSkill(id);
    return preview && skill ? [{ ...preview, id, name: `skill.${localeKeySegment(skill.id)}.name` }] : [];
  });
  protected readonly hitSkillId = signal(this.hitSkills[0].id);
  protected readonly hitUpgrades = signal(0);
  protected readonly hitBonus = signal(0);
  protected readonly hitLevel = signal(1);
  protected readonly hit = computed(() => {
    const skill = this.hitSkills.find(({ id }) => id === this.hitSkillId()) ?? this.hitSkills[0];
    const stats = this.result();
    const power = { melee: stats.powerMelee, ranged: stats.powerRanged, magic: stats.powerMagic, hybrid: stats.powerHybrid, neutral: 1 };
    const scaling = { melee: 'wiki.guide.meleeAtk', ranged: 'wiki.guide.rangedAtk', magic: 'wiki.guide.matk', hybrid: 'wiki.guide.hybrid', neutral: 'wiki.guide.neutral' };
    return { ...estimatePlayerHit(skill.base, power[skill.kind], this.hitUpgrades() / 100, this.hitBonus() / 100, this.hitLevel()),
      base: skill.base, power: power[skill.kind], scaling: scaling[skill.kind] };
  });
  protected readonly hitSliders = [
    { slider: { id: 'wk-hit-up', labelKey: 'wiki.guide.damageUpgrades', min: 0, max: 300, step: 10 }, value: this.hitUpgrades },
    { slider: { id: 'wk-hit-bonus', labelKey: 'wiki.guide.damageBonus', min: 0, max: 200, step: 5 }, value: this.hitBonus },
    { slider: { id: 'wk-hit-runlv', labelKey: 'wiki.guide.runLevel', min: 1, max: 60 }, value: this.hitLevel },
  ];
  protected readonly curves = [
    { id: 'haste', labelKey: 'wiki.guide.haste', sliderLabelKey: 'wiki.guide.haste' },
    { id: 'soft', labelKey: 'wiki.guide.areaReachSpeed', sliderLabelKey: 'wiki.guide.bonusX00699fcd' },
    { id: 'def', labelKey: 'wiki.guide.def', sliderLabelKey: 'wiki.guide.def' },
    { id: 'disc', labelKey: 'wiki.guide.discoveryX8eab0d9f', sliderLabelKey: 'wiki.guide.discoveryX56de3366' },
    { id: 'exp', labelKey: 'wiki.guide.exp', sliderLabelKey: 'wiki.guide.levelsAboveTheMonster' },
  ] as const;
  protected readonly activeCurve = signal<Curve>('haste');
  protected readonly curveAt = signal(100);
  protected readonly curveChart = computed(() => CURVE_CHARTS[this.activeCurve()]);
  protected readonly curveSlider = computed<WikiSlider>(() => ({
    id: 'wk-cv', labelKey: this.curves.find(({ id }) => id === this.activeCurve())!.sliderLabelKey, min: 0, max: this.curveChart().xMax,
  }));
  protected readonly curveReads = computed(() => this.curveChart().series.map(({ value }) => value(this.curveAt())));
  protected readonly discoveryReads = computed(() => rarityProbabilities(this.curveAt() / 100).slice(0, 5)
    .map((value, index) => ({ rarity: RARITIES[index], value })));
  protected readonly agiEquivalent = computed(() => this.number(this.curveAt() / (AGI_HASTE_PER_POINT * 100)));
  protected readonly hasteNote = computed(() => ({ 0: this.number(AGI_HASTE_PER_POINT * 100, 2), 1: CAST_DEX_DIVISOR.single, 2: CAST_DEX_DIVISOR.area }));
  protected readonly expNote = { 0: this.percent(OVERLEVEL_EXP_FACTOR) };
  protected readonly areaNote = { 0: Math.round(AREA_CURVE[0] * 100) };
  protected readonly curveCaps = [
    { label: 'wiki.guide.damageReduction', cap: this.percent(MAX_DAMAGE_REDUCTION), note: 'wiki.guide.label75ContandoBuffsTemporales' },
    { label: 'wiki.guide.flee', cap: this.percent(MAX_FLEE_CHANCE), note: 'wiki.guide.agi02AndLuk01PerPoint' },
    { label: 'wiki.guide.lifesteal', cap: 'wiki.guide.label3DeLaVidaS', note: 'wiki.guide.anythingAboveHealsNothing' },
    { label: 'wiki.guide.chestDiscount', cap: this.percent(MAX_CHEST_DISCOUNT), note: '' },
    { label: 'wiki.guide.areaX7c6cbc58', cap: '+' + this.percent(AREA_CURVE[1]), note: 'wiki.guide.fromTheRunFullUpTo0ThenACurveGearAndTalentsAd' },
    { label: 'wiki.guide.reachAndSpeedXb0d180d5', cap: '+' + this.percent(REACH_SPEED_CAP), note: 'wiki.guide.fromTheRunSoftCurveGearAndTalentsAddInFullOnT' },
    { label: 'wiki.guide.projectilesFromCards', cap: '+' + CARD_PROJECTILE_CAP, note: 'wiki.guide.rangedBasicAttacksAndArrowRepelDeityTalentsAn' },
    { label: 'wiki.guide.pulsesFromCards', cap: '+' + CARD_PULSE_CAP, note: 'wiki.guide.skillsWithPulsesOrVolleysArrowShowerArrowRain' },
    { label: 'wiki.guide.targetsFromCards', cap: '+' + CARD_TARGET_CAP, basicCap: CARD_MELEE_BASIC_TARGET_CAP, note: 'wiki.guide.allSkillsTalentsDeityAndEndlessTowerUpgradesA' },
    { label: 'wiki.guide.pierce', cap: 'wiki.guide.label758EnemigosMas', note: 'wiki.guide.aChancePerEnemy210PerCard10FromDeity20ForArch' },
    { label: 'wiki.guide.cooldown', cap: 'wiki.guide.never0', note: 'wiki.guide.eachPointIsWorthLess' },
  ];
  protected readonly curveThresholds = [
    ['wiki.guide.eachSkillSLevelUpCards', 'wiki.guide.damage', DIMINISH_SKILL_MODS.damage, false],
    ['wiki.guide.eachSkillSLevelUpCards', 'wiki.guide.poisonDamage', DIMINISH_SKILL_MODS.poison, false],
    ['wiki.guide.eachSkillSLevelUpCards', 'wiki.guide.haste', DIMINISH_SKILL_MODS.cooldown, true],
    ['wiki.guide.chestsAndPassives', 'wiki.guide.damage', DIMINISH_PASSIVE_STATS.damage, false],
    ['wiki.guide.chestsAndPassives', 'wiki.guide.criticalDamage', DIMINISH_PASSIVE_STATS.critical, false],
    ['wiki.guide.chestsAndPassives', 'wiki.guide.haste', DIMINISH_PASSIVE_STATS.haste, true],
    ['wiki.guide.chestsAndPassives', 'wiki.guide.exp', DIMINISH_PASSIVE_STATS.exp, false],
    ['wiki.guide.chestsAndPassives', 'wiki.guide.maxHp', DIMINISH_PASSIVE_STATS.hp, false],
    ['wiki.guide.everythingFromTheRunTogether', 'wiki.guide.areaX7c6cbc58', AREA_CURVE, false],
  ] as const;
  protected readonly incomingHit = signal(80);
  protected readonly incomingArmor = signal(2);
  protected readonly incomingReduction = signal(10);
  protected readonly incomingDef = signal(20);
  protected readonly incomingFlee = signal(5);
  protected readonly incoming = computed(() => estimateIncomingHit(this.incomingHit(), this.incomingArmor(),
    this.incomingReduction() / 100, defToDamageReduction(this.incomingDef()), this.incomingFlee() / 100));
  protected readonly survivalSliders = [
    { slider: { id: 'wk-d-hit', labelKey: 'wiki.guide.monsterHit', min: 5, max: 400 }, value: this.incomingHit },
    { slider: { id: 'wk-d-arm', labelKey: 'wiki.guide.armor', min: 0, max: 30 }, value: this.incomingArmor },
    { slider: { id: 'wk-d-red', labelKey: 'wiki.guide.reduction', min: 0, max: MAX_DAMAGE_REDUCTION * 100 }, value: this.incomingReduction },
    { slider: { id: 'wk-d-def', labelKey: 'wiki.guide.def', min: 0, max: 150 }, value: this.incomingDef },
    { slider: { id: 'wk-d-flee', labelKey: 'wiki.guide.fleeX8a173ff9', min: 0, max: MAX_FLEE_CHANCE * 100 }, value: this.incomingFlee },
  ];
  protected readonly bossResistances = computed(() => {
    const entries = Object.entries(BOSS_SKILL_MULTIPLIERS).flatMap(([id, multiplier]) => {
      const skill = getSkill(id);
      return skill ? [{ name: this.i18n.translate(`skill.${localeKeySegment(skill.id)}.name`), multiplier }] : [];
    });
    const special = BOSS_SPECIAL_MULTIPLIERS;
    entries.push(
      { name: 'wiki.guide.swordsmanAndArcherLineBasicAttacks', multiplier: special.lineBasic },
      { name: this.i18n.translate('wiki.guide.basicAttacksDuring0', { 0: this.i18n.translate('wiki.guide.wanderingShadow') }), multiplier: special.shadowBasic },
      { name: 'wiki.guide.allPoisonFromAnySkill', multiplier: special.poison },
      { name: this.i18n.translate('wiki.guide.label0SinDeityAlJefeAlQueApunta', { 0: this.i18n.translate('wiki.guide.shieldBash') }), multiplier: special.shieldBash },
      { name: 'wiki.guide.extraArrowsOfBowBasicAttacksAllButTheFirstPer', multiplier: special.extraArrows },
      { name: this.i18n.translate('wiki.guide.labelcapsulasDe0', { 0: this.i18n.translate('wiki.guide.vending') }), multiplier: special.vendingCapsules },
    );
    const groups = new Map<number, string[]>();
    for (const { multiplier, name } of entries) {
      const names = groups.get(multiplier);
      const display = name.startsWith('wiki.guide.') ? this.i18n.translate(name) : name;
      if (names) names.push(display);
      else groups.set(multiplier, [display]);
    }
    return [...groups].sort(([a], [b]) => a - b).map(([multiplier, names]) => ({
      multiplier, difference: Math.abs(1 - multiplier), names,
    }));
  });

  protected setStat(key: (typeof this.statSliders)[number]['key'], value: number): void {
    this.stats.update((state) => ({ ...state, [key]: value }));
  }

  protected setRank(jobRank: 1 | 2): void {
    this.stats.update((state) => ({ ...state, jobRank }));
  }

  protected selectCurve(curve: Curve): void {
    this.activeCurve.set(curve);
    this.curveAt.set(Math.round(CURVE_CHARTS[curve].xMax / 3));
  }

  protected number(value: number, digits = 0): string {
    return value.toLocaleString(formatLocale(this.i18n.locale(), 'interface'), { maximumFractionDigits: digits });
  }

  protected percent(value: number, digits = 0): string {
    return this.number(value * 100, digits) + '%';
  }

  protected power(value: number, series: number): string {
    return '×' + this.number(POWER_CHART.series[series].value(value), 2);
  }
}
