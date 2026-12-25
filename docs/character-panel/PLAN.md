# 角色綜合面板（`character-panel`）

## 1. 目標

提供城鎮大廳中管理單一角色育成狀態的統一視窗框架。整合角色頁首摘要與 7 個功能分頁，讓玩家在單一介面內完成配裝、背包整理、卡片冊、寵物、外觀、素質配點與天賦配置。

## 2. 範圍

- **包含**：
  - 角色綜合面板頁面／覆蓋殼層（沿用 `my-ro-survivors` 的 `src/pages/character-details/` 慣例）的開啟、關閉與 ESC 鍵行為。
  - 頂部角色資訊列：角色名稱與職業標題、Base Lv 與經驗條、Job Lv 與職業經驗條、裝備分數（Gearscore）、剩餘素質點數與剩餘天賦點數顯示。
  - 7 個分頁切換與未讀紅點（`has-new`）：`equipment`、`bag`、`cards`、`pets`、`cosmetics`、`status`、`job`。
  - 監聽存檔替換與語系切換事件，自動重繪面板內容。
- **不包含**：
  - 檢視其他玩家的唯讀面板 `#inspect`（單機版已移除）。
  - 線上版本衝突（`409`）與後端角色動作轉發（`performAction` 遠端 API 分支）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 面板以 `#charpanel` 為頂層覆蓋視窗，透過 `sk(tabId)` 切換 7 個分頁：`equip`、`inv`、`cards`、`pets`、`cos`、`stats`、`talents`，開啟時預設顯示 `equip`。 | `build/main-B5fPZH1M.js`：`cp-tab-equip`、`cp-tab-inv`、`cp-tab-cards`、`cp-tab-pets`、`cp-tab-cos`、`cp-tab-stats`、`cp-tab-talents`、`sk("equip")` |
| 頁首僅在切換至 `talents` 分頁時顯示剩餘天賦點數（`#cp-points`），僅在切換至 `stats` 分頁時顯示剩餘素質點數（`#cp-stat-points`）。 | `build/main-B5fPZH1M.js`：`Se("cp-points").style.visibility=I==="talents"?"":"hidden"`、`Se("cp-stat-points").style.visibility=I==="stats"?"":"hidden"` |
| 頁首即時顯示角色總裝備分數（`#cp-gs`），計算來源為 `hl(char)`。 | `build/main-B5fPZH1M.js`：`const pe=hl(t);Se("cp-gs").innerHTML=\`<span>${d("Gearscore")}</span><b>${pe}</b>\`` |
| 當角色可用背包中存在 `isNew === true` 的裝備時，`equip` 與 `inv` 分頁按鈕皆加上 `has-new` 樣式標記。 | `build/main-B5fPZH1M.js`：`t.inventory.some(Ce=>Ce.isNew&&Lo(t,Ce))`、`classList.toggle("has-new",de)` |
| 收到 `ro-save-replaced` 事件時，若面板目前處於開啟狀態，重新載入角色資料並更新顯示。 | `build/main-B5fPZH1M.js`：`window.removeEventListener("ro-save-replaced",Hd)`、`#charpanel` |
| 頁尾提供返回大廳按鈕（`#cp-back`），各分頁依需求掛載專屬重設按鈕（`#cp-stat-reset`、`#cp-reset`、`#cp-spec-reset`）。 | `index.html`：`#cp-back`、`#cp-stat-reset`、`#cp-reset`、`#cp-spec-reset`；`build/main-hOcO6pzu.css`：`.cp-header`、`.cp-foot`、`.cp-tabrow` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 的頁面優先慣例：角色綜合面板作為 `pages/character-details`，僅於此頁使用的裝備、背包、卡片、素質、天賦分頁視圖留在頁面內，跨頁共用的寵物與外觀直接引入 `features/manage-pets` 與 `features/manage-cosmetics`。

```text
src/pages/character-details/
├── ui/
│   ├── character-details.component.ts       # 主頁面容器與 7 分頁框架（standalone + signals）
│   ├── character-details.component.html
│   ├── character-details.css
│   ├── equip-tab.component.ts               # 裝備穿戴與比較子元件（頁面私有）
│   ├── bag-tab.component.ts                 # 共享倉庫瀏覽子元件（頁面私有）
│   ├── cards-tab.component.ts               # 卡片冊與插卡覆蓋層子元件（頁面私有）
│   ├── status-tab.component.ts              # 六維配點、雷達圖與衍生屬性子元件（頁面私有）
│   └── talents-tab.component.ts             # 一轉／二轉天賦樹子元件（頁面私有）
└── index.ts
```

- **公開 API**：`CharacterDetailsComponent`、`CharacterDetailsTab`。

## 5. 資料模型

本頁面不擁有獨立 `localStorage` key，唯讀衍生自 `ro-survivors.characters.v1` 與 `ro-survivors.account.v1`。

```ts
export type CharacterDetailsTab =
  | 'equipment'
  | 'bag'
  | 'cards'
  | 'pets'
  | 'cosmetics'
  | 'status'
  | 'job';

export interface CharacterDetailsHeaderVm {
  characterId: string;
  name: string;
  jobName: string;
  baseLevel: number;
  baseExpRatio: number;
  jobLevel: number;
  jobExpRatio: number;
  gearscore: number;
  statPointsLeft: number;
  talentPointsLeft: number;
  hasNewEquip: boolean;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/pages/character-details/ui/character-details.component.ts`、`character-details.component.html`、`character-details.css`、`index.ts` |
| 已完成 | 已完整實作 7 分頁框架（`equipment`、`bag`、`cards`、`pets`、`cosmetics`、`status`、`job`）、頁首 Base/Job 進度與 Gearscore、引用 `manage-pets` 與 `manage-cosmetics`、並通過桌面與 390px 手機版面驗證。 |
| 與原作的差異 | 1. 單一 `character-details.component.ts` 同時承載 5 個分頁邏輯且仍使用 `@Input()`/`@Output()` 與 `CommonModule`，尚未全面轉為 Angular signals 與子元件拆解。2. 缺少 `equip`/`bag` 分頁按鈕的 `has-new` 新裝備提示徽章，以及頁首依分頁動態切換 `#cp-stat-points`/`#cp-points` 可見性。3. 卡片插拔覆蓋層在 `my-ro-survivors` 改放於主城 `ore-shop`，而非面板內 `#cp-sock`。 |
| 後端依賴 | 原有 `@Input() online`、`@Input() busy` 與 `@Output() performAction` 轉發至 `server/characters`；單機版移除 `online`/`performAction`，全部狀態變更直接呼叫 `entities/character` 純規則並寫入 `LocalCharacterRepository`。 |
| 可參考的部分 | 可參考 `my-ro-survivors/src/pages/character-details/` 的 7 分頁頁面優先結構、頁首進度列與 `character-details.css` 響應式版面；移植至新專案時，須跳過 `online`/`busy`/`performAction` 遠端分支，改用 Angular standalone + `input()`/`output()`/`computed()` signals，拆出 5 個頁面私有分頁子元件，並補上 `has-new` 徽章與 `#cp-sock` 入口。 |

## 6. 相依

- **依賴**：`ui-kit`、`i18n`、`assets`、`storage`、`jobs`、`equipment`、`inventory`、`cards`、`pets`、`cosmetics`、`stats`、`talents`。
- **被依賴**：`plaza`。

## 7. 遷移步驟

1. 在新專案建立 `src/pages/character-details/` 目錄與 `CharacterDetailsComponent` 主容器，參考 `my-ro-survivors` 的 7 分頁介面結構與樣式，從零以 standalone 元件與 signals 撰寫（不納入 `online`/`performAction` 遠端契約）。
2. 建立頁首摘要區，使用 `computed()` 串接 `entities/character` 計算 Base/Job 進度條、Gearscore 與依分頁切換可見性的剩餘素質／天賦點數。
3. 以 `@switch` 建立 7 分頁切換框架，掛載 5 個頁面私有子元件（`equip-tab`、`bag-tab`、`cards-tab`、`status-tab`、`talents-tab`）與 2 個跨頁共用 feature（`manage-pets`、`manage-cosmetics`）。
4. 實作 `equipment` 與 `bag` 分頁按鈕的 `has-new` 新裝備未讀標記計算。
5. 串接 `ro-save-replaced` 重載與 `Escape` 階層關閉邏輯（子覆蓋層優先於主面板），以 `scripts/check-boundaries.mjs` 驗證邊界。

## 8. 驗收條件

- [ ] 從普隆德拉大廳開啟角色面板時預設顯示 `equipment` 分頁。
- [ ] 切換八個分頁時內容立即更新。剩餘點數捷徑會開啟對應分頁。
- [ ] 在任一分頁異動裝備、卡片、素質或天賦後，頁首 Gearscore 與點數即時重算。
- [ ] 存在本職可用且 `isNew === true` 的裝備時，`equipment` 與 `bag` 分頁標籤顯示未讀標記。
- [ ] 在 zoneless 模式下無任何線上 API 呼叫，所有操作立即寫回本機存檔並反映於畫面。

## 9. 未解問題

- 瀏覽新裝備後清除 `isNew` 旗標的確切時機（開啟分頁立即清除、懸停該道具清除或關閉面板時清除）須再確認 `main-B5fPZH1M.js` 中的寫回點。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 技能圖示提供藍白說明視窗。支援滑鼠、鍵盤和 Escape。 | 沿用原作的技能提示內容，並共用定位與鍵盤操作。 | [893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 按鈕、頁籤、開關和卡片使用登入畫面的同一聲 tick。 | 沿用原作合成音，套用到共用互動元件。戰鬥技能列和觸控操作區保持靜音。 | [3015a6d](https://github.com/sugky7302/ro-survivors/commit/3015a6d8a2fb98e144efd778324a718dac16d8d0)、[893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 移除已選頁籤和按鈕滑過時的重複高亮、外框與文字重影。 | 調整共用選中與滑過狀態。鍵盤仍可辨識焦點。 | [893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 素質未達 99 時顯示下一點花費。點數不足仍能看出限制原因。 | 修正新版提前顯示「最大」的問題。保留原作上限與花費。 | [6ea448f](https://github.com/sugky7302/ro-survivors/commit/6ea448fefe3ac8ec9e7e6c8da58e665b1ecdaf66) | 已完成 |
| 2026-12-08 | 角色、倉庫與插卡介面只列已獲得的卡片。百科完整列出。移除「擴充」標記。 | 保留原作百科的圖鑑用途。持有介面只列持有卡片。 | [2c63229](https://github.com/sugky7302/ro-survivors/commit/2c632290734b6c93ce8a19166679ca012aae77aa) | 已完成 |
| 2026-12-08 | 有未分配點數時，在 Base EXP 和 Job EXP 條後固定顯示。切換分頁也能看見。 | 原作依目前分頁顯示部分提示。新版標頭跨分頁顯示非零點數。 | [5990db4](https://github.com/sugky7302/ro-survivors/commit/5990db459b0201c2709570ab468200fe49bc4746) | 已完成 |
| 2026-12-08 | 戰鬥左上 HP／EXP 下提供角色資訊按鈕和 C 鍵。各屬性分列來源與總計，總計等於戰鬥實際值。 | 新增戰鬥中的藍白角色資訊視窗。列出裝備、卡片、升級、料理等來源與整數加成。 | [54a3919](https://github.com/sugky7302/ro-survivors/commit/54a3919ee2d436034d1f9f570c727ffa18973330) | 已完成 |
| 2026-12-08 | 角色資訊與裝備比較顯示整數加成。技能相關秒數可保留兩位小數。 | 原作部分欄位顯示小數。傷害倍率改用整數百分比。 | [5ca35f5](https://github.com/sugky7302/ro-survivors/commit/5ca35f5f15cc088f3f00183792638e8b51206403) | 已完成（第 220 批） |
| 2026-12-08 | 角色視窗、天賦及配裝提示遷移語言 key。 | 保留各處既有譯文和無障礙標籤。 | [476c0e5](https://github.com/sugky7302/ro-survivors/commit/476c0e57db102a2113f60dbacee61a51542c989f) | 已完成（K4、第 221 批） |
| 2026-12-25 | 依核准的 [Figma「審核稿 v2」](https://www.figma.com/design/bJrul1OEyMckyaCaoJzo2o) 重排狀態分頁。雷達圖在上、素質點在下。手機版先顯示素質點。觸控長按 + 或 − 一次調整 10 點。 | 標題列、八個分頁與頁尾使用角色視窗的共用元件，狀態分頁只提供內容。原本兩區共 27 項能力值，移除 3 項重複後分成攻擊、生存、節奏、收益四組。加減點後，24 項都會標示變化方向。 | `feature/character-status-tab-redesign` | 已實作 |
| 2026-12-25 | 重排出征配置分頁。上方卡片集中天賦配置、核心、候選數與放逐配額，技能卡以徽章標示核心與已放逐。技能計時改為可收合卡片，收合時顯示摘要。 | 只調整版面與樣式。核心、放逐上限、草稿與存檔規則不變。標題列、分頁與頁尾沿用角色視窗的共用元件。 | `change/expedition-tab-layout` | 已實作 |
| 2026-12-25 | 依 [agy Figma](https://www.figma.com/design/KMhqMFT1r2oZwuMitskTPZ?node-id=5-86) 重排職業分頁。工具列集中職業選單、點數、配置與重置。配置可收合並顯示名稱和未儲存變更。 | 重置確認顯示所選職業與返還點數。點數不足與缺少裝備各自標示。套用配置依現行規則取代整個職系的配點。 | `sugky7302/job-wiki-redesign` | 已實作 |
| 2026-12-25 | 在既有角色分頁加入寵物管理員和事蹟記錄者捷徑。 | 寵物管理員放在寵物分頁。事蹟記錄者放在職業分頁，對應職業與等級類成就。按鈕沿用「查職業 →」樣式。 | 此變更 | 已實作，待擁有者審核。 |
