import { ForgeQuality, getEquipmentById, isRelicItem } from '@entities/item';

const ITEM_QUALITIES = {
  poor: ForgeQuality.Poor, common: ForgeQuality.Common, uncommon: ForgeQuality.Uncommon, rare: ForgeQuality.Rare,
  epic: ForgeQuality.Epic, legendary: ForgeQuality.Legendary, artifact: ForgeQuality.Artifact,
} as const;

/** 可指定給新裝備的品質。沿用既有指令的英文名稱與索引。 */
type CheatItemQuality = (typeof ITEM_QUALITIES)[keyof typeof ITEM_QUALITIES];

/** 指令處理器接受的屬性名稱。 */
export type CheatStat = 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk';

/** 通過參數驗證後交給當前戰鬥的指令。 */
export type CheatCommand =
  | { readonly kind: 'hp' | 'god' | 'kill' | 'boss' | 'levelup' | 'chest' }
  | { readonly kind: 'lv' | 'exp' | 'zeny' | 'time' | 'speed' | 'crit' | 'double' | 'card'; readonly amount: number }
  | { readonly kind: 'spawn'; readonly id: string; readonly count: number; readonly variant?: 'elite' | 'boss' }
  | { readonly kind: 'skill'; readonly id: string; readonly level: number }
  | { readonly kind: 'item'; readonly id: number; readonly count: number; readonly quality?: CheatItemQuality; readonly knownMaterial?: true }
  | { readonly kind: 'stat'; readonly stat: CheatStat; readonly amount: number };

/** 區分本機說明、可執行命令和可翻譯的輸入錯誤。 */
export type CheatParseResult = { readonly kind: 'help' }
  | { readonly kind: 'command'; readonly command: CheatCommand }
  | { readonly kind: 'disabled' }
  | { readonly kind: 'unknown'; readonly name: string }
  | { readonly kind: 'usage'; readonly usage: string };

export const CHEAT_USAGE = {
  help: '/help', lv: '/lv <n>', exp: '/exp <n>', zeny: '/zeny <n>', hp: '/hp', god: '/god', kill: '/kill',
  spawn: '/spawn <monsterId> [count] [elite|boss]', boss: '/boss', skill: '/skill <skillId> [level]',
  item: '/item <itemId> [count] [quality]', card: '/card <cardId>', stat: '/stat <str|agi|vit|int|dex|luk> <n>',
  time: '/time <mm:ss>', speed: '/speed <x>', levelup: '/levelup', chest: '/chest',
  crit: '/crit <%>', double: '/double <%>',
} as const;

const LIMITS = { lv: [1, 999], exp: [1, 1_000_000], zeny: [0, 1_000_000_000], card: [1, 1_000_000] } as const;
const ATTRIBUTES: ReadonlySet<string> = new Set(['str', 'agi', 'vit', 'int', 'dex', 'luk']);
const identifier = /^[a-z][a-z0-9_]{0,63}$/;

/** 驗證十進位整數與上限，避免使用指數表示法或非預期型別。 */
function boundedInt(token: string | undefined, min: number, max: number): number | undefined {
  if (!token || !/^\d+$/.test(token)) return undefined;
  const value = Number(token);
  return value >= min && value <= max ? value : undefined;
}

/** 將品質名稱或十進位索引轉成裝備品質。 */
function parseItemQuality(token: string): CheatItemQuality | undefined {
  if (Object.hasOwn(ITEM_QUALITIES, token)) return ITEM_QUALITIES[token as keyof typeof ITEM_QUALITIES];
  return Object.values(ITEM_QUALITIES).find((quality) => String(quality) === token);
}

/** 分析指令名稱與參數。停用時所有斜線輸入都回覆同一狀態。 */
export function parseCheatCommand(text: string, enabled: boolean): CheatParseResult {
  if (!enabled) return { kind: 'disabled' };
  const [name = '', ...args] = text.trim().slice(1).toLowerCase().split(/\s+/);
  if (!Object.hasOwn(CHEAT_USAGE, name)) return { kind: 'unknown', name };
  const key = name as keyof typeof CHEAT_USAGE;
  const [a, b, c] = args;
  const usage = { kind: 'usage', usage: CHEAT_USAGE[key] } as const;
  let command: CheatCommand | undefined;
  switch (key) {
    case 'help': return args.length ? usage : { kind: 'help' };
    case 'hp': case 'god': case 'kill': case 'boss': case 'levelup': case 'chest':
      if (!args.length) command = { kind: key };
      break;
    case 'lv': case 'exp': case 'zeny': case 'card': {
      const [min, max] = LIMITS[key];
      const amount = boundedInt(a, min, max);
      if (args.length === 1 && amount !== undefined) command = { kind: key, amount };
      break;
    }
    case 'skill': {
      const level = boundedInt(b ?? '1', 1, 5);
      if (a && identifier.test(a) && args.length <= 2 && level !== undefined) command = { kind: key, id: a, level };
      break;
    }
    case 'item': {
      const id = boundedInt(a, 1, 1_000_000);
      const count = boundedInt(b ?? '1', 1, 100);
      if (id === undefined || count === undefined || args.length > 3) break;
      const quality = c === undefined ? undefined : parseItemQuality(c);
      if (c !== undefined && (quality === undefined || !getEquipmentById(id))) break;
      if (quality === ForgeQuality.Artifact && !isRelicItem(id)) break;
      command = { kind: key, id, count, ...(quality !== undefined && { quality }) };
      break;
    }
    case 'spawn': {
      const variant = c ?? (b === 'elite' || b === 'boss' ? b : undefined);
      const count = boundedInt(b === variant || !b ? '1' : b, 1, 300);
      if (a && identifier.test(a) && args.length <= 3 && !(c && (b === 'elite' || b === 'boss')) && count !== undefined &&
          (variant === undefined || variant === 'elite' || variant === 'boss')) command = { kind: key, id: a, count, variant };
      break;
    }
    case 'stat': {
      const amount = boundedInt(b, 0, 999);
      if (a && ATTRIBUTES.has(a) && args.length === 2 && amount !== undefined) command = { kind: key, stat: a as CheatStat, amount };
      break;
    }
    case 'time': {
      const time = a?.match(/^(\d{1,3}):([0-5]\d)$/);
      if (time && args.length === 1) command = { kind: key, amount: Number(time[1]) * 60 + Number(time[2]) };
      break;
    }
    case 'speed': {
      const amount = Number(a?.match(/^(\d+(?:\.\d{1,2})?)x?$/)?.[1]);
      if (amount >= 0.25 && amount <= 8 && args.length === 1) command = { kind: key, amount };
      break;
    }
    case 'crit': case 'double': {
      const amount = boundedInt(a?.replace(/%$/, ''), 0, 1000);
      if (amount !== undefined && args.length === 1) command = { kind: key, amount };
      break;
    }
  }
  return command ? { kind: 'command', command } : usage;
}
