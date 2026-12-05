import type { Locale } from '@shared/lib/i18n';
import type { StoragePort } from '@shared/lib/storage';
import { NEWS_REVISION } from './data/revision';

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

export function publicationLocale(locale: Locale): 'es' | 'en' | 'zh-TW' {
  return locale === 'es' || locale === 'zh-TW' ? locale : 'en';
}

export async function loadNews(locale: Locale): Promise<readonly ReleaseNote[]> {
  switch (publicationLocale(locale)) {
    case 'es':
      return (await import('./data/es.data')).releases;
    case 'zh-TW':
      return (await import('./data/zh-tw.data')).releases;
    case 'en':
      return (await import('./data/en.data')).releases;
  }
}
