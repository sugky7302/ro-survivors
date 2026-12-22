/**
 * 狩獵與節慶共用的地圖基準。先依怪物等級換算，再分別套用血量與傷害倍率。
 * 普通難度以建議等級上緣的三職模擬約七成通關為目標。其他難度沿用各自的等級加成。
 * 使用 scripts/calibrate-monster-level.mjs 的 current 模式可重測這份表。
 */
export const MONSTER_LEVEL_CALIBRATION: Readonly<Record<string, { readonly hp: number; readonly damage: number }>> = {
  prontera: { hp: 0.46, damage: 0.46 },
  sewer: { hp: 0.22, damage: 0.22 },
  sunken: { hp: 0.0598, damage: 0.0598 },
  byalan: { hp: 0.85, damage: 0.0475 },
  payon: { hp: 0.5, damage: 0.0285 },
  payon_cave: { hp: 0.0118, damage: 0.0118 },
  geffen: { hp: 0.02, damage: 0.02 },
  goblin_camp: { hp: 0.045, damage: 0.045 },
  goblin_throne: { hp: 0.025, damage: 0.025 },
  pyramid: { hp: 0.2, damage: 0.2 },
  orc_village: { hp: 0.045, damage: 0.045 },
  maze: { hp: 0.3, damage: 0.3 },
  glast_heim: { hp: 0.009, damage: 0.009 },
  geffen_dungeon: { hp: 0.159, damage: 0.159 },
  clock_tower: { hp: 0.13, damage: 0.13 },
  gl_knt01: { hp: 0.01, damage: 0.01 },
  gl_prison1: { hp: 0.01, damage: 0.01 },
  biolab_b1: { hp: 0.01, damage: 0.01 },
  toy_factory: { hp: 0.023, damage: 0.023 },
  deep_tide_rift: { hp: 0.013, damage: 0.013 },
  snow_festival: { hp: 0.01, damage: 0.01 },
  louyang: { hp: 0.0237, damage: 0.0237 },
};
