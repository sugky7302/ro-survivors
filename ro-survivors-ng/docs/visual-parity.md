# 畫面對照差異清單

來源：第 55 批畫面並排比對（`qa/compare-screens.mjs`）。左為原作，右為新版。
使用同一份存檔，比對 1280x800 與 390x844 兩種尺寸、西文與正體中文兩種語系。

- 嚴重度：高表示缺功能、缺重要資訊、數值或翻譯錯誤，或行動版無法操作。中表示版面結構不同。低表示文案或樣式細節。
- 線上功能（登入、聊天、好友、排行榜帳號）不列入差異。
- 每修好一項，就把狀態改成「已修」，並在說明中加上 commit。

已修項目的 commit：詞綴名稱 `f305293`、`e2a76b1`；鐵匠視窗 `4890e19`；角色面板裝備分頁 `2ebc23c`。

| 畫面 | 差異描述 | 嚴重度 | 原作 class 或程式片段 | 建議修改的 slice | 狀態 |
| --- | --- | --- | --- | --- | --- |
| `01-title` | Logo `RO` 字樣原作為金色金屬漸層，新版為純黑色。 | 中 | `#splash .sp-logo-name span` | `src/pages/title` | 已修 |
| `01-title` | 右上工具列原作使用圓角白底膠囊鈕與自訂語系下拉（顯示 `ZH-TW ▾` / `ES ▾`），新版為矩形按鈕與原生 `<select>`（顯示 `繁體中文`）。 | 中 | `.sp-top`, `.sp-news-btn`, `.sp-lang-btn`, `.sp-lang-list` | `src/widgets/entry-toolbar` | 已修 |
| `01-title` | 主卡特色說明列原作為淺藍圓角底框，新版為無底框純文字。 | 中 | `#splash .sp-card .sp-feat` | `src/pages/title` | 已修 |
| `01-title` | 底部法務與版本資訊：原作於開始鈕下方顯示版本號，法務連結包在霧面白色圓角膠囊中並標示「原作者為R大」；新版無版本列、法務為無框白字。 | 低 | `#sp-version`, `.sp-foot`, `.sp-legal` | `src/pages/title` | 已修 |
| `02-news` | 原作以「左側直向版本清單 + 右側內容區」呈現，章節標題為藍漸層橫幅且標籤為彩色膠囊（`[新]`/`[修正]`）；新版把約 30 個版本按鈕排成上方多行橫向網格（佔近 40% 視窗高度），並預設停在額外的「單機版」分頁。 | 中 | `#news-popup .news-main`, `.news-tabs`, `.news-tag` | `src/features/read-changelog` | 已修 |
| `03-characters` | 角色欄位預覽圖：新版 `Legacy Marina` **背對鏡頭**、未繪製手上裝備的劍與盾且頭頂略被裁切；原作面向正面待機並顯示裝備中武器與盾牌。 | 高 | `#slots .slot canvas`（角色預覽渲染方向與裝備圖層） | `src/pages/character-select`、`src/entities/character` | 已修 |
| `03-characters` | 底部資訊欄：原作顯示雙欄詳細統計（名稱、職業、場數與勝場、最高局內等級、怪物擊殺、遊玩時間）；新版僅顯示單行摘要（名稱 · 職業 · Base Lv · Job Lv）。 | 高 | `#slot-info.info-panel` | `src/pages/character-select` | 已修 |
| `03-characters` | 行動版（390×844）：新版 15 格未設內部捲動高度，將整排操作鈕（刪除／改名／移動／排序／選項／建立／**開始遊戲**）全推到畫面外看不到；原作 `#slots` 內部捲動並將按鈕固定在視窗底部。 | 高 | `#charselect .select-window`, `#slots`（`@media` 行動版捲動區） | `src/pages/character-select` | 已修 |
| `03-characters` | 個人資訊列：原作含圓形頭像＋右下 `✎` 編輯徽章與藍色漸層標題條（`訪客 角色 1/15`）；新版為方形白底框且無漸層標題條，行動版頭像與卡片分離並把主標題擠到下方。 | 中 | `#profile-bar`, `#pb-portrait`, `.pb-edit`, `.pb-panel`, `.pb-name` | `src/widgets/profile-bar`、`src/pages/character-select` | 已修 |
| `03-characters` | 視窗上方 `RO Survivors` 標誌在桌面版過小、純黑 `RO` 且部分被 `.select-window` 遮住；匯出／匯入存檔鈕原作靠左、新版靠右；空格原作有斜線條紋與「空欄位」，新版為純色與「空」。 | 低 | `#charselect .brand`, `#save-transfer-actions`, `#slots .slot.empty` | `src/pages/character-select`、`src/features/save-transfer` | 已修 |
| `04-options` | 原作使用自訂圓角撥桿（toggle switch）、圓角卡片列、膠囊分頁，並把「恢復預設值」放在頁尾左側；新版使用瀏覽器原生 checkbox、扁平分隔線，且把「恢復預設值」放在內容區內。 | 中 | `#options .opt-row`, `.opt-switch`, `#opt-defaults` | `src/widgets/options`、`src/features/settings` | 已修 |
| `05-charcreate` | `zh-TW` 語系下性別按鈕未翻譯，顯示西文 `♂ Hombre` / `♀ Mujer`（原作顯示 `♂ 男性` / `♀ 女性`）。 | 高 | `#charcreate [data-gender]` | `src/features/character-create`、`src/shared/lib/i18n` | 已修 |
| `05-charcreate` | 職業按鈕缺少職業圖示（原作每格皆有職業技能圖示與鎖頭樣式，新版僅純文字按鈕）。 | 高 | `#cc-jobs` | `src/features/character-create` | 已修 |
| `05-charcreate` | 左側職業說明框缺少基礎數值（`HP 130 · 速度 150 · 護甲 1`）、招牌技能圖示與完整職業技能圖示列；新版僅有一句文字簡介。 | 高 | `#cc-jobinfo.info-panel` | `src/features/character-create` | 已修 |
| `05-charcreate` | 素質分配列缺少主屬性星標（`STR ★`）、主屬性說明與下點所需費用（`費用 2` / `coste 2`）。 | 高 | `#cc-stats .cc-stat`, `.cc-stat-cost`, `.cc-main-note` | `src/features/character-create` | 已修 |
| `05-charcreate` | 行動版（390×844）角色預覽區高度不足，腳部與靴子遭裁切；髮型計數缺少總數（原作 `1 / 64`，新版 `1`），預覽框缺少藍色漸層背景框。 | 中 | `#cc-preview`, `#cc-hair` | `src/features/character-create` | 已修 |
| `06-plaza` | 缺少上方中央地名橫幅（`普隆德拉 / 噴泉廣場`）以及每位 NPC 頭上的浮動名稱標籤。 | 高 | `#lobby-place`, `#lobby-labels`, `.lobby-name` | `src/pages/plaza` | 已修 |
| `06-plaza` | 操作按鈕位置與快捷鍵：原作在**右上角**並標註快捷鍵（`角色 C`、`切換角色 X`、`⚙ Esc`）；新版放在**左下角**且無快捷鍵徽章。 | 中 | `#lobby-actions`, `#lobby-char`, `#lobby-switch`, `#lobby-options` | `src/pages/plaza` | 已修 |
| `06-plaza` | 廣場鏡頭縮放距離較遠，且右上角額外加入小地圖（原作廣場鏡頭較近且無小地圖）。 | 中 | `main-B5fPZH1M.js` 廣場鏡頭 `targetZoom` 與 `#lobby-ui` | `src/pages/plaza` | 已修 |
| `06-plaza` | NPC 互動提示原作是單顆深藍膠囊按鈕含 `<kbd>空格</kbd>`；新版拆成深藍外框文字加上右側獨立白底「交談」鈕。 | 低 | `#lobby-prompt` | `src/pages/plaza` | 已修 |
| `07-charpanel-equip` | 裝備詞綴名稱在 `zh-TW` 未翻譯：原作「`+3 力量之圓月刀`」，新版顯示英中混雜「`+3 圓月刀 of Strength`」。 | 高 | `main-B5fPZH1M.js` 詞綴名稱翻譯函式（前綴「力量之」） | `src/entities/item`、`src/shared/lib/i18n` | 已修 |
| `07-charpanel-equip` | 左下已裝備詳情欄缺少稀有度與階級（`稀有 · Tier 1 · 武器`）、完整詞綴列表（`★ +1.1% 範圍`、`+3 STR`）與圖形化卡槽菱形（`◇ ◇`），新版僅顯示 `ATK 39` 與文字 `卡片: 0/2`。 | 高 | `#cp-eq-current`, `.eq-info`, `.eq-item` | `src/widgets/character-panel` | 已修 |
| `07-charpanel-equip` | 右下清單原作標題為「`此欄位 (1)`」，僅列出可裝備於該欄的候選道具（`長劍`）並顯示裝備分數增減（`GS 0 ▼63`）；新版顯示「`背包 (2)`」，把已裝備中的武器也列進去且未標示 GS 增減。 | 高 | `#cp-eq-list-title`, `#cp-eq-list.cand-list`, `.cand-side` | `src/widgets/character-panel` | 已修 |
| `07-charpanel-equip` | 行動版（390×844）：新版裝備格排成單欄縱列，把角色預覽擠到最下方，且視窗頁尾三顆按鈕被底部裁切；原作將角色預覽置頂、下方為緊湊雙欄裝備格、頁尾清晰完整。 | 高 | `#charpanel .equip-layout`, `.cp-foot`（行動版 `@media`） | `src/widgets/character-panel` | 已修 |
| `07-charpanel-equip` | 視窗尺寸與頁首／頁尾：原作接近全螢幕、標題為「`Legacy Marina · 劍士`」、頁尾只有一顆「`返回普隆德拉`」；新版為較小彈窗、標題「`角色 · Legacy Marina`」含右上 `×`，頁尾多出「`切換角色`」「`預設組合卡普拉`」「`關閉`」。 | 中 | `#charpanel .panel-window`, `#cp-title`, `.cp-foot`, `#cp-back` | `src/widgets/character-panel` | 已修 |
| `07-charpanel-equip` | 裝備欄左右兩欄順序不同：原作左欄為「頭部(上/中)、護甲、披肩、飾品」、右欄為「頭部(下)、武器、盾牌、鞋子、飾品」；新版把頭部三格全放左欄、兩個飾品全放右欄。 | 中 | `#cp-slots-left`, `#cp-slots-right` | `src/widgets/character-panel` | 已修 |
| `08-charpanel-inv` | 倉庫右上角顯示未翻譯英文 `Kafra: 256`（原作 `256 卡普拉點數`）；裝備詞綴未翻譯且詳情欄缺詞綴明細；物品格缺少已裝備 `E` 徽章，且對已裝備武器顯示紅色「`販賣 (46)`」鈕。 | 高 | `#cp-kafra.kafra`, `#cp-inventory`, `#cp-inv-detail` | `src/widgets/character-panel`、`src/shared/lib/i18n` | 已修 |
| `08-charpanel-inv` | 原作開啟倉庫分頁時不預選物品（右側顯示「`選擇物品以查看素質。`」），新版自動預選第一件。 | 低 | `#cp-inv-detail` | `src/widgets/character-panel` | 已修 |
| `09-charpanel-cards` | 卡片分類篩選鈕缺少各類數量（原作 `全部 1 / 護甲 1 / 武器 0 ...` 並淡化數量為 0 的分類）；卡片名稱「`Poring卡片`」怪物名未翻譯為「波利卡片」。 | 中 | `#cp-card-filters.inv-filters`, `#cp-cards` | `src/widgets/character-panel`、`src/shared/lib/i18n` | 已修 |
| `10-charpanel-pets` | 原作以緊湊的寵物蛋圖示網格呈現，標題含持有數「`寵物 0/26`」並淡化未擁有寵物；新版改為大張魔物立繪卡片（底部一整列遭裁切）、缺少 `0/26` 計數，且預選未擁有的波利直接顯示加成而未標示尚未取得。 | 高 | `#cp-pet-count`, `#cp-pets .pet-cell`, `#cp-pet-detail` | `src/widgets/character-panel`、`src/features/manage-pets` | 已修 |
| `11-charpanel-cos` | 缺少外觀收集數（`外觀 2/216`）與各部位分類數量、缺少已裝備 `E` 徽章；未解鎖外觀原作以灰階淡化輪廓呈現，新版維持全彩僅加小鎖頭；右側預覽缺少外觀名稱（`漁夫帽`）、`已穿戴` 狀態與解鎖條件說明，且**角色帽頂被裁切**。 | 高 | `#cp-cos-count`, `#cp-cos-filters`, `.cos-cell`, `.cos-detail`, `#cp-cos-avatar` | `src/widgets/character-panel`、`src/features/manage-cosmetics` | 已修（帽頂裁切列後續） |
| `12-charpanel-stats` | 裝備附加屬性 `+3 STR` 未顯示於素質列與雷達圖（原作 `STR 1 +3`，新版 `STR 1 (2)`）。 | 高 | `#cp-radar`, `#cp-prim` | `src/widgets/character-panel`、`src/entities/character` | 已修 |
| `12-charpanel-stats` | 衍生數值計算與標籤不符：原作「`最大 HP 133`」「`近戰 ATK 51 (×1.49)`」「`遠程 ATK 46 (×1.4)`」「`MATK 3 (×1)`」「`冷卻縮減 0.7 (-0.7% 冷卻)`」「`最大詠唱 (單體/範圍) 1.98s / 4.97s`」；新版顯示 **`HP 142`**（與新版戰鬥 HUD 實際 `133 / 133` 也不一致！）、合併為單一 `ATK 52`，且含未翻譯英文標籤 `FLEE`、`CAST`、`SPD`。 | 高 | `#cp-derived.stat-grid` | `src/widgets/character-panel`、`src/entities/character`、`src/shared/lib/i18n` | 已修 |
| `12-charpanel-stats` | 缺少底部完整屬性摘要條、操作提示（右鍵 +10）與「`重置素質`」列；素質列 `- / +` 按鈕過寬且整頁垂直溢出，將視窗底部按鈕擠到畫面外裁切。 | 高 | `#cp-stats.stat-strip`, `.cp-reset-row`, `#cp-stat-reset` | `src/widgets/character-panel` | 已修 |
| `13-charpanel-talents` | 缺少上方一轉／二轉職業分頁（`劍士 2/3`、`二轉 🔒`）與底部操作提示（「`點擊: 加點 · 右鍵: 移除`」）及「`重置天賦`」按鈕列（底部被裁切）。 | 高 | `#cp-trees.talent-trees`, `.cp-reset-row`, `#cp-reset` | `src/widgets/character-panel`、`src/features/talent-tree` | 已修 |
| `13-charpanel-talents` | 分支標題顯示「`2 / 54 級`」（原作僅顯示已點數 `2`），右上點數顯示「`點數: 1/3`」（原作 `1 天賦點數`）。 | 低 | `#cp-points`, `#cp-trees` | `src/widgets/character-panel`、`src/features/talent-tree` | 已修 |
| `14-npc-stages` | 左側關卡卡片缺少 MVP 魔物立繪、`Lv` 徽章、`MVP <名>` 副標與 `可挑戰`/`未解鎖` 狀態標籤；行動版（390×844）原作改為上方橫向滑動卡片保留完整詳情，新版把 8 個關卡垂直堆疊佔去 65% 高度，導致詳情與頭目區被壓縮裁切。 | 高 | `#stg-list .stg-card`, `.stg-face`, `.stg-lv` | `src/widgets/stage-select` | 已修 |
| `14-npc-stages` | 右側詳情區缺少頭目與怪物圖示立繪、頭目登場時間（`Mini · 分 2:30`、`MVP · 分 12:00`）、點擊頭目檢視屬性／掉落卡片與整塊「**頭目掉寶**」裝備圖示區；新版以英文純文字標籤取代，且出現未翻譯字樣 `Mobs`、`Pick`。 | 高 | `#stg-detail`, `.stg-bosses`, `.stg-mobs`, `.stg-loots`, `.stg-banner` | `src/widgets/stage-select`、`src/features/difficulty`、`src/shared/lib/i18n` | 已修 |
| `15-npc-smith` | 武器詞綴在 `zh-TW` 未翻譯（原作「`+3 力量之圓月刀`」，新版「`+3 圓月刀 of Strength`」）。 | 高 | `#smith-list`, `#smith-detail` | `src/widgets/blacksmith`、`src/entities/item` | 已修 |
| `15-npc-smith` | 篩選分頁缺少數量（原作 `全部 1 / 武器 1 / 防具 0`），且把「防具」寫成「護甲」；新版開啟時直接預選第一件裝備，原作不預選並顯示「`選擇你要精煉的物品。`」。 | 中 | `#smith-filters.inv-filters`, `#smith-detail` | `src/widgets/blacksmith` | 已修 |
| `15-npc-smith` | 左側物品列缺少卡槽圖示（`◇ ◇`）、「`已裝備`」文字標記（新版僅小方塊 `E`）與裝備分數（`GS 63`）。 | 中 | `#smith-list.cand-list`, `.cand-info`, `.cand-side` | `src/widgets/blacksmith` | 已修 |
| `16-npc-jeweler` | 無第 3 階裝備時，原作隱藏無效選項並顯示清楚提示（「`你沒有第 3 階裝備。只有第 3 階關卡的裝備有寶石孔。`」）；新版同時顯示三顆分頁與空白「`Tier 3+ (0)`」和兩個 `—` 佔位符。 | 中 | `#jeweler .jw-body`, `#jw-tabs`, `#jw-content` | `src/widgets/jeweler` | 已修 |
| `17-npc-shop` | 分類、階級與品質篩選鈕均缺少對應物品數量（原作 `全部 5 / 武器 2 ...`、`普通 1`），且缺少「**全部選取**」批次鈕。 | 高 | `#shop-filters`, `#shop-tiers`, `#shop-quality` | `src/widgets/npc-shop`、`src/features/npc-shop` | 已修 |
| `17-npc-shop` | 卡片格右下顯示 `0/2` 而非卡普拉賣價（原作標示 `150`）；底部缺少已選件數與總賣價資訊條。 | 中 | `#shop-items .shop-grid`, `#shop-total` | `src/widgets/npc-shop` | 已修 |
| `18-npc-petkeeper` | `zh-TW` 語系下所有寵物配件名稱未翻譯，直接顯示英文（`Backpack`, `Silk Ribbon`, `Tiny Egg Shell`, `Green Lace`, `Transparent Head Protector`, `Rocker Glasses`, `Ring of Death`；原作 `zh-TW` 顯示 `寵物書包`, `寵物髮帶`, `寵物蛋殼帽`, `寵物圍兜兜`, `潛水頭盔`, `蝗蟲眼鏡`, `死亡之扣環`）。（註：`es` 版原作亦保留英文 RO 道具名。） | 高 | `#pk-list .chr-list`（`zh-TW` 寵物配件翻譯字典） | `src/widgets/petkeeper`、`src/shared/lib/i18n` | 已修 |
| `18-npc-petkeeper` | 未擁有寵物時，原作右側顯示純文字「`未解鎖`」；新版顯示停用的「`購買 · 200`」按鈕。 | 低 | `#pk-list` | `src/widgets/petkeeper` | 已修 |
| `19-npc-stylist` | 髮色與服裝色選擇器原本為**實際角色頭像／身體立繪縮圖色票**，新版退化為純數字按鈕（`0..8`）與純文字按鈕，且特殊染劑名稱在 `zh-TW` 未翻譯（`Black Guard`, `Shadow`, `Blood Savage`, `Bronze Sentry`）。 | 高 | `#st-haircolors.swatches`, `#st-clothcolors.swatches` | `src/widgets/cosmetics`、`src/features/manage-cosmetics`、`src/shared/lib/i18n` | 已修 |
| `19-npc-stylist` | 角色預覽帽頂被裁切；視窗內多出「外觀」分頁（原作造型師只調整髮型／髮色／服裝色）；髮型計數缺少總數（`2` vs 原作 `2 / 83`）與免費更換說明，且「復原／套用」放在內容區而非頁尾。 | 中 | `#stylist .stylist-window`, `#st-preview`, `#st-hair`, `#st-note` | `src/widgets/cosmetics` | 已修 |
| `20-npc-chronicle` | 整體還原度高；細節差異：強化列缺少「`每局 0/7 次`」與底部規則說明文字，按鈕文字原作「`升級 · 3`」、新版「`購買 · 3`」，右上點數原作有膠囊外框。 | 低 | `#chronicle .chr-perk`, `#chr-points.kafra` | `src/widgets/achievements` | 已修 |
| `21-npc-tower` | 整體架構嚴重落差：原作採用與選關一致的「左側 4 分頁（魔物終結塔／**技能 已選 0/4**／強化／排行榜）+ 右側塔之守護者立繪橫幅（`1 分鐘一層`、最佳分數／最佳樓層／塔點數三張數據卡）+ 橫向塔層卡片列（`第 1–10 層`、`第 11–20 層`…）」；新版擠在單一平面視窗，缺少「技能」分頁、守護者橫幅與塔層卡片，只顯示淡灰 5×4 強化格與純文字「`重置 (500 Kafra, 256)`」（`Kafra` 未翻譯）。 | 高 | `#towerkeeper .stages-window`, `#tk-nav .tk-nav-card`, `.tk-banner`, `.tk-floors` | `src/widgets/towerkeeper`、`src/entities/tower` | 已修 |
| `22-wiki-start`～`25-wiki-stages` | 百科版面與視覺內容大幅簡化：原作接近全螢幕，每章頂部皆有插畫橫幅與 NPC 立繪（圖書館員、鐵匠、地圖橫幅），左側目錄卡片含圖示與副標（行動版轉為上方橫向滑動卡片），「怎麼玩」採 4 欄編號卡片（1～7），「裝備」含部位圖示，「關卡」含各關插畫卡與頭目立繪；新版彈窗偏小、目錄僅純文字（行動版直向目錄佔去 60% 高度壓扁內文）、缺章節橫幅與插畫卡片，`stats` 素質計算機左右欄位偏擠。 | 高 | `#wiki .wiki-window`, `#wk-nav .wk-nav-card`, `.wk-banner`, `.wk-card`, `.wk-calc` | `src/widgets/wiki` | 已修 |
| `26-battle-hud` | 左上角角色頭像新版僅顯示字母圓圈 `L`（原作為角色頭像圖與 `Lv` 徽章）；中央計時下方缺少擊殺／Zeny 與下個寶箱價格膠囊（新版將怪物與連擊放在左上，未顯示 Zeny 與寶箱費用）。 | 高 | `#hud #basic-info .hud-portrait`, `#timer-box .hud-chips`（`#kills`, `#zeny`, `#chest-cost`） | `src/widgets/battle-hud`、`src/pages/battle/ui` | 已修 |
| `26-battle-hud` | 計時膠囊下方缺少原野時段與天氣文字（「早晨 · 晴朗」）；角色腳下缺少綠色 HP 條（低血量轉紅）。 | 中 | `#weather`, `dS.label()`, `placePlayerBar()` | `src/widgets/battle-hud`、`src/pages/battle/ui`、`src/pages/battle/lib` | 已修 |
| `26-battle-hud` | 底部技能列缺少武器攻擊圓形藍框格、分隔線與 4 個「`+`」空槽，武器無目標 150ms 重試期出現半片冷卻陰影與多餘倒數；局內道具列右側缺少本局素質選單鈕（`#run-stats-btn`）；桌面版 `1280×800` 缺少 `--ui: 1.15` 縮放使 HUD 與暫停視窗偏小。 | 中 | `#skillbar`, `.skill-slot.basic`, `.slot-sep`, `.skill-slot.empty`, `#run-stats-btn`, `--ui` | `src/widgets/battle-hud`、`src/widgets/pause-summary`、`src/pages/battle/ui` | 已修 |
| `26-battle-hud` | 小地圖標題未內嵌座標且非原野實際地圖座標（原作 `(200, 200)`、新版因預設 2400 邊界顯示 `(37, 37)`），且左下角缺少 DPS 切換鈕（`#dps-toggle`），縮放鈕樣式為暗底而非 RO 淺色鈕。 | 中 | `#minimap .ro-title`, `#minimap-coords`, `#dps-toggle`, `lR` | `src/widgets/battle-hud`、`src/pages/battle/ui` | 已修 |
| `26-battle-hud` | 戰鬥鏡頭距離／視角與行動版縮放未套用原作 `setView`（`Vt.zoom=0.2`、`PE/QH/TE/ZH`、`CG=0.75`），且地形／樹木貼圖使用 `NearestFilter` 造成樹葉與地面陰影嚴重像素化（原作 `hn(..., true)` 使用 `LinearFilter`）。 | 中 | `soul_linker` `world3d.setView`, `hn(source, true)` | `src/pages/battle/lib`、`src/shared/lib/world-renderer` | 已修 |
| `27-battle-pause` | 桌面版 `1280×800` 暫停視窗原未套用 `--ui: 1.15` 縮放，較原作略小。 | 低 | `.overlay > *`, `--ui` | `src/widgets/pause-summary` | 已修 |
| `28-battle-levelup` | 桌面與手機已驗證遮罩、成長徽章、技能卡、按鍵提示和操作區。技能欄位元件已支援普攻、已學技能與空格。實際戰鬥仍待傳入欄位資料、初始可用次數與自動技能操作。 | 高 | `#picker`, `.pk-inner`, `#pk-title`, `#pk-gain`, `#pk-sub`, `#lu-sockets`, `.pk-card`, `.pk-badge`, `.pk-key`, `#pk-hint`, `#pk-bar` | `src/widgets/level-up-picker`、`src/pages/battle/ui` | 元件已修，戰鬥頁待接線 |
| `29-battle-chest` | 寶箱選卡介面與原作差距甚大：原作採全畫面深色遮罩、標題「`寶箱`」、副標「`選擇一件裝備 · −30 金幣`」、道具槽位列（「`道具 0/6`」＋5 個 `+` 槽＋1 個 🔒 鎖定槽）、三張發光寬直卡（頂部稀有度膠囊「`普通`」、左上按鍵 `1..3`、右上粉紅斜帶「`新！`」、圓形光暈物品圖示、名稱＋部位副標、分隔線下數值效果如 `+10% 範圍`）與底部「`自動寶箱`」鈕；新版沿用「`選擇技能`」標題與窄卡樣式，缺遮罩、道具槽列、稀有度膠囊、數值效果與自動寶箱鈕。 | 高 | `#picker`, `#pk-title`, `#pk-sub`, `#lu-sockets`, `.pk-card`, `.pk-art`, `.pk-lines` | `src/widgets/level-up-picker`、`src/pages/battle/ui` | 待修（另開批次） |
| `30-battle-summary` | 整體架構（本局／經驗／戰利品／卡片／本局傷害）與原作一致；已補齊原作字級權杖（`--fs-xs`/`--fs-sm`/`--fs-md`）與行動版 `.go-loot` 單欄堆疊使視窗寬高與原作一致、經驗條深色底軌與頂部高光、DPS 傷害條原作 `pC` 深藍／中藍配色與 `.dark`/`.full` 白字規則、戰利品品質漸層底色與頁尾邊框，並支援原作 `Dw`/`wg`/`Eb` 命中類型字尾規則（`Golpe`／基礎 `Cono` 隱藏，次要命中顯示 `· <翻譯鍵>`）。 | 低 | `#gameover`, `.go-box`, `.bar`, `.dps-fill`, `pC`, `Dw`, `wg`, `.btn-row.pad` | `src/widgets/pause-summary` | 已修 |
