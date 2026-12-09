// 來源：soul_linker-JI7_ZzFw.js 的 mt、mc、rn。效果區間保留原作數值，比例則沿用局內強化規則。
import type { ChestItemEffect } from './run-item-effect';

/** 傷害藥水的新局倍率，以普通至最高品質的百分點表示。 */
export const DAMAGE_POTION_QUALITY_POINTS = [10, 15, 20, 25, 30] as const;

/** 原作寶箱道具的分類槽位。 */
type ChestItemGroup = 'potion' | 'elixir' | 'blessing' | 'dish' | 'deity';

/** 百科與寶箱選卡共用的圖示及效果區間。 */
interface ChestItemDescription {
  readonly id: string;
  readonly name: string;
  readonly slot: ChestItemGroup;
  readonly icon: number;
  readonly effects: readonly ChestItemEffect[];
}

const CHEST_ITEMS: readonly ChestItemDescription[] = [
  { id: 'p_regen', name: "Poción de regeneración", slot: 'potion', icon: 501, effects: [{ kind: 'regen', min: 1, max: 5, scale: 1 }] },
  { id: 'p_cd', name: "Poción de enfriamiento", slot: 'potion', icon: 656, effects: [{ kind: 'haste', min: 6, max: 15, scale: 100 }] },
  { id: 'p_hp', name: "Poción de vida", slot: 'potion', icon: 504, effects: [{ kind: 'maxHp', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'p_armor', name: "Poción de armadura", slot: 'potion', icon: 502, effects: [{ kind: 'armor', min: 1, max: 5, scale: 1 }] },
  { id: 'p_area', name: "Poción de área", slot: 'potion', icon: 505, effects: [{ kind: 'area', min: 18, max: 40, scale: 100, unit: 'percent' }] },
  { id: 'p_pickup', name: "Poción de recolección", slot: 'potion', icon: 545, effects: [{ kind: 'pickup', min: 1, max: 5, scale: 1, unit: 'meter' }] },
  { id: 'p_greed', name: "Poción de la avaricia", slot: 'potion', icon: 546, effects: [{ kind: 'zeny', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'p_discovery', name: "Poción de descubrimiento", slot: 'potion', icon: 501, effects: [{ kind: 'discovery', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'p_speed', name: "Poción de velocidad", slot: 'potion', icon: 12016, effects: [{ kind: 'moveSpeed', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'p_cast', name: "Poción de casteo", slot: 'potion', icon: 547, effects: [{ kind: 'castSpeed', min: 6, max: 15, scale: 100 }] },
  { id: 'p_reach', name: "Poción de alcance", slot: 'potion', icon: 503, effects: [{ kind: 'meleeReach', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  {
    id: 'p_dmg', name: "Poción de daño", slot: 'potion', icon: 657,
    effects: [{
      kind: 'damage', min: DAMAGE_POTION_QUALITY_POINTS[0], max: DAMAGE_POTION_QUALITY_POINTS[4],
      scale: 100, unit: 'percent', qualityPoints: DAMAGE_POTION_QUALITY_POINTS,
    }],
  },
  { id: 'e_crit', name: "Elixir de crítico", slot: 'elixir', icon: 645, effects: [{ kind: 'crit', min: 1, max: 5, scale: 100, unit: 'percent' }] },
  { id: 'e_dmg', name: "Elixir de daño", slot: 'elixir', icon: 7308, effects: [{ kind: 'damage', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'e_hp', name: "Elixir de vida", slot: 'elixir', icon: 607, effects: [{ kind: 'maxHp', min: 15, max: 30, scale: 1 }] },
  { id: 'e_critdmg', name: "Elixir de daño crítico", slot: 'elixir', icon: 522, effects: [{ kind: 'critDamage', min: 18, max: 40, scale: 100, unit: 'percent' }] },
  { id: 'e_surprise', name: "Elixir de sorpresa", slot: 'elixir', icon: 12259, effects: [{ kind: 'discovery', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'e_dot', name: "Elixir de daño en el tiempo", slot: 'elixir', icon: 506, effects: [{ kind: 'dotDamage', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'e_dodge', name: "Elixir de Flee", slot: 'elixir', icon: 525, effects: [{ kind: 'flee', min: 1, max: 5, scale: 100, unit: 'percent' }] },
  { id: 'e_cast', name: "Elixir de casteo", slot: 'elixir', icon: 12299, effects: [{ kind: 'castSpeed', min: 6, max: 15, scale: 100 }] },
  { id: 'e_area', name: "Elixir de área", slot: 'elixir', icon: 12114, effects: [{ kind: 'area', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'e_armor', name: "Elixir de armadura", slot: 'elixir', icon: 526, effects: [{ kind: 'damageTaken', min: -1, max: -5, scale: 100, unit: 'percent' }] },
  { id: 'b_dmg', name: "Bendición de daño", slot: 'blessing', icon: 12215, effects: [{ kind: 'damage', min: 18, max: 40, scale: 100, unit: 'percent' }] },
  { id: 'b_regen', name: "Bendición de regeneración", slot: 'blessing', icon: 12303, effects: [{ kind: 'regenRatio', min: 1, max: 5, scale: 100, unit: 'percent' }] },
  { id: 'b_cd', name: "Bendición de enfriamiento", slot: 'blessing', icon: 12220, effects: [{ kind: 'haste', min: 4, max: 10, scale: 100 }] },
  { id: 'b_lifesteal', name: "Bendición vampírica", slot: 'blessing', icon: 12279, effects: [{ kind: 'lifesteal', min: 0.1, max: 0.5, scale: 100, unit: 'percent' }] },
  { id: 'b_double', name: "Bendición de doble casteo", slot: 'blessing', icon: 12219, effects: [{ kind: 'doubleCast', min: 1, max: 5, scale: 100, unit: 'percent' }] },
  { id: 'b_plenty', name: "Bendición de la abundancia", slot: 'blessing', icon: 12315, effects: [{ kind: 'zeny', min: 10, max: 20, scale: 100, unit: 'percent' }, { kind: 'discovery', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'b_cast', name: "Bendición de casteo", slot: 'blessing', icon: 717, effects: [{ kind: 'castSpeed', min: 4, max: 10, scale: 100 }] },
  { id: 'b_area', name: "Bendición de área", slot: 'blessing', icon: 715, effects: [{ kind: 'area', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'b_reach', name: "Bendición de alcance", slot: 'blessing', icon: 686, effects: [{ kind: 'meleeReach', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'b_wisdom', name: "Bendición de la sabiduría", slot: 'blessing', icon: 7433, effects: [{ kind: 'exp', min: 10, max: 20, scale: 100, unit: 'percent' }] },
  { id: 'd_str', name: "Plato de STR", slot: 'dish', icon: 12202, effects: [{ kind: 'str', min: 1, max: 5, scale: 1 }] },
  { id: 'd_agi', name: "Plato de AGI", slot: 'dish', icon: 12203, effects: [{ kind: 'agi', min: 1, max: 5, scale: 1 }] },
  { id: 'd_vit', name: "Plato de VIT", slot: 'dish', icon: 12207, effects: [{ kind: 'vit', min: 1, max: 5, scale: 1 }] },
  { id: 'd_int', name: "Plato de INT", slot: 'dish', icon: 12204, effects: [{ kind: 'int', min: 1, max: 5, scale: 1 }] },
  { id: 'd_dex', name: "Plato de DEX", slot: 'dish', icon: 12205, effects: [{ kind: 'dex', min: 1, max: 5, scale: 1 }] },
  { id: 'd_luk', name: "Plato de LUK", slot: 'dish', icon: 12206, effects: [{ kind: 'luk', min: 1, max: 5, scale: 1 }] },
  { id: 'g_avarice', name: "Artefacto de la avaricia", slot: 'deity', icon: 2630, effects: [{ kind: 'zeny', min: 10, max: 20, scale: 1, unit: 'percent' }, { kind: 'discovery', min: 4, max: 12, scale: 0.4, unit: 'percent' }] },
  { id: 'g_war', name: "Artefacto de la guerra", slot: 'deity', icon: 1530, effects: [{ kind: 'damage', min: 10, max: 20, scale: 1, unit: 'percent' }, { kind: 'crit', min: 1, max: 3, scale: 0.1, unit: 'percent' }] },
  { id: 'g_executioner', name: "Artefacto del verdugo", slot: 'deity', icon: 1413, effects: [{ kind: 'crit', min: 1, max: 3, scale: 0.1, unit: 'percent' }, { kind: 'critDamage', min: 10, max: 20, scale: 1, unit: 'percent' }] },
  { id: 'g_might', name: "Artefacto de la fuerza", slot: 'deity', icon: 2629, effects: [{ kind: 'str', min: 1, max: 2, scale: 0.1 }, { kind: 'doubleCast', min: 2, max: 4, scale: 0.2, unit: 'percent' }] },
  { id: 'g_thought', name: "Artefacto del pensamiento", slot: 'deity', icon: 6599, effects: [{ kind: 'int', min: 1, max: 2, scale: 0.1 }, { kind: 'castSpeed', min: 2, max: 10, scale: 0.2 }] },
  { id: 'g_memory', name: "Artefacto de la memoria", slot: 'deity', icon: 6600, effects: [{ kind: 'dex', min: 1, max: 2, scale: 0.1 }, { kind: 'pierce', min: 1, max: 2, scale: 0.1, unit: 'percent' }, { kind: 'pierceDamage', min: 2.5, max: 5, scale: 0.25, unit: 'percent' }] },
  { id: 'g_bulwark', name: "Artefacto del baluarte", slot: 'deity', icon: 2357, effects: [{ kind: 'armor', min: 0.6, max: 0.6, scale: 0.06 }, { kind: 'maxHp', min: 5, max: 10, scale: 0.5, unit: 'percent' }] },
  { id: 'g_wind', name: "Artefacto del viento", slot: 'deity', icon: 2410, effects: [{ kind: 'moveSpeed', min: 5, max: 10, scale: 0.5, unit: 'percent' }, { kind: 'flee', min: 3, max: 5, scale: 0.3, unit: 'percent' }] },
  { id: 'g_life', name: "Artefacto de la vida", slot: 'deity', icon: 2353, effects: [{ kind: 'regen', min: 2, max: 3, scale: 0.2 }, { kind: 'maxHp', min: 5, max: 10, scale: 0.5, unit: 'percent' }] },
  { id: 'g_wisdom', name: "Artefacto de la sabiduría", slot: 'deity', icon: 7019, effects: [{ kind: 'exp', min: 5, max: 15, scale: 0.5, unit: 'percent' }, { kind: 'discovery', min: 4, max: 12, scale: 0.4, unit: 'percent' }] },
  { id: 'g_binding', name: "Artefacto de la atadura", slot: 'deity', icon: 7058, effects: [{ kind: 'area', min: 10, max: 15, scale: 1, unit: 'percent' }, { kind: 'damage', min: 10, max: 15, scale: 1, unit: 'percent' }] },
  { id: 'g_trickery', name: "Artefacto del engaño", slot: 'deity', icon: 1262, effects: [{ kind: 'flee', min: 3, max: 5, scale: 0.3, unit: 'percent' }, { kind: 'fleeDamage', min: 15, max: 30, scale: 1.5, unit: 'percent' }] },
  { id: 'g_torment', name: "Artefacto del tormento", slot: 'deity', icon: 2678, effects: [{ kind: 'dotDamage', min: 10, max: 20, scale: 1, unit: 'percent' }, { kind: 'damage', min: 10, max: 20, scale: 1, unit: 'percent' }] },
];

/** 依寶箱槽位提供百科效果區間。 */
export function chestItemsByGroup(group: ChestItemGroup): readonly ChestItemDescription[] {
  return CHEST_ITEMS.filter(({ slot }) => slot === group);
}
