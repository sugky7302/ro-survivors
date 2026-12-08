import type { Locale } from '@shared/lib/i18n';
import type { StoragePort } from '@shared/lib/storage';
import { NEWS_REVISION } from './data/revision';
import { standaloneReleases, type StandaloneRelease } from './data/standalone.data';

export interface ReleaseNote {
  readonly title: string;
  readonly tab: string;
  readonly html: string;
}

const NEWS_SEEN_KEY = 'ro-survivors.news-seen';

export function hasUnreadNews(storage: StoragePort): boolean {
  try {
    return storage.read(NEWS_SEEN_KEY) !== NEWS_REVISION;
  } catch {
    return false;
  }
}

export function markNewsRead(storage: StoragePort): void {
  try {
    storage.write(NEWS_SEEN_KEY, NEWS_REVISION);
  } catch {
    // 無法儲存時仍可閱讀新聞。
  }
}

/** 原作 `news-tag` 對應：來源字串的 `[標籤]` → 顏色分類（同原作 fV 表）。 */
const TAG_CLASS: Readonly<Record<string, string>> = {
  Nuevo: 'new', '新增': 'new', New: 'new',
  Cambio: 'change', '調整': 'change', Change: 'change',
  Mejora: 'better', '改善': 'better', Improvement: 'better',
  Arreglo: 'fix', '修正': 'fix', Fix: 'fix',
};

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** 原作 `gV()`：`[標籤] 內容` → 帶 news-tag 的 `<li>`。 */
export function renderStandaloneChange(change: string): string {
  const match = /^\[([^\]]+)\]\s*/.exec(change);
  if (!match) return `<li>${escapeHtml(change)}</li>`;
  const tag = match[1]!.trim();
  const cls = TAG_CLASS[tag] ?? 'other';
  return `<li><span class="news-tag tag-${cls}">${escapeHtml(tag)}</span> ${escapeHtml(change.slice(match[0].length))}</li>`;
}

/** 單機版公告 → 既有 `ReleaseNote` 形狀（標題為 `版本 — 日期`）。 */
export function standaloneReleaseNotes(locale: 'es' | 'en' | 'zh-TW'): readonly ReleaseNote[] {
  return (standaloneReleases[locale] ?? []).map((release) => ({
    title: release.date ? `${release.version} — ${release.date}` : release.version,
    tab: release.version,
    html: `<h3>${escapeHtml('Novedades de la versión')}</h3><ul>${release.changes
      .map(renderStandaloneChange)
      .join('')}</ul>`,
  }));
}

/** 標題畫面「今日更新」用的最新一版公告。 */
export function latestStandaloneRelease(
  locale: Locale,
): {
  readonly version: string;
  readonly date: string;
  readonly changes: readonly { readonly topic: string; readonly text: string }[];
} | null {
  const release = (standaloneReleases[publicationLocale(locale)] ?? [])[0] as StandaloneRelease | undefined;
  if (!release) return null;
  return {
    version: release.version,
    date: release.date,
    changes: release.changes.map((change) => {
      const stripped = change.replace(/^\[([^\]]+)\]\s*/, '');
      // 原作 `renderSplashRelease()`：把 `主題：內容` 的主題放在 <strong> 裡（原作只認全形「：」，
      // 這裡也接受半形「:」，讓西班牙文／英文公告同樣有粗體主題）。
      const colon = stripped.search(/[：:]/);
      return colon > 0
        ? { topic: stripped.slice(0, colon + 1), text: stripped.slice(colon + 1) }
        : { topic: '', text: stripped };
    }),
  };
}

export function publicationLocale(locale: Locale): 'es' | 'en' | 'zh-TW' {
  return locale === 'es' || locale === 'zh-TW' ? locale : 'en';
}

export async function loadNews(locale: Locale): Promise<readonly ReleaseNote[]> {
  const publication = publicationLocale(locale);
  const standalone = standaloneReleaseNotes(publication);
  switch (publication) {
    case 'es':
      return [...standalone, ...(await import('./data/es.data')).releases];
    case 'zh-TW':
      return [...standalone, ...(await import('./data/zh-tw.data')).releases];
    case 'en':
      return [...standalone, ...(await import('./data/en.data')).releases];
  }
}
