import enStandalone from '../../../../public/locales/en-us/changelog/standalone.json';
import esStandalone from '../../../../public/locales/es-es/changelog/standalone.json';
import zhStandalone from '../../../../public/locales/zh-tw/changelog/standalone.json';
import { loadLocaleDomain, type Locale, type LocaleCatalog } from '@shared/lib/i18n';
import type { StoragePort } from '@shared/lib/storage';
import catalogIndex from '../data/changelog-index.data.json';
import type { ChangelogIndex } from './changelog-index.schema';

/** 可在公告視窗分頁顯示的發布紀錄。HTML 交給 Angular 清理。 */
export interface ReleaseNote {
  readonly title: string;
  readonly tab: string;
  readonly html: string;
  readonly series: 'ng' | 'original';
}

/** 有獨立發布原稿的公告語系。 */
type PublicationLocale = 'es' | 'en' | 'zh-TW';

/** 結構化公告包含排序後的變更，並保留各變更的顯示標籤。 */
interface StructuredRelease {
  readonly version: string;
  readonly date: string;
  readonly changes: readonly string[];
}

const releaseIndex: ChangelogIndex = catalogIndex;
const NEWS_SEEN_KEY = 'ro-survivors.news-seen';
const previewCatalogs: Readonly<Record<PublicationLocale, LocaleCatalog>> = {
  es: esStandalone,
  en: enStandalone,
  'zh-TW': zhStandalone,
};

/** 以跨語系的版本識別碼檢查公告是否未讀。儲存空間不可用時隱藏提示。 */
export function hasUnreadNews(storage: StoragePort): boolean {
  try {
    return storage.read(NEWS_SEEN_KEY) !== releaseIndex.revision;
  } catch {
    return false;
  }
}

/** 開啟公告時記錄已讀版本。儲存失敗時仍可閱讀。 */
export function markNewsRead(storage: StoragePort): void {
  try {
    storage.write(NEWS_SEEN_KEY, releaseIndex.revision);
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

/** 將純文字插入元素內容時保留字面值。 */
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

/** 讀取公告目錄的子分組。目錄不完整時讓公告視窗顯示空白狀態。 */
function readGroup(catalog: LocaleCatalog, key: string): LocaleCatalog {
  const group = catalog[key];
  if (typeof group !== 'object' || group === null || Array.isArray(group)) {
    throw new Error(`更新紀錄缺少目錄 ${key}。`);
  }
  return group;
}

/** 讀取公告文字，保留發布時的空格和 HTML。空字串可用於無日期版本。 */
function readText(catalog: LocaleCatalog, key: string): string {
  const text = catalog[key];
  if (typeof text !== 'string') throw new Error(`更新紀錄缺少文字 ${key}。`);
  return text;
}

/** 讀取指定版本。每項變更以一開始的數字 key 維持顯示順序。 */
function readRelease(group: LocaleCatalog, id: string): StructuredRelease {
  const release = readGroup(group, id);
  const changes = readGroup(release, 'changes');
  return {
    version: readText(release, 'version'),
    date: readText(release, 'date'),
    changes: Object.keys(changes).map((key) => readText(changes, key)),
  };
}

/** 依版本索引渲染指定系列的公告，供完整更新紀錄使用。 */
function releaseNotes(catalog: LocaleCatalog, series: ReleaseNote['series']): readonly ReleaseNote[] {
  const heading = escapeHtml(readText(catalog, 'heading'));
  const index = series === 'ng' ? releaseIndex.ng : releaseIndex.standalone;
  const group = readGroup(catalog, series === 'ng' ? 'ngReleases' : 'releases');
  return index.map((id) => {
    const release = readRelease(group, id);
    return {
      title: release.date ? `${release.version} — ${release.date}` : release.version,
      tab: release.version,
      html: `<h3>${heading}</h3><ul>${release.changes.map(renderStandaloneChange).join('')}</ul>`,
      series,
    };
  });
}

/** 同步取用標題畫面的最新 NG 公告。版本索引指定最新的一則。 */
export function latestNgRelease(
  locale: Locale,
): {
  readonly version: string;
  readonly date: string;
  readonly changes: readonly { readonly topic: string; readonly text: string }[];
} | null {
  const [latest] = releaseIndex.ng;
  if (!latest) return null;
  const release = readRelease(readGroup(previewCatalogs[publicationLocale(locale)], 'ngReleases'), latest);
  return {
    version: release.version,
    date: release.date,
    changes: release.changes.map((change) => {
      const stripped = change.replace(/^\[([^\]]+)\]\s*/, '');
      // 西文與英文公告可用半形冒號分開主題和正文。
      const colon = stripped.search(/[：:]/);
      return colon > 0
        ? { topic: stripped.slice(0, colon + 1), text: stripped.slice(colon + 1) }
        : { topic: '', text: stripped };
    }),
  };
}

/** 取得公告原稿的語系。日文及巴葡依公告發布規則顯示英文。 */
export function publicationLocale(locale: Locale): PublicationLocale {
  return locale === 'es' || locale === 'zh-TW' ? locale : 'en';
}

/** 依公告發布語系延遲載入完整紀錄。版本順序由同一份索引決定。 */
export async function loadNews(locale: Locale): Promise<readonly ReleaseNote[]> {
  const catalog = await loadLocaleDomain(publicationLocale(locale), 'changelog');
  const standalone = readGroup(catalog, 'standalone');
  const archive = readGroup(catalog, 'archive');
  return [
    ...releaseNotes(standalone, 'ng'),
    ...releaseNotes(standalone, 'original'),
    ...releaseIndex.archive.map((id) => {
      const release = readGroup(archive, id);
      return {
        title: readText(release, 'title'),
        tab: readText(release, 'tab'),
        html: readText(release, 'html'),
        series: 'original' as const,
      };
    }),
  ];
}
