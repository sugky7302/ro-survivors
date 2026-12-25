# 遊戲標題與啟動（`title-screen`）

## 1. 目標

讓玩家看見遊戲載入進度，並在資源就緒後進入角色選擇。入口提供語系與遊戲資料的快速連結。

## 2. 範圍

- **包含**　標誌、背景、波利遊行、開始按鈕、載入與失敗狀態、入口工具列、PWA 更新呈現、玩法展示。
- **不包含**　登入、註冊、訪客上傳、維護狀態、遙測。選角與廣場由各自頁面處理。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 開始按鈕初始停用。資源載入時文字顯示四捨五入的百分比。就緒後接受開始操作並解鎖音訊。 | `index.html:740–766` 的 `sp-play`、`sp-fill`；`build/main-B5fPZH1M.js:1655,5435` 的 `ZK()`、`Gt.progress()`、`Gt.ready()`、`H.unlock()`。 |
| 兩個 Canvas 分開畫行走與飛行的遊行角色。減少動態效果偏好停用額外 WebGL 背景。 | `build/main-B5fPZH1M.js:1655` 的 `VK`、`HK`、`sp-parade-fly`、`prefers-reduced-motion`。 |
| 進入選角時保留標題背景。進入廣場時停止遊行及背景動畫。 | `build/main-B5fPZH1M.js:1655,5435` 的 `Gt.menu()`、`sp-backdrop`、`Gt.hide()`、`stop()`。 |
| 工具列位於標題覆蓋層外，提供 Wiki、天賦、新聞及語系。Service Worker 更新另顯示進度。 | `index.html:835–847` 的 `sp-top`、`wiki-btn`、`talents-btn`、`news-btn`；`build/main-B5fPZH1M.js:1655` 的 `QK()`、`ro-update`。 |
| 單機模式停用帳號服務。入口可直接進入選角。 | `build/main-B5fPZH1M.js:5417–5435` 的 `isStandaloneGame()`、`at.enabled=!offline`、`Ov()`、`jc()`。 |

## 4. FSD 結構

```text
src/pages/title/
├── ui/title-page.component.ts
├── model/title-startup.ts
└── index.ts
src/shared/ui/parade/
├── parade.component.ts
└── index.ts
```

- **職責**　頁面顯示進度與動作。啟動狀態控制就緒和重試。沿用共用遊行畫布，渲染迴圈在 Angular 變更偵測之外執行。 `app` 組合選角共用背景和入口工具列。
- **公開 API**　`TitlePageComponent`、`ParadeComponent`。切換畫面由 `app` 接收頁面輸出。

## 5. 資料模型

```ts
type TitleState =
  | { phase: 'loading'; progress: number }
  | { phase: 'ready' }
  | { phase: 'failed'; message: string };
interface ParadeSettings { reducedMotion: boolean; visible: boolean }
```

- **localStorage**　無新鍵。原作 `ro-splash-tab` 用於帳號頁籤，單機版不讀取。
- **v1 存檔**　無對應欄位。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/pages/title/ui/title-page.component.ts`、`my-ro-survivors/src/shared/ui/parade/`、`my-ro-survivors/src/app/app.component.ts`。 |
| 已完成 | 有標題、遊行及畫面切換。 `my-ro-survivors/docs/evidence/title-mobile-360.jpg` 記錄手機版面。 `my-ro-survivors/docs/部署驗證.md:75` 記錄正式入口及公告。 |
| 與原作的差異 | 參考版入口保留登入和註冊，公告位於頁面和應用程式外殼。原作另外有資源及 Worker 進度與單機直接開始分支。 |
| 後端依賴 | 原有正式帳號接 `server/auth`。單機啟動只讀本機角色，移除工作階段要求。 |
| 可參考的部分 | 可參考頁面版面與 `app` 畫面組合，可移植遊行元件。新入口改用本機載入狀態並接上 PWA。 |

## 6. 相依

- **依賴**　`assets`、`audio`、`i18n`、`ui-kit`、`pwa`。組合層掛接 `news-legal-credits`、`wiki`、`talent-calculator`。
- **被依賴**　應用程式啟動及返回標題的流程。`character-select` 是下一畫面，路由接線由 `app` 負責。

## 7. 遷移步驟

1. 在新專案建立 `pages/title` 與 `app` 畫面組合。以成功與失敗的資源載入替身測試啟動狀態。
2. 加入雙 Canvas 渲染與釋放。測試標題、選角和廣場的畫面變換。
3. 接入工具列、語系和 Worker 進度。測試更新與啟動載入能各自顯示。
4. 接入開始操作。測試滑鼠、鍵盤及連按只進入一次選角。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 資源載入期間顯示進度並停用開始操作。
- [ ] 就緒後可直接進入本機角色選擇。
- [ ] 離開標題與選角背景後，動畫停止並釋放資源。
- [ ] 載入失敗時顯示可讀的錯誤與重試入口。
- [x] 標題就緒且輪播進入視窗後才載入展示素材。輪播有六個主題，使用本專案的遊戲畫面。
- [x] 箭頭、圓點、鍵盤及觸控可切換。移入或聚焦時暫停。減少動態效果時只顯示靜圖。
- [x] 寬度至少 821px 且高度大於寬度時，標誌、開始遊戲與加寬的玩法展示垂直置中排列。頁尾在頁面最底部。橫向桌面、正方形視窗與 820px 以下的版型沿用 C 版。

啟動獨立的 Angular 開發站台後，可從儲存庫根目錄執行瀏覽器回歸測試。例如站台使用 4325 埠時，執行 `RO_TITLE_TEST_URL=http://127.0.0.1:4325/ node tests/angular-title-viewport-browser.mjs`。此測試使用根目錄既有的 Playwright 與本機 Chrome。

## 9. 未解問題

- 原版背景與遊行素材可直接發布的範圍待確認。
- 開源版啟動失敗提示的文案及可執行的重試方式待驗證。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 標題顯示 1.2.0 今日更新、完整公告入口和版本已讀狀態。 | 公告沿用原作單機資訊，省略多人聊天。 | [e586a3f](https://github.com/sugky7302/ro-survivors/commit/e586a3f410a34a49efa3b10502521788eafd2b61) | 已完成（U10） |
| 2026-12-08 | 把「今日更新」放在標誌正下方。寬視窗同步放大更新面板與右側開始遊戲卡。 | 沿用原作相對位置。新版加入大視窗流體縮放。 | [922fee3](https://github.com/sugky7302/ro-survivors/commit/922fee3d0c0bcc0b255781813d8384809f95e206) | 已完成 |
| 2026-12-08 | 外層介面使用語言 key，維持原有五語系文字。 | 把標題、設定與共用介面文字移至領域檔。 | [723128a](https://github.com/sugky7302/ro-survivors/commit/723128a8724ad4c5706f09c63814dbf1664e9cde) | 已完成（K2） |
| 2026-12-09 | 標題放入玩法展示輪播。桌面及行動版保留開始遊戲與今日更新入口。 | 新增六個主題與兩段實機短片。各主題使用五語系文字、延遲載入及離線快取。 | 待提交 | 已實作（第 302 批） |
| 2026-12-09 | 標題主畫面移除「今日更新」。 | 原作在標題顯示最新公告摘要。新版將桌面輪播放在左側，標誌與開始遊戲置於右側。視窗寬度不超過 820px 時，依序顯示標誌、開始遊戲與輪播。完整更新紀錄由右上角「最新消息」開啟。 | 待提交 | 已實作（第 338 批） |
| 2026-12-25 | 主頁面改採核准的 C 版。桌面標誌在左、手機在頂端，「開始遊戲」不加外框。玩法展示用一張大圖，不用分頁列、六張小卡或整頁大視窗。非官方說明與法律連結是最底部的滿版頁尾。 | 移除「吉芬在等著你」視窗。大圖寬度在 1280×800 為 704px、1920×1080 為 1152px，靠下對齊以露出吉芬塔。保留怪物行進動畫，手機在大圖下方留走道；減少動態效果時不顯示怪物也不留走道。手機入口按鈕列在標誌上方，頁尾顯示完整法律說明。較深的開始按鈕色與浮起入口按鈕只用在主頁面。場景上的錯誤文字加淡底。互動狀態沿用比較稿 A 版。[Figma C 版](https://www.figma.com/design/xw5gXX3LnzMsBgJoroZLRb?node-id=14-18) | `change/title-page-layout` | 已實作 |
| 2026-12-25 | 修正 Orca 瀏覽器在寬幅直向視窗顯示主頁面的構圖。 | 沿用已上線的 C 版。寬度至少 821px 且高度大於寬度時，內容改為水平置中的單欄，玩法展示依空間加寬至最多 1152px。近正方形的直向視窗可向下捲動至頁尾。 | 此變更 | 已實作 |
