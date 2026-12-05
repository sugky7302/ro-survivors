# RO Survivors — 遊戲玩法 / 戰鬥核心功能盤點（t27-gameplay）

> 範圍：`build/soul_linker-JI7_ZzFw.js`（3.2MB，遊戲核心，minified）
> 對照：`assets/maps`、`assets/stages`、`build/talents-C3qgea03.js`、`talents.html`
> 方法：`grep -o` + 上下文截取，未整檔讀入。證據為 minified 字串／識別名稱。
> 語言：遊戲內建 ES / EN / zh-TW / ja / pt-BR（字串含西班牙文原文與多語對照）。

## 0. 總覽

- 這是一套「Ragnarok Online 主題的 survivors-like（吸血鬼倖存者類）」3D 單機遊戲。
- 渲染引擎為 **PixiJS v8**（WebGL2/WebGPU），證據：`build/` 內 `WebGLRenderer`、`WebGPURenderer`、`CanvasRenderer`、`TextStyle`、`BitmapFont`、`RenderTargetSystem`、`Filter` 等 Pixi 模組，以及 `soul_linker` 開頭 `__vite__mapDeps` 依賴 `browserAll/webworkerAll` 等。
- 遊戲結構：主選單／角色選擇 → Prontera 廣場（hub／NPC）→ 選關卡（故事或無限模式）→ 3D 地圖上即時戰鬥。
- 存在**線上帳號／多人／聊天／排行榜**痕跡（`account.v1`、`chat*`、`Puntos Kafra`、`Servidor lleno`、`Partida del grupo`），但任務範圍聚焦單機玩法，以下以單機戰鬥為核心。

---

## 1. 遊戲迴圈（Game Loop）

- **功能名稱**：固定更新迴圈（tick-based loop）
- **說明**：以 `requestAnimationFrame` 驅動每幀 `update(e)`，用 `performance.now()` 計算 delta；`_tick` 內部做時間累加與渲染。另有 Pixi 的 `Ticker`（`_requestIfNeeded/_cancelIfNeeded/_tick`）作為引擎層排程。
- **證據**：
  - `requestAnimationFrame`（4）、`performance.now`（20）、`deltaTime`（3）、`delta`（5）、`_tick`（36）、`update(`（172）
  - `is.started&&(this.update(e),...this._requestId=requestAnimationFrame(this._tick))`
  - `start:function(){...o=t.requestAnimationFrame(s),e=!0}`
- **相依**：輸入、碰撞、AI、渲染、特效、音效
- **FSD 層級**：`shared`（引擎骨架，迴圈調度屬基礎設施）

---

## 2. 移動與輸入

### 2.1 鍵盤 + 滑鼠
- **功能名稱**：鍵鼠操作（移動／鏡頭／選單）
- **說明**：WASD 或方向鍵移動；Q/E 或右鍵拖曳旋轉鏡頭；滾輪縮放（俯視↔第三人稱）；Esc 暫停、M 靜音、Enter 開始。
- **證據**：
  - `"WASD / ↑↓←→"`、`"WASD / flechas para moverte · Q/E o clic derecho para girar la cámara · rueda para hacer zoom ... Esc para pausar · M para silenciar · Enter para jugar"`
  - `keydown`（1）、`.key`（57）、`Space`（142）、`Enter`（32）、`Escape`（7）、`Shift`（5）、`Tab`（14）、`wheel`（4）、`mousedown/mousemove/mouseup`
- **相依**：鏡頭、HUD、暫停
- **FSD 層級**：`shared`（輸入抽象：鍵盤／滑鼠事件）

### 2.2 觸控搖桿
- **功能名稱**：行動裝置觸控（單指移動、雙指鏡頭）
- **說明**：單指拖曳 = 虛擬搖桿移動（`Moverse (joystick)`）；雙指 = 旋轉 + 縮放鏡頭；有 `releaseJoystick()`、`joyId`、`base`、`press/dragged` 等虛擬搖桿狀態。
- **證據**：
  - `"Un dedo":"One finger","Moverse (joystick)":"Move (joystick)","Dos dedos":"Two fingers","Girar la cámara y hacer zoom":"Rotate and zoom the camera"`
  - `releaseJoystick(){this.joyId=null,this.target.move.x=0,this.target.move.y=0,clearTimeout(this.showTimer)...}`
  - `touchstart`（3）、`touchmove`（2）、`touchend`（2）、`changedTouches`、`fingers.size>=2`
- **相依**：鏡頭、HUD
- **FSD 層級**：`shared`（輸入抽象：觸控）

### 2.3 遊戲手把
- **功能名稱**：控制器（Gamepad）支援
- **說明**：左搖桿移動、右搖桿 / LB RB 旋轉鏡頭、十字鍵／搖桿選單導航。有 `gamepad:!0` 設定項與 `navigator.getGamepads` 跡象。
- **證據**：
  - `Mando:"Controller","Stick izquierdo":"Left stick","Stick derecho / LB RB":"Right stick / LB RB","Stick derecho ↑↓":"Right stick ↑↓","Cruceta / stick":"D-pad / stick","Moverse por los menús":"Move around menus"`
  - `gamepad:!0`（預設設定）、`stick`（14）、`joystick`（5）
- **相依**：選單、鏡頭
- **FSD 層級**：`shared`（輸入抽象：gamepad）

---

## 3. 職業與轉職

### 3.1 一轉職業（1st jobs）
- **功能名稱**：九個一轉職業
- **說明**：經典六職 + 擴充三職，各有起始武器攻擊（`start` 技能）。起始技能即該職業的普攻。
- **證據**（`id:"..."` + `start:"..."`）：
  - `swordsman`→`bash`、`mage`→`firebolt`、`archer`→`double_strafe`、`merchant`→`mammonite`、`thief`→`envenom`、`acolyte`→`heal`
  - `taekwon`→`tornado_kick`、`ninja`→`shuriken`、`gunslinger`→`triple_action`
- **相依**：技能、武器、天賦
- **FSD 層級**：`entities`（Job 資料模型）

### 3.2 二轉職業（2nd jobs）
- **功能名稱**：二轉與轉職（Prontera 城堡）
- **說明**：升到 2nd job 於「Castillo de Prontera」觸發 `¡Ascenso de job!`，從三系分支選一系；保留一轉 50 點天賦，另開 3 棵新天賦樹（各 50 點）。塔模式僅 2nd job 可進。
- **證據**（`base:"..."`）：
  - `swordsman`→`knight`、`crusader`；`mage`→`wizard`、`sage`；`archer`→`hunter`、`bard`（女性名 Dancer：`nameF`/`danceR`）；`merchant`→`blacksmith`、`alchemist`；`thief`→`assassin`、`rogue`；`acolyte`→`priest`、`monk`；`taekwon`→`star_gladiator`、`soul_linker`
  - `"¡Ascenso de job!":"Job change!","Elige tu 2nd job":"Choose your 2nd job","Se abren al subir a 2º job en el Castillo de Prontera..."`
  - `"Solo los personajes con 2nd job pueden entrar en la torre."`
- **相依**：天賦、技能、關卡（城堡）
- **FSD 層級**：`features`（轉職流程）＋ `entities`（Job 關係）

---

## 4. 技能與升級選擇

### 4.1 技能系統
- **功能名稱**：RO 職業技能（主動／被動）
- **說明**：大量移植自 Ragnarok 的技能，分武器類／法術類／輔助類。技能有冷卻、施法時間、範圍、投射物數、傷害曲線等；天賦可強化技能（`mejora una habilidad`）。
- **證據**（技能 ID 字串，節錄）：
  - 劍士：`bash`、`magnum`、`provoke`、`endure`、`bowling_bash`、`brandish_spear`、`spear_boomerang`、`shield_charge`、`auto_guard`、`shield_boomerang`、`grand_cross`、`holy_cross`、`signum_crucis`
  - 法師：`firebolt`、`coldbolt`、`lightning`、`fire_wall`、`fire_pillar`、`frost_diver`、`frost_nova`、`storm_gust`、`meteor_storm`、`jupitel_thunder`、`lord_of_vermilion`、`earth_spike`、`heavens_drive`、`napalm`、`soul_strike`、`abracadabra`
  - 弓手：`double_strafe`、`arrow_shower`、`arrow_rain`、`arrow_repel`、`beast_strafing`、`phantasmic_arrow`、`arrow_vulcan`、`blitz_beat`、`falcon_assault`、`arcane_shot`、`fire_arrow`
  - 商人：`mammonite`、`cart_revolution`、`cart_rush`、`axe_tornado`、`axe_boomerang`、`greed`、`zeny_rain`、`vending`、`over_thrust`、`weapon_perfection`、`call_homunculus`、`acid_terror`、`demonstration`
  - 盜賊：`envenom`、`venom_knife`、`venom_dust`、`poison_bomb`、`grimtooth`、`back_stab`、`sonic_blow`、`cloaking`、`hiding`、`shadowstep`、`fan_of_knives`
  - 服事：`heal`、`aqua_benedicta`、`blessing`、`holy_light`、`ruwach`、`sanctuary`、`impositio`、`magnificat`、`magnus_exorcismus`、`holy_smite`、`lex_aeterna`、`lex_divina`
  - 武道家：`chain_combo`、`combo_finish`、`asura_strike`、`iron_fist`、`finger_offensive`、`call_spirits`、`tornado_kick`、`counter_kick`
  - 忍者：`shuriken`、`kunai`、`nj_throw`、`flaming_petals`、`lightning_strike`、`blaze_shuriken`、`water_spray`、`ninjutsu`
  - 槍手：`triple_action`、`rapid_shower`、`desperado`、`gatling_fever`、`slug_shot`、`full_buster`、`magical_bullet`
  - 靈魂鍊結：`kaupe`、`kaahi`、`kaizel`、`estun`、`estin`、`esma`、`soul_burn`、`soul_drain`
- **相依**：職業、天賦、特效、音效、Deity、卡片
- **FSD 層級**：`features`（技能邏輯）＋ `entities`（Skill 模型）

### 4.2 升級三選一
- **功能名稱**：升級時技能／物品三選一（roguelike 選擇）
- **說明**：`¡Level Up!` 時彈出選擇（`Elige una habilidad`／`Elige una carta`／`Elige una pieza`）；可 `Reroll`（洗牌）、`Banish`（封鎖）、`Focus`；「Subidas」可累積或立即（`Acumular`/`Al momento`）。
- **證據**：
  - `"¡Level Up!":"Level Up!","Elige una habilidad":"Choose a skill"`、`"Elige una carta (1–{n})"`、`"Elige una pieza · −{cost} zeny"`
  - `Reroll deck`、`Reroll card`、`Banish card improvement`、`Focus`、`Subidas:"Level-ups",Acumular:"Save up",Al momento:"Instant"`
  - `"Eligiendo carta":"Picking a card","Tiempo para elegir carta":"Time to pick a card"`
- **相依**：技能、卡片、裝備、Deity
- **FSD 層級**：`features`（升級選擇 UI＋邏輯）

---

## 5. 怪物與波次

### 5.1 怪物
- **功能名稱**：RO 怪物（含精英／mini／MVP 分級）
- **說明**：大量 RO 怪物以 sprite 形式出現；每個有 attack/damage/die/move 音效、血量、行為（近戰／遠程／飛行／分裂等）。字串可見 `mini`（mini boss）、`elite`、`boss` 分級。
- **證據**（monster id 字串，節錄）：
  - `poring`、`poporing`、`lunatic`、`fabre`、`chonchon`、`rocker`、`willow`、`spore`、`poison_spore`、`smokie`、`wolf`、`baby_desert_wolf`、`savage_babe`、`bigfoot`、`orc_warrior`、`orc_skeleton`、`goblin`（1–5、`goblin_archer`、`goblin_steam`、`goblin_king`）、`kobold`（1–3、`kobold_archer`、`kobold_leader`）、`zombie`、`skeleton`、`skel_archer`、`skel_soldier`、`skeleton_general`、`thief_bug`(+female/egg)、`hornet`、`argos`、`argiope`、`hydra`、`marina`、`marse`、`obeaune`、`drainliar`、`deviace`、`merman`、`sword_fish`、`strouf`、`phen`、`marine_sphere`、`penomena`、`dragon_fly`、`dragon_tail`、`petite`(+sky)、`flora`、`mandragora`、`tarou`(plague/burrow/bite)、`whisper`、`nine_tail`、`munak`、`sohee`、`hyegun`、`dokebi`、`eclipse`、`greatest_general`、`kraken`、`king_dramoh`、`eddga`、`ghostring`、`angeling`、`deviling`、`golden_thief_bug`、`moonlight`、`white_lady`、`bacsojin`、`baphomet` 等（`assets/sprites/*.json`）
- **相依**：波次、掉落、卡片、Boss、特效
- **FSD 層級**：`entities`（Monster 模型）＋ `features`（AI／生成）

### 5.2 波次（Waves）
- **功能名稱**：波次系統（1 分鐘波次／無限波次）
- **說明**：標準模式為「1 分鐘一波」的計時生存（`Oleadas de 1 minuto`）；每波結束可撿寶、MVP 限時登場。另有「無限波次」（`Oleadas sin fin`）與自由模式（無時間限制、無難度、可組隊）。
- **證據**：
  - `"Oleadas de 1 minuto":"1-minute waves"`、`"Oleadas sin fin":"Endless waves"`、`"Desde la oleada 1":"From wave 1"`、`"Empezar en la oleada":"Start at wave"`、`"Mejor oleada":"Best wave"`
  - `"Sin límite de tiempo, sin dificultad y a velocidad normal. Se puede jugar en grupo."`
  - `"¡Se acabó el tiempo! Lluvia de meteoritos":"Time's up! Meteor shower"`、`"Victoria! You have {n} s to pick up the loot"`、`"¡MVP {name} ha aparecido!":"MVP {name} has appeared!"`、`"Tiempo para vencer al MVP":"Time left to defeat the MVP"`
- **相依**：怪物、關卡、Boss、掉落
- **FSD 層級**：`features`（波次排程）

### 5.3 連擊（Combo）
- **功能名稱**：連擊計分
- **說明**：擊殺連鎖計分（`Combo {n}`、`Mejor combo`）；塔模式詛咒可影響連擊（`Combo frágil`）。
- **證據**：`Combo {n}`、`Mejor combo`、`"Mata sin parar, encadena combos..."`、`"El combo se rompe {v} antes"`
- **FSD 層級**：`features`（計分）

---

## 6. 關卡／地圖

### 6.1 地圖資料格式
- **功能名稱**：3D 地圖（高度、碰撞、光照、小地圖）
- **說明**：每張地圖一個目錄，含 `altitude.bin`（高度）、`cells.bin`（碰撞／可行走）、`heights.bin`、`light.png`（光照）、`atlas.png`（地表圖集）、`ambient.json`（環境音／主題）、`minimap`（小地圖）。
- **證據**：`assets/maps/*/`（`byalan_field`、`endless`、`festival`、`gef_fild08`、`geffen_field`、`goblin_camp`、`goblin_pit`、`pay_fild08`、`payon_cave`、`payon_field`、`prontera`、`prontera_field`、`prontera_plaza`、`prt_fild08`、`prt_sewer`、`prt_throne`、`sunken`、`sunken_deck`、`endless`）
  - JS：`{themes:v,ambient:f,minimap:r.minimap?...:null,walk:r.collision?{w:...,h:...,...}`
- **相依**：碰撞、鏡頭、波次、小地圖
- **FSD 層級**：`entities`（Map/Stage 資料）＋ `shared`（載入器）

### 6.2 關卡清單（故事模式）
- **功能名稱**：故事關卡（循序解鎖）
- **說明**：從 Prontera 出發的地區序列，含 Drake／Ghostring 等故事 Boss。選關畫面 `{stage} (historia)`；可跳過已破關故事。
- **證據**（stage 名）：
  - `Campos de Prontera`、`Campos de Geffen`、`Montes de Geffen`、`Bosque de Geffen`、`Bosque de Payon`、`Cueva de Payon`、`Alcantarillas de Prontera`、`Barco hundido 1F/2F`、`Isla del barco hundido`、`Cubierta del barco hundido`、`Templo de Byalan`、`Isla de Byalan`、`Aldea orca`、`Costa de Alberta`、`Desierto de Morroc`、`Pirámides de Morroc`、`Campamento goblin`、`Trono goblin`、`Castillo de Prontera`、`Sala del trono`、`Plaza de la fuente`、`Louyang`、`Festival`
  - `assets/stages/*.jpg`（`byalan`、`geffen`、`goblin_camp`、`goblin_throne`、`louyang`、`payon_cave`、`payon`、`prontera`、`prt_castle`、`pyramid`、`sewer`、`sunken`）
- **相依**：Boss、故事腳本、解鎖
- **FSD 層級**：`pages`（選關）＋ `features`（故事進度）

### 6.3 無限塔（Endless Tower／樓層模式）
- **功能名稱**：樓層制無限塔（Deity＋卡片 roguelike）
- **說明**：2nd job 限定；樓層制（`Pisos de 1 minuto`／`Pisos sin fin`），從已達最高樓續爬；入塔選 Deity 與卡片、選詛咒（`Elige maldiciones`）。塔內升級永久（`Mejoras de la torre`）。
- **證據**：
  - `"Pisos de 1 minuto"`、`"Pisos sin fin"`、`"Mejor piso"`、`"Desde el piso 1"`、`"Entrar en la torre"`、`"Mejoras de la torre"`、`"Maldiciones de la torre"`、`"Skills de la torre"`、`"Puntos de la torre"`
  - `assets/maps/endless/`（`cells_byalan.bin`、`cells_payon_cave.bin`、`cells_payon.bin`、`cells_prontera.bin` → 多樓層共用）
- **相依**：Deity、卡片、詛咒、天賦
- **FSD 層級**：`features`（塔模式）

---

## 7. 掉落與道具

### 7.1 掉落（Loot）
- **功能名稱**：擊殺掉落與拾取
- **說明**：怪物掉落 zeny、消耗品、裝備、卡片；波次結束限時撿寶（`Tiempo para recoger el botín`）；有拾取範圍屬性（`radio de recogida`）。
- **證據**：
  - `"Botín obtenido":"Loot obtained"`、`"Tiempo para recoger el botín":"Time left to pick up the loot"`、`"Recoges de golpe todo el botín de alrededor"`、`"de radio de recogida"`、`pickup`、`drops`
  - `"Puede soltar":"Can drop"`（怪物掉落預覽）
- **相依**：物品、裝備、卡片、波次
- **FSD 層級**：`features`（掉落/拾取）

### 7.2 消耗品（Potions / Elixirs / Blessings / Dishes）
- **功能名稱**：藥水、靈藥、祝福、料理
- **說明**：局內三類 run item（`slot:"potion"|"elixir"|"blessing"`，圖示 `runitems/{id}.png`），提供 area/cast/cd/dmg/double/lifesteal/plenty/reach/regen/wisdom 等曲線加成；另有 RO 藥水（紅橙黃白藍綠、速度、狂戰士）與料理（六屬 `Plato de STR/AGI/VIT/INT/DEX/LUK`）。
- **證據**：
  - `runitems/b_area.png`、`b_cast`、`b_cd`、`b_dmg`、`b_double`、`b_lifesteal`、`b_plenty`、`b_reach`、`b_regen`、`b_wisdom`、`e_*`、`p_*`（`assets/runitems/`）
  - `mt({id:"p_area",slot:"potion",name:"Poción de área"...})`、`slot:"elixir"`、`slot:"blessing"`
  - `"Red Potion"`、`"Orange Potion"`、`"Yellow Potion"`、`"White Potion"`、`"Blue Potion"`、`"Green Potion"`、`"Speed Potion"`、`"Berserk Potion"`、`"Miracle Tonic"`、`"Yggdrasil Berry"`、`"Mastela Fruit"`、`"Royal Jelly"`、`"Plato de STR/AGI/VIT/INT/DEX/LUK"`
- **相依**：掉落、屬性、Buff
- **FSD 層級**：`entities`（Item 資料）＋ `features`（消耗/增益）

### 7.3 素材與錢幣
- **功能名稱**：zeny、礦石／寶石、refine 素材
- **說明**：`zeny` 為貨幣；`Romper gemas`、`Engarzar gema`（寶石鑲嵌）、`Mineral de refine`（精煉礦石）。
- **證據**：`zeny`（6）、`"Zeny"`、`"Mineral de refine"`、`"Engarzar gema":"Socket gem"`、`"Romper gemas"`、`"Tipo de gema"`、`"Vendedor de minerales"`
- **FSD 層級**：`entities`（貨幣/素材）

---

## 8. 裝備與卡片

### 8.1 裝備欄位
- **功能名稱**：裝備系統（10 欄位）
- **說明**：RO 式裝備欄位：頭部上/中/下、武器、盾、鎧甲、披肩、鞋子、飾品×2（acc/accessory）。裝備有稀有度（`Equipo inicial/Raro/Legendario/Relic`）。
- **證據**：
  - `["head_top","head_mid","head_low","weapon","shield"]`、`["head_top","head_mid","head_low"]`、`"armor"`（69）、`"garment"`（30）、`"shoes"`（21）、`"acc"`（30）、`"accessory"`（23）
  - `"Equipo inicial"`、`"Equipo raro"`、`"Equipo legendario"`、`"Equipo Relic"`
- **相依**：掉落、卡片、精煉、天賦（武器限定）
- **FSD 層級**：`entities`（Equipment 模型）

### 8.2 武器
- **功能名稱**：武器類型與雙持
- **說明**：多種武器（單手劍／雙手劍、單手斧／雙手斧、單手槍／雙手槍、弓、拳刃、書、錘、法杖、火槍、苦無／手裏劍／風魔手裏劍等）；部分技能限定武器或需盾。
- **證據**：`"espada de una mano"`、`"espada a dos manos"`、`"hacha de una mano"`、`"hacha a dos manos"`、`"lanza de una mano"`、`"lanza a dos manos"`、`"arco"`、`"katar"`、`"arma de fuego"`、`"huuma shuriken"`、`"Dos manos"`、`"requiere escudo"`、`"No se puede llevar escudo con esta arma"`
- **FSD 層級**：`entities`（Weapon 資料）

### 8.3 卡片（Cards）
- **功能名稱**：RO 怪物卡鑲嵌
- **說明**：怪物掉卡（110 張卡圖，`assets/cards/*.png`），可鑲進裝備孔（`Encajar cartas`、`Hueco {n}`、`Socket {n}`）；升級／寶箱可選卡、可 Reroll/Banish/Focus；`Cartas de MVP`、`Cartas de minis`、`Cartas de monstruos normales` 分級。
- **證據**：
  - `assets/cards/`（110 PNG，RO 卡圖 4001–… 與 300297）
  - `"Encajar cartas":"Socket cards"`、`"Hueco {n}":"Socket {n}"`、`"Elige la carta"`、`"Quitar cartas"`、`"Quitar todas las cartas"`
  - 大量 `"{Monster} Card"`（Poring Card、Golden Thief Bug Card、Baphomet Card…）
- **相依**：怪物掉落、裝備孔、升級選擇
- **FSD 層級**：`features`（卡片系統）＋ `entities`（Card 資料）

### 8.4 精煉（Refine）與鑲嵌（Gem）
- **功能名稱**：鐵匠精煉、寶石鑲嵌
- **說明**：向 NPC 鐵匠（Hollgrehenn）精煉 +8～+10（`Refina...de +8 a +10`）、向珠寶匠鑲寶石（`Engarzar gema`）、寶石有類型。
- **證據**：`"Refina cualquier pieza..."`、`"Elige la pieza que quieres refinar."`、`"Hablar con el herrero"`、`"Hablar con el joyero"`、`"Engarzar gema"`、`"Quitar gema"`、`"Mineral de refine"`
- **FSD 層級**：`features`（精煉/鑲嵌）

---

## 9. 天賦（Talents）

### 9.1 天賦樹
- **功能名稱**：職業天賦樹（每職 3 支，50 點）
- **說明**：每職 3 分支（branch），點數達門檻開下一排（`Requiere {n} puntos en {branch}`，每排 y 點）；天賦有 maxRank、需前置滿等、武器限制、`needsShield`；最終天賦（`final`）與學技能天賦（`learn`）。1st job 50 點、2nd job 保留舊 50 再開新 3 樹 50 點。
- **證據**（`talents-C3qgea03.js` + `talents.html`）：
  - `h[s.id]`（每職 branches）、`$`（talents 表）、`row/col/maxRank/learn/weapons/needsShield/path` 欄位
  - `"50 puntos de talento (uno por cada Job Lv)..."`、`"Cada clase tiene 3 ramas; las filas se abren cada {n} puntos puestos en la rama."`
  - `"Aprende una skill"`、`"Talento final"`、`"Solo con ciertas armas"`、`"Solo con escudo"`
- **相依**：職業、技能、轉職
- **FSD 層級**：`features`（天賦點數/樹邏輯）＋ `entities`（Talent 資料）；`talents.html` 為 `pages`（靜態瀏覽/計算器）

### 9.2 天賦計算器（talents.html）
- **功能名稱**：官方天賦樹查詢/計算器頁
- **說明**：獨立靜態頁，讀同一份 `soul_linker` 資料，可加減點、重置、顯示需求與路徑；多語（ES/EN/中文）。
- **證據**：`talents.html`（`Árboles de talentos`、`Poner puntos/Quitar puntos/Reiniciar talentos`）、`build/talents-C3qgea03.js`
- **FSD 層級**：`pages`（獨立頁面）

---

## 10. 難度

- **功能名稱**：難度／詛咒調節
- **說明**：標準波次模式無難度選項；自由模式「無難度」；塔模式以「詛咒」（`Elige maldiciones`）作為負面難度調節（`Venganza`、`Sin aliento`、`Combo frágil`、`+{v} de monstruos a la vez`、`-{v} healing on clearing a wave` 等）。
- **證據**：
  - `"Sin límite de tiempo, sin dificultad y a velocidad normal."`
  - `"Elige maldiciones":"Pick curses"`、`"Maldiciones de la torre"`、`Venganza:"Vengeance"`、`"Sin aliento":"Breathless"`、`"Combo frágil":"Fragile combo"`
- **相依**：塔模式、波次
- **FSD 層級**：`features`（詛咒/難度）

---

## 11. Boss

### 11.1 Boss／MVP
- **功能名稱**：Boss 戰（MVP 限時戰）
- **說明**：MVP 於波次中限時登場（`¡MVP {name} ha aparecido!` + `Tiempo para vencer al MVP`）；擊敗得專屬卡片/掉落；`Jefes furiosos`（狂暴）機制；mini boss（`mini`）與精英（`élite`）。
- **證據**（Boss 名）：
  - `Drake`、`Ghostring`、`Baphomet`、`Eddga`、`Moonlight Flower`、`White Lady`、`Evil Snake Lord`、`Goblin King`、`King Dramoh`、`Golden Thief Bug`、`Kraken`、`Orc Hero`、`Osiris`（+ 卡片 `* Card`）
  - `"¡MVP {name} ha aparecido!"`、`"Tiempo para vencer al MVP"`、`"MVPs vencidos":"MVPs defeated"`、`"Jefes furiosos":"Enraged bosses"`、`"boss"`（7）、`"mvp"`（14）、`"mini"`（32）
  - BGM：`assets/bgm/boss.mp3`
- **相依**：波次、掉落、卡片、特效、音效
- **FSD 層級**：`features`（Boss 戰）＋ `entities`（Boss 資料）

### 11.2 故事 Boss
- **功能名稱**：故事頭目（Drake 主線）
- **說明**：故事線有指定 Boss 戰（Drake 於沈船、Ghostring、Evil Snake Lord、White Lady 等）；`Derrota a Drake`、`Derrota a Ghostring` 為任務目標。
- **證據**：`"Derrota a Drake"`、`"Derrota a Ghostring"`、`"Drake ha despertado, y su tripulación con él..."`、`"Entra en la sala de Drake"`、`"Explora el barco con Lain"`、`"Baja a la bodega por la escalera"`
- **FSD 層級**：`features`（故事任務）

---

## 12. 特效（VFX）

- **功能名稱**：技能／狀態特效
- **說明**：以貼圖粒子/環圈呈現（`assets/fxtex/*.png`、`assets/str/*` 效果字串）；含元素特效（火 bolt、冰、雷、毒瓶、苦無、手裏劍、蛛網、石膚、鎖定標記等）；畫質/透明度可調（`Calidad de los efectos`、`Opacidad de los efectos`）、螢幕震動（`Temblor de pantalla`）。
- **證據**：
  - `assets/fxtex/`（54 PNG：`tex_firebolt1-6`、`tex_ice`、`tex_icearrow`、`tex_kunai`、`tex_shuriken`、`tex_huuma`、`tex_poisonbottle`、`tex_spiderweb`、`tex_stone`、`tex_lockon`、`tex_magic_*`、`tex_ring_*`、`tex_torch1-13`…）
  - `assets/str/`（`str_firehit*`、`str_freeze`、`str_lightning`、`str_meteor1-4`、`str_thunderstorm`、`str_provoke`、`str_angelus`…）
  - `screenShake:!0`、`fxQuality:"high"`、`fxOpacity:1`、`"Temblor de pantalla"`、`"Calidad de los efectos"`、`"Opacidad de los efectos"`
- **相依**：技能、怪物、Boss
- **FSD 層級**：`shared`（特效渲染）＋ `features`（特效觸發）

---

## 13. 音效與 BGM

- **功能名稱**：BGM 與音效
- **說明**：分 master/music/sfx/ambient/ui 五音量；可整體靜音、背景靜音（`Silenciar en segundo plano`）；BGM 依地圖/情境（title/field/prontera/geffen/payon/payon_cave/byalan/sewer/sunken/louyang/glast/endless/boss）。
- **證據**：
  - 設定：`{master:1,music:1,sfx:1,ambient:1,ui:1,muted:!1,muteHidden:!0,...}`、`"Volumen general"`、`"Silenciar todo"`、`"Silenciar en segundo plano"`、`"Todo el sonido del juego"`
  - BGM 檔：`assets/bgm/{title,field,prontera,geffen,payon,payon_cave,byalan,sewer,sunken,louyang,glast,endless,boss}.mp3`
  - 音效：`assets/sounds/*.wav`（怪物 attack/damage/die/move、技能 `ac_concentration`、`adrenaline`、`autocounter`、`arrowstorm`、`bell_*`、`attack_dagger`…）
  - `audio`/`bgmEl`/`ctx.createGain()` 等 WebAudio 程式碼
- **相依**：地圖、Boss、設定
- **FSD 層級**：`shared`（音訊管理）

---

## 14. HUD

- **功能名稱**：戰鬥 HUD 與小地圖
- **說明**：即時顯示 HP/SP、經驗/等級（`Base Lv`/`Job Lv`）、技能欄、波次/時間、MVP 倒數、掉落計數、連擊數、小地圖（可縮放 `Acercar/Alejar minimapa`）。另有 buff/狀態圖示（`assets/runitems`、`assets/icons` 1514 個）。
- **證據**：
  - `"Acercar minimapa"`、`"Alejar minimapa"`、`minimap`（地圖資料內建）
  - `"Base Lv"`/`"Job Lv"` 相關、`"Nv en partida"`、`"Nv arma"`、`"Nv de objeto"`、`"Nv requerido"`
  - `"Puntuación":"Score"`、`"Mejor combo"`、`"Horda"`、`"Tiempo":"Time"`、`"Jefes":"Bosses"`
  - `assets/icons/`（1514 圖示）、`assets/parts/`（角色紙娃娃部位）
- **相依**：遊戲迴圈、技能、波次、Boss、小地圖
- **FSD 層級**：`widgets`（HUD 元件）＋ `shared`（圖示/字型）

---

## 15. 暫停（Pause）

- **功能名稱**：暫停與自動暫停
- **說明**：Esc（或 ❚❚）暫停；切換分頁/App 自動暫停（`autoPause`）；暫停畫面含選項（音量、畫質、FPS、天氣、聊天過濾等）。
- **證據**：
  - `"Partida en pausa.":"Run paused."`、`"Pausa automática":"Auto-pause"`、`"Pausa la partida al cambiar de pestaña o de app"`、`"Pausa / cerrar ventana"`
  - `Pausa:"Pause"`、`"Esc para pausar"`、`autoPause:!0`、`"Opciones, pausa o volver atrás"`
- **相依**：輸入、設定、遊戲迴圈
- **FSD 層級**：`widgets`（暫停選單）＋ `features`（暫停狀態）

---

## 附錄：localStorage 鍵（供重構對照）

- `ro-survivors:settings` — 設定（`kA`）
- `ro-survivors.` 前綴（`Zp`）+ `acct.{id}.`（帳號前綴，`Ad`）
- 儲存鍵正則（`bP`）：`characters.v1`、`account.v1`、`achievements.v1`、`pets.v1`、`cosmetics.v1`、`run.v1.[id]`、`stages-seen.v1.[id]`
- `ro-survivors.dev.*` — 測試資料（`EO`，可一鍵清除）
- `ro-survivors.cosmetics.v1` — 外觀（owned/worn）

## 附錄：BGM 對照

`title`（標題）、`field`（野外）、`prontera`、`geffen`、`payon`、`payon_cave`、`byalan`、`sewer`、`sunken`、`louyang`、`glast`、`endless`（塔）、`boss`（Boss 戰）。

## 附錄：地圖 vs 關卡對照

- `assets/maps/`（可玩 3D 地圖）：`prontera_plaza`（廣場 hub）、`prontera_field`、`geffen_field`、`gef_fild08`、`gef_fild09_sur`、`pay_fild08`、`payon_field`、`payon_cave`、`byalan_field`、`prt_fild08`、`prt_sewer`、`prt_throne`、`sunken`、`sunken_deck`、`goblin_camp`、`goblin_pit`、`festival`、`endless`（塔）
- `assets/stages/`（關卡縮圖）：12 張 JPG（byalan/geffen/goblin_camp/goblin_throne/louyang/payon_cave/payon/prontera/prt_castle/pyramid/sewer/sunken）

DONE
