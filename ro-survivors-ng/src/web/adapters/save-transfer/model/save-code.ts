import { assembleSaveCode, MAX_COMPRESSED_BYTES, MAX_SAVE_BYTES, type GameSave } from '@game';
import { readTransferSave } from '@game/inventory';

/** 逐塊檢查輸出大小。超限時立即停止，避免先將整份解壓結果載入記憶體。 */
async function transform(
  input: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, limit: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      controller.enqueue(input);
      controller.close();
    },
  });
  const reader = source.pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new Error('存檔超出大小限制。');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** 保留預覽中的版本與匯出時間，同一次預覽切換編碼時可重用壓縮結果。 */
export function compressSave(save: GameSave): Promise<Uint8Array> {
  const raw = JSON.stringify(save);
  readTransferSave(raw);
  return transform(new TextEncoder().encode(raw), new CompressionStream('gzip'), MAX_COMPRESSED_BYTES);
}

/** 依序檢查分段、gzip、UTF-8 與存檔版本。成功時只回傳預覽，不改寫進度。 */
export async function decodeSaveCode(input: string): Promise<GameSave> {
  const bytes = await transform(assembleSaveCode(input), new DecompressionStream('gzip'), MAX_SAVE_BYTES);
  return readTransferSave(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}
