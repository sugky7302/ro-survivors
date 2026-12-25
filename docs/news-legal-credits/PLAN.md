# 更新日誌、法律聲明與製作名單（`news-legal-credits`）

## 1. 目標

讓玩家從入口查閱更新、來源歸屬和開源版聲明。以本機已讀狀態提示新增的更新內容。

## 2. 範圍

- **包含**　更新日誌、版本分頁、已讀標記、遊戲內法律摘要、可直接開啟的聲明和製作名單頁。
- **不包含**　維護輪詢、原作線上服務條款與帳號資料流程。實際授權文字與素材授權清單需由專案確認。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 主程式內嵌西文、英文和繁中日誌。巴葡與日文使用英文日誌。每個版本標題對應一個分頁。 | `build/main-B5fPZH1M.js:1655,2966,4261,5416` 的 `g3`、`hV`、`pV`、`b3()`、`bV()`。 |
| 依西文日誌的標題和渲染內容計算有號 32 位元雜湊。開啟新聞時清除新訊標記並寫入該雜湊。語系切換可更新已開啟的視窗。 | `build/main-B5fPZH1M.js:5416` 的 `v3()`、`yV()`、`e*31`、`ro-survivors.news-seen`、`fresh`。 |
| 遊戲內載入 `legal.html`，先選當前語系的 article，再回退英文或第一篇。可在獨立頁開啟。 | `build/main-B5fPZH1M.js:1655` 的 `sp-legal-link`、`article[data-lang]`、`legal-open`；`index.html:256–266` 的 `legal-popup`。 |
| 法律和製作名單各有三語內容。獨立頁語系依查詢參數、既有偏好及瀏覽器語言決定。製作名單列出原作、音樂與技術來源。 | `legal.html:427–434`、`credits.html:64–79,132–139` 的 `data-lang`、`?lang=`、`ro-survivors:settings`、`Gravity`、`SoundTeMP`。 |

## 4. FSD 結構

```text
src/features/read-changelog/
├── ui/changelog.component.ts
├── model/changelog.ts
├── data/changelog-index.data.json
└── index.ts
src/pages/legal/
├── ui/legal.page.ts
└── index.ts
src/pages/credits/
├── ui/credits.page.ts
└── index.ts
```

- **職責**　沿用標題及選角入口共用的公告功能。法律預覽留在入口組合層。各獨立文件頁擁有私有版面，資料由共用靜態資源提供。
- **公開 API**　`ChangelogComponent`、`LegalPage`、`CreditsPage`。各頁之間由 `app` 接線。

## 5. 資料模型

```ts
type PublicationLocale = 'es' | 'en' | 'zh-TW';
interface ReleaseNote { id: string; title: string; sections: readonly string[] }
interface Publication { locale: PublicationLocale; title: string; sectionIds: readonly string[] }
```

- **localStorage**　`ro-survivors.news-seen` 儲存版本索引中的 `revision` 字串。文件頁可讀取 `ro-survivors:settings.lang`。
- **v1 存檔**　無對應欄位。
- 依 `changelog-index.data.json` 的順序讀取 `public/locales/<語系>/changelog/` 中的 `standalone.json`。發布新版本時，同步新增五語系的版本 key 並更新 `revision`。日文與巴葡沿用英文稿。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/features/read-changelog/`、`my-ro-survivors/src/pages/title/ui/title-page.component.ts`、`my-ro-survivors/src/app/app.component.ts`。未找到獨立法律或製作名單頁。 |
| 已完成 | 公告依兩語讀取 Markdown 並跳過 HTTP 快取。 `my-ro-survivors/tests/changelog.test.mjs` 涵蓋解析與空白狀態。 `my-ro-survivors/docs/交付紀錄.md:28` 記錄公告正文留白。 |
| 與原作的差異 | 參考版按請求讀取日誌。原作內嵌三語、有版本分頁及本機已讀雜湊，並提供法律與製作名單頁。 |
| 後端依賴 | 公告為靜態檔案，無後端資料依賴。文件與更新內容隨單機版發布。 |
| 可參考的部分 | 可移植 Markdown 解析與渲染測試。新專案增加版本、已讀狀態、兩個靜態文件頁。 |

## 6. 相依

- **依賴**　`storage`、`i18n`、`ui-kit`。開源版聲明與素材清單由專案提供。
- **被依賴**　`title-screen` 和共用入口工具列。

## 7. 遷移步驟

1. 在新專案建立靜態日誌資料、日期與版本分頁模型。測試三語版本標題及語系備援。
2. 產生單一已讀識別值。測試切換語系、重新載入和新增版本。
3. 建立獨立聲明與製作名單頁。測試直接進入、語系參數及對應錨點。
4. 接入入口視窗及連結。檢查開源版內容與已確認的授權清單一致。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 新版顯示紅點。開啟日誌後清除，重新載入維持已讀。
- [ ] 語系切換能顯示相應文件或英文備援。
- [ ] 法律摘要與獨立頁可從入口開啟，製作名單可直接存取。
- [ ] 發布文字反映單機版實際儲存與第三方資源使用方式。

## 9. 未解問題

- 程式、素材、音樂與品牌的發布授權文字待專案確認。
- 是否保留原作所有歷史日誌和舊錨點，需確認發布範圍。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-06 | 單機版移除線上帳號、帳號同步、分流、聊天、好友、組隊、交易、信箱、組隊擲骰與伺服器遙測。 | 新版以本機進度為資料來源，省略原作依賴伺服器的功能。 | [eaa67bf](https://github.com/sugky7302/ro-survivors/commit/eaa67bfea2279cb79eac36eb2363744632fa5d9a)、[671de63](https://github.com/sugky7302/ro-survivors/commit/671de631f3a678a1fa5dccacc5b929632019c39c)、[9b7fd61](https://github.com/sugky7302/ro-survivors/commit/9b7fd61e6e206d80a1df56e9846a80c500896231) | 已完成 |
| 2026-12-08 | 標題顯示 1.2.0 今日更新、完整公告入口和版本已讀狀態。 | 公告沿用原作單機資訊，省略多人聊天。 | [e586a3f](https://github.com/sugky7302/ro-survivors/commit/e586a3f410a34a49efa3b10502521788eafd2b61) | 已完成（U10） |
| 2026-12-09 | 將歷史與單機版公告移至語系 JSON。 | 標題同步讀取單機版預覽。視窗開啟時載入完整紀錄，保留分頁順序、原稿 HTML 及跨語系已讀狀態。 | 待提交 | 已交件（第 258 批） |
| 2026-12-09 | 標題切換語系時今日更新與未讀提示立即更新。 | 依語系重讀最新公告。 | 待提交 | 已交件（第 280 批） |
| 2026-12-09 | 新增 1.3.0 單機版公告。 | 只列單機相關條目（獵鷹、特殊副本、職業經驗上限、坐騎、Ms008 獎品），省略組隊與 fork 同步提醒。公告索引版本改為 1.3.0，五語系齊備。 | 待提交 | 已實作（第 299 批） |
| 2026-12-09 | 在最新消息加入重寫版更新。 | 「RO Survivors NG」置於原作前面。「今日更新」取最新 NG 公告。標題和設定使用由 Git 歷史計算的版本。 | 待提交 | 第 301 批 |
| 2026-12-09 | 標題主畫面只從右上角「最新消息」提供完整更新紀錄。 | 原作設有「今日更新」摘要。新版由工具列開啟公告視窗，開啟時載入 NG 與原作紀錄。 | 待提交 | 已實作（第 338 批） |
| 2026-12-25 | 最新消息只保留本專案的版本日誌。`0.1.0` 改為單機版版本日誌摘要，最上方寫「從 www.ro-survivors.com 移植」。 | 移除原作各版公告。移植來源網址以安全連結呈現。 | 待提交 | 已實作 |
