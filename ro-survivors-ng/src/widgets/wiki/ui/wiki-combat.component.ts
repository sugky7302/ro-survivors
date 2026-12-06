import { ChangeDetectionStrategy, Component, computed, inject, input, model, signal } from '@angular/core';
import {
  AGI_HASTE_PER_POINT, AREA_CURVE, BASE_CRITICAL_CHANCE, BASE_CRITICAL_MULTIPLIER, BASE_LEVEL_CAP,
  CAST_DEX_DIVISOR, CAST_EXAMPLE_SECONDS, DEX_DOUBLE_CAST_PER_POINT, DIMINISH_PASSIVE_STATS,
  DIMINISH_SKILL_MODS, LUK_CRITICAL_PER_POINT, LUK_DOUBLE_CAST_PER_POINT, MAX_CHEST_DISCOUNT,
  MAX_DAMAGE_REDUCTION, MAX_FLEE_CHANCE, OVERLEVEL_EXP_FACTOR, POWER_CURVE_COEFFICIENT,
  POWER_CURVE_DIVISOR, POWER_CURVE_PROMOTION, PRIMARY_STATS, REACH_SPEED_CAP, STAT_MAXIMUM,
  basicAttackPower, combatPower, diminishCombatBonus, estimateIncomingHit, estimatePlayerHit,
  hasteFactor, overlevelExpMultiplier, remainingStatPoints, statBudget, statUpgradeCost,
} from '@entities/character';
import { DEF_FORMULA_CONSTANT, RARITIES, defToDamageReduction, rarityProbabilities } from '@entities/item';
import { getFirstJobs } from '@entities/job';
import {
  BOSS_SKILL_MULTIPLIERS, BOSS_SPECIAL_MULTIPLIERS, CARD_MELEE_BASIC_TARGET_CAP, CARD_PROJECTILE_CAP, CARD_PULSE_CAP, CARD_TARGET_CAP,
  getJobSkillPool, getSkill, skillDamagePreview,
} from '@entities/skill';
import { TranslatePipe, TranslateService, formatLocale } from '@shared/lib/i18n';
import { evaluateWikiCalculator, type WikiCalcInput } from '../model/wiki.catalog';
import { WikiChartComponent, type WikiChart } from './wiki-chart.component';
import { damageChain, damageSources, statCards, survivalStates } from './wiki-combat.data';
import { WikiSliderComponent, type WikiSlider } from './wiki-slider.component';

type Curve = 'haste' | 'soft' | 'def' | 'disc' | 'exp';

const COLORS = { blue: '#3a5bb4', orange: '#df8426', green: '#33965f', violet: '#875ac5', sky: '#6aacdf' };
const AREA_BONUS = (n: number) => diminishCombatBonus(n / 100, AREA_CURVE) * 100;
const REACH_BONUS = (n: number) => diminishCombatBonus(n / 100, [0, REACH_SPEED_CAP]) * 100;
const POWER_CHART: WikiChart = {
  xMax: 300, yMax: Math.ceil(combatPower(300, 2) / 10) * 10, xLabel: 'ATK / MATK', yPrefix: '×',
  series: [
    { label: 'Skills 1st job', color: COLORS.blue, value: (n) => combatPower(n, 1) },
    { label: 'Skills 2nd job', color: COLORS.orange, value: (n) => combatPower(n, 2) },
    { label: 'Básico 1st job', color: COLORS.green, dashed: true, value: (n) => basicAttackPower(n, 1) },
  ],
};
const CURVE_CHARTS: Readonly<Record<Curve, WikiChart>> = {
  haste: { xMax: 300, yMax: 100, xLabel: 'puntos de Celeridad', ySuffix: '%',
    series: [{ label: 'Enfriamiento que queda', color: COLORS.blue, value: (n) => hasteFactor(n / 100) * 100 }] },
  soft: { xMax: 400, yMax: 220, xLabel: 'bonus sumado', yPrefix: '+', ySuffix: '%',
    series: [
      { label: 'Área', color: COLORS.blue, value: AREA_BONUS },
      { label: 'Alcance y velocidad', color: COLORS.orange, value: REACH_BONUS },
      { label: 'Sin curva', color: COLORS.sky, dashed: true, value: (n) => n },
    ] },
  def: { xMax: 200, yMax: 80, xLabel: 'DEF del equipo', ySuffix: '%',
    series: [{ label: 'Daño que quita', color: COLORS.green, value: (n) => defToDamageReduction(n) * 100 }] },
  disc: { xMax: 300, yMax: 40, xLabel: 'descubrimiento', ySuffix: '%',
    series: RARITIES.slice(2, 5).map(({ name }, index) => ({
      label: name, color: ['#2f7bff', '#a040ff', '#ff9a2e'][index],
      value: (n) => rarityProbabilities(n / 100)[index + 2] * 100,
    })) },
  exp: { xMax: 8, yMax: 100, xLabel: 'niveles de más', ySuffix: '%',
    series: [{ label: 'EXP que da', color: COLORS.violet, value: (n) => overlevelExpMultiplier(10 + Math.round(n), 10) * 100 }] },
};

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
    ...PRIMARY_STATS.map((key) => ({ key, id: 'wk-s-' + key, labelKey: key.toUpperCase(), min: 1, max: STAT_MAXIMUM })),
    { key: 'gearAtk', id: 'wk-eqatk', labelKey: 'ATK del equipo', min: 0, max: 400 },
    { key: 'gearMatk', id: 'wk-eqmatk', labelKey: 'MATK del equipo', min: 0, max: 400 },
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
    ['Crítico base', BASE_CRITICAL_CHANCE, ''],
    ['Por punto de LUK', LUK_CRITICAL_PER_POINT, '+'],
    ['Daño crítico base', BASE_CRITICAL_MULTIPLIER, '×'],
    ['Doble casteo por DEX', DEX_DOUBLE_CAST_PER_POINT, '+'],
    ['Doble casteo por LUK', LUK_DOUBLE_CAST_PER_POINT, '+'],
  ] as const;
  protected readonly hitSkills = getFirstJobs().filter(({ tier }) => tier !== 'extended')
    .flatMap((job) => getJobSkillPool(job.id)).flatMap((id) => {
    const preview = skillDamagePreview(id);
    const skill = getSkill(id);
    return preview && skill ? [{ ...preview, id, name: skill.name }] : [];
  });
  protected readonly hitSkillId = signal(this.hitSkills[0].id);
  protected readonly hitUpgrades = signal(0);
  protected readonly hitBonus = signal(0);
  protected readonly hitLevel = signal(1);
  protected readonly hit = computed(() => {
    const skill = this.hitSkills.find(({ id }) => id === this.hitSkillId()) ?? this.hitSkills[0];
    const stats = this.result();
    const power = { melee: stats.powerMelee, ranged: stats.powerRanged, magic: stats.powerMagic, hybrid: stats.powerHybrid, neutral: 1 };
    const scaling = { melee: 'ATK cuerpo a cuerpo', ranged: 'ATK a distancia', magic: 'MATK', hybrid: 'híbrida', neutral: 'Neutro' };
    return { ...estimatePlayerHit(skill.base, power[skill.kind], this.hitUpgrades() / 100, this.hitBonus() / 100, this.hitLevel()),
      base: skill.base, power: power[skill.kind], scaling: scaling[skill.kind] };
  });
  protected readonly hitSliders = [
    { slider: { id: 'wk-hit-up', labelKey: 'Mejoras de daño (+%)', min: 0, max: 300, step: 10 }, value: this.hitUpgrades },
    { slider: { id: 'wk-hit-bonus', labelKey: 'Bonus de daño (+%)', min: 0, max: 200, step: 5 }, value: this.hitBonus },
    { slider: { id: 'wk-hit-runlv', labelKey: 'Nivel de partida', min: 1, max: 60 }, value: this.hitLevel },
  ];
  protected readonly curves = [
    { id: 'haste', labelKey: 'Celeridad', sliderLabelKey: 'Celeridad' },
    { id: 'soft', labelKey: 'Área · alcance · velocidad', sliderLabelKey: 'Bonus (+%)' },
    { id: 'def', labelKey: 'DEF', sliderLabelKey: 'DEF' },
    { id: 'disc', labelKey: 'Descubrimiento', sliderLabelKey: 'Descubrimiento (+%)' },
    { id: 'exp', labelKey: 'EXP', sliderLabelKey: 'Niveles por encima del monstruo' },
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
    { label: 'Reducción de daño', cap: this.percent(MAX_DAMAGE_REDUCTION), note: '75% contando buffs temporales' },
    { label: 'Flee', cap: this.percent(MAX_FLEE_CHANCE), note: 'AGI 0,2% y LUK 0,1% por punto' },
    { label: 'Robo de vida', cap: '3% de la vida/s', note: 'lo que pase no cura' },
    { label: 'Descuento de cofres', cap: this.percent(MAX_CHEST_DISCOUNT), note: '' },
    { label: 'Área', cap: '+' + this.percent(AREA_CURVE[1]), note: 'lo de la partida: entera hasta +{0}%, luego curva; el equipo y los talentos, enteros encima' },
    { label: 'Alcance y velocidad', cap: '+' + this.percent(REACH_SPEED_CAP), note: 'lo de la partida, curva suave; el equipo y los talentos, enteros encima' },
    { label: '+Proyectiles por cartas', cap: '+' + CARD_PROJECTILE_CAP, note: 'ataque básico a distancia y Arrow Repel; Deity, talentos y equipo aparte' },
    { label: '+Pulsos por cartas', cap: '+' + CARD_PULSE_CAP, note: 'skills con pulsos o andanadas (Arrow Shower, Arrow Rain, Zeny Rain…); talentos, Deity y mejoras de la Endless Tower aparte' },
    { label: '+Objetivos por cartas', cap: '+' + CARD_TARGET_CAP, basicCap: CARD_MELEE_BASIC_TARGET_CAP, note: 'todas las skills; talentos, Deity y mejoras de la Endless Tower aparte' },
    { label: 'Perforación', cap: '75% (8 enemigos más)', note: 'es una probabilidad por enemigo: 2–10% por carta, 10% el Deity, 20% el Archer con arco' },
    { label: 'Enfriamiento', cap: 'nunca 0', note: 'cada punto rinde menos' },
  ];
  protected readonly curveThresholds = [
    ['Cartas de nivel de cada skill', 'Daño', DIMINISH_SKILL_MODS.damage, false],
    ['Cartas de nivel de cada skill', 'Daño del veneno', DIMINISH_SKILL_MODS.poison, false],
    ['Cartas de nivel de cada skill', 'Celeridad', DIMINISH_SKILL_MODS.cooldown, true],
    ['Cofres y pasivas', 'Daño', DIMINISH_PASSIVE_STATS.damage, false],
    ['Cofres y pasivas', 'Daño crítico', DIMINISH_PASSIVE_STATS.critical, false],
    ['Cofres y pasivas', 'Celeridad', DIMINISH_PASSIVE_STATS.haste, true],
    ['Cofres y pasivas', 'EXP', DIMINISH_PASSIVE_STATS.exp, false],
    ['Cofres y pasivas', 'Vida máxima', DIMINISH_PASSIVE_STATS.hp, false],
    ['Todo lo de la partida junto', 'Área', AREA_CURVE, false],
  ] as const;
  protected readonly incomingHit = signal(80);
  protected readonly incomingArmor = signal(2);
  protected readonly incomingReduction = signal(10);
  protected readonly incomingDef = signal(20);
  protected readonly incomingFlee = signal(5);
  protected readonly incoming = computed(() => estimateIncomingHit(this.incomingHit(), this.incomingArmor(),
    this.incomingReduction() / 100, defToDamageReduction(this.incomingDef()), this.incomingFlee() / 100));
  protected readonly survivalSliders = [
    { slider: { id: 'wk-d-hit', labelKey: 'Golpe del monstruo', min: 5, max: 400 }, value: this.incomingHit },
    { slider: { id: 'wk-d-arm', labelKey: 'Armadura', min: 0, max: 30 }, value: this.incomingArmor },
    { slider: { id: 'wk-d-red', labelKey: 'Reducción (%)', min: 0, max: MAX_DAMAGE_REDUCTION * 100 }, value: this.incomingReduction },
    { slider: { id: 'wk-d-def', labelKey: 'DEF', min: 0, max: 150 }, value: this.incomingDef },
    { slider: { id: 'wk-d-flee', labelKey: 'Flee (%)', min: 0, max: MAX_FLEE_CHANCE * 100 }, value: this.incomingFlee },
  ];
  protected readonly bossResistances = computed(() => {
    const entries = Object.entries(BOSS_SKILL_MULTIPLIERS).flatMap(([id, multiplier]) => {
      const skill = getSkill(id);
      return skill ? [{ name: skill.name, multiplier }] : [];
    });
    const special = BOSS_SPECIAL_MULTIPLIERS;
    entries.push(
      { name: 'ataque básico de las líneas del Swordsman y del Archer', multiplier: special.lineBasic },
      { name: this.i18n.translate('ataque básico con {0}', { 0: this.i18n.translate('Sombra errante') }), multiplier: special.shadowBasic },
      { name: 'todo el veneno, de cualquier skill', multiplier: special.poison },
      { name: this.i18n.translate('{0} sin Deity, al jefe al que apunta', { 0: this.i18n.translate('Shield Bash') }), multiplier: special.shieldBash },
      { name: 'flechas de más del ataque básico con arco (todas menos la primera de cada objetivo)', multiplier: special.extraArrows },
      { name: this.i18n.translate('cápsulas de {0}', { 0: this.i18n.translate('Vending') }), multiplier: special.vendingCapsules },
    );
    const groups = new Map<number, string[]>();
    for (const { multiplier, name } of entries) {
      const names = groups.get(multiplier);
      if (names) names.push(name);
      else groups.set(multiplier, [name]);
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
