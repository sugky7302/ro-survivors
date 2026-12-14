import { MAX_SAVE_BYTES } from './save-v1';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const firstDense = 0x4e00;
const maxParts = 12000;
export const MAX_COMPRESSED_BYTES = MAX_SAVE_BYTES + 65536;
const maxBody = Math.ceil(MAX_COMPRESSED_BYTES * 4 / 3);
export const MAX_CODE_LENGTH = maxBody + maxParts * 48;

/** 沿用原版存檔碼的兩種字元編碼。實際存檔版本由解壓後的封套決定。 */
export const SaveCodeFormat = { Base64: 'ROS1', Dense: 'ROS1Z' } as const;
/** 指定存檔碼的字元表及每個字元承載的位元數。 */
export type SaveCodeFormat = (typeof SaveCodeFormat)[keyof typeof SaveCodeFormat];

/** 缺段時回報前十個缺少的段號，供玩家補貼。 */
export class MissingSaveParts extends Error {
  /** 段號從一開始，依遞增順序排列。 */
  constructor(readonly missing: readonly number[]) {
    super('存檔碼缺少段落。');
  }
}

/** 拒絕不完整或不符合編碼規格的資料。 */
function invalid(): never {
  throw new Error('存檔碼格式無效。');
}

/** 取 gzip 尾端的 CRC32 識別同組段落。解壓時仍須驗證完整性。 */
function groupId(bytes: Uint8Array): string {
  if (bytes.length < 18 || bytes.length > MAX_COMPRESSED_BYTES) invalid();
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
    .getUint32(bytes.length - 8, true).toString(16).padStart(8, '0');
}

/** 由高位向低位打包。高密度格式的前兩字記錄原始位元組數。 */
function pack(bytes: Uint8Array, dense: boolean): string {
  const width = dense ? 14 : 6;
  const mask = (1 << width) - 1;
  const chunks: string[] = [];
  let chunk = dense ? String.fromCharCode(firstDense + (bytes.length >>> 14), firstDense + (bytes.length & mask)) : '';
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= width) {
      bits -= width;
      const value = (buffer >>> bits) & mask;
      chunk += dense ? String.fromCharCode(firstDense + value) : alphabet[value];
    }
    if (chunk.length >= 8192) {
      chunks.push(chunk);
      chunk = '';
    }
  }
  if (bits) {
    const value = (buffer << (width - bits)) & mask;
    chunk += dense ? String.fromCharCode(firstDense + value) : alphabet[value];
  }
  return chunks.join('') + chunk;
}

/** 將一份 gzip 存檔轉成原版格式。上限包含標頭，零代表不分段。 */
export function encodeSaveCodes(bytes: Uint8Array, format: SaveCodeFormat, limit = 0): string[] {
  const tag = groupId(bytes);
  const body = pack(bytes, format === SaveCodeFormat.Dense);
  if (!limit || format.length + 1 + body.length <= limit) return [format + '-' + body];
  const size = limit - `${format}~${maxParts}/${maxParts}@${tag}-`.length;
  const count = Math.ceil(body.length / size);
  if (!Number.isInteger(size) || size < 1 || count > maxParts) invalid();
  return Array.from({ length: count }, (_, index) =>
    `${format}~${index + 1}/${count}@${tag}-${body.slice(index * size, (index + 1) * size)}`);
}

/** 配置記憶體前驗證長度。末字填補位元必須全為零，避免同一內容出現多種編碼。 */
function unpack(body: string, dense: boolean): Uint8Array<ArrayBuffer> {
  const width = dense ? 14 : 6;
  if (dense && (body.length < 3 || /[^\u4e00-\u8dff]/.test(body))) invalid();
  const size = dense
    ? (body.charCodeAt(0) - firstDense) * 16384 + body.charCodeAt(1) - firstDense
    : Math.floor(body.length * width / 8);
  const start = dense ? 2 : 0;
  if (size < 18 || size > MAX_COMPRESSED_BYTES || body.length !== start + Math.ceil(size * 8 / width)) invalid();
  const bytes = new Uint8Array(size);
  let buffer = 0;
  let bits = 0;
  let index = 0;
  for (let i = start; i < body.length; i++) {
    const value = dense ? body.charCodeAt(i) - firstDense : alphabet.indexOf(body[i]);
    if (value < 0) invalid();
    buffer = (buffer << width) | value;
    bits += width;
    while (bits >= 8 && index < size) {
      bits -= 8;
      bytes[index++] = buffer >>> bits;
    }
  }
  if (buffer & ((1 << bits) - 1)) invalid();
  return bytes;
}

/** 接受亂序及舊版無組碼的段落。拒絕重複、混組、超量及缺段。回傳值仍需解壓與存檔驗證。 */
export function assembleSaveCode(input: string): Uint8Array<ArrayBuffer> {
  if (input.length > MAX_CODE_LENGTH) invalid();
  const parts = new Map<number, string>();
  let total = 0;
  let length = 0;
  let group: string | undefined;
  let dense = false;
  for (const [token] of input.matchAll(/\S+/gu)) {
    const match = /^ROS1(Z?)(?:~([1-9]\d{0,4})\/([1-9]\d{0,4})(?:@([a-f0-9]{8}))?)?-(.+)$/u.exec(token);
    if (!match) invalid();
    const [, flag, part, count, tag, body] = match;
    const index = Number(part ?? 1);
    const n = Number(count ?? 1);
    length += body.length;
    if (n > maxParts || index > n || parts.has(index) || length > maxBody) invalid();
    if (total && (total !== n || dense !== !!flag || group !== tag)) invalid();
    total = n;
    group = tag;
    dense = !!flag;
    parts.set(index, body);
  }
  if (!total) invalid();
  if (total !== parts.size) {
    const missing: number[] = [];
    for (let i = 1; i <= total && missing.length < 10; i++) if (!parts.has(i)) missing.push(i);
    throw new MissingSaveParts(missing);
  }
  const bytes = unpack(Array.from({ length: total }, (_, i) => parts.get(i + 1)).join(''), dense);
  if (group && groupId(bytes) !== group) invalid();
  return bytes;
}
