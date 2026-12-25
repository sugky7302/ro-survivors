import { STAT_MAXIMUM, type Character, type PrimaryStat } from '@game/characters';
import { previewStatEffects } from '@game/equipment';
import type { AccountStash } from '@game/inventory';
import type { TranslateService } from '@web/adapters/locale';
import { formatCompactNumber, type NumberDisplay } from '@web/shared/number-format';
import type { QualityTooltipContent } from '@web/ui/controls';

/** 以正式配裝預覽可提供的數值限制提示列，避免取用缺漏的屬性。 */
type Preview = ReturnType<typeof previewStatEffects>;

/** 收益保留一位小數，讓低 LUK 的加成也能在面板上顯示。 */
export function formatRewardPercent(percent: number): string {
  const rounded = Number(percent.toFixed(1));
  return (rounded >= 0 ? '+' : '') + rounded + '%';
}

/** 將正式預覽的尋寶來源和採計上限整理為簡短提示。 */
export function discoveryTooltip(preview: Preview, i18n: TranslateService): QualityTooltipContent {
  const { discovery } = preview;
  /** 來源以與收益欄相同的單位顯示。 */
  const percent = (value: number) => formatRewardPercent(value * 100);
  return {
    title: i18n.t('character.stats.dropDiscovery.title'),
    body: {
      lines: [
        i18n.t('character.stats.dropDiscovery.luck', { points: discovery.luk, value: percent(discovery.luck) }),
        i18n.t('character.stats.dropDiscovery.set', { value: percent(discovery.set) }),
        i18n.t(discovery.rawGear >= discovery.cap
          ? 'character.stats.dropDiscovery.gearCapped' : 'character.stats.dropDiscovery.gear',
        { raw: percent(discovery.rawGear), applied: percent(discovery.appliedGear), cap: percent(discovery.cap) }),
        i18n.t('character.stats.dropDiscovery.scope'),
      ],
      plainLines: true, maxViewportWidth: 440,
    },
  };
}

/** 讓右欄與配點提示共用取整、倍率、減傷與瞬發的表示方式。 */
export function formatStatPreview(preview: Preview, display: NumberDisplay, i18n: TranslateService) {
  const d = preview.summary.derived;
  /** 依玩家偏好縮寫大型數值。 */
  const num = (value: number) => formatCompactNumber(value, display);
  /** 秒數保留兩位小數，只有實際耗時為零才算瞬發。 */
  const cast = (seconds: number) => seconds > 0
    ? `${Math.round(seconds * 100) / 100} s` : i18n.t('character.stats.instant');
  return {
    gold: formatRewardPercent(preview.values.gold),
    discovery: formatRewardPercent(preview.values.discovery),
    meleeAtk: `${num(d.atk)} (${Math.round(d.powerMelee * 100)}%)`,
    rangedAtk: `${num(d.atkRanged)} (${Math.round(d.powerRanged * 100)}%)`,
    matk: `${num(d.matk)} (${Math.round(d.powerMagic * 100)}%)`,
    crit: `${Math.round(d.critChancePct)}%`,
    maxHp: num(d.maxHp),
    def: `${num(d.def)} (−${d.damageReductionPct}%)`,
    mdef: `${num(d.mdef)} (−${d.magicReductionPct}%)`,
    flee: `${Math.round(d.fleePct)}%`,
    single: cast(preview.values.single),
    area: cast(preview.values.area),
  };
}

/** 依職業、武器與技能池列出會受配點影響的屬性。滿點時只顯示目前值。 */
export function statTooltip(
  stat: PrimaryStat, character: Character, stash: AccountStash, current: Preview, i18n: TranslateService,
  display: NumberDisplay,
): QualityTooltipContent {
  const value = character.stats[stat];
  /** 只改動基本素質，讓配裝與職業加成依正式開局規則重算。 */
  const forecast = (points: number) =>
    previewStatEffects({ ...character, stats: { ...character.stats, [stat]: value + points } }, stash);
  const next = value < STAT_MAXIMUM ? forecast(1) : undefined;
  const beforeFields: Partial<Record<keyof Preview['values'], string>> = formatStatPreview(current, display, i18n);
  const afterFields: typeof beforeFields | undefined = next && formatStatPreview(next, display, i18n);
  const lines: string[] = [];
  /** 保留面板文字，只有取整掩蓋單點差異時才補充精確值。 */
  const row = (key: keyof Preview['values'], unit = '', rule: string = key) => {
    const rewardKey = key === 'gold' ? 'attribute.derived.zeny'
      : key === 'discovery' ? 'attribute.derived.discovery' : undefined;
    const label = i18n.t('character.stats.effects.' + rule,
      rewardKey ? { name: i18n.t(rewardKey) } : undefined);
    /** 面板未列出的效果與補充精度最多保留三位小數。 */
    const precise = (preview: Preview) => Number(preview.values[key].toFixed(3)) + unit;
    const now = beforeFields[key] ?? precise(current);
    let line = label + ' · ' + now;
    if (next && afterFields) {
      const after = afterFields[key] ?? precise(next);
      line += ' → ' + after;
      if (now === after && precise(current) !== precise(next)) {
        line += `（${precise(current)} → ${precise(next)}）`;
      } else if (now === after) {
        // 防禦與完全迴避最多每十點跨一次門檻。重算可納入裝備和迴避上限。
        const stepped = key === 'def' || key === 'mdef' || rule === 'perfect';
        let distance = 0;
        if (stepped) {
          for (let n = 2; n <= 10 && value + n <= STAT_MAXIMUM; n++) {
            if (forecast(n).values[key] !== current.values[key]) {
              distance = n;
              break;
            }
          }
        }
        line += ' · ' + (distance
          ? i18n.t('character.stats.effects.threshold', { n: distance })
          : i18n.t('character.stats.effects.unchanged'));
      }
    }
    lines.push(line);
  };
  /** 條件式技能與異常抗性依戰鬥目標變動，只列適用規則。 */
  const rule = (key: string) => lines.push(i18n.t('character.stats.effects.' + key));
  switch (stat) {
    case 'str':
      row('meleeAtk');
      break;
    case 'agi':
      row('aspd');
      if (current.values.overflow || next?.values.overflow) row('overflow', '%');
      row('flee', '%');
      rule('agiResist');
      break;
    case 'vit':
      row('maxHp');
      row('def');
      row('mdef', '', 'vitMdef');
      row('potion', '%');
      if (current.hpRegen) row('regen5');
      rule('vitResist');
      rule('vitPartial');
      rule('curseDuration');
      if (current.skills.has('psi_mantle')) rule('hpMantle');
      break;
    case 'int':
      row('matk');
      row('mdef');
      row('single', ' s', 'intSingle');
      row('area', ' s', 'intArea');
      rule('intResist');
      rule('intPartial');
      if (current.skills.has('heal')) rule('heal');
      if (current.skills.has('psi_mantle')) rule('mantle');
      break;
    case 'dex':
      row('rangedAtk');
      row('single', ' s');
      row('area', ' s');
      if (current.values.counter) row('counter', '%');
      break;
    case 'luk':
      row('crit', '%');
      row('flee', '%', 'perfect');
      row('gold', '%');
      row('discovery', '%');
      rule('lukResist');
      rule('curseChance');
      break;
  }
  if (current.giantWhisper && (stat === 'str' || stat === 'vit' || stat === 'luk')) rule('whisper' + stat);
  if ((stat === 'agi' || stat === 'vit' || stat === 'luk') && current.scaling.has(stat)) rule('skill');
  if (stat === 'luk') lines.push(...(discoveryTooltip(current, i18n).body?.lines ?? []));
  return {
    title: i18n.t('attribute.stat.' + stat) + ' · ' + i18n.t(next ? 'character.stats.effects.next' : 'character.stats.effects.current'),
    body: { lines, plainLines: true, maxViewportWidth: 440 },
  };
}
