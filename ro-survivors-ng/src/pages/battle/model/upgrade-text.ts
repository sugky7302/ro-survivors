/**
 * 升級說明行的西班牙文字串產生器（逐字移植 soul_linker-JI7_ZzFw.js 的
 * `FU` → `zd` → `pP`，以及它們用到的 `mn`、`su`、`nw`、`Ap`、`Xb`、`_u`、`li`）。
 *
 * 原作片段：
 * - `function mn(t){return`${String(Math.round(t*1e3)/10).replace(".",",")}%`}`
 * - `function su(t){return String(Math.round(t*10)/10).replace(".",",")}`
 * - `function nw(t,e){return e>1?t+(/[aeiou]$/.test(t)||sO.has(t)?"s":"es"):t}`
 * - `const Ap={dmg:[2,4],poison:[2,4],cd:[.5,1.2]}`
 * - `function Xb(t,e){const a=Ap[t];return a?_u(e,a):e}`
 * - `const _u=(t,e)=>S1().off?t:li(t,e)`
 * - `function li(t,e){const a=t-e[0];return a<=0?t:e[0]+a/(1+a/(e[1]-e[0]))}`
 * - `function pP(t,e,a="proyectil"){switch(t){case"dmg":return`+${mn(e)} de daño`;case"cd":return`+${su(e*100)} de Celeridad`;...}}`
 * - `function zd(t,e,a="projSpeed",o=""){return t.parts?JP(t.parts).map(s=>zd(s,e,a,o)).join(" + "):t.aspect==="effect"?t.text??_a("Efecto más fuerte"):...}`
 * - `function FU(t,e,a,o="projSpeed",s=""){...const[n,r]=e(t.aspect),i=r+Xb(t.aspect,n),l=zd({...t,amount:r+Xb(t.aspect,n+t.amount)},a,o,s),d=zd({...t,amount:i},a,o,s).match(Pw)?.[0];return d?l.replace(Pw,u=>`${d} → ${u}`):l}`
 *
 * 產出的都是西班牙文原文；widget 以 `translate` 管線（原作 `ga`）做數字範本查詢替換。
 */

import type { SkillCountUnit } from '@entities/skill';

const SHURIKEN = new Set(['shuriken']);
const DIMINISHING_RANGES: Readonly<Record<string, readonly [number, number]>> = {
  dmg: [2, 4],
  poison: [2, 4],
  cd: [0.5, 1.2],
};

const NUMBER_PATTERN = /[+\-−]?\d+(?:[.,]\d+)?%?/;

/** 百分比格式（小數逗號），原作 `mn`。 */
function mn(value: number): string {
  return `${String(Math.round(value * 1e3) / 10).replace('.', ',')}%`;
}

/** 數字格式（小數逗號），原作 `su`。 */
function su(value: number): string {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

/** 名詞單複數（原作 `nw`：以母音結尾或 shuriken 加 s，其餘加 es）。 */
function nw(noun: string, count: number): string {
  return count > 1 ? noun + (/[aeiou]$/.test(noun) || SHURIKEN.has(noun) ? 's' : 'es') : noun;
}

/** 遞減公式（原作 `li`）。 */
function li(value: number, range: readonly [number, number]): number {
  const offset = value - range[0];
  return offset <= 0 ? value : range[0] + offset / (1 + offset / (range[1] - range[0]));
}

/** 依方向套用遞減（原作 `Xb`，`_u` 預設開啟遞減）。 */
function Xb(aspect: string, value: number): number {
  const range = DIMINISHING_RANGES[aspect];
  return range ? li(value, range) : value;
}

/** 單一升級方向 → 西班牙文字串（原作 `pP`）。 */
export function pP(aspect: string, amount: number, noun = 'proyectil'): string {
  switch (aspect) {
    case 'dmg': return `+${mn(amount)} de daño`;
    case 'cd': return `+${su(amount * 100)} de Celeridad`;
    case 'cast': return `+${su(amount * 100)} de rapidez de casteo`;
    case 'area': return `+${mn(amount)} de área`;
    case 'reach': return `+${mn(amount)} de alcance cuerpo a cuerpo`;
    case 'count': return `+${su(amount)} ${nw(noun, amount)}`;
    case 'targets': return `+${su(amount)} ${nw('objetivo', amount)}`;
    case 'pierce': return `+${mn(amount)} de perforación`;
    case 'projSpeed': return `+${mn(amount)} de velocidad de proyectil`;
    case 'orbitSpeed': return `+${mn(amount)} de velocidad de giro`;
    case 'moveSpeed': return amount < 0
      ? `-${mn(-amount)} de velocidad de movimiento`
      : `+${mn(amount)} de velocidad de movimiento`;
    case 'duration': return `+${mn(amount)} de duración`;
    case 'splash': return `+${mn(amount)} de salpicadura`;
    case 'cone': return `golpe en cono (${mn(amount)} del daño a los demás)`;
    default: return `+${mn(amount)} ${aspect}`;
  }
}

/** 升級片段（對應 bundle 的 upgrade part）。 */
export interface UpgradeTextPart {
  readonly aspect: string;
  readonly amount: number;
  readonly parts?: readonly UpgradeTextPart[];
  readonly text?: string;
}

/** 翻譯函式（預設恆等）。原作 `gu(t,e,a){return ga(pP(t,e,a))}` 先翻譯單一數值句子。 */
export type UpgradeTextTranslator = (text: string) => string;

/** 單一片段 → 翻譯後的字串（原作 `zd` 呼叫 `gu`；`speed` 對應 projSpeed 名詞）。 */
export function zd(
  part: UpgradeTextPart,
  noun = 'projSpeed',
  note = '',
  translate: UpgradeTextTranslator = (text) => text,
  countUnit: SkillCountUnit = 'proyectil',
): string {
  if (part.parts) return part.parts.map((p) => zd(p, noun, note, translate, countUnit)).join(' + ');
  if (part.aspect === 'effect') return translate(part.text ?? 'Efecto más fuerte');
  if (part.aspect === 'duration' && note) return translate(`${pP('duration', part.amount)} ${note}`);
  return translate(pP(part.aspect === 'speed' ? noun : part.aspect, part.amount, countUnit));
}

/** 依當前值與遞減產生「舊值 → 新值」說明行（原作 `FU`；先翻譯單句再換數字）。 */
export function FU(
  part: UpgradeTextPart,
  amountResolver: (aspect: string) => [number, number],
  noun = 'projSpeed',
  note = '',
  translate: UpgradeTextTranslator = (text) => text,
  countUnit: SkillCountUnit = 'proyectil',
): string {
  if (part.parts) return part.parts.map((p) => FU(p, amountResolver, noun, note, translate, countUnit)).join(' + ');
  if (part.aspect === 'effect') return zd(part, noun, note, translate, countUnit);
  const [current, base] = amountResolver(part.aspect);
  const oldValue = base + Xb(part.aspect, current);
  const newValue = base + Xb(part.aspect, current + part.amount);
  const newText = zd({ ...part, amount: newValue }, noun, note, translate, countUnit);
  const oldText = zd({ ...part, amount: oldValue }, noun, note, translate, countUnit);
  const oldNumber = oldText.match(NUMBER_PATTERN)?.[0];
  return oldNumber ? newText.replace(NUMBER_PATTERN, (u) => `${oldNumber} → ${u}`) : newText;
}
