/**
 * 狩獵與節慶共用的地圖基準。先依怪物等級換算，再分別套用血量與傷害倍率。
 * 普通難度以建議等級上緣的三職模擬約七成通關為目標。其他難度沿用各自的等級加成。
 * 使用 scripts/calibrate-monster-level.mjs 的 current 模式可重測這份表。
 */
export const MONSTER_LEVEL_CALIBRATION: Readonly<Record<string, { readonly hp: number; readonly damage: number }>> = {
  prontera: { hp: 0.5, damage: 0.5 },
  sewer: { hp: 0.22, damage: 0.22 },
  sunken: { hp: 0.06, damage: 0.06 },
  byalan: { hp: 0.048, damage: 0.048 },
  payon: { hp: 0.0286, damage: 0.0286 },
  payon_cave: { hp: 0.0118, damage: 0.0118 },
  geffen: { hp: 0.021, damage: 0.021 },
  goblin_camp: { hp: 0.045, damage: 0.045 },
  goblin_throne: { hp: 0.025, damage: 0.025 },
  pyramid: { hp: 0.18, damage: 0.18 },
  orc_village: { hp: 0.045, damage: 0.045 },
  maze: { hp: 0.3, damage: 0.3 },
  glast_heim: { hp: 0.009, damage: 0.009 },
  geffen_dungeon: { hp: 0.18, damage: 0.18 },
  clock_tower: { hp: 0.14, damage: 0.14 },
  biolab_b1: { hp: 0.01, damage: 0.01 },
  toy_factory: { hp: 0.03, damage: 0.03 },
  deep_tide_rift: { hp: 0.013, damage: 0.013 },
  louyang: { hp: 0.018, damage: 0.018 },
};
