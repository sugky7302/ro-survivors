import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateReleases, commitBump } from './version-history.mjs';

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
