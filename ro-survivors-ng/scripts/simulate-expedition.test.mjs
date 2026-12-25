import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { sample } from './simulate-expedition.mjs';

test('模擬器拒絕未支援的選項，不讓對照組靜默相同', () => {
  assert.throws(() => sample({ job: 'blacksmith', spec: 0, seed: 42, legacyBranch: true }),
    /不支援的模擬選項 legacyBranch/);
});

test('分支樣本腳本拒絕多餘的命令列選項', () => {
  const script = fileURLToPath(new URL('./expedition-branch-balance.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, 'blacksmith', 'main', '0', '1', '--legacy-branch'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /不支援的選項 --legacy-branch/);
});
