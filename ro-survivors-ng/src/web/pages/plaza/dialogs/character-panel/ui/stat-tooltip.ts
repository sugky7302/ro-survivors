import { STAT_MAXIMUM, STAT_MINIMUM, type Character, type PrimaryStat } from '@game/characters';
import { previewStatEffects } from '@game/equipment';
import type { AccountStash } from '@game/inventory';
import type { TranslateService } from '@web/adapters/locale';
import type { QualityTooltipContent } from '@web/ui/controls';

/** 以正式配裝預覽可提供的數值限制提示列，避免取用缺漏的屬性。 */
type Preview = ReturnType<typeof previewStatEffects>;

/** 依職業、武器與技能池列出會受配點影響的屬性。滿點時只顯示目前值。 */
export function statTooltip(
  stat: PrimaryStat, character: Character, stash: AccountStash, current: Preview, i18n: TranslateService,
): QualityTooltipContent {
  const value = character.stats[stat];
  const base = value === STAT_MINIMUM ? current
    : previewStatEffects({ ...character, stats: { ...character.stats, [stat]: STAT_MINIMUM } }, stash);
  const next = value < STAT_MAXIMUM
    ? previewStatEffects({ ...character, stats: { ...character.stats, [stat]: value + 1 } }, stash)
    : undefined;
  const lines: string[] = [];
  /** 配點未跨過整數門檻時保留相同數字，讓玩家看出本次不會增加。 */
  const row = (key: keyof Preview['values'], unit = '', rule: string = key) => {
    const now = Number((current.values[key] - base.values[key]).toFixed(3)) + unit;
    const after = next ? ' → ' + Number((next.values[key] - base.values[key]).toFixed(3)) + unit : '';
    lines.push(i18n.t('character.stats.effects.' + rule) + ' · ' + now + after);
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
      row('single', 's', 'intSingle');
      row('area', 's', 'intArea');
      rule('intResist');
      rule('intPartial');
      if (current.skills.has('heal')) rule('heal');
      if (current.skills.has('psi_mantle')) rule('mantle');
      break;
    case 'dex':
      row('rangedAtk');
      row('single', 's');
      row('area', 's');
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
  return {
    title: i18n.t('attribute.stat.' + stat) + ' · ' + i18n.t(next ? 'character.stats.effects.next' : 'character.stats.effects.current'),
    body: { lines, plainLines: true, maxViewportWidth: 440 },
  };
}
