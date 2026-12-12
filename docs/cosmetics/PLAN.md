# 外觀收藏與造型（`cosmetics`）

## 1. 目標

讓玩家管理共享外觀收藏，為個別角色預覽和套用穿戴外觀，也可改變髮型與染色。

## 2. 範圍

- **包含**　外觀取得狀態、五個欄位、覆蓋規則、隱藏頭飾、衣櫥預覽及造型師。
- **不包含**　外觀交易、開發贈送按鈕、裝備數值重算和線上外觀同步。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 共享收藏以數字 item ID 儲存。穿戴映射依角色 ID 分開。五個欄位是 `head_top`、`head_mid`、`head_low`、`weapon`、`shield`。 | `build/soul_linker-JI7_ZzFw.js:4951` 的 `f1`、`Sl()`、`zf`、`jX()`、`IX()`。 |
| 頭上、中、下可用 0 隱藏真裝備。空值移除覆蓋。穿戴需要已持有且欄位相符。 | `build/soul_linker-JI7_ZzFw.js:4951` 的 `ef=0`、`_P`、`jX()`、`HX()`。 |
| 穿戴會移除雙向欄位衝突。例：ID 5367 的上頭飾覆蓋中、下欄位。 | `build/soul_linker-JI7_ZzFw.js:4951` 的 `eo(5367,…)`、`covers`、`Kb()`。 |
| 外觀可依首領累計擊敗解鎖。具擊敗定義的外觀使用 200 次門檻。目錄也處理掉落與塔樓層外觀。 | `build/soul_linker-JI7_ZzFw.js:4951` 的 `DX=200`、`FX()`、`BX()`；`build/main-B5fPZH1M.js:136,1599` 的 `oC()`、`Fu`。 |
| 衣櫥可篩選、預覽和穿戴。造型師使用草稿管理髮型、髮色和衣服顏色，可旋轉、還原及套用。染色受可用性檢查。 | `build/main-B5fPZH1M.js:1298–1306,1437` 的 `data-cos-use`、`VP()`、`Lv()`、`st-reset`、`st-ok`。 |

## 4. FSD 結構

```text
src/entities/cosmetic/
├── model/cosmetics.ts
├── model/cosmetic-catalog.data.ts
└── index.ts
src/features/manage-cosmetics/
├── ui/manage-cosmetics.component.ts
└── index.ts
src/features/manage-appearance/
├── ui/manage-appearance.component.ts
└── index.ts
```

- **職責**　外觀實體擁有收藏與欄位規則。衣櫥管理外觀套用。造型功能管理跨畫面共用的外觀草稿與預覽。廣場保有 NPC 入口。
- **公開 API**　外觀驗證與合成規則、`ManageCosmeticsComponent`、`ManageAppearanceComponent`。實體間資料由上層組合。

## 5. 資料模型

```ts
type CosmeticSlot = 'head_top' | 'head_mid' | 'head_low' | 'weapon' | 'shield';
type WornCosmetics = Partial<Record<CosmeticSlot, number>>;
interface CosmeticCollection { owned: number[]; worn: Record<string, WornCosmetics> }
interface CosmeticDefinition { id: number; slot: CosmeticSlot; covers?: CosmeticSlot[]; kills?: string[] }
```

- **localStorage 與 v1 存檔**　`ro-survivors.cosmetics.v1` 的 `owned` 和 `worn[charId]`。造型師寫入 `ro-survivors.characters.v1` 的 `look`。特殊染色參考 `ro-survivors.achievements.v1.dyes`。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/entities/cosmetic/`、`my-ro-survivors/src/features/manage-cosmetics/` 和 `manage-appearance/`。 |
| 已完成 | 有 109 外觀、外觀衝突、隱藏欄位、部位圖層和造型預覽。 `my-ro-survivors/tests/cosmetic-domain.test.mjs` 和 `appearance-ui-domain.test.mjs` 涵蓋限制。 `my-ro-survivors/docs/部署驗證.md:89` 記錄手機保存與穿戴。 |
| 與原作的差異 | 參考版將所有權與錢包 `unlocks` 組合，角色直接存 `cosmetics`。原作用具名收藏鍵與 `worn[charId]`。 |
| 後端依賴 | 參考版線上套用與結算透過 `server/characters`。新專案改用同一來源的本機收藏及角色更新。 |
| 可參考的部分 | 可移植目錄、欄位規則、圖層合成和草稿測試。需調整 v1 映射、確認目錄版本及首領累計口徑。 |

## 6. 相依

- **依賴**　`assets`、`storage`、`i18n`、`ui-kit`。裝備、染色及擊敗紀錄由頁面或 `app` 組合。
- **被依賴**　`character-panel`、`plaza`、`battle`、`festival`、`endless-tower`、`save-transfer`。

## 7. 遷移步驟

1. 在新專案建立外觀資料表與 v1 模型。驗證合法 ID、五欄位與 0 隱藏值。
2. 移植衝突與所有權規則。測試 ID 5367 覆蓋、反向衝突及非法穿戴。
3. 接入衣櫥與造型草稿。測試預覽、重設和取消不保存。
4. 在廣場和戰鬥接入本機外觀讀取及解鎖。測試同一外觀跨角色使用。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 未持有或欄位不符的 ID 不可套用。
- [ ] 頭飾可隱藏及回復，武器和盾牌不能使用隱藏值。
- [ ] 衝突欄位只保留可顯示的組合，真裝備資料不被改寫。
- [ ] 儲存後可在廣場與戰鬥看到同一造型，匯入舊 v1 可還原。

## 9. 未解問題

- 尚需逐項對齊外觀目錄的節慶、掉落與樓層來源條件。
- 特殊染色的全部來源及可發布素材範圍待確認。

## 本機造型庫

執行 `scripts/import-personal-cosmetics.py` 時，依序指定已授權的服裝 ZIP、髮型與配件 ZIP，以及新的本機輸出目錄（內含 `catalog.json` 與 `outfit`／`hair`／`headwear`／`robe` 子目錄）。匯入完成後，在本機的 `ro-survivors-frontend-2026-12-02/assets/` 建立指向該目錄的 `personal-cosmetics` symlink（此 symlink 已加入 .gitignore，不進入版本控制）。

遊戲啟動時先讀取 `assets/manifest.json`，再以相同基底路徑選讀 `personal-cosmetics/catalog.json`，並把造型索引掛到 `characters.personalCosmetics`。找不到、網路錯誤或格式不符時靜默略過，不影響啟動。`angular.json` 的 development 設定對 `game-assets` 開啟 `followSymlinks`，否則 Angular 會略過這個巢狀 symlink。因此 `ng serve` 與 `qa/serve.py` 都能使用個人造型；`qa/serve.py` 的 `--personal-cosmetics-dir` 仍可選用，僅負責把 `/assets/personal-cosmetics/*` 對應到指定目錄並驗證索引。

進入普隆德拉並與造型師交談。服裝、髮型、頭飾與背飾可分別預覽及套用。造型選擇依體型、職業和坐騎狀態限制。沒有相容圖集時顯示原造型。個人素材從本機伺服器讀取，存檔只記錄選項。

## 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-09 | 外觀圖鑑改用 JSON 並直接引用語言 key。 | 新版保留外觀名稱、穿戴、掉落及解鎖條件。 | 待提交 | 已交件（D6、第 256 批） |
| 2026-12-10 | 在本機導入使用者提供的兩包造型素材，限個人使用。 | 造型師支援選用本機的服裝、髮型、頭飾及背飾。廣場、戰鬥與選角共用圖層和存檔設定。 | 待提交 | 已實作 |
| 2026-12-10 | 修正個人翅膀在角色背後的位置與遮擋。 | 共用同一背身影格的方向使用相同順序。翅膀與背飾跟隨目前服裝的錨點。 | 待提交 | 已實作 |
| 2026-12-10 | 修正戰鬥中翅膀離開肩背。 | 背飾使用普攻或施法的起始影格，並跟隨當前身體錨點。原造型的身體、頭部及武器照常播放戰鬥動作。 | 待提交 | 已實作 |
| 2026-12-10 | 修正個人服裝缺少攻擊與施法影格時手杖不同步。 | 移動時播放完整走路姿勢。原地時維持備戰或站立。攻擊與施法效果照常觸發。 | 待提交 | 已實作 |
| 2026-12-12 | 個人造型改為獨立索引，讓 ng serve 也能顯示。 | 遊戲另行讀取 assets/personal-cosmetics/catalog.json 並掛到 characters.personalCosmetics；manifest.json 已有該欄位時以 manifest 為準。 | 待提交 | 已實作 |
