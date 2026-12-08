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
  // 單機版寵物訓練的標籤、效果及操作提示。
  "pet.training.title": {"en": "Pet Skills", "zh-TW": "寵物技能", "pt-BR": "Habilidades de mascote", "ja": "ペットスキル"},
  "pet.training.categories": {"en": "Pet skill categories", "zh-TW": "寵物技能分類", "pt-BR": "Categorias de habilidades de mascote", "ja": "ペットスキルの分類"},
  "pet.training.section.gather": {"en": "Gathering", "zh-TW": "拾取訓練", "pt-BR": "Coleta", "ja": "拾い集め"},
  "pet.training.section.preference": {"en": "Gathering instincts", "zh-TW": "拾取本能", "pt-BR": "Instintos de coleta", "ja": "収集の本能"},
  "pet.training.section.signature": {"en": "Signature skills", "zh-TW": "專屬技能", "pt-BR": "Habilidades exclusivas", "ja": "固有スキル"},
  "pet.training.gather": {"en": "Crystal Fetch", "zh-TW": "寵物撿結晶", "pt-BR": "Coleta de cristais", "ja": "結晶拾い"},
  "pet.training.gather.desc": {"en": "Your pet brings back nearby EXP crystals and Zeny from beyond your pickup range. Its pickup range is a quarter of yours. It rests for 2 seconds after each trip.", "zh-TW": "寵物會撿回你拾取範圍外的經驗結晶與金幣。牠的拾取範圍是你的四分之一。每趟回來後休息 2 秒。", "pt-BR": "Seu mascote traz cristais de EXP e Zeny próximos que estão fora do seu alcance de coleta. O alcance de coleta dele é um quarto do seu. Ele descansa 2 segundos após cada viagem.", "ja": "ペットがあなたの拾得範囲の外にある近くの経験値結晶とZenyを拾ってきます。ペットの拾得範囲はあなたの4分の1です。戻るたびに2秒休みます。"},
  "pet.training.leash": {"en": "Long Leash", "zh-TW": "長繩", "pt-BR": "Coleira longa", "ja": "長いリード"},
  "pet.training.leash.desc": {"en": "Each rank increases search range by 20%.", "zh-TW": "每階增加 20% 搜尋範圍。", "pt-BR": "Cada nível aumenta o alcance de busca em 20%.", "ja": "ランクが1つ上がるごとに探索範囲が20%広がります。"},
  "pet.training.paws": {"en": "Quick Paws", "zh-TW": "快爪", "pt-BR": "Patas velozes", "ja": "すばやい足"},
  "pet.training.paws.desc": {"en": "Each rank increases movement speed by 20% and cuts rest time by 0.2 seconds.", "zh-TW": "每階增加 20% 移動速度，並縮短 0.2 秒休息時間。", "pt-BR": "Cada nível aumenta a velocidade de movimento em 20% e reduz o descanso em 0,2 segundo.", "ja": "ランクが1つ上がるごとに移動速度が20%上がり、休憩時間が0.2秒短くなります。"},
  "pet.training.crystal": {"en": "Crystal Tender", "zh-TW": "結晶牧者", "pt-BR": "Guardião de cristais", "ja": "結晶の番人"},
  "pet.training.crystal.desc": {"en": "Prioritizes EXP crystals and doubles their search range.", "zh-TW": "優先撿回經驗結晶。結晶的搜尋範圍加倍。", "pt-BR": "Prioriza os cristais de EXP e dobra o alcance de busca desses cristais.", "ja": "経験値結晶を優先して拾います。結晶の探索範囲が2倍になります。"},
  "pet.training.gold": {"en": "Gold Seeker", "zh-TW": "尋金者", "pt-BR": "Caçador de ouro", "ja": "金貨探し"},
  "pet.training.gold.desc": {"en": "Prioritizes coins and brings back 10% more Zeny.", "zh-TW": "優先撿回金幣。每次撿回的金幣增加 10%。", "pt-BR": "Prioriza as moedas e traz 10% mais Zeny.", "ja": "硬貨を優先して拾います。拾ってくるZenyが10%増えます。"},
  "pet.training.instinct": {"en": "Pet Instinct", "zh-TW": "寵物本能", "pt-BR": "Instinto do mascote", "ja": "ペットの本能"},
  "pet.training.instinct.desc": {"en": "Unlocks rank 1 of each pet’s signature skill. Each upgrade improves the effect and reduces cooldown by 2 seconds.", "zh-TW": "解鎖每隻寵物的第 1 階專屬技能。每次升階都會強化效果，並縮短 2 秒冷卻時間。", "pt-BR": "Desbloqueia o nível 1 da habilidade exclusiva de cada mascote. Cada nível melhora o efeito e reduz a recarga em 2 segundos.", "ja": "各ペットの固有スキルをランク1で解放します。ランクが上がると効果が強くなり、クールダウンが2秒短くなります。"},
  "pet.training.effect.heal": {"en": "Restores {value}% of your max HP every {cooldown} seconds.", "zh-TW": "每 {cooldown} 秒為你回復 {value}% 最大 HP。", "pt-BR": "Recupera {value}% do seu HP máximo a cada {cooldown} segundos.", "ja": "{cooldown}秒ごとに、あなたの最大HPの{value}%を回復します。"},
  "pet.training.effect.damage": {"en": "Deals {value} base damage to a nearby enemy every {cooldown} seconds.", "zh-TW": "每 {cooldown} 秒對附近一名敵人造成 {value} 點基礎傷害。", "pt-BR": "Causa {value} de dano base a um inimigo próximo a cada {cooldown} segundos.", "ja": "{cooldown}秒ごとに、近くの敵1体に{value}の基本ダメージを与えます。"},
  "pet.training.effect.slow": {"en": "Every {cooldown} seconds, slows a nearby enemy by {value}% for {duration} seconds.", "zh-TW": "每 {cooldown} 秒使附近一名敵人減速 {value}%，持續 {duration} 秒。", "pt-BR": "A cada {cooldown} segundos, reduz a velocidade de um inimigo próximo em {value}% por {duration} segundos.", "ja": "{cooldown}秒ごとに、近くの敵1体の移動速度を{duration}秒間{value}%下げます。"},
  "pet.training.effect.shield": {"en": "Grants you a shield for {value}% of your max HP every {cooldown} seconds.", "zh-TW": "每 {cooldown} 秒為你提供相當於最大 HP {value}% 的護盾。", "pt-BR": "Concede a você um escudo equivalente a {value}% do seu HP máximo a cada {cooldown} segundos.", "ja": "{cooldown}秒ごとに、あなたに最大HPの{value}%分のシールドを付与します。"},
  "pet.training.effect.speed": {"en": "Every {cooldown} seconds, increases your movement speed by {value}% for {duration} seconds.", "zh-TW": "每 {cooldown} 秒使你的移動速度增加 {value}%，持續 {duration} 秒。", "pt-BR": "A cada {cooldown} segundos, aumenta sua velocidade de movimento em {value}% por {duration} segundos.", "ja": "{cooldown}秒ごとに、あなたの移動速度が{duration}秒間{value}%上がります。"},
  "pet.training.damage": {"en": "Pet Skill", "zh-TW": "寵物技能", "pt-BR": "Habilidade de mascote", "ja": "ペットスキル"},
  "pet.training.zeny": {"en": "{n} Zeny", "zh-TW": "{n} 金幣", "pt-BR": "{n} Zeny", "ja": "{n} Zeny"},
  "pet.training.rank": {"en": "Rank {n}/{max}", "zh-TW": "第 {n}／{max} 階", "pt-BR": "Nível {n}/{max}", "ja": "ランク {n}/{max}"},
  "pet.training.max": {"en": "Max rank", "zh-TW": "滿階", "pt-BR": "Nível máximo", "ja": "最大ランク"},
  "pet.training.plus": {"en": "Upgrade {name}", "zh-TW": "升級{name}", "pt-BR": "Melhorar {name}", "ja": "「{name}」のランクを上げる"},
  "pet.training.minus": {"en": "Refund one rank of {name}", "zh-TW": "退回{name}的一階", "pt-BR": "Reembolsar um nível de {name}", "ja": "「{name}」のランクを1つ下げる"},
  "pet.training.reset": {"en": "Reset skills", "zh-TW": "重置技能", "pt-BR": "Redefinir habilidades", "ja": "スキルリセット"},
  "pet.training.refund": {"en": "Refund {n} Zeny", "zh-TW": "退回 {n} 金幣", "pt-BR": "Reembolsa {n} Zeny", "ja": "{n} Zenyが戻る"},
  "pet.training.needPet": {"en": "Obtain this pet to upgrade its skill.", "zh-TW": "取得這隻寵物後可升級牠的技能。", "pt-BR": "Obtenha este mascote para melhorar a habilidade dele.", "ja": "このペットを入手するとスキルを強化できます。"},
  "pet.training.prerequisite": {"en": "Unlock {name} to upgrade this skill.", "zh-TW": "先解鎖{name}，才能升級這項技能。", "pt-BR": "Desbloqueie {name} para melhorar esta habilidade.", "ja": "このスキルを強化するには、先に「{name}」を解放してください。"},
  "pet.training.exclusive": {"en": "Refund all ranks of {name} to unlock this skill.", "zh-TW": "先把{name}降到 0 階，才能解鎖這項技能。", "pt-BR": "Reembolse todos os níveis de {name} para desbloquear esta habilidade.", "ja": "このスキルを解放するには、先に「{name}」をランク0に戻してください。"},
  "pet.training.dependent": {"en": "Reduce {skills} to rank {rank} to refund {name}.", "zh-TW": "先把{skills}降到 {rank} 階，才能退回{name}。", "pt-BR": "Reduza {skills} ao nível {rank} para reembolsar {name}.", "ja": "「{name}」を払い戻すには、先に{skills}をランク{rank}に戻してください。"},
  "pet.training.needZeny": {"en": "You need {n} more Zeny to upgrade.", "zh-TW": "還差 {n} 金幣才能升級。", "pt-BR": "Faltam {n} Zeny para melhorar a habilidade.", "ja": "強化するには、あと{n} Zeny必要です。"},
  "pet.training.saved": {"en": "Pet training saved.", "zh-TW": "已儲存寵物訓練。", "pt-BR": "Treinamento do mascote salvo.", "ja": "ペットの訓練を保存しました。"},
  "pet.training.signature.poring": {"en": "Soft Mending", "zh-TW": "柔軟療癒", "pt-BR": "Alívio Suave", "ja": "やさしい癒やし"},
  "pet.training.signature.lunatic": {"en": "Moon Rabbit Dash", "zh-TW": "月兔跳躍", "pt-BR": "Salto do Coelho Lunar", "ja": "月うさぎの跳躍"},
  "pet.training.signature.drops": {"en": "Searing Hop", "zh-TW": "熱砂跳擊", "pt-BR": "Salto Ardente", "ja": "熱砂の跳撃"},
  "pet.training.signature.picky": {"en": "Chick Peck", "zh-TW": "雛鳥啄擊", "pt-BR": "Bicada do Pintinho", "ja": "ひなのつつき"},
  "pet.training.signature.savage_babe": {"en": "Boar Guard", "zh-TW": "野豬守護", "pt-BR": "Guarda do Javali", "ja": "イノシシの守り"},
  "pet.training.signature.baby_desert_wolf": {"en": "Wolf Pup Sprint", "zh-TW": "幼狼疾行", "pt-BR": "Corrida do Lobinho", "ja": "子狼の疾走"},
  "pet.training.signature.rocker": {"en": "Field Serenade", "zh-TW": "草原鳴奏", "pt-BR": "Serenata dos Campos", "ja": "草原のセレナーデ"},
  "pet.training.signature.familiar": {"en": "Dusk Echolocation", "zh-TW": "暮蝠音波", "pt-BR": "Eco do Crepúsculo", "ja": "黄昏の超音波"},
  "pet.training.signature.mastering": {"en": "Poring King’s Favor", "zh-TW": "波利王恩惠", "pt-BR": "Favor do Rei Poring", "ja": "ポリン王の恵み"},
  "pet.training.signature.whisper": {"en": "Ghost Veil", "zh-TW": "幽靈薄紗", "pt-BR": "Véu Fantasma", "ja": "幽霊のヴェール"},
  "pet.training.signature.spore": {"en": "Spore Snare", "zh-TW": "孢子絆足", "pt-BR": "Armadilha de Esporos", "ja": "胞子の足止め"},
  "pet.training.signature.poison_spore": {"en": "Venom Spore", "zh-TW": "毒孢飛散", "pt-BR": "Esporos Venenosos", "ja": "毒胞子の飛散"},
  "pet.training.signature.poporing": {"en": "Acid Splash", "zh-TW": "酸液噴濺", "pt-BR": "Jato Ácido", "ja": "酸液のしぶき"},
  "pet.training.signature.smokie": {"en": "Quick Scurry", "zh-TW": "機敏小跑", "pt-BR": "Corrida Ligeira", "ja": "すばやい駆け足"},
  "pet.training.signature.dokebi": {"en": "Ember Mallet", "zh-TW": "鬼火敲擊", "pt-BR": "Martelada de Brasas", "ja": "鬼火の一撃"},
  "pet.training.signature.nine_tail": {"en": "Ninefold Foxfire", "zh-TW": "九尾狐焰", "pt-BR": "Fogo da Raposa de Nove Caudas", "ja": "九尾の狐火"},
  "pet.training.signature.willow": {"en": "Willow Tangle", "zh-TW": "柳枝纏繞", "pt-BR": "Ramos Enredantes", "ja": "柳の枝絡め"},
  "pet.training.signature.angeling": {"en": "Angelic Touch", "zh-TW": "天使輕撫", "pt-BR": "Toque Angelical", "ja": "天使の手当て"},
  "pet.training.signature.munak": {"en": "Talisman Guard", "zh-TW": "靈符護身", "pt-BR": "Proteção do Talismã", "ja": "護符の守り"},
  "pet.training.signature.bon_gun": {"en": "Graveward Seal", "zh-TW": "守墓印記", "pt-BR": "Selo da Tumba", "ja": "墓守の封印"},
  "pet.training.signature.sohee": {"en": "Moonwater Snare", "zh-TW": "水月牽引", "pt-BR": "Armadilha da Água Lunar", "ja": "水月の足止め"},
  "pet.training.signature.hyegun": {"en": "Nightwatch Ward", "zh-TW": "夜巡庇護", "pt-BR": "Proteção da Vigília", "ja": "夜回りの加護"},
  "pet.training.signature.cat_o_nine_tail": {"en": "Spectral Claw", "zh-TW": "九尾靈爪", "pt-BR": "Garra Espectral", "ja": "九尾の霊爪"},
  "pet.training.signature.moonlight": {"en": "Moonshade Steps", "zh-TW": "月影疾步", "pt-BR": "Passos de Luar", "ja": "月影の足取り"},
  "pet.training.signature.petite": {"en": "Hatchling Breath", "zh-TW": "幼龍吐息", "pt-BR": "Sopro do Filhote", "ja": "子竜の息吹"},
  "pet.training.signature.goblin_leader": {"en": "Captain’s Signal", "zh-TW": "隊長號令", "pt-BR": "Sinal do Capitão", "ja": "隊長の号令"},
  "pet.training.signature.dark_snake_lord": {"en": "Serpent King’s Gaze", "zh-TW": "蛇影凝視", "pt-BR": "Olhar do Rei Serpente", "ja": "蛇王のまなざし"},

  // 原作 main-B5fPZH1M.js 的蛇王染色解鎖與造型師行內翻譯。
  'Tinte Shadow desbloqueado.': {
    en: 'Shadow dye unlocked.', 'zh-TW': '已解鎖 Shadow 染色。',
    'pt-BR': 'Tintura Shadow desbloqueada.', ja: 'Shadowの染料を解放しました。',
  },
  'Tinte desbloqueado: {name}': {
    en: 'Dye unlocked: {name}', 'zh-TW': '已解鎖 {name} 染色。',
    'pt-BR': 'Tintura desbloqueada: {name}', ja: '染料を解放しました：{name}',
  },
  'Se desbloquea al derrotar a Evil Snake Lord en el Festival de los Faroles.': {
    en: 'Unlocked by defeating Evil Snake Lord in the Lantern Festival.',
    'zh-TW': '在龍之城燈籠祭擊敗蛇王一次後解鎖。',
    'pt-BR': 'Desbloqueado ao derrotar Evil Snake Lord no Festival das Lanternas.',
    ja: 'ランタン祭りでエビルスネイクロードを倒すと解放されます。',
  },
  // 原作 standalone-battle-controls.js 的獨立行內翻譯。
  'Opciones de combate': {
    en: 'Battle controls', 'zh-TW': '戰鬥快捷設定', 'pt-BR': 'Opções de combate', ja: '戦闘設定',
  },
  'Velocidad {n}×': {
    en: '{n}×', 'zh-TW': '速度 {n}×', 'pt-BR': '{n}×', ja: '速度 {n}×',
  },
  'Cambiar 1× → 2× → 3× → 1×': {
    en: 'Cycle 1× → 2× → 3× → 1×', 'zh-TW': '點擊切換 1× → 2× → 3× → 1×',
    'pt-BR': 'Alternar 1× → 2× → 3× → 1×', ja: '1× → 2× → 3× → 1× の順に切り替え',
  },
  'Omitir': {
    en: 'Skip', 'zh-TW': '略過展示', 'pt-BR': 'Pular', ja: '表示省略',
  },
  'battle-shortcuts\u0004Cartas': {
    en: 'Cards', 'zh-TW': '選取卡片', 'pt-BR': 'Cartas', ja: 'スキル',
  },
  'battle-shortcuts\u0004Cofre': {
    en: 'Chest', 'zh-TW': '選取寶箱', 'pt-BR': 'Baú', ja: '宝箱',
  },
  'Omite la presentación del botín; conserva los premios.': {
    en: 'Show drops as brief notices; keep every reward.',
    'zh-TW': '略過掉落展示，改用簡短提示。獎勵照常取得。',
    'pt-BR': 'Mostra drops em avisos curtos; mantém os prêmios.',
    ja: '報酬をそのまま獲得し、表示を短い通知にします。',
  },
  'Prioriza las habilidades enfocadas; las demás se eligen al azar.': {
    en: 'Prefer focused skills; otherwise choose at random.',
    'zh-TW': '優先選擇已標記的技能。其餘依原規則隨機選擇。',
    'pt-BR': 'Prioriza habilidades marcadas; senão escolhe ao acaso.',
    ja: '指定したスキルを優先し、それ以外はランダムに選びます。',
  },
  'Elige premios compatibles; los reemplazos se eligen a mano.': {
    en: 'Choose compatible rewards; select replacements by hand.',
    'zh-TW': '自動選擇相容獎勵。需要替換現有物品時仍手動選擇。',
    'pt-BR': 'Escolhe prêmios compatíveis; trocas são manuais.',
    ja: '適合する報酬を自動選択し、装備交換は手動で選びます。',
  },
  // 升級卡片說明的第二行（使用者 2026-12-08 指定的格式：「（目前 +5 xxxx）」）。
  'Ahora {v}': {
    en: '(Now {v})',
    'zh-TW': '（目前 {v}）',
    'pt-BR': '(Agora {v})',
    ja: '（現在 {v}）',
  },
  // 標題畫面品牌列（原作 .sp-tags 的第二格，各語系相同）。
  'ro-survivors.com': { en: 'ro-survivors.com', 'zh-TW': 'ro-survivors.com', 'pt-BR': 'ro-survivors.com', ja: 'ro-survivors.com' },
  // --- 標題畫面「今日更新」預覽（原作 standalone-news.js 的 #sp-today） ---
  'Novedades de hoy': {
    en: "Today's update",
    'zh-TW': '今日更新',
    'pt-BR': 'Novidades de hoje',
    ja: '本日のアップデート',
  },
  'Historial completo': {
    en: 'Full changelog',
    'zh-TW': '完整更新紀錄',
    'pt-BR': 'Histórico completo',
    ja: '更新履歴をすべて見る',
  },
  'La actualización de hoy no se puede mostrar. Vuelve a cargar la página más tarde.': {
    en: "Today's update cannot be shown. Reload the page later.",
    'zh-TW': '今日更新暫時無法顯示，請稍後重新整理。',
    'pt-BR': 'Não é possível mostrar as novidades de hoje. Recarregue a página mais tarde.',
    ja: '本日の更新を表示できません。しばらくしてから再読み込みしてください。',
  },
  // --- 自動備份（原作沒有的新功能，wave172） ---
  'Copia de seguridad automática': {
    en: 'Automatic backup',
    'zh-TW': '自動備份',
    'pt-BR': 'Cópia de segurança automática',
    ja: '自動バックアップ',
  },
  'Guarda tu partida en una carpeta de tu ordenador': {
    en: 'Save your run into a folder on your computer',
    'zh-TW': '把存檔備份到電腦上的資料夾',
    'pt-BR': 'Guarde a sua partida numa pasta do seu computador',
    ja: 'セーブをパソコンのフォルダーに保存します',
  },
  'Elegir carpeta de copia': {
    en: 'Choose backup folder',
    'zh-TW': '選擇備份資料夾',
    'pt-BR': 'Escolher pasta da cópia',
    ja: 'バックアップ先フォルダーを選ぶ',
  },
  'Cambiar carpeta': {
    en: 'Change folder',
    'zh-TW': '變更資料夾',
    'pt-BR': 'Mudar pasta',
    ja: 'フォルダーを変更',
  },
  'Reactivar la copia automática': {
    en: 'Re-enable automatic backup',
    'zh-TW': '重新啟用自動備份',
    'pt-BR': 'Reativar a cópia automática',
    ja: '自動バックアップを再有効化',
  },
  'Desactivar la copia automática': {
    en: 'Turn off automatic backup',
    'zh-TW': '停用自動備份',
    'pt-BR': 'Desativar a cópia automática',
    ja: '自動バックアップを停止',
  },
  'Activa': {
    en: 'On',
    'zh-TW': '已啟用',
    'pt-BR': 'Ativa',
    ja: '有効',
  },
  'Sin configurar': {
    en: 'Not set up',
    'zh-TW': '未設定',
    'pt-BR': 'Não configurada',
    ja: '未設定',
  },
  'Necesita permiso para volver a escribir': {
    en: 'Needs permission to write again',
    'zh-TW': '需要重新授權才能寫入',
    'pt-BR': 'Precisa de permissão para voltar a escrever',
    ja: '書き込みの許可が必要です',
  },
  'No se pudo escribir la copia': {
    en: 'The backup could not be written',
    'zh-TW': '備份寫入失敗',
    'pt-BR': 'Não foi possível escrever a cópia',
    ja: 'バックアップを書き込めませんでした',
  },
  'Carpeta: {name}': {
    en: 'Folder: {name}',
    'zh-TW': '資料夾：{name}',
    'pt-BR': 'Pasta: {name}',
    ja: 'フォルダー: {name}',
  },
  'Última copia: {time}': {
    en: 'Last backup: {time}',
    'zh-TW': '最後備份：{time}',
    'pt-BR': 'Última cópia: {time}',
    ja: '最終バックアップ: {time}',
  },
  'Este navegador no permite elegir una carpeta. Usa «Exportar partida» en la selección de personaje.': {
    en: 'This browser cannot pick a folder. Use “Export save” on the character select screen instead.',
    'zh-TW': '這個瀏覽器不支援選擇資料夾。請改用角色選擇畫面的「匯出存檔」。',
    'pt-BR': 'Este navegador não permite escolher uma pasta. Use «Exportar partida» na seleção de personagem.',
    ja: 'このブラウザーではフォルダーを選べません。キャラクター選択画面の「セーブを書き出す」を使ってください。',
  },
  'Si pierdes la partida, usa «Importar partida» en la selección de personaje y elige el archivo de la carpeta de copia.': {
    en: 'If you lose your save, use “Import save” on the character select screen and pick the file from the backup folder.',
    'zh-TW': '如果存檔遺失，請用角色選擇畫面的「匯入存檔」選擇備份資料夾中的檔案。',
    'pt-BR': 'Se perder a partida, use «Importar partida» na seleção de personagem e escolha o ficheiro da pasta da cópia.',
    ja: 'セーブを失ったときは、キャラクター選択画面の「セーブを読み込む」でバックアップ先フォルダーのファイルを選んでください。',
  },
  // 原作 O9 使用範圍，Q9 的同名鍵使用階級。
  'wiki-difficulty\u0004Rango': {
    en: 'Range',
    'zh-TW': '範圍',
    'pt-BR': 'Faixa',
    ja: '範囲',
  },
  // 原作操作表的方向鍵與技能說明中的箭使用不同語境。
  'wiki-controls\u0004flechas': {
    en: 'arrows',
    'zh-TW': '方向鍵',
    'pt-BR': 'setas',
    ja: '矢印キー',
  },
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
  'La puerta de la Endless Tower: oleadas sin fin.': {
    en: 'The Endless Tower gate: endless waves.',
    'zh-TW': '魔物終結塔的入口：無盡波次。',
    'pt-BR': 'A porta da Torre sem Fim: ondas sem fim.',
    ja: 'エンドレスタワーの門：終わりのないウェーブ。',
  },
  'Guarda en 3 presets por personaje sus stats, talentos, equipo con sus cartas, cosméticos, tinte y pet, y te los vuelve a poner con un clic.': {
    en: 'Saves 3 presets per character with their stats, talents, gear with its cards, cosmetics, dye and pet, and puts them back on with one click.',
    'zh-TW': '每個角色可儲存 3 組預設組合：素質、天賦、裝備與其卡片、外觀、染色與寵物，一鍵即可換回。',
    'pt-BR': 'Guarda 3 presets por personagem com atributos, talentos, equipamento com suas cartas, cosméticos, tintura e mascote, e os coloca de volta com um clique.',
    ja: 'キャラクターごとに3つのプリセットで、ステータス、タレント、カード付きの装備、コスチューム、染料、ペットを保存し、ワンクリックで元に戻します。',
  },
  'Te lleva al Festival de los Faroles, el stage de temporada: sus monstruos sueltan su equipo y sus cartas y cada jefe, además, una bola del gacha (cosméticos y cartas de jefe). Desde su panel también abres las bolas y ves tu colección.': {
    en: 'Takes you to the Lantern Festival, the seasonal stage: its monsters drop their gear and cards, and each boss also drops a gacha ball (cosmetics and boss cards). From her panel you can also open your balls and see your collection.',
    'zh-TW': '帶你前往季節關卡燈籠節：那裡的怪物會掉落自己的裝備和卡片，每個頭目還會掉一顆扭蛋（造型和頭目卡片）。從她的面板也可以打開扭蛋、查看收藏。',
    'pt-BR': 'Leva você ao Festival das Lanternas, a fase de temporada: os monstros soltam seus equipamentos e cartas, e cada chefe também solta uma bola do gacha (cosméticos e cartas de chefe). No painel dela você também abre as bolas e vê sua coleção.',
    ja: '季節のステージ、灯籠祭りへ案内します。モンスターは装備とカードを落とし、ボスはさらにガチャ玉（コスチュームとボスのカード）を落とします。彼女のパネルから玉を開けたり、コレクションを見たりもできます。',
  },
  'Mata sin parar': {
    en: 'Keep killing',
    'zh-TW': '不停擊殺',
    'pt-BR': 'Mate sem parar',
    ja: '倒し続けろ',
  },
  "Solo para personajes con 2nd job. Pisos de un minuto, cada vez más duros, con monstruos que no paran de salir: para superar cada uno hay que llegar a sus puntos mínimos y, si tiene jefes, matarlos antes de que acabe el tiempo; si no, se acaba la partida. Los pisos 10, 20, 30... duran dos minutos y solo sale el MVP del bloque, que llama a 30 monstruos cada 15 segundos: hay que matarlo a tiempo. Al empezar eliges la Deity de una de tus skills (sube un rango cada 10 pisos) y antes de cada piso eliges una de las cartas de mejora común que salen, una para el ataque básico y otra por cada skill que llevas (+3% de daño y +0,5% de vida, como al subir de nivel); tras los pisos 5 y 10 de cada bloque, las cartas son épicas. Superar el piso 50 desbloquea el tinte Blood Savage para todos tus personajes (se pone en el Estilista). Una partida se puede guardar y retomar una sola vez, desde el principio del piso en el que ibas. Las mejoras y skills de la torre se compran con sus propios puntos en el Guardián.": {
    en: "2nd job characters only. One-minute floors that keep getting harder, with monsters that never stop coming: to clear each one you must reach its minimum points and, if it has bosses, kill them before time runs out; otherwise the run ends. Floors 10, 20, 30... last two minutes and only the MVP of the block shows up, summoning 30 monsters every 15 seconds: you have to kill it in time. At the start you pick the Deity of one of your skills (it goes up a rank every 10 floors) and before each floor you pick one of the common upgrade cards on offer, one for your basic attack and one for each skill you carry (+3% damage and +0.5% HP, like a level-up); after floors 5 and 10 of each block, the cards are epic. Clearing floor 50 unlocks the Blood Savage dye for all your characters (put it on at the Stylist). A run can be saved and resumed only once, from the start of the floor you were on. Tower upgrades and skills are bought with its own points at the Guardian.",
    'zh-TW': "僅限二轉角色。每層一分鐘、越來越難，怪物源源不絕：要通過每一層，必須達到最低分數，若有首領還要在時間內擊殺；否則本局結束。第 10、20、30……層持續兩分鐘，只有該區段的 MVP 出現，每 15 秒召喚 30 隻怪物：你必須及時擊殺牠。開始時選擇你某個技能的神祇（每 10 層提升一級），每層開始前從提供的普通強化卡片中選一張，一張給普通攻擊，你攜帶的每個技能各一張（傷害 +3%、HP +0.5%，就像升級一樣）；每個區段第 5 與第 10 層之後，卡片為史詩。通過第 50 層會為你所有角色解鎖 Blood Savage 染料（到造型師那裡換上）。每局只能儲存並繼續一次，從所在樓層的起點開始。塔的強化與技能用塔自己的點數向守護者購買。",
    'pt-BR': "Só para personagens com segunda classe. Andares de um minuto, cada vez mais duros, com monstros que não param de surgir: para concluir cada um é preciso chegar aos pontos mínimos dele e, se tiver chefes, matá-los antes que o tempo acabe; senão, a partida acaba. Os andares 10, 20, 30... duram dois minutos e só aparece o MVP do bloco, que chama 30 monstros a cada 15 segundos: é preciso matá-lo a tempo. Ao começar você escolhe a Divindade de uma das suas habilidades (sobe um grau a cada 10 andares) e antes de cada andar escolhe uma das cartas de melhoria comum que aparecem, uma para o ataque básico e outra para cada habilidade que você leva (+3% de dano e +0,5% de HP, como ao subir de nível); depois dos andares 5 e 10 de cada bloco, as cartas são épicas. Concluir o andar 50 desbloqueia a tintura Selvagem Sangrento para todos os seus personagens (aplicada no Estilista). Uma partida pode ser salva e retomada uma só vez, do começo do andar em que você estava. As melhorias e habilidades da torre são compradas com os próprios pontos dela no Guardião.",
    ja: "二次職のキャラクター限定。1分ごとの階がどんどん難しくなり、モンスターは途切れず押し寄せます。各階をクリアするには最低ポイントに届き、ボスがいれば時間内に倒す必要があります。できなければランは終了です。10階、20階、30階…は2分間で、そのブロックのMVPだけが出現し、15秒ごとにモンスターを30体召喚します。時間内に倒しましょう。開始時に自分のスキル1つの神格を選び（10階ごとにランクアップ）、各階の前に提示されたコモンの強化カードを、通常攻撃用と持っている各スキル用に1枚ずつ選びます（ダメージ+3%、HP+0.5%、レベルアップと同様）。各ブロックの5階と10階の後はエピックのカードになります。50階をクリアすると全キャラクターでブラッドサベージの染料が開放されます（スタイリストで適用）。ランは一度だけ保存して、いた階の最初から再開できます。タワーの強化とスキルは、守護者のところで専用ポイントで買えます。",
  },
  "Para subir con calma: empiezas en el piso en el que te quedaste, con tu Deity y las cartas que ya llevabas (las de skills que ya no llevas no cuentan), y sigues piso a piso como en la otra partida. Antes de entrar puedes volver a elegirlo todo: la Deity y una carta por piso hasta ese, con su calidad. Si caes, no cumples un piso o sales, la próxima vez vuelves al piso en el que estabas, con las cartas hasta el último que superaste. No da puntuación, pero cada piso superado da sus puntos de la torre y cuenta para tu mejor piso: la velocidad x2/x4 de la partida por puntuación, los tintes y los cosméticos de la torre. «Empezar de nuevo» te devuelve al piso 1 sin cartas; el mejor piso, los puntos y lo desbloqueado se quedan.": {
    en: "To climb at your own pace: you start on the floor where you left off, with your Deity and the cards you already had (cards for skills you no longer carry do not count), and keep going floor by floor as in the other run. Before going in you can pick everything again: the Deity and one card per floor up to that one, with its quality. If you fall, fail a floor or leave, next time you go back to the floor you were on, with the cards up to the last one you cleared. It gives no score, but every floor you clear gives its tower points and counts toward your best floor: the x2/x4 speed of the score mode, and the tower dyes and cosmetics. «Start over» takes you back to floor 1 with no cards; your best floor, your points and everything you unlocked stay.",
    'zh-TW': "讓你慢慢往上爬：從你上次停下的樓層開始，帶著你的神祇和已有的卡片（已經不攜帶的技能的卡片不算），像另一種模式一樣一層一層往上。進入前也可以全部重新選擇：神祇以及到該層為止每層一張卡片，品質照舊。倒下、沒達成某層目標或離開時，下次會回到你所在的樓層，帶著到最後通關那層為止的卡片。這個模式沒有分數，但每通關一層都會獲得該層的塔點數，並計入你的最佳樓層：計分模式的 x2/x4 速度，以及塔的染料和外觀。「重新開始」會讓你回到第 1 層、沒有卡片；最佳樓層、點數和已解鎖的內容都會保留。",
    'pt-BR': "Para subir com calma: você começa no andar onde parou, com sua Divindade e as cartas que já tinha (as de habilidades que você não leva mais não contam), e segue andar por andar como na outra partida. Antes de entrar, pode escolher tudo de novo: a Divindade e uma carta por andar até esse, com sua qualidade. Se cair, não cumprir um andar ou sair, da próxima vez volta ao andar em que estava, com as cartas até o último que concluiu. Não dá pontuação, mas cada andar concluído dá seus pontos da torre e conta para o seu melhor andar: a velocidade x2/x4 da partida por pontuação, as tinturas e os cosméticos da torre. «Começar de novo» leva você de volta ao andar 1 sem cartas; o melhor andar, os pontos e o que você desbloqueou continuam.",
    ja: "あわてずに登るためのモード：前回止まった階から、神格とすでに持っているカード（もう持っていないスキルのカードは数えません）を持って始まり、もう一方のランと同じように1階ずつ進みます。入る前にすべて選び直すこともできます：神格と、その階までの各階のカード1枚（品質はそのまま）。倒れたり、階の条件を満たせなかったり、退出したりすると、次はその階に戻り、最後にクリアした階までのカードを持っています。スコアはありませんが、クリアした階ごとに塔ポイントがもらえ、最高到達階に数えられます：スコアモードのx2/x4速度、塔の染料とコスメ。「最初からやり直す」でカードなしの1階に戻ります。最高到達階、ポイント、解放したものはそのまま残ります。",
  },

  "Prontera es tu base. Aquí hablas con los NPCs, repartes stats y talentos, equipas lo que has conseguido.": {
    en: "Prontera is your base. Talk to the NPCs, spend stats and talents, equip your loot.",
    'zh-TW': "普隆德拉是你的基地。和 NPC 交談、分配素質與天賦、裝備戰利品。",
    'pt-BR': "Prontera é sua base. Converse com os NPCs, distribua pontos de atributo e talento, equipe os itens obtidos.",
    ja: "プロンテラが拠点です。NPCと話し、ステータスとタレントを振り、戦利品を装備して。",
  },
  "Antes de salir puedes subir la dificultad. Cada control endurece un aspecto de los monstruos y se lleva una parte igual del premio: con todo al máximo, el botín se dobla. Jugando solo, los controles llegan más lejos y el botín sube hasta ×2,5.": {
    en: "Before leaving you can raise the difficulty. Each slider toughens one aspect of the monsters and gives an equal share of the reward: with everything maxed, loot is doubled. Playing solo, the sliders go further and loot goes up to ×2.5.",
    'zh-TW': "出發前可以提高難度。每個滑桿強化怪物的一個面向，並平均分配獎勵：全部拉滿時，戰利品加倍。單人遊玩時，滑桿可以拉得更高，戰利品最高 ×2.5。",
    'pt-BR': "Antes de sair você pode aumentar a dificuldade. Cada controle endurece um aspecto dos monstros e leva uma parte igual do prêmio: com tudo no máximo, o saque dobra. Jogando sozinho, os controles vão mais longe e o saque sobe até ×2,5.",
    ja: "出発前に難易度を上げられます。各スライダーはモンスターの一面を強化し、同じ割合で報酬が増えます。すべて最大にすると戦利品は2倍。ソロではスライダーをさらに上げられ、戦利品は最大×2.5。",
  },
  "Antes de salir eliges también cómo subes de nivel. «Al momento»: la partida se para en cada nivel y cada cofre. «Acumular»: los niveles y los cofres se guardan sin parar la partida y el botón «Subidas» (tecla B) dice cuántos llevas; al pulsarlo eliges todos seguidos, primero los cofres y luego los niveles, y no se cierra hasta el último. Los cofres se pagan al cogerlos (con su posibilidad de salir gratis) y sus cartas salen al abrirlos; la cura de cada nivel llega al subir. Si caes con subidas guardadas, se pierden. En las historias y en la Endless Tower se sube nivel a nivel.": {
    en: "Before heading out you also choose how you level up. «Right away»: the run stops at every level and every chest. «Save up»: levels and chests are stored without stopping the run and the «Level-ups» button (B key) shows how many you have; press it to pick them all in a row, chests first and then levels, and it does not close until the last one. Chests are paid when you pick them up (with their chance to be free) and their cards are rolled when you open them; the heal for each level happens when you level up. If you die with level-ups saved, they are lost. Stories and the Endless Tower level up one level at a time.",
    'zh-TW': "出發前也要選擇升級方式。「立即」：每次升級和每個寶箱都會暫停關卡。「累積」：升級和寶箱會存起來而不暫停關卡，「升級」按鈕（B 鍵）會顯示你累積了多少；按下後依序選完全部，先寶箱再等級，選到最後一個才會關閉。寶箱在撿起時付款（仍有機會免費），卡片在打開時才抽出；每次升級的回復在升級時立即生效。若帶著累積的升級倒下，它們就會消失。劇情與無盡之塔仍然一級一級升。",
    'pt-BR': "Antes de sair você também escolhe como sobe de nível. «Na hora»: a partida para a cada nível e a cada baú. «Acumular»: os níveis e os baús ficam guardados sem parar a partida e o botão «Níveis» (tecla B) mostra quantos você tem; ao apertar, você escolhe todos em sequência, primeiro os baús e depois os níveis, e ele não fecha até o último. Os baús são pagos ao pegar (com a chance de sair grátis) e as cartas saem ao abrir; a cura de cada nível chega ao subir. Se você cair com níveis guardados, eles se perdem. Nas histórias e na Endless Tower você sobe nível a nível.",
    ja: "出発前にレベルアップの方法も選べます。「すぐに」：レベルアップと宝箱のたびにランが止まります。「ためる」：ランを止めずにレベルと宝箱をためておき、「レベルアップ」ボタン（Bキー）に数が表示されます。押すと宝箱、レベルの順にまとめて選べ、最後の1つまで閉じません。宝箱は拾った時に支払い（無料になる確率あり）、カードは開けた時に決まります。レベルごとの回復はレベルアップした時に行われます。ためたまま倒れると失われます。ストーリーとエンドレスタワーでは1レベルずつ上がります。",
  },
  "Durante la partida, lo que suelta un monstruo cae al suelo: la pieza, con el haz de su calidad, o la carta. Se recoge sola al acercarte, desde bastante lejos y sin que la partida se pare, y te dice qué es. Aunque no la recojas, ya es tuya.": {
    en: "During the run, what a monster drops falls on the ground: the piece, with the beam of its quality, or the card. It comes to you when you get close, from quite far away and without pausing the run, and tells you what it is. Even if you do not pick it up, it is already yours.",
    'zh-TW': "關卡中，怪物掉落的東西會落在地上：裝備（帶有其品質的光柱）或卡片。靠近時會自己飛過來，距離很遠也行，關卡不會暫停，並告訴你那是什麼。即使沒有撿，也已經是你的了。",
    'pt-BR': "Durante a partida, o que um monstro solta cai no chão: a peça, com o feixe da sua qualidade, ou a carta. Ela vem até você quando você se aproxima, de bem longe e sem pausar a partida, e diz o que é. Mesmo que você não a pegue, ela já é sua.",
    ja: "ラン中にモンスターがドロップしたものは地面に落ちます。装備なら品質の光の柱つき、またはカードです。近づくとかなり遠くからでも、ランを止めずに引き寄せられ、何かを教えてくれます。拾わなくてもすでにあなたのものです。",
  },
  "Las piezas que caen en una partida salen <b>sin identificar</b>: ves su calidad, pero sus affixes se revelan al terminar.": {
    en: "Gear that drops during a run is <b>unidentified</b>: you see its quality, but its affixes are revealed when the run ends.",
    'zh-TW': "關卡中掉落的裝備是<b>未鑑定</b>的：可以看到品質，但詞綴要等關卡結束才會揭曉。",
    'pt-BR': "As peças que caem numa fase vêm <b>não identificadas</b>: você vê a qualidade, mas os afixos só aparecem ao fim.",
    ja: "ラン中にドロップした装備は<b>未鑑定</b>です。品質はわかりますが、付与効果はラン終了時にで判明します。",
  },
  "La moneda de la cuenta. Se consiguen vendiendo equipo y cartas al Vendedor de minerales y sirven para comprar minerales, accesorios de pet y más.": {
    en: "The account currency. Earn them by selling gear and cards to the Ore Merchant and spend them on ores, pet accessories and more.",
    'zh-TW': "帳號共用的貨幣。把裝備與卡片賣給礦石商人即可賺取，可用來購買礦石、寵物配件等。",
    'pt-BR': "A moeda da conta. São obtidos vendendo equipamento e cartas ao Mercador de Minérios e servem para comprar minérios, acessórios de mascote e mais.",
    ja: "アカウントの通貨です。鉱石商人に装備やカードを売って稼ぎ、鉱石やペットのアクセサリーなどに使います。",
  },
  "stage-boss\u0004MVP": { en: "MVP", 'zh-TW': "首領", 'pt-BR': "MVP", ja: "MVP" },
  "Minijefe": { en: "Mini", 'zh-TW': "小頭目", 'pt-BR': "Minichefe", ja: "中ボス" },
};
