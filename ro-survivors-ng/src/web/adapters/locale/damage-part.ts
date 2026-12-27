import { isTranslationKey } from './key-catalog';

// 傷害類型的存檔識別碼與顯示 key。名稱查找不會改動傷害分組。
const DAMAGE_PART_KEYS: Readonly<Record<string, string>> = {
  "Bolt": "battle.damagePart.bolt",
  "Centinela": "battle.damagePart.centinela",
  "Combustión": "battle.damagePart.combustion",
  "Cono": "battle.damagePart.cono",
  "Contraataque": "battle.damagePart.contraataque",
  "Cápsula": "battle.damagePart.capsula",
  "Disparo de gracia": "battle.damagePart.disparoDeGracia",
  "Emboscada": "battle.damagePart.emboscada",
  "Espinas": "battle.damagePart.espinas",
  "Esquirlas": "battle.damagePart.esquirlas",
  "Estallido helado": "battle.damagePart.estallidoHelado",
  "Estela fantasma": "battle.damagePart.estelaFantasma",
  "tridentPierce": "battle.damagePart.tridentPierce",
  "ironwallBash": "battle.damagePart.ironwallBash",
  "crossSonic": "battle.damagePart.crossSonic",
  "venomFangs": "battle.damagePart.venomFangs",
  "venomFangsPoison": "battle.damagePart.venomFangsPoison",
  "redShadow.crit": "battle.damagePart.redShadowCrit",
  "redShadow.fallback": "battle.damagePart.redShadowFallback",
  "redShadow.demo": "battle.damagePart.redShadowDemo",
  "icePrison": "battle.damagePart.icePrison",
  "thunderIceNeedle": "battle.damagePart.thunderIceNeedle",
  "doublePageChant": "battle.damagePart.doublePageChant",
  "gunpowderBash": "battle.damagePart.gunpowderBash",
  "Golpe": "battle.damagePart.golpe",
  "Halcón libre": "battle.damagePart.halconLibre",
  "Luz del escudo": "battle.damagePart.luzDelEscudo",
  "Onda sagrada": "battle.damagePart.ondaSagrada",
  "Oratio": "battle.damagePart.oratio",
  "Pisotón": "battle.damagePart.pisoton",
  "Quemadura": "battle.damagePart.quemadura",
  "Rayo": "battle.damagePart.rayo",
  "Rebote": "battle.damagePart.rebote",
  "Reflect Shield": "battle.damagePart.reflectShield",
  "Remate": "battle.damagePart.remate",
  "Retreat": "battle.damagePart.retreat",
  "Sangrado": "battle.damagePart.sangrado",
  "talento": "battle.damagePart.talento",
  "Vórtice": "battle.damagePart.vortex",
  "Aplastamiento": "battle.damagePart.crush",
};

/** 將存檔裡的命中類型轉為顯示文字。複合類型分別查找主類型和括號內的來源。 */
export function translateDamagePart(part: string, translate: (key: string) => string): string {
  if (Object.hasOwn(DAMAGE_PART_KEYS, part)) return translate(DAMAGE_PART_KEYS[part]);
  if (isTranslationKey(part)) return translate(part);
  const match = /^(.+) \((.+)\)$/.exec(part);
  return match ? `${translateDamagePart(match[1], translate)} (${translateDamagePart(match[2], translate)})` : part;
}
