import { describe, expect, it } from 'vitest';
import { assembleSaveCode, encodeSaveCodes, MissingSaveParts, SaveCodeFormat } from './save-code';

describe('存檔碼封裝', () => {
  const bytes = Uint8Array.from({ length: 22000 }, (_, i) => i * 29);
  for (const format of Object.values(SaveCodeFormat)) {
    it(format + ' 單段保留各種尾端位元長度', () => {
      for (let i = 18; i <= 40; i++) {
        const part = bytes.subarray(1, i + 1);
        const [code] = encodeSaveCodes(part, format);
        expect(assembleSaveCode(code)).toEqual(part);
      }
    });
    it(format + ' 支援三種長度、逆序與舊版無組碼段落', () => {
      for (const limit of [2000, 4500, 10000]) {
        const parts = encodeSaveCodes(bytes, format, limit);
        expect(parts.length).toBeGreaterThan(1);
        expect(parts.every(code => code.length <= limit)).toBe(true);
        const reversed = parts.reverse().join('\r\n ');
        expect(assembleSaveCode(reversed)).toEqual(bytes);
        expect(assembleSaveCode(reversed.replace(/@[a-f0-9]{8}-/g, '-'))).toEqual(bytes);
      }
    });
    it(format + ' 拒絕缺段、重複、混段及整組標頭竄改', () => {
      const parts = encodeSaveCodes(bytes, format, 2000);
      const different = bytes.slice();
      different[different.length - 8] ^= 1;
      const [other] = encodeSaveCodes(different, format, 2000);
      expect(() => assembleSaveCode(parts.slice(1).join(' '))).toThrow(MissingSaveParts);
      expect(() => assembleSaveCode([...parts, parts[0]].join(' '))).toThrow();
      expect(() => assembleSaveCode([other, ...parts.slice(1)].join(' '))).toThrow();
      expect(() => assembleSaveCode(parts.join(' ').replace(/@[a-f0-9]+-/g, '@00000000-'))).toThrow();
    });
  }
  it('拒絕未知版本、非零填補位元、非法段號與多餘字元', () => {
    const source = new Uint8Array(19);
    for (const format of Object.values(SaveCodeFormat)) {
      const [code] = encodeSaveCodes(source, format);
      expect(() => assembleSaveCode(code.slice(0, -1) + (format === SaveCodeFormat.Dense ? '丁' : 'B'))).toThrow();
      expect(() => assembleSaveCode(code + '!')).toThrow();
    }
    for (const text of ['', 'ROS2-AA', 'ROS1~1/12001-A', 'ROS1~3/2-A', 'ROS1~0/1-A', 'ROS1Z-鿿鿿丁']) {
      expect(() => assembleSaveCode(text)).toThrow();
    }
  });
});
