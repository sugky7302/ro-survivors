/**
 * 局內道具靜態資料（32 種：potion/elixir/blessing）。
 * 來源：build/soul_linker-JI7_ZzFw.js（Build 7e733d390）。
 * 識別名稱：`mt({id,slot,name,icon,curve,...})`。
 */
import type { RunItemDef } from '../run-item';

export const RUN_ITEMS: readonly RunItemDef[] = [
  { id: "b_area", slot: "blessing", name: "Bendición de área", icon: 715 },
  { id: "b_cast", slot: "blessing", name: "Bendición de casteo", icon: 717 },
  { id: "b_cd", slot: "blessing", name: "Bendición de enfriamiento", icon: 12220, curve: "haste" },
  { id: "b_dmg", slot: "blessing", name: "Bendición de daño", icon: 12215, curve: "damageMult" },
  { id: "b_double", slot: "blessing", name: "Bendición de doble casteo", icon: 12219 },
  { id: "b_lifesteal", slot: "blessing", name: "Bendición vampírica", icon: 12279 },
  { id: "b_plenty", slot: "blessing", name: "Bendición de la abundancia", icon: 12315 },
  { id: "b_reach", slot: "blessing", name: "Bendición de alcance", icon: 686 },
  { id: "b_regen", slot: "blessing", name: "Bendición de regeneración", icon: 12303 },
  { id: "b_wisdom", slot: "blessing", name: "Bendición de la sabiduría", icon: 7433, curve: "expMult" },
  { id: "e_area", slot: "elixir", name: "Elixir de área", icon: 12114 },
  { id: "e_armor", slot: "elixir", name: "Elixir de armadura", icon: 526 },
  { id: "e_cast", slot: "elixir", name: "Elixir de casteo", icon: 12299 },
  { id: "e_crit", slot: "elixir", name: "Elixir de crítico", icon: 645 },
  { id: "e_critdmg", slot: "elixir", name: "Elixir de daño crítico", icon: 522, curve: "critMult" },
  { id: "e_dmg", slot: "elixir", name: "Elixir de daño", icon: 7308, curve: "damageMult" },
  { id: "e_dodge", slot: "elixir", name: "Elixir de Flee", icon: 525 },
  { id: "e_dot", slot: "elixir", name: "Elixir de daño en el tiempo", icon: 506 },
  { id: "e_hp", slot: "elixir", name: "Elixir de vida", icon: 607 },
  { id: "e_surprise", slot: "elixir", name: "Elixir de sorpresa", icon: 12259 },
  { id: "p_area", slot: "potion", name: "Poción de área", icon: 505 },
  { id: "p_armor", slot: "potion", name: "Poción de armadura", icon: 502 },
  { id: "p_cast", slot: "potion", name: "Poción de casteo", icon: 547 },
  { id: "p_cd", slot: "potion", name: "Poción de enfriamiento", icon: 656, curve: "haste" },
  { id: "p_discovery", slot: "potion", name: "Poción de descubrimiento", icon: 501 },
  { id: "p_dmg", slot: "potion", name: "Poción de daño", icon: 657, curve: "damageMult" },
  { id: "p_greed", slot: "potion", name: "Poción de la avaricia", icon: 546 },
  { id: "p_hp", slot: "potion", name: "Poción de vida", icon: 504, curve: "maxHp" },
  { id: "p_pickup", slot: "potion", name: "Poción de recolección", icon: 545 },
  { id: "p_reach", slot: "potion", name: "Poción de alcance", icon: 503 },
  { id: "p_regen", slot: "potion", name: "Poción de regeneración", icon: 501 },
  { id: "p_speed", slot: "potion", name: "Poción de velocidad", icon: 12016 },
];
