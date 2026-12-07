# 官網版本主題關卡（擴充內容 E6）

## 1. 目標

依照仙境傳說台灣官網「遊戲指南 → 版本介紹」（`https://ro.gnjoy.com.tw/Notice/Guide_List?type=14`）的版本主題，新增擴充關卡。

- 擴充關卡只在「擴充內容」開啟時出現。關閉時，選關畫面與原作完全相同。
- 只使用現有素材：原作的素材，加上 `my-ro-survivors/public/assets/` 中的地圖與 sprite。不使用沒有素材的主題。
- 關卡結構沿用原作：波次、精英、Mini 頭目、MVP 頭目、限時、結算、掉落、解鎖條件。

## 2. 官網資料的範圍

- 2026-12-07 讀取。版本介紹共 74 篇，日期從 2017-07-04 到 2026-10-12。清單由頁面的 `/Notice/forAjax_GuideNews` 載入（分類 14）。
- 大部分內文是圖片，網頁上的文字只有標題與日期。所以官網只提供「版本主題」。各關卡的怪物、頭目與機制依 RO 本身的設定安排，並在各關卡的小節寫明依據。
- 不照抄官網文字或圖片。

## 3. 關卡選擇

只選「官網有這個版本，而且現有素材足夠」的主題。

| 順序 | 關卡 | 官網版本介紹 | 地圖 | 一般怪物（sprite 來源） | 頭目 |
|---|---|---|---|---|---|
| 1 | 普隆德拉迷宮 | 幻影系列七「迷宮幻影」（2020-09-22） | `prt_maze02`（參考專案） | Baphomet Jr.、Hunter Fly、Side Winder、Killer Mantis（參考專案），加上原作已有的迷宮系怪物 | Mini：依 RO 迷宮挑 1 至 2 個；MVP：Baphomet（原作 sprite，原作已有 4 招：`main @396550`） |
| 2 | 獸人村 | 「獸人的記憶」（2020-11-02） | `gef_fild10`（參考專案） | Orc Baby、Orc Archer、Orc Zombie（參考專案），Orc Warrior、Orc Skeleton、High Orc（原作） | Mini：High Orc；MVP：Orc Hero（原作 sprite，原作已有 4 招：`main @396186`） |
| 3 | 玩具工廠 | 「恐怖玩具工廠」（2020-12-04，入口在 `xmas` 薑餅城） | `xmas`（參考專案） | Cookie、Christmas Cookie、Christmas Goblin、Myst Case、Antonio、Cruiser；冰雪系 Freezer、Siroma、Snowier、Gazeti、Ice Titan（參考專案） | Mini：Garm Baby（`baby_hatii`）；MVP：Stormy Knight（`stormy_knight`），Garm（`hatii`）擇一或兩者輪替 |
| 4 | 莫洛克金字塔 | 原作的「即將推出」關卡（不在官網清單，但原作已有入口與 Osiris） | `moc_pryd04`（參考專案） | Isis、Mummy、Ancient Mummy、Matyr、Verit、Minorous、Side Winder（參考專案） | MVP：Osiris（第 143 批已移植招式）。解鎖條件照原作：裝備分數 1,200，前置 MVP 為王座 Goblin King（`main @73527`、`@74229`） |

沒有選的主題（缺地圖或 sprite）：波利村、霸肋門德生物圈、伊斯加爾特（EP19）、不死者（EP20）、英雄的時代（EP21）、鐘塔地下室、沉沒之塔、飛空艇失事地等。若之後取得素材，再依同一流程加入。

## 4. 共用規則

1. **解鎖：** 擴充關卡排在原作關卡之後。前一個擴充關卡的 MVP 擊倒後，解鎖下一個；第 1 個擴充關卡在王座 Goblin King 擊倒後解鎖。金字塔照原作條件。
2. **難度與數值：** 怪物等級、HP、攻擊照原作同區段關卡的曲線外推，不另創公式。寫明每個怪物的數值來源。
3. **素材：** 地圖與 sprite 從 `my-ro-survivors/public/assets/` 複製到 `ro-survivors-ng/public/expansion/`（`maps/<map>/`、`sprites/<id>.json|png`）。只複製素材檔，不複製任何程式或設定檔，不讀取 `.env`。
4. **新頭目的招式：** Baphomet、Orc Hero、Osiris 使用原作已有的招式。Stormy Knight、Garm 原作沒有招式，用現有的頭目招式機制（`boss-attacks/cast.ts` 的預警、環形波、持續區域、位移、召喚）設計，並以 RO 的技能主題命名（例如暴風雪、冰凍）。
5. **擴充內容的其他規則照常套用：** 屬性相剋、擴充卡片、異常狀態都以 `entities/monster` 的屬性、種族、體型為準。新增怪物要補齊這三項，資料依 RO。
6. **語系：** 關卡名稱、說明、怪物名稱四種語系都要有。中文用台版名稱。
7. **百科：** 擴充內容開啟時，百科的關卡章列出擴充關卡，並標上「擴充」。
8. **續玩與快照：** 擴充關卡的續玩照原作關卡規則。

## 5. 實作順序

1. **E6-1 共用基礎：** 擴充關卡的資料結構、選關畫面的顯示與解鎖、素材載入路徑、`expandedContent` 關閉時完全隱藏。先做金字塔，因為 Osiris 已完成，可以驗證整條流程。
2. **E6-2 普隆德拉迷宮與 Baphomet。**
3. **E6-3 獸人村與 Orc Hero。**
4. **E6-4 玩具工廠、Stormy Knight 與 Garm。**

每一步都要：模擬器從正式關卡入口驗證登場與結算、瀏覽器截圖確認地圖與 sprite 正確顯示、`expandedContent` 關閉時的黃金比對。

## 6. 進度

| 步驟 | 狀態 |
|---|---|
| E6-1 共用基礎與金字塔 | 待開始 |
| E6-2 普隆德拉迷宮 | 待開始 |
| E6-3 獸人村 | 待開始 |
| E6-4 玩具工廠 | 待開始 |
