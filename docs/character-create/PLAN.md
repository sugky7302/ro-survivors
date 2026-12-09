# 角色建立與預覽（`character-create`）

## 1. 目標

讓玩家選擇職業、外觀和初始素質，並在確認前預覽角色。

## 2. 範圍

- **包含**　姓名、性別、職業、髮型、髮色、服裝顏色、素質、隨機和紙娃娃預覽。
- **不包含**　線上姓名註冊、開發者二轉角色建立與後續轉職。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 預設外觀是 `gender: 'm'`、`hair: 1`、`hairColor: 0`、`cloth: 0`。旋轉有 8 個方向。動畫有待機、行走、備戰、攻擊、施法與坐下。 | `build/main-B5fPZH1M.js:1158–1162` 的 `aG()`、`Nd`、`cc-rot-l`、`cc-rot-r`。 |
| 姓名先去除首尾空白。接受 2–16 個字母、數字、空格、底線或連字號。拒絕命中名稱過濾及本機不分大小寫的重名。 | `build/main-B5fPZH1M.js:164,1162` 的 `aR`、`Mb()`、`name.toLowerCase()`、`cc-error`。 |
| 六項素質從 1 開始。Base Lv 1 有 48 點。加點費用為 `floor((目前值 - 1) / 10) + 2`，單項上限為 99。隨機配點只使用可負擔的選項。 | `build/soul_linker-JI7_ZzFw.js:4951` 的 `iU`、`rU`、`yJ()`、`NP()`、`cU()`、`_J()`；`build/main-B5fPZH1M.js:1158–1162` 的 `cc-stat-left`。 |
| 部分職業有門檻。職業切換重新檢查染色可用性。僅接受最新一次非同步預覽結果。 | `build/main-B5fPZH1M.js:1162` 的 `job-lock`、`Km()`、`Ta()`、`D===l`。 |
| 一般角色從 Base Lv 1、Job Lv 1 和零經驗開始。天賦與紀錄起始為空或零。建立時設定 `levelRules: 5`，裝備另由起始裝備流程發放。 | `build/main-B5fPZH1M.js:136,1162` 的 `II()`、`OI(n,!1,h)`、`starterGiven`、`createdAt`。 |

## 4. FSD 結構

```text
src/pages/character-select/
├── ui/character-create.component.ts
├── model/character-draft.ts
├── lib/preview-session.ts
└── index.ts
```

- **職責**　建立表單與草稿留在角色選擇頁面。角色實體提供職業、名稱及配點規則。預覽使用共用角色畫布。
- **公開 API**　頁面只公開 `CharactersComponent` 及必要的建立結果型別。建立元件和草稿維持頁面私有。

## 5. 資料模型

```ts
interface CharacterLook { gender: 'm' | 'f'; hair: number; hairColor: number; cloth: number }
type PrimaryStat = 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk';
interface CharacterDraft {
  name: string;
  slot: number;
  job: string;
  look: CharacterLook;
  stats: Record<PrimaryStat, number>;
}
interface CharacterPreview { direction: number; action: 'idle' | 'walk' | 'ready' | 'attack' | 'cast' | 'sit' }
```

- **localStorage 與 v1 存檔**　成功建立後寫入 `ro-survivors.characters.v1`。記錄含角色 ID、草稿欄位、`createdAt`、`record`、等級欄位和 `levelRules`。預覽狀態不儲存。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/pages/character-select/ui/characters.component.ts`、`my-ro-survivors/src/entities/character/model/stat-points.ts`、`my-ro-survivors/src/shared/ui/character-sprite/`。 |
| 已完成 | 有九職、髮型、性別、八方向預覽、配點和建立。 `my-ro-survivors/tests/character-domain.test.mjs` 驗證初始 48 點和合法外觀。 `my-ro-survivors/docs/交付紀錄.md:12` 記錄瀏覽器建立角色。 |
| 與原作的差異 | 參考版允許一個字元的名稱，原作至少兩個。參考版按鈕隨機姓名，預覽切換待機與走路。原作可隨機外觀及配點並切六種動作。 |
| 後端依賴 | 參考版正式帳號建立走 `server/characters`。單機版以本機寫入驗證唯一名稱與空欄位。 |
| 可參考的部分 | 可移植表單互動、紙娃娃與素質規則。新專案需加入原作名稱、髮色、染色與動作測試。 |

## 6. 相依

- **依賴**　`storage`、`jobs`、`assets`、`i18n`、`ui-kit`。與 `stats`、`cosmetics` 共用較低層的配點、外觀及染色規則。
- **被依賴**　`character-select`。角色驗證規則亦供 `save-transfer` 使用。

## 7. 遷移步驟

1. 在新專案的角色選擇頁新增建立表單與草稿。以空白、非拉丁姓名與大小寫重名測試。
2. 接入職業、染色和配點規則。測試 48 點預算及鎖定選項。
3. 實作 8 方向及六種動作預覽。快速切換時測試舊請求不覆蓋新預覽。
4. 建立並持久化完整角色。驗證取消或儲存失敗時保留空欄位。

## 8. 驗收條件

- [ ] 新專案的 `scripts/check-boundaries.mjs` 檢查通過，外部引用使用公開 `index.ts`。
- [ ] 普通角色從 Base Lv 1、Job Lv 1 開始，六項初始素質各為 1。
- [ ] 配點不超出預算，隨機後仍符合職業及染色門檻。
- [ ] 支援八方向與六種動作，取消後不寫入角色。
- [ ] 確認只建立一筆角色，重新載入能還原角色外觀與素質。

## 9. 未解問題

- 各職業的解鎖條件與染色目錄仍須用完整資料表逐項核對。
- 匯入舊角色時的等級規則遷移由角色實體負責，尚未覆核所有舊版本。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 素質未達 99 時顯示下一點花費。點數不足仍能看出限制原因。 | 修正新版提前顯示「最大」的問題。保留原作上限與花費。 | [6ea448f](https://github.com/sugky7302/ro-survivors/commit/6ea448fefe3ac8ec9e7e6c8da58e665b1ecdaf66) | 已完成 |
| 2026-12-09 | 角色名稱依原作 strict 過濾不雅詞（fuck* 等），大小寫與前後空白不影響，夾在字中不拒斥。 | 補齊原作 light 與 strict 兩份詞表。 | 待提交 | 已交件（第 280 批） |
