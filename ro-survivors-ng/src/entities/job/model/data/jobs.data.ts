/**
 * 職業靜態資料。
 * 來源：build/soul_linker-JI7_ZzFw.js（Build 7e733d390）。
 * 識別名稱：`{id:"<job>",name,desc,hp,speed,armor,start,castAction,tier,scaling,rank,base,mount}`。
 */
import type { JobDef } from '../job';

export const JOBS: readonly JobDef[] = [
  { id: "swordsman", name: "Swordsman", desc: "Mucha vida y armadura. Golpes potentes cuerpo a cuerpo.", hp: 130, speed: 150, armor: 1, start: "bash", castAction: "attack2", tier: "first", scaling: "melee", rank: 1 },
  { id: "mage", name: "Mage", desc: "Frágil pero letal a distancia.", hp: 80, speed: 145, armor: 0, start: "firebolt", castAction: "cast", tier: "first", scaling: "magic", rank: 1 },
  { id: "archer", name: "Archer", desc: "Rápido, dispara flechas que perforan.", hp: 95, speed: 165, armor: 0, start: "double_strafe", castAction: "attack", tier: "first", scaling: "ranged", rank: 1 },
  { id: "acolyte", name: "Acolyte", desc: "Se cura y castiga a los no-muertos.", hp: 105, speed: 150, armor: 1, start: "heal", castAction: "cast", tier: "first", scaling: "magic", rank: 1 },
  { id: "merchant", name: "Merchant", desc: "Golpes de zeny devastadores, pero lentos.", hp: 130, speed: 145, armor: 1, start: "mammonite", castAction: "attack", tier: "first", scaling: "melee", rank: 1 },
  { id: "thief", name: "Thief", desc: "Muy rápido. Puñaladas que envenenan.", hp: 90, speed: 175, armor: 0, start: "envenom", castAction: "attack", tier: "first", scaling: "melee", rank: 1 },
  { id: "taekwon", name: "Taekwon", desc: "Patadas giratorias que barren a la horda.", hp: 110, speed: 160, armor: 0, start: "tornado_kick", castAction: "attack", tier: "extended", scaling: "melee", rank: 1 },
  { id: "ninja", name: "Ninja", desc: "Lluvia de shurikens.", hp: 90, speed: 165, armor: 0, start: "shuriken", castAction: "attack", tier: "extended", scaling: "ranged", rank: 1 },
  { id: "gunslinger", name: "Gunslinger", desc: "Ráfagas de balas en abanico.", hp: 95, speed: 155, armor: 0, start: "triple_action", castAction: "attack", tier: "extended", scaling: "ranged", rank: 1 },
  { id: "knight", name: "Knight", desc: "Caballero montado en Peco Peco: lanzas y espadones con mucho alcance.", hp: 360, speed: 150, armor: 1, start: "bash", castAction: "attack2", tier: "first", scaling: "melee", rank: 2, base: "swordsman", mount: "peco" },
  { id: "crusader", name: "Crusader", desc: "Guerrero sagrado sobre su Peco: escudo, fe y golpes de luz.", hp: 380, speed: 150, armor: 1, start: "bash", castAction: "attack2", tier: "first", scaling: "melee", rank: 2, base: "swordsman", mount: "peco" },
  { id: "wizard", name: "Wizard", desc: "Magia de destrucción masiva: meteoros, ventiscas y tormentas.", hp: 205, speed: 145, armor: 0, start: "firebolt", castAction: "cast", tier: "first", scaling: "magic", rank: 2, base: "mage" },
  { id: "sage", name: "Sage", desc: "Erudito de los elementos: campos mágicos, tierra y conjuros automáticos.", hp: 240, speed: 145, armor: 0, start: "firebolt", castAction: "cast", tier: "first", scaling: "magic", rank: 2, base: "mage" },
  { id: "hunter", name: "Hunter", desc: "Cazador con halcón y trampas.", hp: 230, speed: 165, armor: 0, start: "double_strafe", castAction: "attack", tier: "first", scaling: "ranged", rank: 2, base: "archer" },
  { id: "bard", name: "Bard", desc: "Canciones y danzas que te refuerzan y desconciertan a la horda.", hp: 220, speed: 165, armor: 0, start: "double_strafe", castAction: "attack", tier: "first", scaling: "ranged", rank: 2, base: "archer", nameF: "Dancer" },
  { id: "priest", name: "Priest", desc: "Sanación, bendiciones y exorcismo.", hp: 270, speed: 150, armor: 1, start: "heal", castAction: "cast", tier: "first", scaling: "magic", rank: 2, base: "acolyte" },
  { id: "monk", name: "Monk", desc: "Puños, esferas espirituales y combos hasta el Asura Strike.", hp: 300, speed: 150, armor: 1, start: "heal", castAction: "attack", tier: "first", scaling: "melee", rank: 2, base: "acolyte" },
  { id: "assassin", name: "Assassin", desc: "Katares, venenos y golpes desde las sombras.", hp: 250, speed: 175, armor: 0, start: "envenom", castAction: "attack", tier: "first", scaling: "melee", rank: 2, base: "thief" },
  { id: "rogue", name: "Rogue", desc: "Pícaro: puñaladas por la espalda, despojos y trucos sucios.", hp: 205, speed: 175, armor: 0, start: "envenom", castAction: "attack", tier: "first", scaling: "melee", rank: 2, base: "thief" },
  { id: "blacksmith", name: "Blacksmith", desc: "Herrero: martillazos que aturden y fuerza bruta forjada.", hp: 370, speed: 145, armor: 1, start: "mammonite", castAction: "attack", tier: "first", scaling: "melee", rank: 2, base: "merchant" },
  { id: "alchemist", name: "Alchemist", desc: "Ácidos, botellas de fuego, plantas y su homúnculo.", hp: 370, speed: 145, armor: 1, start: "mammonite", castAction: "attack", tier: "first", scaling: "melee", rank: 2, base: "merchant" },
  { id: "star_gladiator", name: "Star Gladiator", desc: "El poder del sol, la luna y las estrellas en cada patada.", hp: 240, speed: 160, armor: 0, start: "tornado_kick", castAction: "attack", tier: "extended", scaling: "melee", rank: 2, base: "taekwon" },
  { id: "soul_linker", name: "Soul Linker", desc: "Conjuros de espíritu y protecciones Ka.", hp: 220, speed: 160, armor: 0, start: "tornado_kick", castAction: "cast", tier: "extended", scaling: "magic", rank: 2, base: "taekwon" },
];
