/**
 * 升級卡片說明行格式（使用者 2026-12-08 的需求）。
 *
 * 舊格式（原作 `FU`）：「+5 → +8 de daño」。
 * 新格式：第一行「+3 de daño」（這次升級增加的量），第二行灰色小字「(Ahora +5 de daño)」。
 * 只有「新學的技能／新道具」沒有目前值、不顯示第二行；升級卡即使該屬性目前是 0
 * 也要顯示「(Ahora +0 …)」（使用者 2026-12-08 補充的規則）。
 *
 * 實作方式：沿用原作的 `FU` 輸出字串（含遞減、單位與翻譯），只重新組合數字：
 * - 從 `FU(part, () => [current, 0])` 取得「舊 → 新」字串，解析兩個數字；
 * - 差額 = 新 − 舊，保留原本的小數逗號與百分比符號；
 * - 第二行用翻譯字串 `Ahora {v}`（{v} = 目前值 + 單位）。
 */

const NUMBER_PATTERN = /[+\-−]?\d+(?:[.,]\d+)?%?/;

/** 從 `+5 → +8 de daño` 取出 `{ from: '+5', to: '+8', suffix: 'de daño' }`。 */
export function splitUpgradeText(text: string): { from: string; to: string; suffix: string } | null {
  const arrow = text.indexOf('→');
  if (arrow < 0) return null;
  const before = text.slice(0, arrow);
  const after = text.slice(arrow + 1);
  const fromMatch = NUMBER_PATTERN.exec(before);
  const toMatch = NUMBER_PATTERN.exec(after);
  if (!fromMatch || !toMatch) return null;
  const suffix = after.slice(toMatch.index + toMatch[0].length);
  return { from: fromMatch[0], to: toMatch[0], suffix };
}

/** 解析選卡文字中的百分比、負號與小數分隔符。 */
function toNumber(token: string): number {
  return Number(token.replace('%', '').replace('−', '-').replace(',', '.'));
}

/** 依原始數值的精度與地區格式顯示差值。 */
function formatNumber(value: number, like: string, other: string, decimal: string): string {
  const percent = like.includes('%');
  const decimals = /[.,]\d+/.test(like) || /[.,]\d+/.test(other) ? 2 : 0;
  const rounded = Math.round(value * 10 ** decimals) / 10 ** decimals;
  // 去掉多餘的尾隨 0（`2,50` → `2,5`、`2,00` → `2`），但不能把整數的 0 也吃掉（`0` 要留著）。
  const fixed = Math.abs(rounded).toFixed(decimals);
  const abs = (fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed).replace('.', decimal);
  const sign = rounded < 0 ? '−' : '+';
  return `${sign}${abs}${percent ? '%' : ''}`;
}

/**
 * 產生卡片說明的兩行文字。
 * @param text `FU` 產生的「舊 → 新」字串
 * @param current 升級前的數值（0 表示尚未升級過該屬性）
 * @param showCurrent 是否顯示第二行；升級卡一律給 true（目前值為 0 也照樣顯示），
 *   新學技能／新道具沒有目前值時給 false
 */
export function formatUpgradeLines(
  text: string,
  current: number,
  translate: (text: string, args?: Record<string, string | number>) => string = (value) => value,
  /** 小數分隔符號：西語與葡語用「,」，其他語系用「.」。 */
  decimal: string = ',',
  showCurrent: boolean = current > 0,
): { readonly delta: string; readonly currentText: string } {
  // 多段升級以「 + 」串接（原作 `zd` 的 parts 以 ' + ' 連接），逐段處理。
  const segments = text.split(' + ');
  const deltas: string[] = [];
  const currents: string[] = [];
  let anyCurrent = false;

  for (const segment of segments) {
    const parts = splitUpgradeText(segment);
    if (parts) {
      const from = toNumber(parts.from);
      const to = toNumber(parts.to);
      deltas.push(formatNumber(to - from, parts.to, parts.from, decimal) + parts.suffix);
      if (showCurrent) {
        anyCurrent = true;
        currents.push(formatNumber(from, parts.from, parts.from, decimal) + parts.suffix);
      }
      continue;
    }
    // 沒有「舊 → 新」時只有一個數字：它代表升級後的總值。
    const match = NUMBER_PATTERN.exec(segment);
    if (match && showCurrent && segments.length === 1) {
      const total = toNumber(match[0]);
      deltas.push(segment.replace(match[0], formatNumber(total - current, match[0], match[0], decimal)));
      anyCurrent = true;
      currents.push(segment.replace(match[0], formatNumber(current, match[0], match[0], decimal)));
      continue;
    }
    deltas.push(segment);
  }

  return {
    delta: deltas.join(' + '),
    currentText: anyCurrent ? translate('skill.picker.currentValue', { v: currents.join(' + ') }) : '',
  };
}
