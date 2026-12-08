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
  // 原作 standalone-pyramid.js 的 PYRAMID_NAMES_ZH。
  Isis: { en: 'Isis', 'zh-TW': '蛇女', 'pt-BR': 'Isis', ja: 'イシス' },
  Mimic: { en: 'Mimic', 'zh-TW': '寶箱怪', 'pt-BR': 'Mimic', ja: 'ミミック' },
  '¡Levantaos, momias!': { en: 'Rise, mummies!', 'zh-TW': '起來吧，木乃伊！', 'pt-BR': 'Levantem-se, múmias!', ja: '立ち上がれ、ミイラたち！' },
  Minorous: { en: 'Minorous', 'zh-TW': '牛頭人', 'pt-BR': 'Minorous', ja: 'ミノタウロス' },
  Sidewinder: { en: 'Sidewinder', 'zh-TW': '黑蛇', 'pt-BR': 'Jibóia', ja: 'サイドワインダー' },
  'Ancient Mummy': { en: 'Ancient Mummy', 'zh-TW': '邪惡木乃伊', 'pt-BR': 'Múmia Anciã', ja: 'エンシェントマミー' },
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
  '+{0}% de probabilidad de congelar al golpear': {
    en: '+{0}% chance to inflict Freeze on hit',
    'zh-TW': '攻擊時 +{0}% 機率令目標冰凍',
    'pt-BR': '+{0}% de chance de congelar ao atacar',
    ja: '攻撃時+{0}%の確率で凍結を付与',
  },
  '+{0}% de probabilidad de congelar al atacante cuerpo a cuerpo': {
    en: '+{0}% chance to freeze melee attackers when hit',
    'zh-TW': '受到近戰攻擊時 +{0}% 機率令攻擊者冰凍',
    'pt-BR': '+{0}% de chance de congelar atacantes corpo a corpo ao ser atingido',
    ja: '近接攻撃を受けた時+{0}%の確率で攻撃者を凍結',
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
  // E3 原作卡片擴充異常狀態說明（#4024 Plankton Card）
  '+{0}% de probabilidad de dormir al golpear': {
    en: '+{0}% chance to inflict Sleep on hit',
    'zh-TW': '攻擊時 +{0}% 機率令目標睡眠',
    'pt-BR': '+{0}% de chance de causar Sono ao atacar',
    ja: '攻撃時 +{0}% の確率で睡眠付与',
  },
  // E4 擴充料理與消耗品（名稱與效果說明）
  'Mochi de artemisa': {
    en: 'Mugwort Mochi',
    'zh-TW': '艾草麻糬',
    'pt-BR': 'Mochi de artemísia',
    ja: 'よもぎ餅',
  },
  'Pergamino de agilidad': {
    en: 'Agility Blessing Scroll',
    'zh-TW': '敏捷祝福卷軸',
    'pt-BR': 'Pergaminho de agilidade',
    ja: '速度増加の巻物',
  },
  'Caldo de panacea': {
    en: 'Panacea Broth',
    'zh-TW': '萬能藥膳',
    'pt-BR': 'Caldo de panaceia',
    ja: '万能薬膳',
  },
  'Estofado de aliento de dragón': {
    en: 'Dragon Breath Stew',
    'zh-TW': '龍息元素燉鍋',
    'pt-BR': 'Ensopado de sopro do dragão',
    ja: 'ドラゴンブレスシチュー',
  },
  'Brebaje de Yggdrasil': {
    en: 'Yggdrasil Brew',
    'zh-TW': '天地樹果釀',
    'pt-BR': 'Elixir de Yggdrasil',
    ja: 'イグドラシル酒',
  },
  '+{0}% de resistencia a estados alterados': {
    en: '+{0}% status ailment resistance',
    'zh-TW': '全異常狀態抗性 +{0}%',
    'pt-BR': '+{0}% de resistência a estados alterados',
    ja: '状態異常耐性 +{0}%',
  },
  'Reduce a la mitad la ralentización y la maldición': {
    en: 'Halves Slow and Curse movement penalties',
    'zh-TW': '緩速與詛咒的減速效果減半',
    'pt-BR': 'Reduz pela metade a lentidão e a maldição',
    ja: 'スロウ・呪いによる移動速度低下を半減',
  },
  '-{0}% de daño continuo de veneno, sangrado y petrificación': {
    en: '-{0}% Poison, Bleeding, and Stone Curse DoT damage',
    'zh-TW': '中毒、出血、石化持續傷害 -{0}%',
    'pt-BR': '-{0}% de dano contínuo de veneno, sangramento e petrificação',
    ja: '毒・出血・石化の継続ダメージ -{0}%',
  },
  '-{0}% de daño de Agua, Fuego, Viento y Tierra': {
    en: '-{0}% damage from Water, Fire, Wind, and Earth',
    'zh-TW': '受到水、火、風、地屬性傷害 -{0}%',
    'pt-BR': '-{0}% de dano de Água, Fogo, Vento e Terra',
    ja: '水・火・風・地属性からのダメージ -{0}%',
  },
  'Recupera un {0}% HP máximo y limpia estados al bajar del {1}% HP ({2} vez por partida)': {
    en: 'Restores {0}% Max HP and clears ailments below {1}% HP ({2} per run)',
    'zh-TW': 'HP 降至 {1}% 以下時回復 {0}% 最大生命並清除所有異常狀態（每局 {2} 次）',
    'pt-BR': 'Recupera {0}% HP máximo e limpa estados abaixo de {1}% HP ({2} vez por partida)',
    ja: 'HP{1}%以下で最大HP{0}%回復し状態異常を全解除（{2}回限り）',
  },
  'Objetos de partida': {
    en: 'Run items',
    'zh-TW': '局內道具',
    'pt-BR': 'Itens da partida',
    ja: '冒険アイテム',
  },
  // E6-2 普隆德拉迷宮（關卡與怪物名稱）
  'Bosque Laberinto': {
    en: 'Labyrinth Forest',
    'zh-TW': '普隆德拉迷宮',
    'pt-BR': 'Floresta do Labirinto',
    ja: '迷宮の森',
  },
  'Norte de Prontera': {
    en: 'North of Prontera',
    'zh-TW': '普隆德拉北方',
    'pt-BR': 'Norte de Prontera',
    ja: 'プロンテラ北部',
  },
  'Adéntrate en el bosque laberinto y derrota a Baphomet.': {
    en: 'Venture into the Labyrinth Forest and defeat Baphomet.',
    'zh-TW': '深入普隆德拉迷宮森林，擊敗巴風特。',
    'pt-BR': 'Adentre a Floresta do Labirinto e derrote Bafomé.',
    ja: '迷宮の森の奥へ進み、バフォメットを倒そう。',
  },
  'Baphomet Jr.': {
    en: 'Baphomet Jr.',
    'zh-TW': '小巴風特',
    'pt-BR': 'Bafomé Jr.',
    ja: 'バフォメット.Jr',
  },
  'Hunter Fly': {
    en: 'Hunter Fly',
    'zh-TW': '獵蠅',
    'pt-BR': 'Mosca Caçadora',
    ja: 'ハンターフライ',
  },
  'Killer Mantis': {
    en: 'Killer Mantis',
    'zh-TW': '殺手螳螂',
    'pt-BR': 'Louva-a-Deus Assassino',
    ja: 'キラーマンティス',
  },
  // E6-3 獸人村（地點、說明與新增怪物名稱；Aldea orca／High Orc／Orc Hero 等已由原作收錄）
  'Este de Geffen': {
    en: 'East of Geffen',
    'zh-TW': '吉芬東方',
    'pt-BR': 'Leste de Geffen',
    ja: 'ゲフェン東部',
  },
  'Recorre la aldea orca y derrota a Orc Hero.': {
    en: 'March through the Orc Village and defeat Orc Hero.',
    'zh-TW': '深入獸人村落，擊敗獸人英雄。',
    'pt-BR': 'Atravesse a Vila dos Orcos e derrote Orc Herói.',
    ja: 'オーク村を突き進み、オークヒーローを倒そう。',
  },
  'Orc Baby': {
    en: 'Orc Baby',
    'zh-TW': '獸人嬰兒',
    'pt-BR': 'Bebê Orc',
    ja: 'オークベイビー',
  },
  'Orc Archer': {
    en: 'Orc Archer',
    'zh-TW': '獸人弓箭手',
    'pt-BR': 'Arqueiro Orc',
    ja: 'オークアーチャー',
  },
  'Orc Zombie': {
    en: 'Orc Zombie',
    'zh-TW': '獸人腐屍',
    'pt-BR': 'Orc Zumbi',
    ja: 'オークゾンビ',
  },
  // E6-4 玩具工廠（關卡、怪物、頭目與新招式名稱；Ventisca 原作已收錄）
  'Fábrica de juguetes': {
    en: 'Toy Factory',
    'zh-TW': '玩具工廠',
    'pt-BR': 'Fábrica de Brinquedos',
    ja: 'おもちゃ工場',
  },
  'Lutie': {
    en: 'Lutie',
    'zh-TW': '薑餅城',
    'pt-BR': 'Lutie',
    ja: 'ルティエ',
  },
  'Cruza Lutie y derrota a Garm y Stormy Knight.': {
    en: 'Cross Lutie and defeat Garm and Stormy Knight.',
    'zh-TW': '穿越薑餅城與冰雪防線，擊敗卡崙與冰暴騎士。',
    'pt-BR': 'Atravesse Lutie e derrote Hatii e Cavaleiro da Tempestade.',
    ja: 'ルティエを抜け、ハティーとストームナイトを倒そう。',
  },
  'Cookie': {
    en: 'Cookie',
    'zh-TW': '邪惡薑餅人',
    'pt-BR': 'Cookie',
    ja: 'クッキー',
  },
  'Christmas Goblin': {
    en: 'Christmas Goblin',
    'zh-TW': '聖誕哥布靈',
    'pt-BR': 'Goblin Natalino',
    ja: 'クリスマスゴブリン',
  },
  'Myst Case': {
    en: 'Myst Case',
    'zh-TW': '邪惡禮盒',
    'pt-BR': 'Presente',
    ja: 'ミストケース',
  },
  'Cruiser': {
    en: 'Cruiser',
    'zh-TW': '玩具士兵',
    'pt-BR': 'Soldadinho de Chumbo',
    ja: 'クルーザー',
  },
  'Siroma': {
    en: 'Siroma',
    'zh-TW': '雪獸',
    'pt-BR': 'Siroma',
    ja: 'シロマ',
  },
  'Gazeti': {
    en: 'Gazeti',
    'zh-TW': '蓋俄斯提',
    'pt-BR': 'Gazeti',
    ja: 'ゲイズティ',
  },
  'Ice Titan': {
    en: 'Ice Titan',
    'zh-TW': '寒冰巨人',
    'pt-BR': 'Titã de Gelo',
    ja: 'アイスタイタン',
  },
  'Garm Baby': {
    en: 'Garm Baby',
    'zh-TW': '卡崙寶寶',
    'pt-BR': 'Filhote de Hatii',
    ja: 'ハティーベベ',
  },
  'Garm': {
    en: 'Garm',
    'zh-TW': '卡崙',
    'pt-BR': 'Hatii',
    ja: 'ハティー',
  },
  'Stormy Knight': {
    en: 'Stormy Knight',
    'zh-TW': '冰暴騎士',
    'pt-BR': 'Cavaleiro da Tempestade',
    ja: 'ストームナイト',
  },
  'Nova gélida': {
    en: 'Frost Nova',
    'zh-TW': '冰凍新星',
    'pt-BR': 'Nova Gélida',
    ja: 'フロストノヴァ',
  },
  'Corte vendaval': {
    en: 'Wind Cutter',
    'zh-TW': '烈風斬',
    'pt-BR': 'Corte Vendaval',
    ja: 'ウィンドカッター',
  },
  'Carga de ventisca': {
    en: 'Gale Charge',
    'zh-TW': '寒風突擊',
    'pt-BR': 'Investida Glacial',
    ja: 'ブリザード突撃',
  },
  'Lanza de hielo': {
    en: 'Cold Bolt',
    'zh-TW': '冰箭連發',
    'pt-BR': 'Lança de Gelo',
    ja: 'コールドボルト',
  },
  'Estallido glacial': {
    en: 'Frost Diver',
    'zh-TW': '寒霜衝擊',
    'pt-BR': 'Rajada Congelante',
    ja: 'フロストダイバー',
  },
  'Salto glacial': {
    en: 'Glacial Leap',
    'zh-TW': '冰狼撲擊',
    'pt-BR': 'Salto Glacial',
    ja: 'グレイシャルリープ',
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
  'Stormy Knight Card': {
    zh: '冰暴騎士卡片',
    pt: 'Carta Cavaleiro da Tempestade',
    ja: 'ストームナイトカード',
  },
  'Garm Card': {
    zh: '卡崙卡片',
    pt: 'Carta Hatii',
    ja: 'ハティーカード',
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
