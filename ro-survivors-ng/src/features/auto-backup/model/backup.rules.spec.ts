import { describe, expect, it } from 'vitest';
import {
  BACKUP_KEEP_DAYS,
  BACKUP_LATEST_FILE,
  backupDateKey,
  dailyBackupDateKey,
  dailyBackupFileName,
  expiredDailyBackups,
  shouldWriteBackup,
} from './backup.rules';

describe('自動備份檔名與保留規則', () => {
  it('latest 檔名固定', () => {
    expect(BACKUP_LATEST_FILE).toBe('ro-survivors-save-latest.json');
  });

  it('每日檔名為 ro-survivors-save-YYYY-MM-DD.json（本地日期）', () => {
    const now = new Date(2026, 11, 8, 23, 30);
    expect(backupDateKey(now)).toBe('2026-12-08');
    expect(dailyBackupFileName(now)).toBe('ro-survivors-save-2026-12-08.json');
    expect(dailyBackupDateKey('ro-survivors-save-2026-12-08.json')).toBe('2026-12-08');
    expect(dailyBackupDateKey(BACKUP_LATEST_FILE)).toBeNull();
    expect(dailyBackupDateKey('otro.json')).toBeNull();
  });

  it('只保留最近 7 天的每日檔，latest 與其他檔案不動', () => {
    const now = new Date(2026, 11, 8);
    const files = [
      BACKUP_LATEST_FILE,
      'ro-survivors-save-2026-12-08.json',
      'ro-survivors-save-2026-12-07.json',
      'ro-survivors-save-2026-12-06.json',
      'ro-survivors-save-2026-12-05.json',
      'ro-survivors-save-2026-12-04.json',
      'ro-survivors-save-2026-12-03.json',
      'ro-survivors-save-2026-12-02.json',
      'ro-survivors-save-2026-12-01.json',
      'ro-survivors-save-2026-11-30.json',
      'notas.txt',
    ];
    const expired = expiredDailyBackups(files, now);
    expect(expired).toEqual([
      'ro-survivors-save-2026-12-01.json',
      'ro-survivors-save-2026-11-30.json',
    ]);
    expect(expired).not.toContain(BACKUP_LATEST_FILE);
    expect(expired).not.toContain('notas.txt');
    expect(BACKUP_KEEP_DAYS).toBe(7);
  });

  it('不足 7 天時不刪任何檔案（今天一定保留）', () => {
    const now = new Date(2026, 11, 8);
    const files = [dailyBackupFileName(now), 'ro-survivors-save-2026-12-07.json'];
    expect(expiredDailyBackups(files, now)).toEqual([]);
  });

  it('內容未變不寫', () => {
    expect(shouldWriteBackup('{"a":1}', null)).toBe(true);
    expect(shouldWriteBackup('{"a":1}', '{"a":1}')).toBe(false);
    expect(shouldWriteBackup('{"a":2}', '{"a":1}')).toBe(true);
  });
});
