import { getActiveSkillSpec } from '@game/stages';
import type { BattleState } from '@game';
import { resolveManifestItemIconUrl, resolveManifestIconUrl } from '@web/adapters/assets';
import { timingRows, formatSkillTooltipStats, type SkillTooltipData, type SkillTooltipRow } from '@web/ui/skill';
import { getSkill, getSkillCountUnit, SkillType } from '@game/skills';
import { formatLocale } from '@web/adapters/locale';
import { formatSkillTooltipUpgrades } from '../progression/upgrade-text';
import { buildOverflowRows } from '../stats/attack-speed';
import type { BattleViewContext } from '../battle-view-context';

/** 讓戰鬥技能欄與升級選單顯示相同的本局數值及強化。 */
export function buildSkillTooltipDetails(context: BattleViewContext,
  slot: BattleState['player']['skills'][number], type?: SkillType,
): Pick<SkillTooltipData, 'rows' | 'upgrades' | 'talents' | 'spCostText'> {
  const shared = context.simulator?.getSharedSkillUpgrades(slot.id) ?? { history: [], damage: 0, groups: [] };
  return {
    ...(slot.spCost !== undefined && { spCostText: slot.spCost + ' SP' }),
    rows: [
      ...buildSkillTooltipRows(context, slot.id),
      // 戰鬥提示已列出實際冷卻，出征預覽的攻速資料只保留溢出轉傷。
      ...(context.state ? timingRows(slot.id, slot.isBasic, context.state.player.stats, (key, args) => context.label(key, args))
        .filter(row => !slot.isBasic || (row.label !== 'skill.timing.attack' && row.label !== 'skill.timing.speed')) : []),
    ],
    talents: (context.simulator?.getSkillTalents(slot.id) ?? [])
      .map(({ nameKey, descriptionKey, count }) => ({ name: nameKey, description: descriptionKey, ...(count && count > 1 && { count }) })),
    upgrades: skillUpgradeLines(context, slot, shared, type),
  };
}

/** 依目前語系格式化戰鬥模擬器提供的技能數值。 */
function buildSkillTooltipRows(context: BattleViewContext, id: string): SkillTooltipRow[] {
  const info = context.simulator?.getSkillTooltipStats(id);
  if (!info) return [];
  const locale = formatLocale(context.translate.locale(), 'interface');
  const format = (n: number, digits = 0) => n.toLocaleString(locale, { maximumFractionDigits: digits });
  const percent = (value: number) => format(value * 100) + '%';
  const signedPct = (value: number) => (value >= 0 ? '+' : '−') + percent(Math.abs(value));
  const seconds = (value: number) => format(value, 2) + ' s';
  // 不造成傷害的增益技能不顯示總傷害、暴擊效益與雙重詠唱效益。
  const dealsDamage = getActiveSkillSpec(id)?.type !== SkillType.Buff || info.damagePerHit > 0;
  const rows: SkillTooltipRow[] = [];
  if (info.gearLevel) {
    const { run, shared, gear, effective, capped } = info.gearLevel;
    rows.push({
      label: 'battle.skillLevel.label',
      value: context.label(shared ? 'battle.skillLevel.sharedSummary' : 'battle.skillLevel.summary', { run, shared, gear, effective }),
    });
    if (capped) rows.push({ label: 'battle.skillLevel.label', value: context.label('battle.skillLevel.capped') });
  }
  if (info.damagePerHit > 0) rows.push({ label: 'battle.ui.skillDamage', value: format(info.damagePerHit, 0) });
  if (dealsDamage) rows.push({ label: 'battle.damage.skillDamageBonus', value: signedPct(info.damageBonus) });
  if (dealsDamage && info.upgradeDamage) rows.push({ label: 'battle.damage.upgradeCardBonus', value: signedPct(info.upgradeDamage) });
  const cdReduction = info.baseCooldownMs > 0 ? info.cooldownMs / info.baseCooldownMs - 1 : 0;
  const before = info.beforeTrack;
  /** 只有軌道改變時間時才並列兩個值，不把固定動作當作可加速的冷卻。 */
  const timing = (old: number, current: number) =>
    seconds(old) === seconds(current) ? seconds(current) : seconds(old) + ' → ' + seconds(current);
  rows.push({
    label: 'battle.ui.cooldown',
    value: before ? timing(before.cooldownMs / 1000, info.cooldownMs / 1000)
      : seconds(info.cooldownMs / 1000) + (cdReduction < -0.005 ? ' (' + signedPct(cdReduction) + ')' : ''),
  });
  if (info.castSeconds > 0) rows.push({
    label: 'battle.ui.cast', value: before ? timing(before.castSeconds, info.castSeconds) : seconds(info.castSeconds),
  });
  rows.push(...formatSkillTooltipStats(info.detail, context.translate.locale(),
    (key, args) => context.label(key, args)));
  const metadata = getSkill(id);
  for (const effect of metadata?.effects ?? []) {
    const current = info.effects.find(({ key }) => key === effect.key)?.value ?? effect.base;
    const value = effect.fmt === 's' ? seconds(current) : effect.fmt === 'pct' ? percent(current) : format(current);
    rows.push({ label: effect.label, value });
  }
  if (info.overflow && dealsDamage) {
    const basic = id.startsWith('atk_');
    rows.push(...buildOverflowRows(context,
      info.overflow, locale, basic ? 'battle.overflow.basicCritical' : 'battle.overflow.criticalYield',
    ));
  }
  return rows;
}

/** 基本攻擊使用武器物品圖示，空手使用拳頭圖示（名稱顯示「拳頭」，圖示必須一致）。 */
export function basicAttackIcon(context: BattleViewContext, player: BattleState['player']): string {
  const manifest = context.manifest;
  if (!manifest) return '';
  if (player.weaponItemId) {
    return resolveManifestItemIconUrl(manifest, player.weaponItemId) ?? '';
  }
  const fist = getActiveSkillSpec('atk_fist');
  return fist?.icon ? (resolveManifestIconUrl(manifest, fist.icon) ?? '') : '';
}

/**
 * 強化列表。導管共享來的強化依來源技能分開標示，例如
 * 「+18 冷卻縮減（本技能）」與「+8 冷卻縮減（冰箭術・電壓導管）」；沒有共享時不加註記。
 */
function skillUpgradeLines(
  context: BattleViewContext, slot: BattleState['player']['skills'][number],
  shared: NonNullable<ReturnType<NonNullable<BattleViewContext['simulator']>['getSharedSkillUpgrades']>>, type?: SkillType,
): string[] {
  const label = (key: string, args?: Record<string, string | number>) => context.label(key, args);
  const speedKind = type === SkillType.Orbit ? 'orbitSpeed' : 'projSpeed';
  const lines = (history: Parameters<typeof formatSkillTooltipUpgrades>[0], damage: number, unitId: string) =>
    formatSkillTooltipUpgrades(unitId === 'psi_mantle' ? shieldHistory(history) : history, damage, speedKind, getSkillCountUnit(unitId), label);
  if (!shared.groups.length) return lines([...slot.history, ...shared.history], slot.mods.dmg + shared.damage, slot.id);
  const tagged = (texts: string[], source: string) => texts.map((text) => label('skill.tooltip.fromSource', { text, source }));
  return [
    ...tagged(lines(slot.history, slot.mods.dmg, slot.id), label('skill.tooltip.sourceSelf')),
    ...shared.groups.flatMap((group) => {
      const skillName = label(getActiveSkillSpec(group.skillId)?.name ?? group.skillId);
      const source = group.talentNameKey
        ? label('skill.tooltip.sourcePeer', { skill: skillName, talent: label(group.talentNameKey) }) : skillName;
      return tagged(lines(group.history, group.damage, group.skillId), source);
    }),
  ];
}

/** 能量外套的持續時間成長實際放大護盾量，強化列改寫成「+N% 護盾量」。 */
function shieldHistory<T extends { readonly aspect: string; readonly amount: number }>(history: readonly T[]): T[] {
  const total = history.filter(({ aspect }) => aspect === 'duration').reduce((sum, { amount }) => sum + amount, 0);
  const rest = history.filter(({ aspect }) => aspect !== 'duration');
  if (total <= 0) return rest;
  return [...rest, { aspect: 'effect', amount: 0, effect: 'skill.historyEffect.shield', effectArgs: { 0: Math.round(total * 100) } } as unknown as T];
}
