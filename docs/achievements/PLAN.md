# 成就與成就點數（`achievements`）

## 1. 目標

讓玩家查看跨角色累計的成就與獎勵，並使用成就點數提升場內選卡能力。

## 2. 範圍

- **包含**　六類成就、完成進度、新項目標記、點數、五種能力升級及戰鬥套用。
- **不包含**　線上排行榜、公共帳號與遙測。外觀和寵物模組各自擁有收藏。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 六類為關卡、職業及等級、首領、狩獵、寵物與成就。首次讀取可用現存角色補足紀錄，並排除開發角色。 | `build/main-B5fPZH1M.js:136` 的 `nC`、`wa()`、`id!=="dev"`、`Ga`。 |
| 結算累加擊殺、局數、勝場及使用職業。若首領已有分項擊殺，就不再補一筆。跳過故事的結算不增加這些計數。 | `build/main-B5fPZH1M.js:136,164` 的 `SI()`、`killsBy`、`Rw()`、`e.skipped`。 |
| 當 `progress >= goal` 時完成。可用點數為完成成就總點數減去已買階級的累計成本。 | `build/main-B5fPZH1M.js:136` 的 `Nc()`、`iC()`、`jI()`、`kb()`、`PI()`。 |
| 五種能力的升級成本依序為 Reroll deck `[3,4,5,6,7,8,9]`、Reroll card `[2,3,3,4,4,5,5,6,6,7]`、Banish `[3,4,6,8]`、Banish card improvement `[4,7]`、Focus `[4,7,10]`。Focus 說明為出現權重乘 3。 | `build/main-B5fPZH1M.js:136` 的 `Bi`、`Yu()`、`cost`、`prioridad en los rolls (×3)`。 |
| 編年史開啟時記錄所有已完成成就為已讀。若有新成就，先顯示紀錄分頁。保留 `perksOff` 與切換程式；此版本的允許切換集合是空的。 | `build/main-B5fPZH1M.js:136,1307–1311` 的 `AI()`、`LI()`、`Ew=new Set`、`qI()`、`u(t.size?"log":"perks")`。 |

## 4. FSD 結構

```text
src/entities/character/
├── model/achievements.ts
├── model/achievement-catalog.data.ts
└── index.ts
src/features/manage-achievements/
├── ui/manage-achievements.component.ts
└── index.ts
```

- **職責**　角色實體擁有長期進度及成就規則。共用成就功能呈現紀錄和購買。結算透過應用程式組合層交付統計，選卡功能使用低層已買階級。
- **公開 API**　成就目錄、點數計算、購買及已讀規則、`ManageAchievementsComponent`。

## 5. 資料模型

```ts
type PerkId = 'reroll' | 'reroll_card' | 'banish' | 'banish_up' | 'focus';
interface AchievementProgress {
  kills: Record<string, number>; totalKills: number; runs: number; wins: number;
  stages: string[]; promotions: string[]; jobs: string[];
  maxLevel: number; maxJobLevel: number;
  perks: Partial<Record<PerkId, number>>; perksOff: string[];
  seen: string[]; dyes: number[];
}
```

- **localStorage 與 v1 存檔**　`ro-survivors.achievements.v1`。角色與寵物摘要由各自進度提供。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/entities/character/model/achievements.ts`、`my-ro-survivors/src/features/manage-achievements/`。 |
| 已完成 | 參考版測試涵蓋 93 項成就、185 點、五種能力、已讀與結算。見 `my-ro-survivors/tests/achievements-domain.test.mjs`、`my-ro-survivors/docs/原站差異對照.md:40`。另有 `my-ro-survivors/docs/驗證/手機成就.jpg`。 |
| 與原作的差異 | 參考版成就存在帳戶錢包且介面購買受 `online` 控制。原作本機分支使用獨立的 `achievements.v1`。參考版目錄筆數仍須與指定 build 逐項核對。 |
| 後端依賴 | 參考版線上能力購買與已讀經角色動作。新專案以本機交易寫入成就鍵，與結算資料共用去重識別。 |
| 可參考的部分 | 可移植目錄、成本測試、統計規則和呈現元件。改寫帳戶 DTO 與購買提交方式。 |

## 6. 相依

- **依賴**　`storage`、`i18n`、`ui-kit`。角色、關卡和寵物摘要由上層注入。
- **被依賴**　`plaza`、`character-select`、`level-up-picker`、`cosmetics`、`save-transfer`。

## 7. 遷移步驟

1. 在新專案建立成就表及 v1 進度儲存。驗證空進度、舊角色回填和跨角色計數。
2. 建立點數、能力及階級規則。逐項測試五種成本、餘額與上限。
3. 加入編年史分頁、分類和新標記。驗證打開後的已讀寫入及重新載入。
4. 接入結算、選卡及資料列。以完整一次結算測試擊殺去重和升級生效。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 六類可切換。已完成成就會更新總數、點數及新標記。
- [ ] 各能力依已確認成本購買，點數不足或滿階時不寫入。
- [ ] 跳過故事或同場重送結算不增加成就計數。
- [ ] 選卡只啟用已購買的能力階級，匯出及還原保留階級。

## 9. 未解問題

- 指定 build 的成就目錄筆數、點數總額與所有獎勵尚需和參考版逐項比較。
- 若匯入已有 `perksOff` 的舊存檔，是否允許玩家在單機版重新開啟需確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 遷移選關、百科、成就、節慶與無盡之塔。 | 將相關介面文字移到領域檔，維持五語系顯示。 | 待提交 | 已交件（第 244 批） |
| 2026-12-09 | 成就及特權目錄改用 JSON。 | 新版保留原有條件、數值及語境。 | 待提交 | 已交件（D6、第 256 批） |
| 2026-12-10 | 移植上游 1.4.0 #31 獸人英雄與巴風特擊殺成就。 | 各首領累計擊殺 1／10／30 次各得 1／2／3 成就點。保留既有擊殺紀錄與成就獎勵規則。 | 待提交 | 已實作（第 402 批） |
| 2026-12-25 | 依 agy 設計重排事蹟記錄者。 | 未指定分頁時，有新成就或可用點數為零先顯示成就，其他情況先顯示強化。全體摘要區分可用與累計點數。桌機雙欄，手機單欄並使用類別選單。可切換新項優先與原始順序，也可只看未完成。已達成項目保留文字與實際進度。 | 待提交 | 已實作 |
| 2026-12-25 | 可從角色職業分頁與百科成就說明開啟事蹟記錄者。 | 捷徑使用目前城鎮的記錄者視窗。預設分頁、未讀狀態、分類與點數仍由記錄者管理。 | 此變更 | 已實作，待擁有者審核。 |
