import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// ng-check.yml 只啟動這支腳本，檢查內容改在這裡，避免修改工作流程檔。
const cwd = fileURLToPath(new URL('../ro-survivors-ng/', import.meta.url));
for (const args of [['install', '--frozen-lockfile'], ['run', 'check']]) {
  const result = spawnSync('pnpm', args, { cwd, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const buttonCheck = spawnSync(process.execPath, ['qa/button-contrast.mjs'], { cwd, stdio: 'inherit' });
if (buttonCheck.status !== 0) process.exit(buttonCheck.status ?? 1);
