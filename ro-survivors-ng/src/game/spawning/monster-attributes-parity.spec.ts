import { describe, expect, it } from 'vitest';
import {
  MONSTER_ELEMENTS, type MonsterElement, type MonsterRace, type MonsterSize,
} from '../monsters/monster-attributes';
import { getMonsterAttributes, getOriginalMonsterAttributes } from '../monsters/monsters.rules';
import { elementalMultiplier } from '../combat/battle-constants';

/**
 * 原作 build/main-B5fPZH1M.js @462650 `jr` 表固定對照資料（共 139 種怪物）。
 * 格式：[id, race, element, size]。
 */
const ORIGINAL_JR_ENTRIES: readonly (readonly [string, MonsterRace, MonsterElement, MonsterSize])[] = [
  ["poring", "plant", "water", "medium"],
  ["lunatic", "brute", "neutral", "small"],
  ["fabre", "insect", "earth", "small"],
  ["pupa", "insect", "earth", "small"],
  ["drops", "plant", "fire", "medium"],
  ["picky", "brute", "fire", "small"],
  ["peco_egg", "formless", "neutral", "small"],
  ["condor", "brute", "wind", "medium"],
  ["savage_babe", "brute", "earth", "small"],
  ["hornet", "insect", "wind", "small"],
  ["thief_bug_egg", "insect", "shadow", "small"],
  ["baby_desert_wolf", "brute", "fire", "small"],
  ["rocker", "insect", "earth", "medium"],
  ["familiar", "brute", "shadow", "small"],
  ["thief_bug", "insect", "neutral", "small"],
  ["thief_bug_female", "insect", "shadow", "medium"],
  ["roda_frog", "fish", "water", "medium"],
  ["creamy", "insect", "wind", "small"],
  ["mandragora", "plant", "earth", "medium"],
  ["toad", "fish", "water", "medium"],
  ["dragon_fly", "insect", "wind", "small"],
  ["tarou", "brute", "shadow", "small"],
  ["tarou_bite", "brute", "shadow", "small"],
  ["tarou_plague", "brute", "shadow", "small"],
  ["tarou_burrow", "brute", "shadow", "small"],
  ["drainliar", "brute", "shadow", "small"],
  ["cramp", "brute", "poison", "small"],
  ["plankton", "plant", "water", "small"],
  ["eclipse", "brute", "neutral", "medium"],
  ["vocal", "insect", "earth", "medium"],
  ["mastering", "plant", "water", "medium"],
  ["golden_thief_bug", "insect", "fire", "large"],
  ["chonchon", "insect", "wind", "small"],
  ["goblin", "demihuman", "wind", "medium"],
  ["kobold", "demihuman", "wind", "medium"],
  ["orc_skeleton", "undead", "undead", "medium"],
  ["ghostring", "demon", "ghost", "medium"],
  ["orc_hero", "demihuman", "earth", "large"],
  ["osiris", "undead", "undead", "medium"],
  ["baphomet", "demon", "shadow", "large"],
  ["kukre", "fish", "water", "small"],
  ["marina", "plant", "water", "small"],
  ["hydra", "plant", "water", "small"],
  ["whisper", "demon", "ghost", "small"],
  ["penomena", "fish", "poison", "medium"],
  ["sword_fish", "fish", "water", "large"],
  ["pirate_skel", "undead", "undead", "medium"],
  ["drake", "undead", "undead", "medium"],
  ["vadon", "fish", "water", "small"],
  ["cornutus", "fish", "water", "small"],
  ["marse", "fish", "water", "small"],
  ["phen", "fish", "water", "medium"],
  ["obeaune", "fish", "water", "medium"],
  ["marine_sphere", "plant", "water", "small"],
  ["merman", "demihuman", "water", "medium"],
  ["kraken_leg", "fish", "water", "large"],
  ["deviace", "fish", "water", "medium"],
  ["strouf", "fish", "water", "large"],
  ["king_dramoh", "fish", "water", "large"],
  ["kraken", "fish", "water", "large"],
  ["spore", "plant", "water", "medium"],
  ["willow", "plant", "earth", "medium"],
  ["poporing", "plant", "poison", "medium"],
  ["snake", "brute", "earth", "medium"],
  ["worm_tail", "plant", "earth", "medium"],
  ["poison_spore", "plant", "poison", "medium"],
  ["smokie", "brute", "earth", "small"],
  ["wolf", "brute", "earth", "medium"],
  ["elder_willow", "plant", "fire", "medium"],
  ["dragon_tail", "insect", "wind", "medium"],
  ["bigfoot", "brute", "earth", "large"],
  ["greatest_general", "formless", "fire", "medium"],
  ["dokebi", "demon", "shadow", "small"],
  ["nine_tail", "brute", "fire", "medium"],
  ["angeling", "angel", "holy", "medium"],
  ["deviling", "demon", "shadow", "medium"],
  ["vagabond_wolf", "brute", "earth", "medium"],
  ["eddga", "brute", "fire", "large"],
  ["zombie", "undead", "undead", "medium"],
  ["skeleton", "undead", "undead", "medium"],
  ["skel_archer", "undead", "undead", "medium"],
  ["skel_soldier", "undead", "undead", "medium"],
  ["munak", "undead", "undead", "medium"],
  ["bon_gun", "undead", "undead", "medium"],
  ["sohee", "demon", "water", "medium"],
  ["horong", "formless", "fire", "small"],
  ["skeleton_general", "undead", "undead", "medium"],
  ["cat_o_nine_tail", "demon", "fire", "small"],
  ["hyegun", "undead", "undead", "medium"],
  ["moonlight", "demon", "fire", "medium"],
  ["leaf_cat", "brute", "earth", "small"],
  ["the_paper", "formless", "neutral", "medium"],
  ["kapha", "fish", "water", "medium"],
  ["chung_e", "demihuman", "neutral", "medium"],
  ["stone_shooter", "plant", "fire", "medium"],
  ["iron_fist", "insect", "neutral", "medium"],
  ["dancing_dragon", "dragon", "wind", "medium"],
  ["live_peach_tree", "plant", "earth", "medium"],
  ["wanderer", "demon", "wind", "medium"],
  ["wooden_golem", "plant", "neutral", "large"],
  ["rice_cake_boy", "formless", "neutral", "small"],
  ["spring_rabbit", "brute", "earth", "medium"],
  ["bacsojin", "demihuman", "water", "large"],
  ["dark_snake_lord", "brute", "ghost", "large"],
  ["orc_warrior", "demihuman", "earth", "medium"],
  ["orc_lady", "demihuman", "earth", "medium"],
  ["high_orc", "demihuman", "fire", "large"],
  ["coco", "brute", "earth", "small"],
  ["petite", "dragon", "earth", "medium"],
  ["petite_sky", "dragon", "wind", "medium"],
  ["flora", "plant", "earth", "large"],
  ["argos", "insect", "poison", "large"],
  ["argiope", "insect", "poison", "large"],
  ["kobold_2", "demihuman", "poison", "medium"],
  ["kobold_3", "demihuman", "fire", "medium"],
  ["kobold_archer", "demihuman", "fire", "small"],
  ["gef_dragon_fly", "insect", "wind", "small"],
  ["gef_argiope", "insect", "poison", "large"],
  ["argiope_egg", "insect", "poison", "small"],
  ["argiope_spawn", "insect", "poison", "large"],
  ["kobold_axe", "demihuman", "wind", "medium"],
  ["kobold_hammer", "demihuman", "poison", "medium"],
  ["kobold_mace", "demihuman", "fire", "medium"],
  ["kobold_leader", "demihuman", "wind", "medium"],
  ["kobold_banner", "formless", "neutral", "medium"],
  ["kobold_runner", "demihuman", "wind", "medium"],
  ["t3_totem", "formless", "earth", "medium"],
  ["t3_caster", "demihuman", "shadow", "medium"],
  ["goblin_1", "demihuman", "wind", "medium"],
  ["goblin_2", "demihuman", "fire", "medium"],
  ["goblin_3", "demihuman", "poison", "medium"],
  ["goblin_4", "demihuman", "earth", "medium"],
  ["goblin_5", "demihuman", "water", "medium"],
  ["goblin_archer", "demihuman", "poison", "small"],
  ["goblin_steamrider", "demihuman", "wind", "medium"],
  ["goblin_steam", "demihuman", "wind", "medium"],
  ["goblin_leader", "demihuman", "wind", "medium"],
  ["goblin_king", "demihuman", "wind", "medium"],
  ["goblin_king_t", "demihuman", "wind", "medium"],
];

describe('怪物屬性資料與原作 bundle jr 表（139 種）一致', () => {
  it('固定對照表涵蓋完整 139 種原作 jr 怪物', () => {
    expect(ORIGINAL_JR_ENTRIES).toHaveLength(139);
  });

  it.each(ORIGINAL_JR_ENTRIES)('%s', (id, race, element, size) => {
    const attributes = getMonsterAttributes(id);
    const original = getOriginalMonsterAttributes(id);
    expect(attributes).toBeDefined();
    expect(original).toBe(attributes);
    expect({ race: original?.race, element: original?.element, size: original?.size }).toEqual({
      race,
      element,
      size,
    });
  });

  it('原作 jr 未收錄的 ink_snake 與 ink_serpent 在非擴充模式下屬性倍率恆為 1', () => {
    for (const id of ['ink_snake', 'ink_serpent'] as const) {
      expect(getMonsterAttributes(id)?.inOriginalJr).toBe(false);
      expect(getOriginalMonsterAttributes(id)).toBeUndefined();
      for (const attackElement of MONSTER_ELEMENTS) {
        expect(elementalMultiplier(attackElement, id), `${attackElement} vs ${id}`).toBe(1);
      }
    }
  });

  it('支援原作 _t 後綴繼承（main-B5fPZH1M.js @468210）並維持原作 1.5x／0.75x 規則', () => {
    expect(getOriginalMonsterAttributes('goblin_1_t')).toEqual(getOriginalMonsterAttributes('goblin_1'));
    expect(elementalMultiplier('earth', 'goblin_1_t')).toBe(1.5);
    expect(elementalMultiplier('wind', 'goblin_1_t')).toBe(0.75);
    // wooden_golem 原作 jr 為無屬性
    expect(elementalMultiplier('fire', 'wooden_golem')).toBe(1);
    expect(elementalMultiplier('holy', 'drake')).toBe(1.5);
    expect(elementalMultiplier('ghost', 'ghostring')).toBe(1.5);
    expect(elementalMultiplier('ghost', 'ghostring')).not.toBe(0.75);
  });
});
