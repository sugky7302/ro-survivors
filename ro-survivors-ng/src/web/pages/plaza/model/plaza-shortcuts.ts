export const PlazaShortcutAction = {
  Character: 'character',
  Switch: 'switch',
  Options: 'options',
  Interact: 'interact',
} as const;

/** 廣場快捷按鈕可觸發的頁面操作。 */
export type PlazaShortcutAction = (typeof PlazaShortcutAction)[keyof typeof PlazaShortcutAction];

export interface PlazaShortcutContext {
  readonly key: string;
  readonly repeat?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  readonly target: EventTarget | null;
  readonly dialogOpen: boolean;
  readonly hasNearNpc: boolean;
}

const NON_TEXT_INPUT_TYPES = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset']);

/**
 * 判斷事件目標是否為可編輯輸入元件（焦點在輸入框時不觸發廣場快捷鍵）。
 * 對齊原作 `target?.tagName === 'INPUT' && target.type !== 'checkbox' && target.type !== 'range'`，
 * 並涵蓋 textarea、select 與 contenteditable。
 */
export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as Partial<HTMLElement & HTMLInputElement>;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = typeof el.type === 'string' ? el.type.toLowerCase() : 'text';
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return Boolean(el.isContentEditable);
}

function isNonPromptInteractiveElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as Partial<HTMLElement>;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag !== 'BUTTON' && tag !== 'A') return false;
  return el.id !== 'lobby-prompt';
}

/** 依鍵盤事件與廣場狀態決定應執行的快捷鍵動作；不應觸發時回傳 null。 */
export function resolvePlazaShortcut(ctx: PlazaShortcutContext): PlazaShortcutAction | null {
  if (ctx.repeat || ctx.dialogOpen || isEditableEventTarget(ctx.target)) return null;
  if (ctx.key === 'Escape') return 'options';
  if (ctx.ctrlKey || ctx.metaKey || ctx.altKey) return null;

  const lower = ctx.key.toLowerCase();
  if (lower === 'c') return 'character';
  if (lower === 'x') return 'switch';
  if ((lower === ' ' || lower === 'enter') && ctx.hasNearNpc && !isNonPromptInteractiveElement(ctx.target)) {
    return 'interact';
  }
  return null;
}
