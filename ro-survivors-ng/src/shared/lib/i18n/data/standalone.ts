/**
 * 單機版新增文字（原作 bundle 沒有的字串）。
 * 這些不是原作的五語 key，是重寫單機版時新加的介面文字；每個 key 提供五語譯文，
 * 由 `catalog.ts` 的載入器依目前語系合併。
 * 說明：原作以行內 `S(es,en,zh,pt,ja)`（main）與 `translate(es,en,zh,pt,ja)`（save-transfer）提供翻譯；
 * 此檔收錄那些 grep 原作 0 筆、屬於單機版新增的字串。
 */

export interface StandaloneLocale {
  readonly en: string;
  readonly 'zh-TW': string;
  readonly 'pt-BR': string;
  readonly ja: string;
}

export const standaloneTranslations: Readonly<Record<string, StandaloneLocale>> = {
  'No se pudo cargar la partida.': {
    en: "Couldn't load the game.",
    'zh-TW': '無法載入遊戲。',
    'pt-BR': 'Não foi possível carregar o jogo.',
    ja: 'ゲームを読み込めませんでした。',
  },
  'No se pudieron guardar los cambios.': {
    en: "Couldn't save the changes.",
    'zh-TW': '無法儲存變更。',
    'pt-BR': 'Não foi possível salvar as alterações.',
    ja: '変更を保存できませんでした。',
  },
  'No se pudo crear el personaje.': {
    en: "Couldn't create the character.",
    'zh-TW': '無法建立角色。',
    'pt-BR': 'Não foi possível criar o personagem.',
    ja: 'キャラクターを作成できませんでした。',
  },
  'No se pudo iniciar la partida.': {
    en: "Couldn't start the game.",
    'zh-TW': '無法開始遊戲。',
    'pt-BR': 'Não foi possível iniciar a partida.',
    ja: 'ゲームを開始できませんでした。',
  },
  'No se pudo exportar la partida.': {
    en: "Couldn't export the save.",
    'zh-TW': '無法匯出存檔。',
    'pt-BR': 'Não foi possível exportar o save.',
    ja: 'セーブを書き出せませんでした。',
  },
  'El inventario ha cambiado.': {
    en: 'The inventory has changed.',
    'zh-TW': '背包已變更。',
    'pt-BR': 'O inventário mudou.',
    ja: 'インベントリが変更されました。',
  },
  'Mini / MVP': {
    en: 'Mini / MVP',
    'zh-TW': '小頭目 / MVP',
    'pt-BR': 'Mini / MVP',
    ja: 'ミニ / MVP',
  },
  'DEF 0 → 200': {
    en: 'DEF 0 → 200',
    'zh-TW': 'DEF 0 → 200',
    'pt-BR': 'DEF 0 → 200',
    ja: 'DEF 0 → 200',
  },
  'DR(def) = def / (def + 80), límite 60%.': {
    en: 'DR(def) = def / (def + 80), capped at 60%.',
    'zh-TW': 'DR(def) = def / (def + 80)，上限 60%。',
    'pt-BR': 'DR(def) = def / (def + 80), limite de 60%.',
    ja: 'DR(def) = def / (def + 80)、上限60%。',
  },
};
