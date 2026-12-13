
// 字形以圖集的 11 像素字高為基準。外圍各留一像素描邊，小數點貼齊數字底部。
const LETTERS: Readonly<Record<string, readonly string[] | undefined>> = {
  K: ['##...#', '##..##', '##.##.', '####..', '###...', '####..', '##.##.', '##..##', '##...#'],
  M: ['##...##', '###.###', '#######', '##.#.##', '##...##', '##...##', '##...##', '##...##', '##...##'],
  B: ['#####.', '##..##', '##..##', '##..##', '#####.', '##..##', '##..##', '##..##', '#####.'],
  '.': ['##', '##'],
  '-': ['####', '####', '....', '....', '....'],
};

/** 取得圖集缺少的字形筆畫。陣列各列從字形頂部開始。 */
export function criticalNumberSymbol(character: string): readonly string[] | undefined {
  return LETTERS[character];
}

/** 以圖集尺寸繪製補充字形，並依浮字樣式決定是否描邊。 */
export function paintCriticalNumberSymbol(
  context: CanvasRenderingContext2D, rows: readonly string[], x: number, y: number, scale: number, color: string,
  outlined = true,
): void {
  const pixels: [number, number][] = [];
  const top = y + (10 - rows.length) * scale;
  for (const [dy, row] of rows.entries()) {
    for (let dx = 0; dx < row.length; dx++) {
      if (row[dx] === '#') pixels.push([x + (dx + 1) * scale, top + dy * scale]);
    }
  }
  if (outlined) {
    context.fillStyle = '#1a1a1a';
    for (const [left, top] of pixels) context.fillRect(left - scale, top - scale, 3 * scale, 3 * scale);
  }
  context.fillStyle = color;
  for (const [left, top] of pixels) context.fillRect(left, top, scale, scale);
}
