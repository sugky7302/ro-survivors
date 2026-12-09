#!/usr/bin/env node
/** 列出公告候選提交。發布文字須另在各語系資料中編輯。 */
import { calculateReleases, readRewriteHistory } from './version-history.mjs';

const releases = calculateReleases(readRewriteHistory(new URL('..', import.meta.url)));
for (const { date, version, candidates } of releases) {
  console.log(`## ${date} · v${version}`);
  for (const { hash, subject } of candidates) console.log(`- ${hash} ${subject}`);
  console.log('');
}
