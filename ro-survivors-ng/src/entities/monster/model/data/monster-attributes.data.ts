/**
 * 全部 141 種怪物（一般、Mini、MVP）的 RO 屬性、屬性等級（1–4）、種族與體型資料。
 *
 * 來源說明：
 * - 官方 RO 怪物：對照 RO Renewal（Divine Pride / rAthena mob_db / RateMyServer）與原作 `main-B5fPZH1M.js` `jr` 表，
 *   並核對 `src/shared/lib/i18n/data/zh-tw.ts` 收錄之台版譯名（140/141 筆已有，僅自創 `argiope_egg` 除外）。
 * - 原作自創變體（`custom: true`）：依其原型怪物與原作 `jr` 設定推導，並於 `source` 欄位寫明推導規則。
 * - 不修改 `monsters.data.ts`，維持原作資料原貌。
 */
import type {
  ElementLevel,
  MonsterAttributes,
  MonsterElement,
  MonsterRace,
  MonsterSize,
} from '../monster-attributes';

const RO_DB = 'RO Renewal (Divine Pride / rAthena mob_db) + original jr';

function ro(
  element: MonsterElement,
  elementLevel: ElementLevel,
  race: MonsterRace,
  size: MonsterSize,
  source: string = RO_DB,
): MonsterAttributes {
  return { element, elementLevel, race, size, source };
}

function custom(
  element: MonsterElement,
  elementLevel: ElementLevel,
  race: MonsterRace,
  size: MonsterSize,
  source: string,
  inOriginalJr = true,
): MonsterAttributes {
  return inOriginalJr
    ? { element, elementLevel, race, size, source, custom: true }
    : { element, elementLevel, race, size, source, custom: true, inOriginalJr: false };
}

export const MONSTER_ATTRIBUTES: Readonly<Record<string, MonsterAttributes>> = {
  // ===== 普隆德拉原野 (Prontera Field) =====
  poring: ro('water', 1, 'plant', 'medium'),
  lunatic: ro('neutral', 3, 'brute', 'small'),
  fabre: ro('earth', 1, 'insect', 'small'),
  pupa: ro('earth', 1, 'insect', 'small'),
  drops: ro('fire', 1, 'plant', 'medium'),
  picky: ro('fire', 1, 'brute', 'small'),
  roda_frog: ro('water', 1, 'fish', 'medium'),
  peco_egg: ro('neutral', 3, 'formless', 'small'),
  condor: ro('wind', 1, 'brute', 'medium'),
  savage_babe: ro('earth', 1, 'brute', 'small'),
  creamy: ro('wind', 1, 'insect', 'small'),
  hornet: ro('wind', 1, 'insect', 'small'),
  mandragora: ro('earth', 3, 'plant', 'medium'),
  baby_desert_wolf: ro('fire', 1, 'brute', 'small'),
  rocker: ro('earth', 1, 'insect', 'medium'),
  eclipse: ro('neutral', 3, 'brute', 'medium'),
  toad: ro('water', 1, 'fish', 'medium'),
  dragon_fly: ro('wind', 1, 'insect', 'small'),
  vocal: ro('earth', 1, 'insect', 'medium'),
  mastering: ro('water', 1, 'plant', 'medium'),

  // ===== 普隆德拉地下水道 (Culvert / Sewer) =====
  thief_bug_egg: ro('shadow', 1, 'insect', 'small'),
  familiar: ro('shadow', 1, 'brute', 'small'),
  thief_bug: ro('neutral', 1, 'insect', 'small'),
  tarou: ro('shadow', 1, 'brute', 'small'),
  plankton: ro('water', 1, 'plant', 'small'),
  drainliar: ro('shadow', 2, 'brute', 'small'),
  thief_bug_female: ro('shadow', 1, 'insect', 'medium'),
  cramp: ro('poison', 2, 'brute', 'small'),
  tarou_bite: custom('shadow', 1, 'brute', 'small', 'RO Survivors custom mini: Tarou trio variant (inherits tarou shadow Lv1 + original jr)'),
  tarou_plague: custom('shadow', 1, 'brute', 'small', 'RO Survivors custom mini: Tarou trio variant (inherits tarou shadow Lv1 + original jr)'),
  tarou_burrow: custom('shadow', 1, 'brute', 'small', 'RO Survivors custom mini: Tarou trio variant (inherits tarou shadow Lv1 + original jr)'),
  golden_thief_bug: ro('fire', 2, 'insect', 'large'),

  // ===== 通用／競技場／未登場原怪 =====
  chonchon: ro('wind', 1, 'insect', 'small'),
  goblin: ro('wind', 1, 'demihuman', 'medium'),
  orc_skeleton: ro('undead', 1, 'undead', 'medium'),
  ghostring: ro('ghost', 4, 'demon', 'medium'),
  orc_hero: ro('earth', 2, 'demihuman', 'large'),
  osiris: ro('undead', 4, 'undead', 'medium'),

  // ===== 沉船 (Sunken Ship) =====
  kukre: ro('water', 1, 'fish', 'small'),
  marina: ro('water', 1, 'plant', 'small'),
  hydra: ro('water', 2, 'plant', 'small'),
  whisper: ro('ghost', 3, 'demon', 'small', 'RO Renewal (Divine Pride: Ghost Lv3; Classic: Ghost Lv1) + original jr'),
  penomena: ro('poison', 1, 'fish', 'medium'),
  sword_fish: ro('water', 2, 'fish', 'large'),
  pirate_skel: ro('undead', 1, 'undead', 'medium'),
  drake: ro('undead', 1, 'undead', 'medium'),

  // ===== 柏伊亞嵐島 / 海底洞窟 (Byalan) =====
  vadon: ro('water', 1, 'fish', 'small'),
  cornutus: ro('water', 1, 'fish', 'small'),
  marse: ro('water', 2, 'fish', 'small'),
  phen: ro('water', 1, 'fish', 'medium'),
  obeaune: ro('water', 2, 'fish', 'medium'),
  marine_sphere: ro('water', 2, 'plant', 'small'),
  merman: ro('water', 3, 'demihuman', 'medium'),
  kraken: ro('water', 4, 'fish', 'large'),
  baphomet: ro('shadow', 3, 'demon', 'large'),
  kraken_leg: ro('water', 3, 'fish', 'large', 'RO Renewal (Divine Pride: Water Lv3; some instances Lv4) + original jr'),
  deviace: ro('water', 4, 'fish', 'medium'),
  strouf: ro('water', 3, 'fish', 'large'),
  king_dramoh: ro('water', 2, 'fish', 'large', 'RO Renewal (Divine Pride: classic Water Lv2; Illusion variant Water Lv3) + original jr'),

  // ===== 斐揚森林 (Payon Forest) =====
  spore: ro('water', 1, 'plant', 'medium'),
  willow: ro('earth', 1, 'plant', 'medium'),
  poporing: ro('poison', 1, 'plant', 'medium'),
  snake: ro('earth', 1, 'brute', 'medium'),
  worm_tail: ro('earth', 1, 'plant', 'medium'),
  poison_spore: ro('poison', 1, 'plant', 'medium'),
  smokie: ro('earth', 1, 'brute', 'small'),
  wolf: ro('earth', 1, 'brute', 'medium'),
  elder_willow: ro('fire', 2, 'plant', 'medium'),
  dragon_tail: ro('wind', 2, 'insect', 'medium'),
  bigfoot: ro('earth', 1, 'brute', 'large'),
  greatest_general: ro('fire', 2, 'formless', 'medium'),
  dokebi: ro('shadow', 1, 'demon', 'small'),
  nine_tail: ro('fire', 3, 'brute', 'medium'),
  angeling: ro('holy', 4, 'angel', 'medium'),
  deviling: ro('shadow', 4, 'demon', 'medium'),
  vagabond_wolf: ro('earth', 1, 'brute', 'medium'),
  eddga: ro('fire', 1, 'brute', 'large'),

  // ===== 斐揚洞窟 (Payon Cave) =====
  zombie: ro('undead', 1, 'undead', 'medium'),
  skeleton: ro('undead', 1, 'undead', 'medium'),
  skel_archer: ro('undead', 1, 'undead', 'medium'),
  skel_soldier: ro('undead', 1, 'undead', 'medium'),
  munak: ro('undead', 1, 'undead', 'medium'),
  bon_gun: ro('undead', 1, 'undead', 'medium'),
  sohee: ro('water', 1, 'demon', 'medium'),
  horong: ro('fire', 4, 'formless', 'small'),
  skeleton_general: ro('undead', 1, 'undead', 'medium'),
  cat_o_nine_tail: ro('fire', 3, 'demon', 'small'),
  hyegun: ro('undead', 2, 'undead', 'medium'),
  moonlight: ro('fire', 3, 'demon', 'medium'),

  // ===== 洛陽花燈節 (Louyang / Festival) =====
  leaf_cat: ro('earth', 1, 'brute', 'small'),
  the_paper: ro('neutral', 3, 'formless', 'medium'),
  kapha: ro('water', 1, 'fish', 'medium'),
  chung_e: ro('neutral', 2, 'demihuman', 'medium'),
  stone_shooter: ro('fire', 3, 'plant', 'medium'),
  iron_fist: ro('neutral', 3, 'insect', 'medium'),
  dancing_dragon: ro('wind', 2, 'dragon', 'medium'),
  live_peach_tree: ro('earth', 2, 'plant', 'medium'),
  wanderer: ro('wind', 1, 'demon', 'medium'),
  // 原作 jr 為無屬性，原作的屬性規則以 jr 為準（RO Renewal 為地 4）。
  wooden_golem: ro('neutral', 1, 'plant', 'large', 'original jr (RO Renewal: Earth Lv4)'),
  rice_cake_boy: ro('neutral', 1, 'formless', 'small'),
  spring_rabbit: ro('earth', 2, 'brute', 'medium'),
  bacsojin: ro('water', 2, 'demihuman', 'large', 'RO Classic + original jr (Water Lv2; Renewal changed to Wind Lv3)'),
  // 原作 jr 未收錄 ink_snake、ink_serpent：非擴充模式不套用屬性相剋也不在選關顯示屬性。
  ink_snake: custom(
    'ghost',
    1,
    'brute',
    'small',
    'RO Survivors custom summon (Dark Snake Lord / Bacsojin ink serpent; inherits dark_snake_lord ghost/brute, small fuse unit)',
    false,
  ),
  ink_serpent: custom(
    'ghost',
    2,
    'brute',
    'large',
    'RO Survivors custom summon (Dark Snake Lord larger ink serpent; inherits dark_snake_lord ghost/brute, scale 2.6 large)',
    false,
  ),
  dark_snake_lord: ro('ghost', 3, 'brute', 'large'),

  // ===== 普隆德拉城堡劇情 (Prontera Castle Story) =====
  orc_warrior: ro('earth', 1, 'demihuman', 'medium'),
  orc_lady: ro('earth', 2, 'demihuman', 'medium'),
  high_orc: ro('fire', 2, 'demihuman', 'large'),

  // ===== 吉芬原野 (Geffen Field) =====
  coco: ro('earth', 1, 'brute', 'small'),
  petite: ro('earth', 2, 'dragon', 'medium'),
  flora: ro('earth', 1, 'plant', 'large'),
  petite_sky: ro('wind', 1, 'dragon', 'medium'),
  argos: ro('poison', 1, 'insect', 'large'),
  kobold: ro('wind', 2, 'demihuman', 'medium'),
  kobold_2: ro('poison', 2, 'demihuman', 'medium'),
  kobold_3: ro('fire', 2, 'demihuman', 'medium'),
  kobold_archer: ro('fire', 1, 'demihuman', 'small'),
  argiope: ro('poison', 1, 'insect', 'large'),
  gef_argiope: custom('poison', 1, 'insect', 'large', 'RO Survivors custom Geffen mini: inherits argiope poison Lv1 + original jr'),
  argiope_spawn: custom('poison', 1, 'insect', 'large', 'RO Survivors custom summon: inherits argiope poison Lv1 + original jr'),
  argiope_egg: custom('poison', 1, 'insect', 'small', 'RO Survivors custom egg sac: inherits argiope poison Lv1, small + original jr'),
  gef_dragon_fly: custom('wind', 1, 'insect', 'small', 'RO Survivors custom Geffen mini: inherits dragon_fly wind Lv1 + original jr'),
  kobold_axe: custom('wind', 2, 'demihuman', 'medium', 'RO Survivors custom Kobold trio mini: inherits kobold (axe) wind Lv2 + original jr'),
  kobold_hammer: custom('poison', 2, 'demihuman', 'medium', 'RO Survivors custom Kobold trio mini: inherits kobold_2 (hammer) poison Lv2 + original jr'),
  kobold_mace: custom('fire', 2, 'demihuman', 'medium', 'RO Survivors custom Kobold trio mini: inherits kobold_3 (mace) fire Lv2 + original jr'),
  kobold_leader: ro('wind', 2, 'demihuman', 'medium'),
  kobold_banner: custom('neutral', 1, 'formless', 'medium', 'RO Survivors custom object: banner obstacle, neutral Lv1 formless + original jr'),
  t3_totem: custom('earth', 1, 'formless', 'medium', 'RO Survivors custom Tier 3 affix object: earth Lv1 formless + original jr'),
  t3_caster: custom('shadow', 1, 'demihuman', 'medium', 'RO Survivors custom Tier 3 affix unit: shadow Lv1 demihuman + original jr'),
  kobold_runner: custom('wind', 2, 'demihuman', 'medium', 'RO Survivors custom Kobold runner: inherits kobold wind Lv2 + original jr'),

  // ===== 哥布靈營地／王座 (Goblin Camp / Throne) =====
  goblin_1: ro('wind', 1, 'demihuman', 'medium'),
  goblin_2: ro('fire', 1, 'demihuman', 'medium'),
  goblin_3: ro('poison', 1, 'demihuman', 'medium'),
  goblin_archer: ro('poison', 1, 'demihuman', 'small'),
  goblin_steam: ro('wind', 2, 'demihuman', 'medium'),
  goblin_4: ro('earth', 1, 'demihuman', 'medium'),
  goblin_5: ro('water', 1, 'demihuman', 'medium'),
  goblin_steamrider: custom('wind', 2, 'demihuman', 'medium', 'RO Survivors custom mini: inherits steam_goblin wind Lv2 + original jr'),
  goblin_leader: ro('wind', 1, 'demihuman', 'medium'),
  goblin_king: custom('wind', 2, 'demihuman', 'medium', 'RO Survivors custom MVP: escalated from goblin_leader wind + original jr (Lv2)'),
  goblin_king_t: custom('wind', 2, 'demihuman', 'medium', 'RO Survivors custom Tower MVP: inherits goblin_king wind Lv2 + original jr'),
};
