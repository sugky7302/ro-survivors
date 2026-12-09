# RO Survivors NG 版本號

## 1. 版本來源

- 版本採用三段式 SemVer。第一版為 2026-12-06 的 `0.1.0`。[語意化版本 2.0.0](https://semver.org/lang/zh-TW/)
- 建置以當前 `HEAD` 為準，只計入重寫分支中 `main` 尚未包含的提交。合併提交不會再計一次。發行日以作者時間換算為 `Asia/Taipei` 日曆日。
- 同日取最高升級幅度，只發布一個版號。起始日使用 `0.1.0`。只有不升版的提交時沿用最近版本。

| 提交 | 升級幅度 |
| --- | --- |
| `BREAKING CHANGE:`、`BREAKING-CHANGE:` 或標題含 `!` | 主版號。Beta 期間保留 `0.x`，依次版號發布。 |
| `feat` | 次版號。修訂號歸零。 |
| `fix`、`change`、`perf` | 修訂號。 |
| 影響玩法的 `refactor` | 提交內文以 `Gameplay-Impact: yes` 明示時，修訂號遞增。 |
| `docs`、`test`、`chore`、`build`、`style` 及一般重構 | 沿用最近版本。 |

由 t24 決定何時發布 `1.0.0`。此後不相容變更遞增主版號，次版號和修訂號歸零。

## 2. 建置和公告

1. 在完整 Git 歷史中建置，並提供本地 `main` 或 `origin/main`。標題畫面、設定和聊天紀錄使用相同的 `v<semver> · <短 SHA>`。只有淺層歷史或原始碼壓縮檔時，建置使用最新已發布的 NG 公告版號。
2. 在 `ro-survivors-ng/` 執行 `node scripts/version-candidates.mjs`。輸出依版本分組的候選提交。
3. 每版挑最多約八項玩家可見的變更。以短句寫進 `public/locales/{zh-tw,en-us,es-es}/changelog/standalone.json` 的 `ngReleases`。使用新增、調整和修正標籤。將英文公告同步到日文與巴西葡萄牙文的 `ngReleases`。
4. 在 `changelog-index.data.json` 的 `ng` 清單加入新版本，按發布日從新到舊排列。更新 `revision`，讓玩家看見新消息提示。
5. 從標題右上角開啟「最新消息」。確認視窗預設顯示最新發布的 NG 公告，並依序列出 NG 版本與原作紀錄。

## 3. 已發布版本

| 日期（臺北） | RO Survivors NG |
| --- | --- |
| 2026-12-06 | 0.1.0 |
| 2026-12-07 | 0.2.0 |
| 2026-12-08 | 0.3.0 |
| 2026-12-09 | 0.4.0 |
