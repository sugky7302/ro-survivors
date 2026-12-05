// 單機版發布說明。原作各版本日誌保留於語系資料檔。
export const editionNotes = {
  es: {
    tab: 'Edición en solitario',
    title: 'Edición en solitario de código abierto',
    html: '<p>Juega en solitario sin una cuenta. El navegador guarda la partida y las preferencias en este dispositivo. En la selección de personaje puedes exportar o importar un archivo JSON compatible con el formato v1 de RO Survivors.</p><p>Los recursos de terceros conservan sus licencias y avisos originales. Consulta el aviso legal y los créditos para ver las atribuciones.</p>',
  },
  en: {
    tab: 'Single-player edition',
    title: 'Open-source single-player edition',
    html: '<p>Play solo without an account. The browser stores progress and preferences on this device. Character selection can export and import JSON saves in the RO Survivors v1 format.</p><p>Third-party assets retain their original licenses and notices. See the legal notice and credits for attribution.</p>',
  },
  'zh-TW': {
    tab: '單機版',
    title: '開源單機版',
    html: '<p>單機遊玩無需帳號。瀏覽器會在這台裝置儲存遊戲進度與偏好。你可以在角色選擇頁匯出及匯入 RO Survivors v1 格式的 JSON 存檔。</p><p>第三方素材適用各自的原始授權與聲明。請見法律聲明與製作名單的署名。</p>',
  },
} as const;

export const archiveLabels = {
  es: 'Historial del juego original',
  en: 'Original game release history',
  'zh-TW': '原作發布紀錄',
} as const;
