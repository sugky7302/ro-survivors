#!/usr/bin/env node
/**
 * 在 build / start / test 前產生 src/app/build-info.generated.ts，
 * 寫入建置時間 ISO 字串與本專案目前的短 commit hash（取不到 git 時回退為 'dev'）。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outPath = path.join(rootDir, 'src/app/build-info.generated.ts');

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

const date = new Date().toISOString();
const content = [
  '// 由 scripts/write-build-info.mjs 自動產生，請勿手動編輯。',
  "import type { AppBuildInfo } from '@shared/ui';",
  '',
  'export const APP_BUILD: AppBuildInfo = {',
  `  date: ${JSON.stringify(date)},`,
  `  commit: ${JSON.stringify(commit)},`,
  '};',
  '',
].join('\n');

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, content, 'utf8');
console.log(`[build-info] 已寫入 ${path.relative(rootDir, outPath)}（${date} · ${commit}）`);
