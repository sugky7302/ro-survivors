/**
 * 各一轉職業的技能池（內含其基本武器攻擊）。
 * 來源：build/soul_linker-JI7_ZzFw.js（Build 7e733d390）。
 * 識別名稱：`XT={<job>:["<skillId>",...]}`。
 */
import type { JobId } from '@entities/job/@x/skill';

/** 一轉職業所屬的技能池。 */
export interface JobSkillPool {
  readonly jobId: JobId;
  readonly skills: readonly string[];
}

export const JOB_SKILL_POOLS: readonly JobSkillPool[] = [
  { jobId: "swordsman", skills: ["bash", "magnum", "sword_dance", "shield_bash", "provoke", "demoralizing_shout", "endure", "hp_recovery"] },
  { jobId: "mage", skills: ["firebolt", "coldbolt", "lightning", "soul_strike", "napalm", "fire_wall", "frost_diver", "sight", "thunderstorm"] },
  { jobId: "archer", skills: ["double_strafe", "arrow_shower", "arrow_rain", "arrow_repel", "retreat", "arcane_shot", "fire_arrow", "concentration"] },
  { jobId: "acolyte", skills: ["heal", "holy_light", "ruwach", "decrease_agi", "signum_crucis", "aqua_benedicta", "blessing", "holy_smite"] },
  { jobId: "thief", skills: ["envenom", "sand_attack", "hiding", "throw_stone", "poison_bomb", "shadowstep", "fan_of_knives", "caltrops"] },
  { jobId: "merchant", skills: ["mammonite", "cart_revolution", "zeny_rain", "cart_rush", "vending", "crazy_uproar", "enlarge_weight"] },
  { jobId: "taekwon", skills: ["tornado_kick", "heel_drop", "roundhouse", "counter_kick", "sprint"] },
  { jobId: "ninja", skills: ["shuriken", "kunai", "huuma", "flaming_petals", "lightning_strike"] },
  { jobId: "gunslinger", skills: ["triple_action", "rapid_shower", "spread_attack", "desperado", "ground_drift", "tracking"] },
];
