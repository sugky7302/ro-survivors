import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const personal = 'assets/personal-cosmetics';
// 大量檔案移除時，檔案系統可能短暫回報目錄仍有內容。只對已可清理的目錄有限重試。
const cleanupOptions = { recursive: true, maxRetries: 3, retryDelay: 100 };
const categories = ['outfit', 'hair', 'headwear', 'robe'];

/** 只允許三個指定的素材入口連到外部目錄。建置輸出與入口下的檔案都必須是實體檔案。 */
function collect(root, prefix, files) {
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const key = prefix ? prefix + '/' + entry.name : entry.name;
    if (key === personal || entry.name === '.DS_Store') continue;
    const source = path.join(root, entry.name);
    if (entry.name.startsWith('.') || ['node_modules', 'src'].includes(entry.name) ||
        entry.isSymbolicLink() || (!entry.isDirectory() && !entry.isFile())) {
      throw new Error('發布目錄不允許此項目：' + source);
    }
    if (entry.isDirectory()) {
      collect(source, key, files);
      continue;
    }
    const allowed = key.startsWith(personal + '/') ? /\.(png|json)$/
      : /^(assets|splash)\//.test(key) ? /\.(bin|json|png|jpe?g|webp|svg|mp3|wav)$/
      : /\.(html|js|css|ico|json|woff2|png|jpe?g|svg|webp|webm|bin|wav|mp3|txt)$/;
    if (!allowed.test(key) || files.has(key)) throw new Error('檔案類型不符或路徑重複：' + key);
    const size = fs.statSync(source).size;
    // 沒有牆面的地圖以空的 walls.bin 表示。
    if (!size && !key.endsWith('/walls.bin')) throw new Error('發布檔案為空：' + key);
    files.set(key, { source, size });
  }
}

/** 只在已盤點的檔案中查找參照，避免索引中的路徑逸出素材根目錄。 */
function requireFile(files, key) {
  const file = files.get(key);
  if (!file) throw new Error('缺少發布檔案：' + key);
  return file.source;
}

/** 驗證一般素材參照，以及各造型的職業、性別、圖集和調色索引。 */
function checkAssets(files) {
  for (const name of ['geffen.jpg', 'geffen-mask.svg', 'og.jpg']) requireFile(files, 'splash/' + name);
  const manifest = JSON.parse(fs.readFileSync(requireFile(files, 'assets/manifest.json'), 'utf8'), (_, value) => {
    if (typeof value === 'string' && /\.(json|png|jpe?g|wav|mp3|bin)$/.test(value)) {
      requireFile(files, 'assets/' + value);
    }
    return value;
  });
  if (!manifest.sprites?.poring || !manifest.maps) throw new Error('遊戲素材索引不完整');
  // 原作索引只列出精靈描述檔。匯出原始碼後沒有 Git 索引，仍需核對實際圖集。
  for (const [key, file] of files) {
    if (!key.startsWith('assets/') || key.startsWith(personal + '/') || !key.endsWith('.json')) continue;
    const data = JSON.parse(fs.readFileSync(file.source, 'utf8'));
    for (const image of [data.image, data.sheet, data.indexedSheet]) {
      if (typeof image === 'string') requireFile(files, path.posix.dirname(key) + '/' + image);
    }
  }
  const catalog = JSON.parse(fs.readFileSync(requireFile(files, personal + '/catalog.json'), 'utf8'));
  for (const category of categories) {
    const entries = catalog[category];
    if (!Array.isArray(entries) || !entries.length) throw new Error('造型目錄缺少類別：' + category);
    for (const entry of entries) {
      checkParts(files, category, entry.parts);
    }
  }
}

/** 背飾多一層職業對照。逐層檢查所有實際列出的分支，不要求每款都有兩種性別。 */
function checkParts(files, category, parts) {
  if (!parts || typeof parts !== 'object' || !Object.keys(parts).length) {
    throw new Error('造型部件不完整：' + category);
  }
  if (!Object.hasOwn(parts, 'json')) {
    for (const child of Object.values(parts)) checkParts(files, category, child);
    return;
  }
  const folder = personal + '/' + category + '/';
  const key = 'assets/' + parts.json;
  if (!key.startsWith(folder) || !key.endsWith('.json')) throw new Error('造型路徑不符：' + key);
  const sprite = JSON.parse(fs.readFileSync(requireFile(files, key), 'utf8'));
  requireFile(files, folder + sprite.sheet);
  if (sprite.indexedSheet || sprite.paletteRows?.length) requireFile(files, folder + sprite.indexedSheet);
}

/** 盤點公開與本機授權素材。Git 工作樹另核對索引未直接列出的地圖、音效與圖片。 */
function inputs(root) {
  const files = new Map();
  const assets = path.join(root, 'game-assets');
  const splash = path.join(root, 'game-splash');
  for (const [dir, prefix] of [[assets, 'assets'], [splash, 'splash'],
    [path.join(assets, 'personal-cosmetics'), personal]]) {
    if (!fs.existsSync(dir)) throw new Error('缺少素材目錄或連結失效：' + dir);
    const source = fs.realpathSync(dir);
    collect(source, prefix, files);
    if (prefix === personal) continue;
    const deleted = spawnSync('git', ['ls-files', '--deleted', '-z', '--', '.'], { cwd: source, encoding: 'utf8' });
    if (deleted.status === 0 && deleted.stdout) throw new Error('缺少素材：' + prefix + '/' + deleted.stdout.split('\0')[0]);
  }
  checkAssets(files);
  return files;
}

/** 只替換完整驗證的網站。切換失敗時先恢復舊目錄，若恢復也失敗則保留備份。 */
function publish(output, stage, backup) {
  const previous = fs.lstatSync(output, { throwIfNoEntry: false });
  if (previous) {
    if (!previous.isDirectory() || !fs.existsSync(path.join(output, 'index.html'))) {
      throw new Error('拒絕替換非網站目錄：' + output);
    }
    fs.renameSync(output, backup);
  }
  try {
    fs.renameSync(stage, output);
  } catch (error) {
    if (previous) fs.renameSync(backup, output);
    throw error;
  }
  if (previous) fs.rmSync(backup, cleanupOptions);
}

/** 從專案根目錄產生獨立網站。使用同檔案系統的專屬暫存目錄，阻止兩次發布互相覆寫。 */
export function release(root, build, verify) {
  const work = path.join(root, '.release-tmp');
  const stage = path.join(work, 'next');
  const backup = path.join(work, 'previous');
  fs.mkdirSync(work, { mode: 0o700 });
  try {
    const files = inputs(root);
    build();
    const browser = path.join(root, 'dist/ro-survivors-ng/browser');
    for (const name of ['assets', 'splash']) {
      if (fs.existsSync(path.join(browser, name))) throw new Error('建置產物占用素材目錄：' + name);
    }
    collect(browser, '', files);
    for (const key of ['index.html', 'sw.js', 'build-info.json', 'locales/index.json']) requireFile(files, key);
    let bytes = 0;
    for (const [key, { source, size }] of files) {
      const target = path.join(stage, key);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
      if (fs.statSync(target).size !== size) throw new Error('複製後大小不符：' + key);
      bytes += size;
    }
    verify(stage);
    publish(path.join(root, 'release'), stage, backup);
    return { files: files.size, bytes };
  } finally {
    if (!fs.existsSync(backup)) fs.rmSync(work, { ...cleanupOptions, force: true });
  }
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dirname, '..');
  const options = { cwd: root, stdio: 'inherit' };
  const result = release(root,
    () => execFileSync('pnpm', ['run', 'build'], options),
    stage => execFileSync(process.execPath, ['qa/web-shell-smoke.mjs', stage], options));
  console.log(`已建立 release/，共 ${result.files} 個檔案、${result.bytes} 位元組。含個人授權造型，請勿上傳 GitHub。`);
}
