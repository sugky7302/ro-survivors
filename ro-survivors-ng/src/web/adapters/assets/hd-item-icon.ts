import { HD_TALENT_ALIASES } from './hd-talent-aliases.generated';
import { HD_EQUIPMENT_IDS } from './hd-equipment.generated';
import { HD_SKILL_ICONS } from './hd-skills.generated';

const officialTalents = new Map([
  ['gunpowder-bash.png', 'gunpowder_bash'],
  ['trident-pierce.svg', 'trident_pierce'],
  ['ironwall-bash.svg', 'ironwall_bash'],
  ['cross_sonic.png', 'cross_sonic'],
  ['venom_fangs.png', 'venom_fangs'],
  ['red_shadow.png', 'red_shadow'],
  ['ice-prison.png', 'ice_prison'],
  ['thunder-ice-needle.png', 'thunder_ice_needle'],
  ['double-page-chant.png', 'double_page_chant'],
]);

/**
 * 從標準小圖路徑取得按需載入的高清圖。自訂路徑與卡片沿用原圖。
 * 天賦與技能常共用舊圖，天賦須另傳節點 ID。載入失敗時由宿主退回原圖。
 */
export function resolveHdItemIcon(original: string, talentId?: string): string | null {
  const item = /^assets\/items\/([1-9]\d*)\.png$/.exec(original);
  if (item && HD_EQUIPMENT_IDS.has(Number(item[1]))) return 'hd/items/v2/' + item[1] + '.webp';

  if (original.startsWith('talent-icons/')) {
    const id = officialTalents.get(original.slice('talent-icons/'.length));
    return id ? 'hd/talents/v1/' + id + '.webp' : null;
  }

  const skill = /^assets\/icons\/([\w-]+)\.png$/.exec(original);
  if (!skill) return null;
  // 節點依職業分支或進階專精命名。通用選卡沒有獨立節點，不應套用共用圖的技能。
  if (talentId) {
    return /^(?:[a-z_]+\.\d+\.\w+|advanced_\w+\.mastery)$/.test(talentId)
      ? 'hd/talents/v1/' + (HD_TALENT_ALIASES.get(talentId) ?? talentId) + '.webp' : null;
  }
  return HD_SKILL_ICONS.has(skill[1]) ? 'hd/skills/v1/' + skill[1] + '.webp' : null;
}
