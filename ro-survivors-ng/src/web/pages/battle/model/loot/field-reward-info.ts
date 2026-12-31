import { SKILL_LEVEL_NAMES, isSkillLevelTarget } from '@game/equipment';
import { affixTierBands, affixTierUnit } from '@game/items';
import { PRIMARY_STATS } from '@game/characters';
import type { Translator } from '@web/adapters/locale';
import { translateItemAssetName } from '@web/ui/item';

/** 戰利品列顯示的名稱、分類與用途。 */
export interface RewardInfo {
  readonly title: string;
  readonly subtitle: string;
  readonly details: readonly string[];
}

/** 詞綴碎片依詞綴種類換成玩家看得懂的名稱。未知種類退回原始鍵。 */
export function affixShardLabel(key: string, t: Translator): string {
  const [head, tail] = key.split('_', 2) as [string, string | undefined];
  if (tail && head === 'damage') return t('stage.lootInfo.shard.damage', { tag: t('skill.tag.' + tail) });
  if (tail && head === 'resist') return t('stage.lootInfo.shard.resist', { tag: t('skill.tag.' + tail) });
  if (tail && head === 'shape') return t('stage.lootInfo.shard.shape', { tag: t('skill.tag.' + tail) });
  switch (key) {
    case 'str': case 'agi': case 'vit': case 'int': case 'dex': case 'luk': return t('attribute.stat.' + key);
    case 'cd': return t('equipment.affix.cd');
    case 'critDmg': return t('equipment.affix.critMult');
    case 'armor': return t('equipment.affix.armor');
    case 'damageReduction': return t('equipment.affix.damageReduction');
    case 'skillSummon': return t('stage.lootInfo.shard.summon');
    case 'skillHealing': return t('stage.lootInfo.shard.healing');
    case 'attackRate': return t('stage.lootInfo.shard.attackRate');
    case 'echoRate': return t('stage.lootInfo.shard.echoRate');
    default: return key;
  }
}

/** 由鐵匠的 T1 新增詞綴區間產生穿戴效果。數量代表碎片枚數，不能當成素質增量。 */
export function affixShardEffect(id: string, stat = id) {
  const band = affixTierBands(id)?.[0];
  if (!band) return;
  const primary = PRIMARY_STATS.find(key => key === id);
  const percent = affixTierUnit(id) === .001;
  // 百分率以小數存放。換算成百分點後消除浮點誤差，保留語系的小數點格式。
  const [low, high] = band;
  return {
    key: 'stage.lootInfo.shard.effects.' + (primary ?? 'other'),
    args: {
      0: percent ? Math.round(low * 1000) / 10 : low,
      1: percent ? Math.round(high * 1000) / 10 : high,
      stat, unit: percent ? '%' : '',
    },
  };
}

/** 說明遠征掉落的材料、升階石與詞綴碎片的名稱和用途。 */
export function describeFieldReward(
  kind: 'materials' | 'baseStones' | 'affixShards', id: string, t: Translator,
  materialName?: (id: number) => string,
): RewardInfo {
  const subtitle = t('stage.hunt.' + kind);
  if (kind === 'materials') {
    const itemId = Number(id);
    const descriptionKey = `equipment.${itemId}.description`;
    const description = t(descriptionKey);
    const refining = [984, 985, 1010, 1011].includes(itemId);
    return {
      title: materialName?.(itemId) ?? translateItemAssetName(itemId, `#${id}`, t),
      subtitle,
      details: [
        ...(description === descriptionKey ? [] : [description]),
        ...(refining ? [t('stage.lootInfo.craft', { use: t('stage.lootInfo.useRefine') })] : []),
      ],
    };
  }
  if (kind === 'baseStones') {
    const tier = Number(id);
    return {
      title: t('stage.lootInfo.stone.name', { tier }), subtitle,
      details: [t('stage.lootInfo.stone.purpose', { tier, from: tier - 1 })],
    };
  }
  if (id.startsWith('skillLevel.')) {
    const skill = id.slice('skillLevel.'.length);
    const skillName = isSkillLevelTarget(skill) ? t(SKILL_LEVEL_NAMES[skill]) : skill;
    return {
      title: t('stage.lootInfo.shard.skillLevelName', { skill: skillName }), subtitle,
      details: [t('stage.lootInfo.shard.skillLevelPurpose')],
    };
  }
  const stat = affixShardLabel(id, t);
  const effect = affixShardEffect(id, stat);
  return {
    title: t('stage.lootInfo.shard.name', { stat }), subtitle,
    details: [
      t('stage.lootInfo.shard.purpose', { stat }),
      ...(effect ? [t(effect.key, effect.args)] : []),
      t('stage.lootInfo.craft', { use: t('stage.lootInfo.useAffix') }),
    ],
  };
}
