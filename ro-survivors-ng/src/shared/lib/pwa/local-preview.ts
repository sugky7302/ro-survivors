const gitSha = /^[a-f\d]{4,64}$/i;

/** 判斷主機是否屬於本機試玩版。hostname 可含 IPv6 方括號。 */
export function isLocalPreviewHost(hostname: string): boolean {
  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname.toLowerCase());
}

/** 比對有效的 Git SHA。回傳 null 代表這次版本資訊無法判讀。 */
export function previewBuildChanged(commit: string, info: unknown): boolean | null {
  if (!gitSha.test(commit) || typeof info !== 'object' || info === null || !('commit' in info)) return null;
  const next = info.commit;
  if (typeof next !== 'string' || !gitSha.test(next)) return null;
  return next.toLowerCase() !== commit.toLowerCase();
}

/** 移除目前範圍的遊戲 worker 與快取。若已解除註冊，回傳 true 以便重整受控制的頁面。 */
export async function clearLocalPreviewWorker(view: Window, base: URL): Promise<boolean> {
  let unregistered = false;
  try {
    const registration = await view.navigator.serviceWorker?.getRegistration(base.href);
    const script = registration?.active ?? registration?.waiting ?? registration?.installing;
    if (registration?.scope === base.href && script) {
      const scriptUrl = new URL(script.scriptURL);
      const expected = new URL('sw.js', base);
      if (scriptUrl.origin === expected.origin && scriptUrl.pathname === expected.pathname) {
        unregistered = await registration.unregister();
      }
    }
  } catch {
    // 瀏覽器限制 worker API 時仍允許試玩版檢查更新。
  }
  try {
    const namespace = 'ro-' + encodeURIComponent(base.pathname);
    const names = await view.caches?.keys() ?? [];
    await Promise.all(names
      .filter((name) => name === namespace + '-fonts'
        || name.startsWith(namespace + '-shell-') || name.startsWith(namespace + '-assets-'))
      .map((name) => view.caches.delete(name)));
  } catch {
    // 瀏覽器限制快取 API 時仍可解除 worker 控制。
  }
  return unregistered;
}
