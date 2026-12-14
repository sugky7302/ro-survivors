# RO Survivors（Angular 單機版）

開發規則見 `AGENTS.md`，架構決策見 `docs/architecture.md`。

```sh
pnpm install --frozen-lockfile
pnpm start
pnpm run check
```

## 本機發布

先提供 `game-assets/`、`game-splash/` 和 `game-assets/personal-cosmetics/`。這三個入口可使用本機目錄連結。個人造型不隨 Git 提供，請使用已匯入的本機授權目錄。目錄內須有 `catalog.json` 和對應的圖集。

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm run release
python3 qa/serve.py release 4173
```

開啟 [本機預覽](http://127.0.0.1:4173/)。網站根目錄是 `ro-survivors-ng/release/`。伺服器須將遊戲路由回退到 `index.html`，缺少的靜態檔須回傳 404。一般 `pnpm run build` 只產生 Angular 建置檔。

**發布目錄含個人授權造型。請勿將它上傳至 GitHub。** Git 忽略 `release/` 與 `.release-tmp/`。發布會檢查素材、執行正式建置並驗證預載清單。檢查失敗時保留上一版。詳見 [T52 驗收紀錄](../docs/battle-fsd-split/T52.md)。
