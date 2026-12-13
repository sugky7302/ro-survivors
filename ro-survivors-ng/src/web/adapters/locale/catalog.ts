/** 多層譯文使用的插值參數。 */
export type TranslationArgs = Readonly<Record<string, string | number>>;
/** 依 key 查詢譯文並代入參數。 */
export type Translator = (key: string, args?: TranslationArgs) => string;

/** 代入有定義的參數並保留尚未提供的佔位符。 */
export function formatTranslation(text: string, args?: TranslationArgs): string {
  return args
    ? text.replace(/\{([\p{L}\p{N}_]+)\}/gu, (placeholder, name: string) =>
        Object.hasOwn(args, name) ? String(args[name]) : placeholder,
      )
    : text;
}
