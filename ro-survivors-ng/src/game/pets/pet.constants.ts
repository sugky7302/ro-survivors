export const PET_STORAGE_KEY = 'ro-survivors.pets.v1';
// 來源：build/main-B5fPZH1M.js 的 fb、D5、O_、tl、gn、Wn 與 Si。
export const PET_INITIAL_INTIMACY = 250;
export const PET_MAX_INTIMACY = 1000;
export const PET_INTIMACY_SECONDS = 5;
export const PET_ACCESSORY_PRICE = 200;
export const PET_ACCESSORY_MULTIPLIER = 1.5;
export const PET_EVOLUTION_KILLS = 5;
export const PET_EVOLUTION_KILL_EXEMPT_ID = 'aliza';
/** 原作 main un(boss)：一般怪物 0.001、頭目與小頭目 0.01；實際機率再乘上掉落倍率。 */
export const PET_EGG_DROP_CHANCE = { mob: 0.001, boss: 0.01 } as const;
export const PET_INTIMACY_TIERS = [
  { name: 'Neutral', quality: 0, min: 0, multiplier: 0.5 },
  { name: 'Cordial', quality: 1, min: 750, multiplier: 0.75 },
  { name: 'Leal', quality: 2, min: 910, multiplier: 1 },
] as const;
export const FESTIVAL_SNAKE_PET_ID = 'dark_snake_lord';
