import { DOCUMENT, inject, isDevMode } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { APP_BUILD_INFO } from '@web/ui/controls';
import { isLocalPreviewHost, PwaChannel } from '@web/adapters/pwa';

/** 等候路由確認戰鬥已離開，再讓本機試玩版重新整理。 */
export function bootstrapPwa(): void {
  if (isDevMode()) return;
  const document = inject(DOCUMENT);
  const router = inject(Router);
  const pwa = inject(PwaChannel);
  const build = inject(APP_BUILD_INFO);
  const base = new URL(document.baseURI);
  const local = isLocalPreviewHost(base.hostname);
  const battleRoute = /^\/battle(?:[/?#]|$)/;
  router.events.subscribe((event) => {
    if (event instanceof NavigationEnd) pwa.navigationChanged();
  });
  void pwa.start(base, () => !battleRoute.test(router.url) && (!local ||
    (router.navigated && !battleRoute.test(router.currentNavigation()?.extractedUrl.toString() ?? ''))
  ), build.commit);
}
