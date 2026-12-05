import { signal } from '@angular/core';

const revision = signal(0);
export const progressRevision = revision.asReadonly();

export function notifyProgressReplaced(): void {
  revision.update((value) => value + 1);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new window.Event('ro-save-replaced'));
  }
}
