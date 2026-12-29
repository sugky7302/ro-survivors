/** 只在應用程式啟動時讀取一次。路由跳轉後仍沿用同一分頁的試玩設定。 */
function trialMode(): 'on' | 'v2' | 'off' | null {
  const mode = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('trial');
  return mode === 'on' || mode === 'v2' || mode === 'off' ? mode : null;
}

export const FIRST_RUN_MODE = trialMode();
