# 架構決策

本文件記錄 `ro-survivors-ng` 的架構決策。各功能的需求見 `../docs/<slug>/PLAN.md`。功能清單見 `../docs/_inventory/FEATURES.md`。

## AD-1 框架與工具

- 使用 Angular 22（standalone 元件、signals、zoneless、OnPush）。
- 使用 pnpm。套件版本以 `pnpm-lock.yaml` 為準。
- 單元測試使用 `ng test`（Vitest）。
- `pnpm run check` 依序執行邊界檢查、正式建置與測試。每次提交前都必須通過。

## AD-2 Feature-Sliced Design

- 分層由低到高：`shared`、`entities`、`features`、`widgets`、`pages`、`app`。
- 上層可以引用下層。下層不可引用上層。
- 同層的 slice 不互相引用。需要組合時，由較高層組合。
- 外部只透過 slice 的 `index.ts` 引用。
- 頁面優先。只有一處使用的流程留在該頁面，不建立空的 feature 或 widget。
- 使用路徑別名：`@app/*`、`@pages/*`、`@widgets/*`、`@features/*`、`@entities/*`、`@shared/*`。
- `scripts/check-boundaries.mjs` 檢查以上規則。

## AD-3 渲染

- 3D 場景與戰鬥只使用 Three.js。精靈以面向鏡頭的平面呈現。
- 不使用 PixiJS。原作用 PixiJS 處理的 2D 疊層，改用 Angular DOM 介面或 Canvas 2D。
- 渲染器與遊戲迴圈是一般 TypeScript 類別，不依賴 Angular。
- 遊戲迴圈在 Angular change detection 之外執行。介面以節流方式從遊戲狀態更新 signals。

## AD-4 遊戲資料

- 職業、技能、怪物、物品、卡片、關卡與天賦等靜態資料，由原作 bundle 擷取。
- 擷取後的資料存成型別化的 TypeScript 模組，放在對應 entity 的 `model/data/`。
- 每份資料檔的開頭註明來源 bundle 的檔名與識別名稱。
- 數值規則寫成純函式，並附上單元測試。

### 列舉型別

- 新增列舉時用常數物件搭配推導型別。常數與型別使用同一名稱。
- 常數物件的 key 使用 PascalCase。value 沿用存檔及靜態資料使用的值。
- 正式程式以常數比較。靜態資料可保留原值，由 TypeScript 驗證。
- 職業識別碼由 `entities/job` 持有。同層實體僅透過 `entities/job/@x/<slice>` 引用職業識別碼。其他職業資料由上層使用公開介面組合。

## AD-5 素材

- 素材不複製進本專案。`game-assets` 是指向 `../ro-survivors-frontend-2026-12-02/assets` 的符號連結。
- 標題背景在原作的 `splash/`，不在 `assets/`。`game-splash` 是指向它的符號連結，處理方式與 `game-assets` 相同。
- 開發建置把素材複製到 `assets/`。正式建置不含素材，部署時另外合併。
- 程式以 `assets/manifest.json` 為素材索引。

## AD-6 存檔

- 進度鍵與原作相同：`ro-survivors.characters.v1`、`account.v1`、`achievements.v1`、`pets.v1`、`cosmetics.v1`、`run.v1.<id>`、`stages-seen.v1.<id>`。
- 設定鍵是 `ro-survivors:settings`。
- 匯出匯入格式與原作 `save-transfer.js` 相容（`ro-survivors-save` v1）。
- 只有 `shared/lib/storage` 直接存取 `localStorage`。

## AD-7 語系

- 支援原作的五種語系：`es`、`en`、`zh-TW`、`pt-BR`、`ja`。
- 語系服務先讀取玩家設定。繁體中文是預設與多層 key 的後備語系。
- `public/locales/<語系>/<領域>.json` 保存多層 key。啟動載入全域領域。路由 resolver 在進入頁面前載入頁面所需的領域。
- 遷移期間，原文呼叫沿用從原作 bundle 擷取的字典。各階段見 [翻譯計畫](../../docs/i18n-keys/PLAN.md)。

## AD-8 單機範圍

- 沒有後端。
- 不實作線上帳號、聊天、好友、組隊、交易、郵件、排行榜、反作弊、維護公告與遙測。
- 無盡之塔的重播只播放本機紀錄。

## AD-9 單機版新增的儲存鍵

- 原作的配裝方案只存在伺服器。單機版改存本機鍵 `ro-survivors.presets.v1`。
- 這個鍵不屬於原作的進度白名單。匯出檔不包含它，以免原作拒絕匯入。
- 節慶轉蛋的本機紀錄存在 `ro-survivors.festival.v1`（最多 50 筆）。原作沒有這個鍵，所以它同樣不在匯出檔中。
- 無盡之塔的本機重播存在 `ro-survivors.tower-replays.v1`（每個角色最多 5 筆）。原作的重播來自伺服器，沒有這個本機鍵，所以它也不在匯出檔中。塔內倍速沿用原作的 `ro-survivors:tower-speed`。
