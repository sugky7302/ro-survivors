import { Injectable } from '@angular/core';
import { recentSnapshots, type SaveSnapshot } from '@game/inventory';

const storeName = 'snapshots';

/** 使用單機版獨立的 IndexedDB，避免原版將完整備份當作相容格式讀取。 */
@Injectable({ providedIn: 'root' })
export class SaveHistory {
  /** 在同一筆交易內讀取、去重及更新紀錄。只有交易提交後才可取代本機進度。 */
  recent(snapshot?: SaveSnapshot): Promise<readonly SaveSnapshot[]> {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('ro-survivors-ng.save-history.v1', 1);
      let blocked = false;
      open.onupgradeneeded = () => open.result.createObjectStore(storeName);
      open.onerror = () => reject(open.error);
      open.onblocked = () => {
        blocked = true;
        reject(new Error('存檔紀錄資料庫遭占用。'));
      };
      open.onsuccess = () => {
        const db = open.result;
        try {
          if (blocked) return;
          const tx = db.transaction(storeName, snapshot ? 'readwrite' : 'readonly', { durability: 'strict' });
          const store = tx.objectStore(storeName);
          const request = store.get('recent');
          let rows: SaveSnapshot[];
          tx.oncomplete = () => resolve(rows);
          tx.onabort = () => reject(tx.error ?? new Error('存檔紀錄交易中止。'));
          request.onsuccess = () => {
            try {
              rows = recentSnapshots(request.result, snapshot);
              if (snapshot) store.put(rows, 'recent');
            } catch {
              tx.abort();
            }
          };
        } catch (error) {
          reject(error);
        } finally {
          // 關閉連線時，已開始的交易仍會完成。
          db.close();
        }
      };
    });
  }
}
