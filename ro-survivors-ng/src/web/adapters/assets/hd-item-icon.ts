import { HD_TALENT_ALIASES } from './hd-talent-aliases.generated';
import { HD_EQUIPMENT_IDS } from './hd-equipment.generated';
import { HD_SKILL_ICONS } from './hd-skills.generated';

// 同一張物品圖可能對應多種料理。只接受已提供插畫的局內道具，避免替換同編號的其他物品。
const runItemIds = new Set([
  'p_regen', 'p_cd', 'p_hp', 'p_armor', 'p_area', 'p_pickup',
  'p_greed', 'p_discovery', 'p_speed', 'p_cast', 'p_reach', 'p_dmg',
  'e_crit', 'e_dmg', 'e_hp', 'e_critdmg', 'e_surprise', 'e_dot',
  'e_dodge', 'e_cast', 'e_area', 'e_armor', 'b_dmg', 'b_regen',
  'b_cd', 'b_lifesteal', 'b_double', 'b_plenty', 'b_cast', 'b_area',
  'b_reach', 'b_wisdom', 'd_str', 'd_agi', 'd_vit', 'd_int',
  'd_dex', 'd_luk', 'd_mugwort_mochi', 'b_agi_scroll', 'e_panacea_broth', 'd_dragon_stew',
  'p_yggdrasil_brew', 'elixir_luck', 'elixir_greed', 'elixir_exalted', 'elixir_exploration',
]);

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
 * 共用舊圖的天賦、局內道具須另傳對應 ID。載入失敗時由宿主退回原圖。
 */
export function resolveHdItemIcon(original: string, talentId?: string, runItemId?: string | null): string | null {
  const runItem = runItemId ?? /^assets\/runitems\/(\w+)\.png$/.exec(original)?.[1];
  if (runItem && runItemIds.has(runItem) && /^assets\/(?:items|runitems)\/\w+\.png$/.test(original)) {
    return 'hd/runitems/v1/' + runItem + '.webp';
  }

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
