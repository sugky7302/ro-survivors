const scope = new URL(self.registration.scope);
const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(scope.hostname);
const version = new URL(self.location.href).searchParams.get('v') ?? 'local';
const namespace = 'ro-' + encodeURIComponent(scope.pathname);
const shellName = namespace + '-shell-' + version;
const assetsName = namespace + '-assets-' + version;
const shellEntry = new URL('index.html', scope).href;
const assetRoot = new URL('assets/', scope).href;
const hdRoot = new URL('hd/', scope).href;
const splashRoot = new URL('splash/', scope).href;
const showcaseRoot = new URL('showcase/', scope).href;
const fontRoot = new URL('fonts/', scope).href;
const fontStylesheet = new URL('fonts.css', fontRoot).href;
const localeRoot = new URL('locales/', scope).href;
const localeIndex = new URL('index.json', localeRoot).href;
const localeFolders = ['zh-tw', 'en-us', 'es-es', 'pt-br', 'ja-jp'];
// 不依賴 activate 留在記憶體中的索引。瀏覽器隨時可重新啟動 worker。
const worldArt = new Set(['world/midgard.jpg', 'assets/stages/louyang.jpg'].map(path => new URL(path, scope).href));
const shellFiles = new Set([shellEntry]);
const appRoute = /^(?:characters|town|battle|training-ground|talents|credits|legal)?\/?$/;
let warming;

const urlInScope = (url) => url.origin === scope.origin && url.pathname.startsWith(scope.pathname);

/** 判斷分頁是否正在此遊戲範圍的戰鬥路由。 */
function isBattleClient(url) {
  return urlInScope(url) && /^battle(?:\/|$)/.test(url.pathname.slice(scope.pathname.length));
}

/** 等待舊版戰鬥離開，讓舊 worker 持續提供該局所需的建置檔案。 */
async function skipRetirementWaitingWhenSafe() {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  if (clients.some((client) => isBattleClient(new URL(client.url)))) return false;
  await self.skipWaiting();
  return true;
}

/** 清除本機舊版快取並讓安全畫面重新載入伺服器上的遊戲。 */
async function retireLocalWorker() {
  await self.registration.unregister();
  await Promise.all((await caches.keys())
    .filter((name) => name === namespace + '-fonts'
      || name.startsWith(namespace + '-shell-') || name.startsWith(namespace + '-assets-'))
    .map((name) => caches.delete(name)));
  const clients = await self.clients.matchAll();
  await Promise.allSettled(clients.map((client) => {
    const url = new URL(client.url);
    if (urlInScope(url) && appRoute.test(url.pathname.slice(scope.pathname.length)) && !isBattleClient(url)) {
      return client.navigate(client.url);
    }
  }));
}

async function report(progress) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  for (const client of clients) {
    if (urlInScope(new URL(client.url))) client.postMessage({ t: 'sw-progress', p: progress });
  }
}

/** 預先下載應用程式殼、五個語系與延遲載入的程式檔。 */
async function precache() {
  const cache = await caches.open(shellName);
  const pending = [shellEntry, localeIndex, ...worldArt, ...[
    'app-manifest.json', 'favicon.ico', 'app-icons/app-ro-192.png', 'app-icons/app-ro-512.png',
    'app-icons/app-ro-maskable-512.png', 'app-icons/app-ro-apple-180.png',
  ].map((path) => new URL(path, scope).href)];
  const seen = new Set(pending);
  let bytes = 0;
  let lastReport = 0;
  let progress = 0;
  for (let i = 0; i < pending.length; i++) {
    const url = pending[i];
    const response = await fetch(url, { cache: 'reload' });
    if (!response.ok) throw new Error('Invalid shell response: ' + url);
    const mime = response.headers.get('content-type') ?? '';
    if ((url.startsWith(localeRoot) && !/\bapplication\/json\b/.test(mime))
      || (url.endsWith('.js') && !/javascript/.test(mime)) || (url.endsWith('.css') && !/text\/css/.test(mime))) {
      throw new Error('Invalid shell resource type: ' + url);
    }
    const blob = await response.clone().blob();
    bytes += blob.size;
    if (url === localeIndex) {
      const index = JSON.parse(await blob.text());
      const files = Object.values(index).flat();
      for (const file of files) {
        if (typeof file !== 'string' || !/^[a-z][A-Za-z0-9]*(?:\/[A-Za-z0-9]+)?\.json$/.test(file)) {
          throw new Error('Invalid locale path in ' + url);
        }
        for (const locale of localeFolders) pending.push(new URL(locale + '/' + file, localeRoot).href);
      }
    }
    if (url === shellEntry || url === fontStylesheet || url.endsWith('.js')) {
      const source = await blob.text();
      const paths = url === shellEntry
        ? source.matchAll(/(?:src|href)=["']([^"']+\.(?:m?js|css))["']/g)
        : url === fontStylesheet
          ? source.matchAll(/url\(\s*["']?([\w-]+\.woff2)["']?\s*\)/g)
          : source.matchAll(/["'\x60](\.\/chunk-[\w-]+\.js)["'\x60]/g);
      for (const [, path] of paths) {
        const child = new URL(path, url);
        if (!urlInScope(child) || seen.has(child.href)) continue;
        seen.add(child.href);
        pending.push(child.href);
      }
    }
    await cache.put(url, response);
    const now = Date.now();
    if (now - lastReport >= 100) {
      lastReport = now;
      progress = Math.max(progress, bytes / (bytes + (pending.length - i) * 65536));
      await report(progress);
    }
  }
  await report(1);
}

self.addEventListener('install', (event) => {
  if (localPreview) {
    event.waitUntil(skipRetirementWaitingWhenSafe());
    return;
  }
  event.waitUntil(precache().catch(async (error) => {
    await caches.delete(shellName);
    throw error;
  }));
});

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  if (localPreview) {
    await retireLocalWorker();
    return;
  }
  // Carry forward assets already downloaded by the player.
  const assets = await caches.open(assetsName);
  for (const name of await caches.keys()) {
    if (name.startsWith(namespace + '-assets-') && name !== assetsName) {
      const old = await caches.open(name);
      for (const request of await old.keys()) {
        const response = await old.match(request);
        if (response && !(await assets.match(request))) await assets.put(request, response);
      }
      await caches.delete(name);
    }
    if (name.startsWith(namespace + '-shell-') && name !== shellName) await caches.delete(name);
    if (name === namespace + '-fonts') await caches.delete(name);
  }
  const shell = await caches.open(shellName);
  for (const request of await shell.keys()) shellFiles.add(request.url);
  await self.clients.claim();
})()));

function warmable(url) {
  return url.origin === scope.origin && url.href.startsWith(assetRoot) && !url.search && !url.hash;
}

async function warm(urls, signal) {
  const cache = await caches.open(assetsName);
  const queue = [...urls.slice(0, 400)];
  const seen = new Set();
  for (let i = 0; i < queue.length && !signal.aborted; i++) {
    let url;
    try { url = new URL(queue[i], scope); } catch { continue; }
    if (!warmable(url) || seen.has(url.href)) continue;
    seen.add(url.href);
    try {
      const response = await cache.match(url.href) ?? await fetch(url, { signal });
      if (!response.ok || signal.aborted || (response.headers.get('content-type') ?? '').startsWith('text/html')) continue;
      if (url.pathname.endsWith('/map.json') || url.pathname.endsWith('/models.json')) {
        const metadata = await response.clone().json();
        const files = url.pathname.endsWith('/map.json')
          ? [...Object.values(metadata), metadata.collision?.file, metadata.models ? 'models.bin' : null]
          : [...(metadata.textures ?? []), ...Array.from({ length: Math.min(metadata.water?.frames ?? 0, 64) },
              (_, index) => 'water/w' + index + '.jpg')];
        for (const value of files) {
          if (typeof value !== 'string' || !/\.(?:bin|png|jpe?g|webp|json)$/.test(value)) continue;
          const child = new URL(value, url);
          if (warmable(child)) queue.push(child.href);
        }
      }
      if (!signal.aborted) await cache.put(url.href, response);
    } catch {
      // A failed resource can be requested again on demand.
    }
  }
}

self.addEventListener('message', (event) => {
  if (!event.source?.url || !urlInScope(new URL(event.source.url))) return;
  const data = event.data;
  if (localPreview) {
    if (data === 'skip-waiting') {
      event.waitUntil((async () => {
        if (!await skipRetirementWaitingWhenSafe()) event.source.postMessage({ t: 'sw-update-blocked' });
      })());
    }
    return;
  }
  if (data === 'skip-waiting') {
    event.waitUntil((async () => {
      const clients = await self.clients.matchAll({ includeUncontrolled: true });
      const battleOpen = clients.some((client) => isBattleClient(new URL(client.url)));
      if (battleOpen) event.source.postMessage({ t: 'sw-update-blocked' });
      else await self.skipWaiting();
    })());
  }
  if (data?.t === 'warm-stop') warming?.abort();
  if (data?.t === 'warm' && Array.isArray(data.urls)) {
    warming?.abort();
    warming = new AbortController();
    event.waitUntil(warm(data.urls, warming.signal));
  }
});

async function cacheFetch(name, request, networkFirst = false) {
  const cache = await caches.open(name);
  const cached = await cache.match(request);
  if (!networkFirst && cached) return cached;
  try {
    const response = await fetch(request);
    if (!response.ok && cached) return cached;
    if (response.ok && !(response.headers.get('content-type') ?? '').startsWith('text/html')) {
      await cache.put(request, response.clone()).catch(() => undefined);
    }
    return response;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}

/** 依需求快取完整展示素材，並用完整短片回應瀏覽器的單段 Range 請求。 */
async function showcaseFetch(url, range) {
  const response = await cacheFetch(assetsName, url.href);
  const bounds = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
  if (!response.ok || !url.pathname.endsWith('.webm') || !bounds || (!bounds[1] && !bounds[2])) return response;

  const body = await response.arrayBuffer();
  const length = body.byteLength;
  const start = bounds[1] ? Number(bounds[1]) : Math.max(0, length - Number(bounds[2]));
  const end = bounds[1] && bounds[2] ? Math.min(length - 1, Number(bounds[2])) : length - 1;
  if (start >= length || end < start) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + length } });
  }
  return new Response(body.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': 'video/webm',
    'Content-Length': String(end - start + 1),
    'Content-Range': 'bytes ' + start + '-' + end + '/' + length,
    'Accept-Ranges': 'bytes',
  } });
}

self.addEventListener('fetch', (event) => {
  if (localPreview) return;
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!urlInScope(url)) return;
  // 更新檢查以最新入口計算版本。若回傳舊殼，兩版可能共用快取名稱。
  if (request.cache === 'no-store' && url.href === shellEntry) return;
  const range = request.headers.get('range');
  if (url.href.startsWith(showcaseRoot) && /\.(?:webp|webm)$/.test(url.pathname)) {
    event.respondWith(showcaseFetch(url, range));
    return;
  }
  if (range) return;
  if (request.mode === 'navigate' && appRoute.test(url.pathname.slice(scope.pathname.length))) {
    event.respondWith(caches.open(shellName).then(async (cache) => await cache.match(shellEntry) ?? fetch(request)));
  } else if (worldArt.has(url.href) || /^expansion\/maps\/[a-z0-9_]+\/minimap\.png$/.test(url.pathname.slice(scope.pathname.length))) {
    event.respondWith(cacheFetch(shellName, request));
  } else if (url.href.startsWith(hdRoot) && url.pathname.endsWith('.webp')) {
    // 版本包含在圖示路徑中。只快取畫面已要求的圖示，不加入啟動預載。
    event.respondWith(cacheFetch(assetsName, request));
  } else if (url.href.startsWith(assetRoot)) {
    const index = url.pathname.endsWith('/assets/manifest.json') ||
      url.pathname.endsWith('/assets/personal-cosmetics/catalog.json');
    event.respondWith(cacheFetch(assetsName, request, index));
  } else if (url.href.startsWith(splashRoot)) {
    event.respondWith(cacheFetch(assetsName, request, true));
  } else if (url.href === fontStylesheet || (url.href.startsWith(fontRoot) && url.pathname.endsWith('.woff2'))) {
    event.respondWith(cacheFetch(shellName, request));
  } else if (shellFiles.has(url.href) || /\.(?:js|css|ico|png|json)$/.test(url.pathname)) {
    event.respondWith(caches.open(shellName).then(async (cache) => await cache.match(request) ?? fetch(request)));
  }
});
