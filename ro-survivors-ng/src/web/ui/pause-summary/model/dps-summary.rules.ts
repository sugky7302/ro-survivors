/**
 * 結算畫面 DPS 傷害條樣式與名稱字尾格式化純規則。
 * 來源對齊：
 * - `main-B5fPZH1M.js` `pC(u, h)`（依傷害占比計算進度條明度）
 * - `main-B5fPZH1M.js` `Dw` / `wg` / `Eb` / `uR` / `hR`（命中類型正規化與 `· <part>` 字尾翻譯）
 */

export interface SummaryDpsBarStyle {
  /** 依傷害占比計算的原始明度（36..82）。 */
  readonly light: number;
  /** 原始明度低於 60% 時使用深藍色系。 */
  readonly dark: boolean;
  /** 深藍色條填滿整列時使用白字。 */
  readonly full: boolean;
  /** CSS 背景色字串。 */
  readonly background: string;
}

/** 提供結算排名的來源名稱和翻譯資料。 */
export interface SummaryDpsLabelSource {
  readonly name: string;
  readonly part?: string;
  readonly isBasic?: boolean;
}

/** 原作 `uR = new Set(["Golpe"])`：一般直接命中不顯示字尾。 */
export const PRIMARY_DPS_HIT_PARTS: ReadonlySet<string> = new Set(['Golpe']);

/** 原作 `hR = "Cono"`：基礎武器攻擊的錐形命中不顯示字尾。 */
export const BASIC_CONE_DPS_PART = 'Cono';

/** 原作 `Zu` / `Bw`：跨技能合併之毒傷與燃燒鍵。 */
export const MERGED_POISON_DPS_KEY = '*poison';
export const MERGED_BURN_DPS_KEY = '*burn';

/**
 * 沿用傷害占比配色。深藍滿列的填色明度至多 54%，確保白字達到 4.5:1。
 * @param ratio 該列傷害占總傷害比例（0..1）
 * @param fillPct 該列相對最高傷害列的寬度百分比（0..100）
 */
export function computeSummaryDpsBarStyle(ratio: number, fillPct: number): SummaryDpsBarStyle {
  const sharePct = Math.max(0, Math.min(100, ratio * 100));
  const light = Math.round(82 - 46 * Math.min(1, sharePct / 60));
  const dark = light < 60;
  const full = dark && fillPct >= 100;
  return {
    light,
    dark,
    full,
    background: `hsl(222, 62%, ${full ? Math.min(light, 54) : light}%)`,
  };
}

/**
 * 依原作 `Dw` 規則正規化命中類型：
 * - `Golpe` 或基礎武器攻擊的 `Cono` 轉空字串（不顯示字尾）。
 * - 其餘非空字串保留作為次要命中／觸發字尾。
 */
export function normalizeSummaryDpsPart(part: string | undefined, isBasic = false): string {
  if (!part) return '';
  if (PRIMARY_DPS_HIT_PARTS.has(part) || (part === BASIC_CONE_DPS_PART && isBasic)) return '';
  return part;
}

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
  "Golpe": "battle.damagePart.golpe",
  "icePrison": "battle.damagePart.icePrison",
  "thunderIceNeedle": "battle.damagePart.thunderIceNeedle",
  "doublePageChant": "battle.damagePart.doublePageChant",
  "gunpowderBash": "battle.damagePart.gunpowderBash",
  "crossSonic": "battle.damagePart.crossSonic",
  "venomFangs": "battle.damagePart.venomFangs",
  "venomFangsPoison": "battle.damagePart.venomFangsPoison",
  "redShadow.crit": "battle.damagePart.redShadowCrit",
  "redShadow.fallback": "battle.damagePart.redShadowFallback",
  "redShadow.demo": "battle.damagePart.redShadowDemo",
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

/**
 * 依原作 `Eb(a)` 規則翻譯命中類型：先直查完整鍵；若無翻譯且呈 `A (B)` 形式，分別翻譯 `A` 與 `B`。
 */
export function translateSummaryDpsPart(part: string, translate: (key: string) => string): string {
  const direct = Object.hasOwn(DAMAGE_PART_KEYS, part) ? translate(DAMAGE_PART_KEYS[part]) : part;
  if (direct !== part) return direct;
  const match = /^(.+) \((.+)\)$/.exec(part);
  return match ? `${translateSummaryDpsPart(match[1], translate)} (${translateSummaryDpsPart(match[2], translate)})` : direct;
}

/**
 * 依原作 `wg(a)` 規則組裝 DPS 列名稱（必要時附上 ` · <翻譯後命中類型>` 字尾）。
 */
export function formatSummaryDpsLabel(
  entry: SummaryDpsLabelSource,
  translate: (key: string) => string,
): string {
  if (entry.name === MERGED_POISON_DPS_KEY) return translate('battle.damage.poison');
  if (entry.name === MERGED_BURN_DPS_KEY) {
    return translateSummaryDpsPart('Quemadura (Combustión)', translate);
  }
  const base = translate(entry.name);
  const normalizedPart = normalizeSummaryDpsPart(entry.part, entry.isBasic);
  if (!normalizedPart) return base;
  return `${base} · ${translateSummaryDpsPart(normalizedPart, translate)}`;
}
