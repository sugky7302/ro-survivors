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

};