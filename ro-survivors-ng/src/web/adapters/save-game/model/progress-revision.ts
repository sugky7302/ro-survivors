import { signal } from '@angular/core';

const revision = signal(0);
export const progressRevision = revision.asReadonly();

/** 在進度替換後通知訂閱端重新讀取。 */
export function notifyProgressReplaced(): void {
  revision.update((value) => value + 1);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new window.Event('ro-save-replaced'));
  }
}
