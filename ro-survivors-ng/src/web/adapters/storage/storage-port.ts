/** 提供同步字串儲存。當瀏覽器拒絕存取時，呼叫端決定是否略過錯誤。 */
export interface StoragePort {
  /** 列出目前可見的鍵，供備份篩選使用。 */
  keys(): readonly string[];
  /** 找不到指定的鍵時回傳 null。 */
  read(key: string): string | null;
  /** 覆寫指定的鍵。儲存空間不足時回報錯誤。 */
  write(key: string, value: string): void;
  /** 刪除指定的鍵。鍵不存在時不影響其他資料。 */
  remove(key: string): void;
}
