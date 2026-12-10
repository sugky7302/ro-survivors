// 上游 1.4.0 standalone-weapon-drops.js 定義的拳套、拳刃掉落表。
/** 依怪物提供新增的裝備與原作掉落權重。續玩相容性由戰鬥規則決定。 */
export const STANDALONE_WEAPON_DROPS: Readonly<Partial<Record<string, readonly { readonly id: number; readonly rate: number }[]>>> = {
  drainliar: [{ id: 1803, rate: 50 }],
  merman: [{ id: 1805, rate: 50 }],
  munak: [{ id: 1809, rate: 50 }],
  moonlight: [{ id: 1812, rate: 100 }],
  goblin_king: [{ id: 1813, rate: 100 }],
  thief_bug_female: [{ id: 1252, rate: 50 }],
  marse: [{ id: 1256, rate: 50 }],
  wolf: [{ id: 1254, rate: 50 }],
  kobold: [{ id: 1254, rate: 50 }],
  osiris: [{ id: 1262, rate: 100 }],
};
