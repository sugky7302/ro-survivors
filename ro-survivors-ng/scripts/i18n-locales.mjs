import fs from 'node:fs';
import path from 'node:path';

export const localeFolders = { es: 'es-es', en: 'en-us', 'zh-TW': 'zh-tw', 'pt-BR': 'pt-br', ja: 'ja-jp' };
export const domains = [
  'global', 'title', 'settings', 'plaza', 'npc', 'character', 'attribute', 'equipment',
  'card', 'skill', 'talent', 'job', 'pet', 'monster', 'battle', 'hud', 'stage', 'map', 'wiki',
  'achievement', 'festival', 'tower', 'chat', 'changelog', 'training',
];

/** 將語系 JSON 展平，保留字串葉節點。 */
export function flattenCatalog(value, prefix = '', result = new Map()) {
  for (const [part, child] of Object.entries(value)) {
    const key = prefix ? prefix + '.' + part : part;
    if (typeof child === 'string') result.set(key, child);
    else if (child && typeof child === 'object' && !Array.isArray(child)) flattenCatalog(child, key, result);
    else throw new Error(`語系 key ${key} 的值必須是字串或物件。`);
  }
  return result;
}

/** 由領域索引讀回所有檔案，並還原外部 key。 */
export function readLocaleTree(projectRoot, folder, layout) {
  const tree = Object.create(null);
  for (const [domain, files] of Object.entries(layout)) {
    const branch = tree[domain] = Object.create(null);
    for (const file of files) {
      const filename = path.join(projectRoot, 'public/locales', folder, file);
      if (!fs.existsSync(filename)) continue;
      const value = JSON.parse(fs.readFileSync(filename, 'utf8'));
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`無效語系檔 ${folder}/${file}。`);
      const part = file.includes('/') ? path.basename(file, '.json') : undefined;
      if (part) {
        if (Object.hasOwn(branch, part)) throw new Error(`重複領域 key ${folder}/${domain}.${part}。`);
        branch[part] = value;
      }
      else {
        for (const [key, entry] of Object.entries(value)) {
          if (Object.hasOwn(branch, key)) throw new Error(`重複領域 key ${folder}/${domain}.${key}。`);
          branch[key] = entry;
        }
      }
    }
  }
  return tree;
}
