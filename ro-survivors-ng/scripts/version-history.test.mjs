import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { calculateReleases, commitBump } from './version-history.mjs';

test('改號日固定為 0.6.0，之後依規則遞增', () => {
  const commit = (date, subject) => ({ date, hash: date, subject });
  const before = commit('2026-12-24', 'feat: 改號前');
  const versions = (...commits) => calculateReleases(commits).map(({ version }) => version);
  assert.deepEqual(versions(before), ['0.1.0', '0.2.0']);
  assert.deepEqual(versions(before, commit('2026-12-25', 'feat: 改號日')), ['0.1.0', '0.2.0', '0.6.0']);
  assert.deepEqual(
    versions(commit('2026-12-25', 'change: 改號日'), commit('2026-12-26', 'fix: 次日'), commit('2026-12-27', 'feat: 後續')),
    ['0.1.0', '0.6.0', '0.6.1', '0.7.0'],
  );
  assert.deepEqual(versions(before, commit('2026-12-26', 'fix: 改號日沒有提交')), ['0.1.0', '0.2.0', '0.6.1']);
});

test('依提交類型分類，並辨識相容性變更和有玩法影響的重構', () => {
  assert.equal(commitBump({ subject: 'feat(battle): 新功能' }), 'minor');
  for (const type of ['fix', 'change', 'perf']) {
    assert.equal(commitBump({ subject: `${type}(battle): 調整` }), 'patch');
  }
  for (const type of ['docs', 'test', 'chore', 'build', 'style', 'refactor']) {
    assert.equal(commitBump({ subject: `${type}(battle): 內部修改` }), 'none');
  }
  assert.equal(commitBump({ subject: 'refactor(battle): 調整', body: 'Gameplay-Impact: yes' }), 'patch');
  assert.equal(commitBump({ subject: 'feat!: 移除舊入口' }), 'major');
  assert.equal(commitBump({ subject: 'fix: 調整', body: '說明\n\nBREAKING CHANGE: 移除欄位' }), 'major');
  assert.equal(commitBump({ subject: 'fix: 調整', body: 'BREAKING-CHANGE: 移除欄位' }), 'major');
});

test('同日取最高幅度，起始日固定，文件日不產生新版本', () => {
  const releases = calculateReleases([
    { date: '2026-12-10', hash: 'g', subject: 'feat: 再新增' },
    { date: '2026-12-07', hash: 'c', subject: 'fix: 同日修復' },
    { date: '2026-12-09', hash: 'f', subject: 'perf: 加快介面' },
    { date: '2026-12-06', hash: 'a', subject: 'feat: 初版' },
    { date: '2026-12-07', hash: 'b', subject: 'feat: 日更' },
    { date: '2026-12-08', hash: 'e', subject: 'docs: 手冊' },
    { date: '2026-12-07', hash: 'd', subject: 'test: 測試' },
  ]);
  assert.deepEqual(releases.map(({ date, version }) => [date, version]), [
    ['2026-12-06', '0.1.0'], ['2026-12-07', '0.2.0'],
    ['2026-12-09', '0.2.1'], ['2026-12-10', '0.3.0'],
  ]);
  assert.deepEqual(releases[1].candidates.map(({ hash }) => hash), ['c', 'b']);
});

test('開發期的相容性變更保留 0.x，正式版則遞增主版號', () => {
  const commit = { date: '2026-12-07', subject: 'feat(api)!: 移除舊入口' };
  assert.equal(calculateReleases([commit]).at(-1).version, '0.2.0');
  assert.equal(calculateReleases([commit], { date: '2026-12-06', version: '1.4.2' }).at(-1).version, '2.0.0');
});

test('缺少 Git 歷史時，Web 與本機更新檢查共用最新公告版本', async context => {
  // 隔離產生檔，避免覆寫開發伺服器正在使用的版本。
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ro-build-info-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const index = 'src/web/ui/read-changelog/data/changelog-index.data.json';
  const news = 'public/locales/en-us/changelog/standalone.json';
  for (const file of ['scripts/write-build-info.mjs', 'scripts/version-history.mjs', index, news]) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.copyFileSync(new URL('../' + file, import.meta.url), path.join(root, file));
  }
  execFileSync(process.execPath, ['scripts/write-build-info.mjs'], {
    cwd: root,
    env: { PATH: process.env.PATH, GIT_CEILING_DIRECTORIES: root },
  });
  const latest = JSON.parse(fs.readFileSync(path.join(root, index), 'utf8')).ng[0];
  const { version } = JSON.parse(fs.readFileSync(path.join(root, news), 'utf8')).ngReleases[latest];
  const info = JSON.parse(fs.readFileSync(path.join(root, 'public/build-info.json'), 'utf8'));
  const { APP_BUILD } = await import(pathToFileURL(path.join(root, 'src/web/app/build-info.generated.ts')).href);
  assert.deepEqual(info, { version, commit: 'dev' });
  assert.deepEqual(APP_BUILD, info);
  assert.equal(fs.existsSync(path.join(root, 'src/app/build-info.generated.ts')), false);
});
