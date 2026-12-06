// soul_linker-JI7_ZzFw.js 的 mt、mc、rn：寶箱道具的西文名稱與原作效果上下限。
type ChestItemGroup = 'potion' | 'elixir' | 'blessing' | 'dish' | 'deity';
interface ChestItemDescription {
  readonly id: string;
  readonly name: string;
  readonly slot: ChestItemGroup;
  readonly icon: number;
  readonly min: readonly string[];
  readonly max: readonly string[];
}

const CHEST_ITEMS: readonly ChestItemDescription[] = [
  {"id": "p_regen", "name": "Poción de regeneración", "slot": "potion", "icon": 501, "min": ["+1 HP cada 5 s"], "max": ["+5 HP cada 5 s"]},
  {"id": "p_cd", "name": "Poción de enfriamiento", "slot": "potion", "icon": 656, "min": ["+6 de Celeridad"], "max": ["+15 de Celeridad"]},
  {"id": "p_hp", "name": "Poción de vida", "slot": "potion", "icon": 504, "min": ["+10% HP máximo"], "max": ["+20% HP máximo"]},
  {"id": "p_armor", "name": "Poción de armadura", "slot": "potion", "icon": 502, "min": ["+1 de armadura"], "max": ["+5 de armadura"]},
  {"id": "p_area", "name": "Poción de área", "slot": "potion", "icon": 505, "min": ["+18% de área"], "max": ["+40% de área"]},
  {"id": "p_pickup", "name": "Poción de recolección", "slot": "potion", "icon": 545, "min": ["+1 m de radio de recogida"], "max": ["+5 m de radio de recogida"]},
  {"id": "p_greed", "name": "Poción de la avaricia", "slot": "potion", "icon": 546, "min": ["+10% de zeny"], "max": ["+20% de zeny"]},
  {"id": "p_discovery", "name": "Poción de descubrimiento", "slot": "potion", "icon": 501, "min": ["+10% de descubrimiento"], "max": ["+20% de descubrimiento"]},
  {"id": "p_speed", "name": "Poción de velocidad", "slot": "potion", "icon": 12016, "min": ["+10% de velocidad de movimiento"], "max": ["+20% de velocidad de movimiento"]},
  {"id": "p_cast", "name": "Poción de casteo", "slot": "potion", "icon": 547, "min": ["+6 de rapidez de casteo"], "max": ["+15 de rapidez de casteo"]},
  {"id": "p_reach", "name": "Poción de alcance", "slot": "potion", "icon": 503, "min": ["+10% de alcance cuerpo a cuerpo"], "max": ["+20% de alcance cuerpo a cuerpo"]},
  {"id": "p_dmg", "name": "Poción de daño", "slot": "potion", "icon": 657, "min": ["+18% de daño"], "max": ["+40% de daño"]},
  {"id": "e_crit", "name": "Elixir de crítico", "slot": "elixir", "icon": 645, "min": ["+1% de crítico"], "max": ["+5% de crítico"]},
  {"id": "e_dmg", "name": "Elixir de daño", "slot": "elixir", "icon": 7308, "min": ["+10% de daño"], "max": ["+20% de daño"]},
  {"id": "e_hp", "name": "Elixir de vida", "slot": "elixir", "icon": 607, "min": ["+15 HP máximo"], "max": ["+30 HP máximo"]},
  {"id": "e_critdmg", "name": "Elixir de daño crítico", "slot": "elixir", "icon": 522, "min": ["+18% de daño crítico"], "max": ["+40% de daño crítico"]},
  {"id": "e_surprise", "name": "Elixir de sorpresa", "slot": "elixir", "icon": 12259, "min": ["+10% de descubrimiento"], "max": ["+20% de descubrimiento"]},
  {"id": "e_dot", "name": "Elixir de daño en el tiempo", "slot": "elixir", "icon": 506, "min": ["+10% de daño de venenos, quemaduras y sangrados"], "max": ["+20% de daño de venenos, quemaduras y sangrados"]},
  {"id": "e_dodge", "name": "Elixir de Flee", "slot": "elixir", "icon": 525, "min": ["+1% de Flee"], "max": ["+5% de Flee"]},
  {"id": "e_cast", "name": "Elixir de casteo", "slot": "elixir", "icon": 12299, "min": ["+6 de rapidez de casteo"], "max": ["+15 de rapidez de casteo"]},
  {"id": "e_area", "name": "Elixir de área", "slot": "elixir", "icon": 12114, "min": ["+10% de área"], "max": ["+20% de área"]},
  {"id": "e_armor", "name": "Elixir de armadura", "slot": "elixir", "icon": 526, "min": ["-1% de daño recibido"], "max": ["-5% de daño recibido"]},
  {"id": "b_dmg", "name": "Bendición de daño", "slot": "blessing", "icon": 12215, "min": ["+18% de daño"], "max": ["+40% de daño"]},
  {"id": "b_regen", "name": "Bendición de regeneración", "slot": "blessing", "icon": 12303, "min": ["+1% de la vida máxima cada 5 s"], "max": ["+5% de la vida máxima cada 5 s"]},
  {"id": "b_cd", "name": "Bendición de enfriamiento", "slot": "blessing", "icon": 12220, "min": ["+4 de Celeridad"], "max": ["+10 de Celeridad"]},
  {"id": "b_lifesteal", "name": "Bendición vampírica", "slot": "blessing", "icon": 12279, "min": ["+0,1% de robo de vida"], "max": ["+0,5% de robo de vida"]},
  {"id": "b_double", "name": "Bendición de doble casteo", "slot": "blessing", "icon": 12219, "min": ["+1% de doble casteo"], "max": ["+5% de doble casteo"]},
  {"id": "b_plenty", "name": "Bendición de la abundancia", "slot": "blessing", "icon": 12315, "min": ["+10% de zeny", "+10% de descubrimiento"], "max": ["+20% de zeny", "+20% de descubrimiento"]},
  {"id": "b_cast", "name": "Bendición de casteo", "slot": "blessing", "icon": 717, "min": ["+4 de rapidez de casteo"], "max": ["+10 de rapidez de casteo"]},
  {"id": "b_area", "name": "Bendición de área", "slot": "blessing", "icon": 715, "min": ["+10% de área"], "max": ["+20% de área"]},
  {"id": "b_reach", "name": "Bendición de alcance", "slot": "blessing", "icon": 686, "min": ["+10% de alcance cuerpo a cuerpo"], "max": ["+20% de alcance cuerpo a cuerpo"]},
  {"id": "b_wisdom", "name": "Bendición de la sabiduría", "slot": "blessing", "icon": 7433, "min": ["+10% de EXP"], "max": ["+20% de EXP"]},
  {"id": "d_str", "name": "Plato de STR", "slot": "dish", "icon": 12202, "min": ["+1 STR"], "max": ["+5 STR"]},
  {"id": "d_agi", "name": "Plato de AGI", "slot": "dish", "icon": 12203, "min": ["+1 AGI"], "max": ["+5 AGI"]},
  {"id": "d_vit", "name": "Plato de VIT", "slot": "dish", "icon": 12207, "min": ["+1 VIT"], "max": ["+5 VIT"]},
  {"id": "d_int", "name": "Plato de INT", "slot": "dish", "icon": 12204, "min": ["+1 INT"], "max": ["+5 INT"]},
  {"id": "d_dex", "name": "Plato de DEX", "slot": "dish", "icon": 12205, "min": ["+1 DEX"], "max": ["+5 DEX"]},
  {"id": "d_luk", "name": "Plato de LUK", "slot": "dish", "icon": 12206, "min": ["+1 LUK"], "max": ["+5 LUK"]},
  {"id": "g_avarice", "name": "Artefacto de la avaricia", "slot": "deity", "icon": 2630, "min": ["+10% de zeny", "+4% de descubrimiento"], "max": ["+20% de zeny", "+12% de descubrimiento"]},
  {"id": "g_war", "name": "Artefacto de la guerra", "slot": "deity", "icon": 1530, "min": ["+10% de daño", "+1% de crítico"], "max": ["+20% de daño", "+3% de crítico"]},
  {"id": "g_executioner", "name": "Artefacto del verdugo", "slot": "deity", "icon": 1413, "min": ["+1% de crítico", "+10% de daño crítico"], "max": ["+3% de crítico", "+20% de daño crítico"]},
  {"id": "g_might", "name": "Artefacto de la fuerza", "slot": "deity", "icon": 2629, "min": ["+1 STR", "+2% de doble casteo"], "max": ["+2 STR", "+4% de doble casteo"]},
  {"id": "g_thought", "name": "Artefacto del pensamiento", "slot": "deity", "icon": 6599, "min": ["+1 INT", "+2 de rapidez de casteo"], "max": ["+2 INT", "+10 de rapidez de casteo"]},
  {"id": "g_memory", "name": "Artefacto de la memoria", "slot": "deity", "icon": 6600, "min": ["+1 DEX", "+1% de perforación", "+2,5% de daño al siguiente objetivo tras perforar"], "max": ["+2 DEX", "+2% de perforación", "+5% de daño al siguiente objetivo tras perforar"]},
  {"id": "g_bulwark", "name": "Artefacto del baluarte", "slot": "deity", "icon": 2357, "min": ["+0,6 de armadura", "+5% HP máximo"], "max": ["+0,6 de armadura", "+10% HP máximo"]},
  {"id": "g_wind", "name": "Artefacto del viento", "slot": "deity", "icon": 2410, "min": ["+5% de velocidad", "+3% de Flee"], "max": ["+10% de velocidad", "+5% de Flee"]},
  {"id": "g_life", "name": "Artefacto de la vida", "slot": "deity", "icon": 2353, "min": ["+2 HP cada 5 s", "+5% HP máximo"], "max": ["+3 HP cada 5 s", "+10% HP máximo"]},
  {"id": "g_wisdom", "name": "Artefacto de la sabiduría", "slot": "deity", "icon": 7019, "min": ["+5% de EXP", "+4% de descubrimiento"], "max": ["+15% de EXP", "+12% de descubrimiento"]},
  {"id": "g_binding", "name": "Artefacto de la atadura", "slot": "deity", "icon": 7058, "min": ["+10% de área", "+10% de daño"], "max": ["+15% de área", "+15% de daño"]},
  {"id": "g_trickery", "name": "Artefacto del engaño", "slot": "deity", "icon": 1262, "min": ["+3% de Flee", "+15% de daño durante 4 s tras esquivar"], "max": ["+5% de Flee", "+30% de daño durante 4 s tras esquivar"]},
  {"id": "g_torment", "name": "Artefacto del tormento", "slot": "deity", "icon": 2678, "min": ["+10% de daño de venenos, quemaduras y sangrados", "+10% de daño"], "max": ["+20% de daño de venenos, quemaduras y sangrados", "+20% de daño"]},
];

export function chestItemsByGroup(group: ChestItemGroup): readonly ChestItemDescription[] {
  return CHEST_ITEMS.filter(({ slot }) => slot === group);
}
