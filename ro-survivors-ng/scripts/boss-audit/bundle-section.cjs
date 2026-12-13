const fs = require('node:fs');
const ts = require('typescript');

/**
 * 在指定的位元組區間尋找完整宣告。缺少界標或語法不完整時停止，避免輸出部分清冊。
 * 回傳的節點位置以原檔 UTF-8 位元組計算，包含本段起點之前的資料。
 */
function readBundleSection(file, start, end, beginMarker, endMarker) {
  const buffer = Buffer.alloc(end - start);
  const fd = fs.openSync(file, 'r');
  let bytes = 0;
  try {
    while (bytes < buffer.length) {
      const read = fs.readSync(fd, buffer, bytes, buffer.length - bytes, start + bytes);
      if (!read) break;
      bytes += read;
    }
  } finally {
    fs.closeSync(fd);
  }

  const window = buffer.subarray(0, bytes);
  const begin = window.indexOf(beginMarker);
  if (begin < 0) throw new Error(`在 ${file} 的 ${start}–${end} 找不到起點 ${beginMarker}`);
  const stop = window.indexOf(endMarker, begin + Buffer.byteLength(beginMarker));
  if (stop < 0) throw new Error(`在 ${file} 的 ${start}–${end} 找不到終點 ${endMarker}`);
  const source = window.toString('utf8', begin, stop);
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  if (tree.parseDiagnostics.length) {
    throw new Error(`${file} 的 ${beginMarker} 至 ${endMarker} 語法不完整。`);
  }

  /** 將語法樹中的字元位置換算為原檔位元組位置。 */
  function offset(node) {
    return start + begin + Buffer.byteLength(source.slice(0, node.getStart()));
  }
  return { tree, offset };
}

module.exports = { readBundleSection };
