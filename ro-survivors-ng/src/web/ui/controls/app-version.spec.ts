import { expect, it } from 'vitest';
import { formatAppVersion } from './app-version';

it('使用 SemVer 和短 SHA，未產生建置資訊時使用開發版', () => {
  expect(formatAppVersion({ version: '0.4.0', commit: 'abc1234' })).toBe('v0.4.0 · abc1234');
  expect(formatAppVersion({ date: '1970-01-01T00:00:00.000Z', commit: 'dev' })).toBe('v0.1.0 · dev');
});
