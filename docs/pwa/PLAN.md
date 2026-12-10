# PWA 安裝、更新與快取（`pwa`）

## 1. 目標

讓玩家安裝獨立視窗版遊戲。維持版本更新和已快取資源的離線使用，並在廣場預載關卡資源。

## 2. 範圍

- **包含**　Web App Manifest、安裝提示、Worker 註冊、版本更新、快取策略與可取消預載。
- **不包含**　維護檢查、遙測及尚未下載資源的完整離線保證。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| Manifest 使用相對的 `start_url`、獨立視窗、`orientation: any` 和主題色 `#8fa8de`。提供 192、512 和 maskable 圖示。 | `app-manifest.json` 的 `start_url`、`display`、`icons`。 |
| 瀏覽器有安裝提示時使用原生提示。iOS 備援顯示加入主畫面的說明。已安裝時隱藏入口。 | `build/main-B5fPZH1M.js:368` 的 `NC`、`zC()`、`S4()`、`M4()`、`ro-install`。 |
| Worker 接管流程監聽 `updatefound` 和 `controllerchange`。戰鬥中不接管。延後更新會在 10 分鐘後再提示。 | `build/main-B5fPZH1M.js:368` 的 `$4()`、`Mg()`、`Bb()`、`10*6e4`。 |
| 安裝按位元組計算進度，非最終通知節流 100 ms。任一預快取請求失敗會使安裝失敗。啟用後刪除舊 `ro-` 快取。 | `sw.js:2–54` 的 `PRECACHE`、`report()`、`precache()`、`install`、`activate`。 |
| 入口走外殼快取。資源索引走網路優先。其他資源走快取優先。Google Fonts 走快取並背景更新。Worker 跳過非 GET 與 Range 請求。 | `sw.js:99–168` 的 `SHELL`、`networkFirst()`、`cacheFirst()`、`staleWhileRevalidate()`、`headers.has('range')`。 |
| 廣場可在背景依序預載範圍內的 `assets/`。新請求或離開時可中止。修復流程以工作階段時間戳節流 60 秒。 | `sw.js:58–95` 的 `warm`、`warm-stop`、`AbortController`；`build/main-B5fPZH1M.js:368,5416` 的 `Rb()`、`ro-survivors.sw-repair`。 |

## 4. FSD 結構

```text
src/app/pwa/
├── config/worker-registration.ts
├── model/pwa-bootstrap.ts
└── index.ts
src/shared/lib/pwa/
├── pwa-state.ts
├── worker-channel.ts
└── index.ts
public/
├── app-manifest.json
└── sw.js
```

- **職責**　`app/pwa` 在啟動時接線安全更新時機。`shared/lib/pwa` 提供瀏覽器介面。安裝按鈕留在共用設定功能，進度呈現留在標題頁面。
- **公開 API**　`pwaState`、`requestInstall()`、`requestUpdate()`、`warmAssets()`、`stopWarmup()`。頁面透過 `shared/lib/pwa/index.ts` 使用。

## 5. 資料模型

```ts
type WorkerCommand = 'skip-waiting' | { t: 'warm'; urls: string[] } | { t: 'warm-stop' };
interface WorkerProgress { t: 'sw-progress'; p: number }
interface PwaState {
  update: 'idle' | 'checking' | 'updating';
  progress: number;
  installAvailable: boolean;
}
```

- **儲存**　Cache Storage 使用 `ro-shell-<hash>`、`ro-assets-<hash>`、`ro-fonts`。原作修復時間戳在 `sessionStorage['ro-survivors.sw-repair']`。無專屬 localStorage 或 v1 存檔欄位。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 無。搜尋 `my-ro-survivors/src/` 及 `public/` 未找到 Service Worker 註冊或安裝流程。 |
| 已完成 | 未找到安裝或離線驗證。 `my-ro-survivors/docs/部署驗證.md:52` 的入口與 JS／CSS 核對可作為靜態部署基線。 |
| 與原作的差異 | 參考版有靜態建置及部署驗證。原作另有 manifest、版本化快取、更新提示、安裝和地圖預載。 |
| 後端依賴 | PWA 本身無。部署時只發送靜態遊戲資源，單機資料由本機儲存處理。 |
| 可參考的部分 | 可參考靜態建置資源路徑及 `app` 組合。新專案須自建 Worker，並執行部署更新與離線驗證。 |

## 6. 相依

- **依賴**　`assets` 供應預載清單。應用程式組合層取得 `battle` 的更新安全狀態。
- **被依賴**　`title-screen` 顯示進度，`settings` 提供安裝入口，`plaza` 排程預載。

## 7. 遷移步驟

1. 在新專案的靜態建置加入 manifest 和預快取清單產生器。以子路徑部署驗證圖示、入口及 scope。
2. 加入外殼快取與資源策略。斷網驗證已快取入口，並測試 Range 請求。
3. 接入更新和安裝狀態。以兩個版本測試戰鬥、安全場景與重新載入。
4. 接入廣場預載。測試 URL 範圍過濾、離場中止和快取未命中。
5. 加入限縮至本應用程式 scope 的修復。驗證冷卻期不會反覆重新載入。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 部署在子路徑時可安裝並以同一入口啟動。
- [ ] 無網路時能開啟已快取外殼，未快取資源可回報錯誤。
- [ ] 更新完成前維持舊版可用，戰鬥中不會突然重新載入。
- [ ] 離開廣場後停止預載，修復不刪除其他應用程式的註冊與快取。

## 9. 未解問題

- 開源版採用何種建置整合方式及字型部署方式待確認。
- 各目標瀏覽器的更新接管、可安裝狀態和離線音樂能力需在實際部署驗證。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 啟動時請求瀏覽器的永久儲存權限。 | 新增 `navigator.storage.persist()`。瀏覽器可決定是否核准。 | [663ef1a](https://github.com/sugky7302/ro-survivors/commit/663ef1a061b449f8491e162aa892828b3477a93e) | 已完成 |
| 2026-12-09 | 標題玩法素材依需求載入並支援離線重用。 | 新增版本化展示路徑。首次顯示才快取完整檔案，並從快取回應 WebM 的單段 Range 請求。 | 待提交 | 已實作（第 302 批） |
| 2026-12-10 | 本機試玩版停用 service worker，並每 15 秒檢查新建置。 | 本機試玩版直接載入伺服器資源。版本變更時，安全畫面自動重新整理。戰鬥顯示五語提示並保留結算畫面，離開戰鬥後更新。 | 待提交 | 已實作（第 379 批） |
| 2026-12-10 | 正式版只有 SemVer 變更才提示更新。 | 同版號的等待更新可在安全的標題畫面套用。城鎮靜候，下次啟動載入新建置。戰鬥延後更新。本機試玩版維持依 Git SHA 更新。 | 待提交 | 已實作 |
