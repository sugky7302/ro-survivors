import { loadLocaleDomain, type Locale, type LocaleCatalog } from '@web/adapters/locale';
import type { StoragePort } from '@web/adapters/storage';
import catalogIndex from '../data/changelog-index.data.json';
import type { ChangelogIndex } from '../changelog-index.schema';

/** 可在公告視窗分頁顯示的發布紀錄。HTML 交給 Angular 清理。 */
export interface ReleaseNote {
  /** 版本索引中的識別碼。 */
  readonly id: string;
  readonly title: string;
  readonly tab: string;
  readonly html: string;
}

const PublicationLocale = {
  Es: 'es',
  En: 'en',
  ZhTW: 'zh-TW',
} as const;

/** 有獨立發布原稿的公告語系。 */
type PublicationLocale = (typeof PublicationLocale)[keyof typeof PublicationLocale];

/** 結構化公告包含排序後的變更，並保留各變更的顯示標籤。 */
interface StructuredRelease {
  readonly version: string;
  readonly date: string;
  readonly changes: readonly string[];
  /** 移植來源說明，顯示在該版公告最上方。 */
  readonly origin?: string;
}

const releaseIndex: ChangelogIndex = catalogIndex;
const NEWS_SEEN_KEY = 'ro-survivors.news-seen';

/** 單機版自己的版本公告識別碼，依發布順序由新到舊。 */
export const NG_RELEASE_IDS: readonly string[] = releaseIndex.ng;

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
    origin: typeof release['origin'] === 'string' ? release['origin'] : undefined,
  };
}

const ORIGIN_HOST = 'www.ro-survivors.com';

/** 將移植來源說明中的網址轉成另開分頁的安全連結。 */
function renderOrigin(origin: string): string {
  const link = `<a href="https://${ORIGIN_HOST}" target="_blank" rel="noopener noreferrer">${ORIGIN_HOST}</a>`;
  return `<p>${escapeHtml(origin).replace(ORIGIN_HOST, link)}</p>`;
}

/** 依版本索引的順序渲染公告。 */
function releaseNotes(catalog: LocaleCatalog): readonly ReleaseNote[] {
  const heading = escapeHtml(readText(catalog, 'heading'));
  const group = readGroup(catalog, 'ngReleases');
  return releaseIndex.ng.map((id) => {
    const release = readRelease(group, id);
    const origin = release.origin ? renderOrigin(release.origin) : '';
    return {
      id,
      title: release.date ? `${release.version} — ${release.date}` : release.version,
      tab: release.version,
      html: `${origin}<h3>${heading}</h3><ul>${release.changes.map(renderStandaloneChange).join('')}</ul>`,
    };
  });
}

/** 取得公告原稿的語系。日文及巴葡依公告發布規則顯示英文。 */
export function publicationLocale(locale: Locale): PublicationLocale {
  return locale === PublicationLocale.Es || locale === PublicationLocale.ZhTW ? locale : PublicationLocale.En;
}

/** 依公告發布語系延遲載入完整紀錄。版本順序由版本索引決定。 */
export async function loadNews(locale: Locale): Promise<readonly ReleaseNote[]> {
  const catalog = await loadLocaleDomain(publicationLocale(locale), 'changelog');
  return releaseNotes(readGroup(catalog, 'standalone'));
}
