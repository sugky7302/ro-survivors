/** 使用瀏覽器與 Node 的結構化複製。僅在本模組宣告，避免核心引用 DOM 型別。 */
declare function structuredClone<T>(value: T): T;

/** 隔離入場裝備與快照中的可變資料。呼叫端只能傳入支援結構化複製的值。 */
export function cloneRunData<T>(value: T): T {
  return structuredClone(value);
}
