# 瀏覽器驗收工具（`qa/`）

本目錄包含 `ro-survivors-ng` 的單機瀏覽器端到端驗收工具，全部使用 Python 標準函式庫與 Node 內建 API（含 `WebSocket`），不需額外安裝套件，也不會納入 `src/` 建置產物。

## 發布網站

使用 `python3 qa/serve.py release 4173` 時，預覽只讀取發布目錄中的素材與個人造型。以下是獨立的瀏覽器驗收指令。

```sh
node qa/release-smoke.mjs release
node qa/release-smoke.mjs release "$previous"
```

第二條指令需要另一份先前發布的網站目錄。設定 `previous` 為該目錄的路徑。工具以相同連接埠依序供應兩版，在隔離 Chrome 核對版本提示、Worker 接管與快取。測試會關閉伺服器，再開啟法律頁和首頁，驗證五個語系與已快取的圖集。只在這項測試把 `release.localhost` 對應到本機，其他 QA 保持原本的網路限制。

## 檔案說明

- `serve.py`：僅綁定 `127.0.0.1` 的靜態 HTTP 伺服器，一般建置將 `/assets/*` 對應到 `../ro-survivors-frontend-2026-12-02/assets/`、將 `/splash/*` 對應到 `../ro-survivors-frontend-2026-12-02/splash/`，並把 SPA 路由（`town`、`battle`、`training-ground`、`characters`、`talents`、`credits`、`legal`）回退至 `index.html`。可用 `--personal-cosmetics-dir` 指定本機造型目錄，伺服器只把 `/assets/personal-cosmetics/*` 對應到該目錄並驗證 `catalog.json`；遊戲自行讀取該索引，伺服器不再合併到 manifest.json。
- `serve-original.py`：僅綁定 `127.0.0.1` 的原作靜態伺服器，提供整個 `../ro-survivors-frontend-2026-12-02/` 目錄供並排畫面比對使用。
- `node qa/web-routes-smoke.mjs 4182` 在隔離 Chrome 核對標題版本、路由、語系、全域樣式與本機更新檢查。先在該埠啟動開發或正式預覽伺服器。
- `node qa/web-shell-smoke.mjs` 讀取 `dist/ro-survivors-ng/browser/`，用本機檔案模擬 Service Worker 安裝。確認程式、樣式與延遲載入檔案都在預載清單。
- `cdp.mjs`：以 Node 內建 `WebSocket` 與 Chrome DevTools Protocol 啟動並控制 headless Chrome（使用暫時設定檔），封鎖並記錄所有 `127.0.0.1` 以外的請求，收集 `console` / 未捕捉例外錯誤，並提供 `goto`、`click`、`fill`、`visible`、`check`、`wait`、`evaluate`、`setFileInputFiles`、`screenshot`、`download` 與鍵盤操作。
- `play-through.mjs`：完整遊玩驗收腳本，涵蓋標題、建角、廣場、選關、戰鬥、結算、NPC、匯出與匯入。第 20 至 36 點由 `play-through-expansion.mjs` 驗證擴充開關、城堡精銳戰、四個擴充關卡、續玩後的 MVP 預警、料理與冰凍圖示。每個檢查點都截圖，並檢查 console 錯誤及對外請求。
- `compare-screens.mjs`：原作與新版畫面並排比對腳本。自動啟動 `serve-original.py` 與 `serve.py`，於 `1280×800` 與 `390×844`、`es` 與 `zh-TW` 下匯入同一份 `ro-survivors-save` v1 存檔，依序拍攝所有主要畫面並合成左原作、右新版的 PNG。
- `compare-battle.mjs`：戰鬥畫面（`26-battle-hud`、`27-battle-pause`、`28-battle-levelup`、`29-battle-chest`、`30-battle-summary`）專用並排比對腳本。每個畫面皆先離開舊戰鬥（避免 `pagehide` 覆寫快照）再獨立寫入快照並直達目標狀態（`pendingLevelUps=1` 觸發升級選卡、玩家中心寶箱觸發寶箱選卡、`nextBoss=99` 觸發結算），預設拍攝 `desktop-zh`（`1280×800`）與 `mobile-zh`（`390×844`）並合成並排圖。
- `i18n-screens.mjs`：在繁中與英文擷取主要畫面的文字、控制項名稱與提示。遇到原始 key、常見原始 ID、未代入的欄位或辨識出的外語即回報。

## 執行需求

- Node.js 22 以上（具備內建 `WebSocket`）
- Python 3.10 以上
- Google Chrome 或 Chromium（可用環境變數 `CHROME_BIN` 指定路徑）

## 使用步驟

請在 `ro-survivors-ng/` 目錄下依序執行：

### 1. 建置應用程式

```bash
pnpm exec ng build --configuration development
```

建置輸出預設位於 `dist/ro-survivors-ng/browser`。完整遊玩驗收使用開發建置讀取戰鬥與渲染狀態。城堡防守需要在遊戲內經過 90 秒。

### 2. 啟動本機靜態伺服器

```bash
python3 qa/serve.py dist/ro-survivors-ng/browser 4173
```

參數順序為 `建置目錄` 與 `埠號`（省略時預設為 `dist/ro-survivors-ng/browser` 與 `4173`）。伺服器就緒後會輸出：

```text
READY http://127.0.0.1:4173/
```

### 3. 執行完整遊玩驗收

另開一個終端機視窗，執行：

```bash
node qa/play-through.mjs --url http://127.0.0.1:4173
```

可選參數：

- `--url <網址>`（或環境變數 `QA_BASE_URL`）：指定 `serve.py` 的網址，預設為 `http://127.0.0.1:4173`。
- `--out <目錄>`（或環境變數 `QA_OUT_DIR`）：指定檢查點截圖輸出目錄；未指定時會自動建立系統暫存目錄並在開頭印出路徑。

驗收全部通過時會以結束碼 `0` 退出；若發生任一檢查點失敗、console error 或對外網路請求，會印出詳細錯誤並以非零結束碼退出。

### 語系畫面掃描

在本機開發建置就緒後，執行：

```bash
QA_BASE_URL=http://127.0.0.1:4173 QA_I18N_REPORT=/tmp/i18n-screens.json node qa/i18n-screens.mjs
```

每個語系使用獨立的暫時 Chrome 設定檔。節慶使用測試入口開啟。戰鬥使用測試角色觸發選卡與結算。掃描遇到漏譯或畫面未開啟時，以非零結束碼退出。省略 `QA_I18N_REPORT` 時，只輸出檢查結果。
