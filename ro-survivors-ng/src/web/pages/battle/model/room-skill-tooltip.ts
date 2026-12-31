import { roomSkillSpCost } from '@game';
import { ACTIVE_SKILL_SPECS, SkillType, getSkill } from '@game/skills';
import type { Translator } from '@web/adapters/locale';
import type { SkillTooltipData, SkillTooltipRow } from '@web/ui/skill';
import { acceptsBoost, linkSource, resolveTrackSkill, roomBoostEffect, type RoomBoost, type RoomCard, type RoomTrack } from './room-tracks';

/** 同名卡按階級合併列出來源。面額先相加，最後才套用整條軌道的上限。 */
interface BoostGroup {
  readonly levels: Map<number, number>;
  bonus: number;
  cooldown: number;
  sp: number;
}

/** 將正負號與百分比單位放在數值旁，避免將增加的冷卻代價顯示成減免。 */
function signed(value: number): string {
  return (value < 0 ? '−' : '+') + Math.abs(value) + '%';
}

/**
 * 補上本輪生效的強化來源。既有戰鬥列已計入裝備、範圍遞減、投射物、目標與元素箭發數，
 * 不能再把卡片面額加回去。只有非原生連發與命中連接需要另列最終效果。
 */
export function roomSkillTooltip(
  live: SkillTooltipData, row: RoomTrack, index: number, label: Translator,
): SkillTooltipData {
  const card = row.cards[index];
  if (card?.kind !== 'skill') return live;
  const spec = ACTIVE_SKILL_SPECS[card.id];
  if (!spec) return live;
  const source = linkSource(row, index);
  let start = index;
  while (start > 0 && row.cards[start - 1].kind === 'boost') start--;
  const boosts = row.cards.slice(start, index);
  const groups = new Map<RoomBoost, BoostGroup>();
  for (const boost of boosts) {
    if (boost.kind !== 'boost' || !acceptsBoost(card.id, boost.id) || (boost.id === 'onHit' && !source)) continue;
    const group = groups.get(boost.id) ?? { levels: new Map<number, number>(), bonus: 0, cooldown: 0, sp: 0 };
    const effect = roomBoostEffect(boost);
    group.levels.set(boost.level, (group.levels.get(boost.level) ?? 0) + 1);
    group.bonus += effect.bonus;
    group.cooldown += effect.cooldown;
    group.sp += effect.sp;
    groups.set(boost.id, group);
  }

  const skill = resolveTrackSkill(card, boosts, { source, reservePercent: row.reservePercent });
  const rows: SkillTooltipRow[] = [...live.rows ?? []];
  const upgrades = [...live.upgrades ?? []];
  const nativeBurst = spec.isBolt || card.id === 'soul_strike';
  const directions = spec.type === SkillType.Projectile && skill.extraCount > 0;
  if (!nativeBurst && skill.extraBurst) {
    rows.push({ label: 'skill.roomTracks.castCount', value: String(1 + skill.extraBurst) });
  }
  if (skill.afterHit) {
    const target = getSkill(skill.afterHit);
    rows.push({ label: 'skill.roomTracks.onHit', value: target ? label(target.name) : skill.afterHit });
  }
  const delta = Math.round((skill.cooldownFactor - 1) * 1000) / 10;
  if (delta) {
    const limited = [...groups.values()].reduce((sum, group) => sum + group.cooldown, 0) < -80;
    const value = signed(delta);
    rows.push({
      label: card.id === 'double_strafe' ? 'skill.roomTracks.castChange' : 'skill.roomTracks.cooldownChange',
      value: limited ? label('skill.tooltip.cappedValue', { value }) : value,
    });
  }
  for (const [id, group] of groups) {
    const levels = [...group.levels].map(([n, count]) =>
      label('skill.picker.level', { n }) + (count > 1 ? ' ×' + count : ''));
    const parts = [label('skill.roomTracks.' + id) + ' ' + levels.join(' + ')];
    if (group.bonus) {
      const unit = id === 'giant' ? 'skill.tooltip.area' : id === 'burst'
        ? (nativeBurst ? 'skill.tooltip.hitsPerTarget' : 'skill.roomTracks.castCount')
        : directions ? 'skill.roomTracks.directions' : 'skill.tooltip.targets';
      const bonus = id === 'giant' ? Math.round(skill.area * 100) : id === 'burst'
        ? skill.burst - resolveTrackSkill(card, []).burst
        : skill.extraCount + skill.extraTargets;
      const value = '+' + bonus + (id === 'giant' ? '%' : '');
      parts.push(label(unit) + ' ' + (bonus < group.bonus ? label('skill.tooltip.cappedValue', { value }) : value));
    }
    if (group.cooldown) parts.push(label(card.id === 'double_strafe' ? 'battle.ui.cast' : 'battle.ui.cooldown') + ' ' + signed(group.cooldown));
    if (group.sp) parts.push('+' + group.sp + ' SP');
    upgrades.push(parts.join(' · '));
  }
  if (card.awakening) upgrades.push(label('skill.roomTracks.' + card.awakening));
  rows.push(
    { label: 'skill.roomTracks.costSp', value: roomSkillSpCost(skill) + ' SP' },
    { label: 'skill.roomTracks.keptSp', value: (skill.reservePercent ?? 0) + '%' },
  );
  return { ...live, rows, ...(upgrades.length && { upgrades }) };
}
