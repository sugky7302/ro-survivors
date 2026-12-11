import { MONSTER_SUMMON_CAST_LOCK_SEC, MONSTER_SUMMON_RING_RADIUS, type MonsterSummonSpec } from '@entities/monster';
import type { Impact } from './cast';

export const BOSS_CAST_SOUNDS: ReadonlyMap<string, string> = new Map([
  ['eclipse', 'lunatic_attack'],
  ['angeling', 'poring_attack'],
  ['mastering', 'poring_attack'],
  ['dragon_fly', 'chocho_attack'],
  ['gef_dragon_fly', 'chocho_attack'],
  ['gef_argiope', 'argiope_attack'],
  ['deviace', 'deviace_attack'],
  ['vocal', 'metaller_attack'],
  ['golden_thief_bug', 'hornet_damage'],
  ['penomena', 'hydra_attack'],
  ['drake', 'drake_attack'],
  ['strouf', 'strouf_attack'],
  ['king_dramoh', 'king_dramoh_attack'],
  ['kraken', 'kraken_attack'],
  ['vagabond_wolf', 'wolf_attack'],
  ['skeleton_general', 'skel_soldier_attack'],
  ['cat_o_nine_tail', 'moonlight_attack'],
  ['moonlight', 'moonlight_attack'],
  ['dancing_dragon', 'dancing_dragon_attack'],
  ['live_peach_tree', 'live_peach_tree_stand'],
  ['wanderer', 'wander_man_attack'],
  ['wooden_golem', 'wooden_golem_attack'],
  ['rice_cake_boy', 'rice_cake_boy_attack'],
  ['eddga', 'eddga_attack'],
  ['kobold_mace', 'kobold_attack'],
  ['kobold_axe', 'kobold_attack'],
  ['kobold_hammer', 'kobold_attack'],
  ['kobold_leader', 'kobold_attack'],
  ['goblin_king', 'goblin_king_attack'],
  ['goblin_king_t', 'goblin_king_attack'],
  ['osiris', 'osiris_attack1'],
  ['baphomet', 'baphomet_attack'],
  ['hatii', 'ef_frostdiver'],
  ['stormy_knight', 'wx_wind2'],
  ['t3_caster', 'necromancer_attack'],
  ['tide_merman', 'merman_attack'],
  ['tide_sentry', 'king_dramoh_attack'],
  ['tide_spirit', 'strouf_attack'],
  ['deep_tide_lord', 'kraken_attack'],
]);

/** 原作 _f。水花與地刺在同一落點，分別依落點半徑縮放。 */
export function tentacleImpact(radius: number): Impact {
  return { groundSprite: {
    id: 'fx_hydra_atk', scale: Math.max(0.8, radius / 40), playbackRate: 2.2,
    str: { id: 'str_waterhit', scale: Math.max(0.5, radius / 70) },
  } };
}

/** 深海異形進入後半階段時共用的觸手召喚規格。 */
export const krakenPhaseSummon: MonsterSummonSpec = {
  bossId: 'kraken', skillNameKey: 'battle.announcement.furyOfTheDeep', minionId: 'kraken_leg', count: 5,
  cooldownSec: 0, range: 0, ringRadius: MONSTER_SUMMON_RING_RADIUS, castLockSec: MONSTER_SUMMON_CAST_LOCK_SEC,
};
