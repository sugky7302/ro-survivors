/**
 * 擴充內容（E2+）專屬語系字典與卡片名稱（獨立於原作語系檔）。
 * - 介面與卡片效果文字由 `catalog.ts` 併入 `en`／`zh-TW`／`pt-BR`／`ja`（`es` 直接使用西文鍵本身）。
 * - 擴充卡片名稱由 `item-names.ts` 查表（`zh-TW` 採台版 RO 官方名稱；`es`/`en` 保持英文原名）。
 */

export interface ExpansionLocaleEntry {
  readonly en: string;
  readonly 'zh-TW': string;
  readonly 'pt-BR': string;
  readonly ja: string;
}

export interface ExpansionItemNameEntry {
  readonly zh: string;
  readonly pt: string;
  readonly ja: string;
}

export const expansionTranslations: Readonly<Record<string, ExpansionLocaleEntry>> = {
  'Contenido ampliado': {
    en: 'Expanded content',
    'zh-TW': '擴充內容',
    'pt-BR': 'Conteúdo ampliado',
    ja: '拡張コンテンツ',
  },
  'Añade contenido de RO que no estaba en el original (elementos, cartas, etc.)': {
    en: 'Adds RO content not in the original (elements, cards, etc.)',
    'zh-TW': '加入原作沒有的 RO 內容（屬性、卡片等）',
    'pt-BR': 'Adiciona conteúdo de RO que não estava no original (elementos, cartas, etc.)',
    ja: '原作になかったROの要素（属性、カードなど）を追加します',
  },
  'Atraviesa las cámaras funerarias y derrota a Osiris.': {
    en: 'Cross the burial chambers and defeat Osiris.',
    'zh-TW': '穿越金字塔的墓室，擊敗俄塞里斯。',
    'pt-BR': 'Atravesse as câmaras funerárias e derrote Osiris.',
    ja: '埋葬室を抜け、オシリスを倒そう。',
  },
  Verit: { en: 'Verit', 'zh-TW': '木乃伊犬', 'pt-BR': 'Verit', ja: 'ベリット' },
  Mummy: { en: 'Mummy', 'zh-TW': '木乃伊', 'pt-BR': 'Múmia', ja: 'マミー' },
  Matyr: { en: 'Matyr', 'zh-TW': '黑狐', 'pt-BR': 'Matyr', ja: 'マーター' },
  Isis: { en: 'Isis', 'zh-TW': '伊希斯', 'pt-BR': 'Isis', ja: 'イシス' },
  Minorous: { en: 'Minorous', 'zh-TW': '牛頭人', 'pt-BR': 'Minorous', ja: 'ミノタウロス' },
  Sidewinder: { en: 'Sidewinder', 'zh-TW': '黑蛇', 'pt-BR': 'Jibóia', ja: 'サイドワインダー' },
  'Ancient Mummy': { en: 'Ancient Mummy', 'zh-TW': '狂暴木乃伊', 'pt-BR': 'Múmia Anciã', ja: 'エンシェントマミー' },
  'Ampliado': {
    en: 'Expanded',
    'zh-TW': '擴充',
    'pt-BR': 'Ampliado',
    ja: '拡張',
  },
  '+{0} ATK': {
    en: '+{0} ATK',
    'zh-TW': '+{0} ATK',
    'pt-BR': '+{0} ATQ',
    ja: '+{0} ATK',
  },
  '+{0}% de daño a Grande': {
    en: '+{0}% damage to Large targets',
    'zh-TW': '對大型目標傷害 +{0}%',
    'pt-BR': '+{0}% de dano contra Grandes',
    ja: '大型モンスターへのダメージ +{0}%',
  },
  '-{0}% de daño de elemento No muerto': {
    en: '-{0}% damage from Undead element',
    'zh-TW': '受到不死屬性傷害 -{0}%',
    'pt-BR': '-{0}% de dano da propriedade Maldito',
    ja: '不死属性攻撃のダメージ -{0}%',
  },
  '-{0}% de daño de elemento Sombra': {
    en: '-{0}% damage from Shadow element',
    'zh-TW': '受到暗屬性傷害 -{0}%',
    'pt-BR': '-{0}% de dano da propriedade Sombrio',
    ja: '闇属性攻撃のダメージ -{0}%',
  },
  '-{0}% de daño de elemento Fuego': {
    en: '-{0}% damage from Fire element',
    'zh-TW': '受到火屬性傷害 -{0}%',
    'pt-BR': '-{0}% de dano da propriedade Fogo',
    ja: '火属性攻撃のダメージ -{0}%',
  },
  '-{0}% de daño de elemento Neutro': {
    en: '-{0}% damage from Neutral element',
    'zh-TW': '受到無屬性傷害 -{0}%',
    'pt-BR': '-{0}% de dano da propriedade Neutro',
    ja: '無属性攻撃のダメージ -{0}%',
  },
  '-{0}% de daño de raza No muerto': {
    en: '-{0}% damage from Undead race',
    'zh-TW': '受到不死種族傷害 -{0}%',
    'pt-BR': '-{0}% de dano da raça Morto-Vivo',
    ja: '不死形モンスターからのダメージ -{0}%',
  },
  // E3 擴充異常狀態名稱（台版名稱核對 roidv.com）
  'Aturdido': {
    en: 'Stun',
    'zh-TW': '暈眩',
    'pt-BR': 'Atordoamento',
    ja: 'スタン',
  },
  'Congelado': {
    en: 'Freeze',
    'zh-TW': '冰凍',
    'pt-BR': 'Congelamento',
    ja: '凍結',
  },
  'Petrificado': {
    en: 'Stone Curse',
    'zh-TW': '石化',
    'pt-BR': 'Petrificação',
    ja: '石化',
  },
  'Dormido': {
    en: 'Sleep',
    'zh-TW': '睡眠',
    'pt-BR': 'Sono',
    ja: '睡眠',
  },
  'Envenenado': {
    en: 'Poison',
    'zh-TW': '中毒',
    'pt-BR': 'Envenenamento',
    ja: '毒',
  },
  'Maldito': {
    en: 'Curse',
    'zh-TW': '詛咒',
    'pt-BR': 'Maldição',
    ja: '呪い',
  },
  'Silenciado': {
    en: 'Silence',
    'zh-TW': '沉默',
    'pt-BR': 'Silêncio',
    ja: '沈黙',
  },
  'Cegado': {
    en: 'Blind',
    'zh-TW': '黑暗',
    'pt-BR': 'Cegueira',
    ja: '暗黒',
  },
  'Sangrando': {
    en: 'Bleeding',
    'zh-TW': '出血',
    'pt-BR': 'Sangramento',
    ja: '出血',
  },
};

export const expansionItemNames: Readonly<Record<string, ExpansionItemNameEntry>> = {
  'Orc Zombie Card': {
    zh: '獸人腐屍卡片',
    pt: 'Carta Orc Zumbi',
    ja: 'オークゾンビカード',
  },
  'Isis Card': {
    zh: '蛇女伊絲卡片',
    pt: 'Carta Ísis',
    ja: 'イシスカード',
  },
  'Minorous Card': {
    zh: '米洛斯卡片',
    pt: 'Carta Minorous',
    ja: 'ミノタウロスカード',
  },
  'Leib Olmai Card': {
    zh: '狂暴大腳熊卡片',
    pt: 'Carta Leib Olmai',
    ja: 'レイブオルマイカード',
  },
  'Teddy Bear Card': {
    zh: '玩偶熊卡片',
    pt: 'Carta Ursinho',
    ja: 'ベアドールカード',
  },
  'Orc Baby Card': {
    zh: '獸人嬰兒卡片',
    pt: 'Carta Orc Bebê',
    ja: 'オークベイビーカード',
  },
};
