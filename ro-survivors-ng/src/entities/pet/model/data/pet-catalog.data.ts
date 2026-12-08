// 來源：build/main-B5fPZH1M.js 的 Fo、Ft()、z5 與屬性增益別名。
export const PET_DEFINITIONS = [
  {"id":"poring","egg":9001,"acc":10013,"bonuses":[{"stat":"luk","value":3},{"stat":"critChance","value":0.01}],"accessorySprite":true},
  {"id":"lunatic","egg":9004,"acc":10007,"bonuses":[{"stat":"critChance","value":0.02},{"stat":"damageMult","value":0.02}],"accessorySprite":true},
  {"id":"drops","egg":9002,"acc":10013,"bonuses":[{"stat":"damageMult","value":0.04}],"accessorySprite":true},
  {"id":"picky","egg":9005,"acc":10012,"bonuses":[{"stat":"str","value":2},{"stat":"damageMult","value":0.02}],"accessorySprite":true},
  {"id":"savage_babe","egg":9009,"acc":10015,"bonuses":[{"stat":"vit","value":2},{"stat":"maxHp","value":40}],"accessorySprite":true},
  {"id":"baby_desert_wolf","egg":9010,"acc":10003,"bonuses":[{"stat":"int","value":2},{"stat":"haste","value":0.02}],"accessorySprite":true},
  {"id":"rocker","egg":9011,"acc":10014,"bonuses":[{"stat":"regen","value":0.5},{"stat":"maxHp","value":25}],"accessorySprite":true},
  {"id":"familiar","egg":9138,"acc":10031,"bonuses":[{"stat":"int","value":3}]},
  {"id":"mastering","egg":9069,"from":"poring","bonuses":[{"stat":"luk","value":4},{"stat":"critChance","value":0.02},{"stat":"flee","value":0.02}]},
  {"id":"whisper","egg":9045,"acc":10027,"bonuses":[{"stat":"flee","value":0.05}],"accessorySprite":true},
  {"id":"spore","egg":9012,"acc":10017,"bonuses":[{"stat":"dex","value":3}],"accessorySprite":true},
  {"id":"poison_spore","egg":9013,"acc":10017,"bonuses":[{"stat":"str","value":2},{"stat":"int","value":2}],"accessorySprite":true},
  {"id":"poporing","egg":9003,"acc":10013,"bonuses":[{"stat":"luk","value":2},{"stat":"damageReduction","value":0.03}],"accessorySprite":true},
  {"id":"smokie","egg":9015,"acc":10019,"bonuses":[{"stat":"agi","value":2},{"stat":"flee","value":0.02}],"accessorySprite":true},
  {"id":"dokebi","egg":9019,"acc":10005,"bonuses":[{"stat":"int","value":2},{"stat":"castHaste","value":0.03}],"accessorySprite":true},
  {"id":"nine_tail","egg":9095,"acc":10040,"bonuses":[{"stat":"critChance","value":0.02},{"stat":"dex","value":2}]},
  {"id":"willow","egg":9103,"acc":10023,"bonuses":[{"stat":"int","value":3}]},
  {"id":"angeling","egg":9088,"from":"mastering","bonuses":[{"stat":"maxHpPct","value":0.05},{"stat":"potionMult","value":0.15}]},
  {"id":"munak","egg":9018,"acc":10008,"bonuses":[{"stat":"armor","value":2},{"stat":"int","value":2}],"accessorySprite":true},
  {"id":"bon_gun","egg":9025,"acc":10020,"bonuses":[{"stat":"vit","value":3},{"stat":"maxHp","value":20}],"accessorySprite":true},
  {"id":"sohee","egg":9020,"acc":10016,"bonuses":[{"stat":"str","value":2},{"stat":"dex","value":2}],"accessorySprite":true},
  {"id":"hyegun","egg":9093,"from":"bon_gun","bonuses":[{"stat":"vit","value":4},{"stat":"damageReduction","value":0.04}]},
  {"id":"cat_o_nine_tail","egg":9096,"from":"nine_tail","bonuses":[{"stat":"critChance","value":0.04},{"stat":"regen","value":0.6}]},
  {"id":"moonlight","egg":9112,"bonuses":[{"stat":"critChance","value":0.04},{"stat":"regenMoving","value":0.6},{"stat":"speedMult","value":0.03}]},
  {"id":"petite","egg":9022,"acc":10011,"bonuses":[{"stat":"agi","value":2},{"stat":"haste","value":0.02}],"accessorySprite":true},
  {"id":"goblin_leader","egg":9046,"acc":10028,"bonuses":[{"stat":"damageMult","value":0.05}]},
  {"id":"dark_snake_lord","egg":9148,"bonuses":[{"stat":"damageMult","value":0.04},{"stat":"critChance","value":0.03},{"stat":"speedMult","value":0.03}],"secret":true,"scale":0.55},
] as const;

/** 寵物目錄支援的寵物 ID。 */
export type PetId = (typeof PET_DEFINITIONS)[number]['id'];
