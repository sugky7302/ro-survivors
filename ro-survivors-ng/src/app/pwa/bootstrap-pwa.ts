import { DOCUMENT, inject, isDevMode } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { PwaChannel } from '@shared/lib/pwa';

export function bootstrapPwa(): void {
  if (isDevMode()) return;
  const document = inject(DOCUMENT);
  const router = inject(Router);
  const pwa = inject(PwaChannel);
  router.events.subscribe((event) => {
    if (event instanceof NavigationEnd) pwa.navigationChanged();
  });
  void pwa.start(new URL(document.baseURI), () => !/^\/battle(?:[/?#]|$)/.test(router.url));
}
