/** 升級選卡 view 的純資料規則（供 battle.page.pickerView 使用）。 */

import { PASSIVE_SKILL_SPECS } from '@game/skills';
import { type SkillTooltipData } from '@web/ui/skill';
import { resolveManifestIconUrl, resolveManifestItemIconUrl, type AssetManifest } from '@web/adapters/assets';
import { type BattlePickerChoice, BattlePickerChoiceKind, getActiveSkillSpec } from '@game/stages';
import { type BattlePlayerState } from '@game';

/** 限定選卡畫面讀取的技能欄位。 */
export interface PickerSkillSlotSource {
  readonly id: string;
  readonly isBasic: boolean;
  readonly level: number;
}

/** 升級選單中的已學技能及其目前數值。 */
export interface PickerSkillSlotBuilt extends Pick<SkillTooltipData, 'rows' | 'upgrades'> {
  readonly id: string;
  readonly nameKey: string;
  readonly icon: string;
  readonly level: number;
  readonly isPassive?: boolean;
}

/** 保留選卡畫面所需的技能格與容量資訊。 */
export interface PickerSkillSlotsBuilt {
  readonly jobRank: 1 | 2 | 3;
  readonly basic?: PickerSkillSlotBuilt;
  readonly learned: readonly PickerSkillSlotBuilt[];
}

/**
 * 技能卡使用目前的技能規格與素材索引，讓續玩手牌保留選擇但更新圖示。
 * 普攻優先使用目前武器，空手時使用拳頭圖示。
 */
export function resolvePickerCardIcon(
  choice: Pick<BattlePickerChoice, 'kind' | 'targetId' | 'icon'>,
  manifest: AssetManifest | null,
  player?: Pick<BattlePlayerState, 'jobId' | 'weaponItemId'>,
): string {
  if (choice.icon.startsWith('talent-icons/')) return choice.icon;
  if (choice.icon === 'gunpowder_bash') return 'talent-icons/gunpowder-bash.png';
  if (choice.icon === 'trident_pierce') return 'talent-icons/trident-pierce.svg';
  if (choice.icon === 'ironwall_bash') return 'talent-icons/ironwall-bash.svg';
  const isSkill = choice.kind === BattlePickerChoiceKind.NewSkill ||
    choice.kind === BattlePickerChoiceKind.UpgradeSkill || choice.kind === BattlePickerChoiceKind.Passive;
  const basic = choice.targetId.startsWith('atk_');
  const weapon = basic && player?.weaponItemId && manifest
    ? resolveManifestItemIconUrl(manifest, player.weaponItemId) : null;
  if (weapon) return weapon;

  let icon = choice.icon;
  if (isSkill) {
    const skill = basic ? 'atk_fist' : choice.targetId;
    icon = getActiveSkillSpec(skill)?.icon || PASSIVE_SKILL_SPECS[skill]?.icon || icon;
  }
  if (!icon || !manifest) return icon;
  return (/^\d+$/.test(icon)
    ? resolveManifestItemIconUrl(manifest, icon)
    : resolveManifestIconUrl(manifest, icon)) ?? icon;
}

/** 原作 `level - pendingLevelUps + 1`：正在處理的等級（連升時第一張卡顯示正確等級）。 */
export function pickerProgressLevel(level: number, pendingLevelUps: number): number {
  return level - pendingLevelUps + 1;
}

/** 普攻放 basic，其餘已學技能依本局欄位順序放 learned。 */
export function buildPickerSkillSlots(
  skills: readonly PickerSkillSlotSource[],
  jobRank: number,
  resolve: (slot: PickerSkillSlotSource) => Omit<PickerSkillSlotBuilt, 'id' | 'level'>,
): PickerSkillSlotsBuilt {
  const basic = skills.find((slot) => slot.isBasic);
  const learned = skills.filter((slot) => !slot.isBasic);
  const build = (slot: PickerSkillSlotSource): PickerSkillSlotBuilt => ({
    id: slot.id,
    level: slot.level,
    ...resolve(slot),
  });
  return {
    jobRank: jobRank === 3 || jobRank === 2 ? jobRank : 1,
    ...(basic ? { basic: build(basic) } : {}),
    learned: learned.map(build),
  };
}
