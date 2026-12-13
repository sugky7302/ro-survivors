// 來源：原作 sw.js 的 { t: 'sw-progress', p } 訊息。
export function serviceWorkerProgress(message: unknown): number | null {
  if (
    !message ||
    typeof message !== 'object' ||
    !('t' in message) ||
    message.t !== 'sw-progress' ||
    !('p' in message) ||
    typeof message.p !== 'number' ||
    !Number.isFinite(message.p)
  )
    return null;
  return Math.round(Math.max(0, Math.min(1, message.p)) * 100);
}
