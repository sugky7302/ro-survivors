#!/usr/bin/env node
/**
 * 在 build / start / test 前產生應用程式與本機試玩版的版本資訊。
 * 歷史不完整時沿用最近一份已發布公告。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateReleases, readRewriteHistory } from './version-history.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outPath = path.join(rootDir, 'src/web/app/build-info.generated.ts');

let commit = 'dev';
try {
  const hash = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: rootDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  if (hash) commit = hash;
} catch {
  commit = 'dev';
}

let version;
try {
  version = calculateReleases(readRewriteHistory(rootDir)).at(-1).version;
} catch {
  const index = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/web/ui/read-changelog/data/changelog-index.data.json'), 'utf8'));
  const news = JSON.parse(fs.readFileSync(path.join(rootDir, 'public/locales/en-us/changelog/standalone.json'), 'utf8'));
  version = news.ngReleases[index.ng[0]].version;
}
const content = [
  '// 由 scripts/write-build-info.mjs 自動產生，請勿手動編輯。',
  "import type { AppBuildInfo } from '@web/ui/controls';",
  '',
  'export const APP_BUILD: AppBuildInfo = {',
  `  version: ${JSON.stringify(version)},`,
  `  commit: ${JSON.stringify(commit)},`,
  '};',
  '',
].join('\n');

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, content, 'utf8');
fs.writeFileSync(path.join(rootDir, 'public/build-info.json'), JSON.stringify({ commit, version }) + '\n', 'utf8');
console.log(`[build-info] 已寫入 ${path.relative(rootDir, outPath)}（v${version} · ${commit}）`);
