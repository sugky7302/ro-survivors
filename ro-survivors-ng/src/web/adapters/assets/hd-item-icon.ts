import { HD_TALENT_ALIASES } from './hd-talent-aliases.generated';
import { HD_EQUIPMENT_IDS } from './hd-equipment.generated';
import { HD_SKILL_ICONS } from './hd-skills.generated';

const officialTalentIcons = new Map([
  ['knight.0.gunpowder_bash', 'gunpowder-bash.png'],
  ['knight.1.trident_pierce', 'trident-pierce.svg'],
  ['knight.0.ironwall_bash', 'ironwall-bash.svg'],
  ['cross_sonic', 'cross_sonic.png'],
  ['venom_fangs', 'venom_fangs.png'],
  ['red_shadow', 'red_shadow.png'],
  ['icePrison', 'ice-prison.png'],
  ['thunderIceNeedle', 'thunder-ice-needle.png'],
  ['doublePageChant', 'double-page-chant.png'],
]);
const officialTalentFiles = new Set(officialTalentIcons.values());

/** 以正式天賦 ID 取得共用圖源。宿主交給圖示指令載入高清圖，失敗時仍有舊圖。 */
export function officialTalentIconSource(id: string): string | null {
  const file = officialTalentIcons.get(id);
  return file ? 'talent-icons/' + file : null;
}

/**
 * 從標準小圖路徑取得按需載入的高清圖。自訂路徑與卡片沿用原圖。
 * 天賦與技能常共用舊圖，天賦須另傳節點 ID。載入失敗時由宿主退回原圖。
 */
export function resolveHdItemIcon(original: string, talentId?: string): string | null {
  const item = /^assets\/items\/([1-9]\d*)\.png$/.exec(original);
  if (item && HD_EQUIPMENT_IDS.has(Number(item[1]))) return 'hd/items/v2/' + item[1] + '.webp';

  if (original.startsWith('talent-icons/')) {
    const file = original.slice('talent-icons/'.length);
    return officialTalentFiles.has(file)
      ? 'hd/talents/v1/' + file.replace(/\.(?:png|svg)$/, '').replaceAll('-', '_') + '.webp'
      : null;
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
