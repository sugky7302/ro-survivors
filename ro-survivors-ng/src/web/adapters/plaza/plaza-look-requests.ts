import type { PlazaAppearance } from '@renderer';

/** 為一個據點保存最新的外觀請求，避免延遲的素材覆蓋換裝結果。 */
export class PlazaLookRequests {
  private current?: { readonly key: string; readonly ready: Promise<void> };
  private closed = false;

  /** 共用相同請求。必要素材缺失或讀取失敗時保留舊外觀並允許重試。 */
  request(
    key: string,
    load: () => Promise<PlazaAppearance | null>,
    apply: (appearance: PlazaAppearance) => void,
  ): Promise<void> {
    if (this.closed) return Promise.resolve();
    if (this.current?.key === key) return this.current.ready;
    const ready = load().catch(() => null).then(appearance => {
      if (this.current?.ready !== ready) return;
      if (appearance) apply(appearance);
      else this.current = undefined;
    });
    this.current = { key, ready };
    return ready;
  }

  /** 離場後忽略未完成的回應，也不再啟動載入。 */
  dispose(): void {
    this.closed = true;
    this.current = undefined;
  }
}
