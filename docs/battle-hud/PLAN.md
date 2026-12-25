# 戰鬥 HUD（`battle-hud`）

## 1. 目標

顯示戰鬥中的角色狀態、技能列、計時、小地圖、任務框與局內屬性面板。

## 2. 範圍

- **包含**：HP／EXP 條、等級、Buff 列、計時器／擊殺數／zeny／寶箱開銷、技能快捷列與冷卻、小地圖與縮放、任務框、局內屬性面板、Boss 血條容器。
- **不包含**：DPS 面板（`dps-meter`）、暫停選單（`pause-summary`）、結算畫面（`run-summary`）、塔專屬 HUD（`endless-tower`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| HUD 容器與角色資訊 | `index.html`：`#hud`、`#basic-info`、`#hud-portrait`、`#hud-name`、`#hp-fill`、`#exp-fill`、`#buffs` |
| 計時／擊殺／zeny／寶箱／倍速 | `index.html`：`#timer-box`、`#timer`、`#kills`、`#zeny`、`#chest-cost`、`#speed-btn`、`#weather` |
| 技能快捷列與冷卻 | `index.html`：`#skillbar`、CSS `skill-slot`、`slot-cast` |
| 小地圖與縮放 | `index.html`：`#minimap`、`#minimap-coords`、CSS `mm-zoom`；`"Acercar minimapa"`、`"Alejar minimapa"` |
| 任務框與劇情對話 | `index.html`：`#quest`、`#story`、`#story-face`、`#story-name`、`#story-text`、CSS `story-bar` |
| 局內屬性面板 | `index.html`：`#run-stats`、CSS `rs-base`、`rs-grid`、`rs-total`、`rs-gain` |
| Boss 血條 | `index.html`：`#boss-bar`、CSS `boss-more`、`boss-segs` |
| 低血量警示與 Buff 結束動畫 | CSS：`hp-low`、`buff-end` |
| 局內道具列 | `index.html`：`#runitems`、CSS `run-slot` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：戰鬥 HUD 全部留在 `pages/expedition/ui`（僅單頁使用，不建 widget）。

src/pages/expedition/ui/
├── game.component.ts       # HUD 狀態聚合（HP/EXP/Buff/計時/擊殺/zeny/座標）
├── game.component.html     # 血條、升級佇列、暫停／選項／技能視窗、結算
└── game.css

- **公開 API**：`GameComponent`（不跨 slice 公開內部 HUD 狀態）。

## 5. 資料模型

```ts
interface HudState {
  hp: number; maxHp: number;
  exp: number; expToNext: number;
  level: number; jobLevel: number;
  buffs: Array<{ id: string; remainingMs: number }>;
  timerSec: number;
  kills: number;
  zeny: number;
  chestCost: number;
  skillSlots: Array<{ id: string; cooldownRemaining: number; max: number }>;
  quest: string | null;
}
```

對應 localStorage：`ro-survivors.run.v1.<charId>`（`time`、`kills`、`level`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/ui/game.component.ts/html/css`（血條、計時、擊殺、zeny、座標、升級佇列、暫停／選項／技能視窗、結算） |
| 已完成 | HP/XP/等級/擊殺/zeny/座標/掉落倍率顯示、升級佇列快捷（U/Esc）、暫停／選項／技能視窗、結算與結果畫面 |
| 與原作的差異 | 原作有小地圖（`#minimap`）、任務框（`#quest`）、局內屬性面板（`#run-stats`）、Boss 多段血條；my-ro-survivors 需確認這些 HUD 區塊是否已完整 |
| 後端依賴 | 多人 HUD 狀態經 `server` 推送——單機版只用本機快照 |
| 可參考的部分 | 可移植 `game.component.ts/html/css` 的 HUD 狀態聚合（HP/XP/等級/擊殺/zeny/座標/掉落倍率）與升級佇列／暫停／選項／技能視窗；移植時補小地圖、任務框、局內屬性面板與 Boss 多段血條 |

## 6. 相依

- **依賴**：`battle`、`skills`、`waves`（計時）、`boss`（血條）、`combo`（連擊顯示）、`run-items`（道具列）、`maps`（小地圖）。
- **被依賴**：`pause-summary`（結算顯示來源）、`dps-meter`（同容器）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/ui/` 目錄。
3. 參考 `my-ro-survivors` 的 `game.component.ts/html/css`，移植 HUD 狀態聚合與血條／計時／擊殺／zeny。
4. 補小地圖與縮放。
5. 補任務框與局內屬性面板。
6. 補 Boss 多段血條。

## 8. 驗收條件

- [ ] HP／EXP／等級即時更新，低血量警示觸發。
- [ ] 技能冷卻動畫正確。
- [ ] 小地圖可縮放並顯示座標。
- [ ] 任務框顯示當前目標，局內屬性面板可展開。

## 9. 未解問題

- HUD 的響應式佈局（桌面／觸控）細節未還原。
- 倍速按鈕在一般模式是否可用未確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 提供 1／2／3 倍速、略過展示、自動選卡和自動寶箱。倍速維持相同掉落率。 | 依 1.2.0 單機戰鬥操作。新版以多個 60 Hz 固定步推進倍速。 | [b908a65](https://github.com/sugky7302/ro-survivors/commit/b908a65829ef7c9f36361a637dbab8305deb7800) | 已完成（U7、U9） |
| 2026-12-08 | 怪物群生成成功後顯示公告並播放提示聲。公告放在計時器與角色之間。 | 沿用原作公告與 mc_loud。位置依新版 HUD 調整。 | [704bf38](https://github.com/sugky7302/ro-survivors/commit/704bf38487741fe5c1d974cdaee4120134018a27)、[c1e042f](https://github.com/sugky7302/ro-survivors/commit/c1e042f5f254ef514deb0e9f2902b894f2780a53) | 已完成 |
| 2026-12-08 | 在角色上方顯示詠唱進度，結束時淡出。 | 沿用原作綠色詠唱條的樣式、位置和時間。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7) | 已完成 |
| 2026-12-08 | 傷害統計移到小地圖左側，改用藍白面板，避免蓋住 HUD。 | 新版使用與 RO 視窗一致的配色與獨立位置。 | [893553f](https://github.com/sugky7302/ro-survivors/commit/893553fb1469b5fed240728d9b9b54dccc940c50) | 已完成 |
| 2026-12-08 | 血條與經驗條先採立體進度條。 | 初版規格採內凹槽與高光。後續改為扁平。 | 無獨立提交 | 已被第 184 批補充取代 |
| 2026-12-08 | 血條與經驗條採扁平圓角。血量 50% 以下漸變成橘色，25% 以下漸變成紅色。 | 新版移除立體高光。維持原作的正常血量色與經驗條色。 | [803f098](https://github.com/sugky7302/ro-survivors/commit/803f098a42e02fd2650b276947846a5d4d30ee4e) | 已完成 |
| 2026-12-08 | 寶箱依費率扣款。金幣不夠時明示所需金額。提示放大上移，避免蓋住角色和怪物群公告。 | 原作提供不足金額提示。新版使用較大字級與獨立位置。 | [30eeeae](https://github.com/sugky7302/ro-survivors/commit/30eeeaeaefcbdd1aaf8f146b3be8bc7b41c01b8e)、[570ebd4](https://github.com/sugky7302/ro-survivors/commit/570ebd4a7eb05716e9227bd4be0928f887767908) | 已完成 |
| 2026-12-08 | 讓局內道具、增益及寶箱卡提供說明。顯示名稱、品質、類型、數值、時間、層數和冷卻。 | 新版共用藍白提示。支援滑鼠、鍵盤及觸控，提示限制在視窗內。 | [3ddd4ec](https://github.com/sugky7302/ro-survivors/commit/3ddd4ec847286eea0fc90d34d3b1766f6edc3fba) | 已完成 |
| 2026-12-08 | 戰鬥左上 HP／EXP 下提供角色資訊按鈕和 C 鍵。各屬性分列來源與總計，總計等於戰鬥實際值。 | 原作沒有這個視窗。新版新增藍白面板：四欄（角色自帶／裝備／局內／總計）以同一支 `computeBattleStats()` 分三次重跑取得，總計直接取戰鬥實際值；不暫停戰鬥，數值一律整數。 | [54a3919](https://github.com/sugky7302/ro-survivors/commit/54a3919ee2d436034d1f9f570c727ffa18973330) | 已完成 |
| 2026-12-08 | 消除戰鬥 HUD 的元件樣式預算警告。在 1280×800、1216×650、390×680 維持逐像素相同。 | Angular 版依 8 kB 元件樣式預算精簡 CSS。保留既有 HUD 版面。 | [125f5b2](https://github.com/sugky7302/ro-survivors/commit/125f5b2bfed32247acd02e1a61d463d28c9aa906) | 已完成（第 219 批） |
| 2026-12-08 | 第 217 批的角色資訊按鈕讓 `battle-hud.component.css` 回到 8.48 kB，再次超出 8 kB 元件樣式預算。 | 不調高預算：按鈕獨立成 `battle-hud-stats-button` 元件、狀態列／血條文字／天氣以外的 HUD chrome 搬到全域樣式，並移除與全域重複的宣告。DOM 結構不變（按鈕元件 host 用 `display: contents`），三個視窗尺寸逐像素相同。 | [bcb411f](https://github.com/sugky7302/ro-survivors/commit/bcb411fb30a53abdb786c73435178a22bdeebce7) | 已完成 |
| 2026-12-08 | 遷移戰鬥 HUD、升級選單、暫停、結算、公告、提示及聊天紀錄。 | 使用領域語言 key，五語系顯示沿用原值。靜態資料與舊快照的既有名稱在顯示時轉為 key。 | 第 243 批補丁 | 已交件（K5） |
| 2026-12-09 | 角色資訊的傷害加成改以 0% 為不增不減，低於原本時顯示負值。 | 傷害加成列減去 100% 基準後顯示相對加成，例如 115% 顯示為 15%。負值以紅色標示，其餘列不變。 | [6b0905d](https://github.com/sugky7302/ro-survivors/commit/6b0905d8f2eb43ec7d55f3b555c7feac9d4057c8) | 已完成 |
| 2026-12-09 | 角色資訊的移動速度同樣以 0% 為不增不減，低於原本時顯示紅色負值。 | 移動速度列比照傷害加成減去 100% 基準；負值以紅色標示。 | 待提交 | 進行中 |
| 2026-12-09 | 角色資訊視窗的暴擊與雙重詠唱用語統一：爆擊改暴擊、普攻暴擊階級改暴擊效益（倍率x．機率%）、施放次數分布改雙重詠唱效益、多重施放率改雙重詠唱率。 | 原作無此視窗。效益只列機率大於 0 的項目，全 0 顯示「—」。 | 待提交 | 已交件（第 288 批） |
| 2026-12-09 | 角色資訊的暴擊傷害改以 0% 為基準（角色自帶 +0%），負值紅色；升級卡暴擊傷害效果列同樣用 0% 基準；暴擊效益倍率最多三位小數。 | 原作無此視窗。戰鬥公式不變，暴擊效益顯示即戰鬥實際值（暴擊傷害 +15% 顯示 1.65x／2.75x）。 | 待提交 | 已交件（第 296 批） |
| 2026-12-09 | 角色資訊的攻擊速度改用 ASPD 標籤與「ASPD（每秒次數）」格式，上限 193；四欄為角色自帶與總計的 ASPD、裝備與局內的 ASPD 差值（+N／−N）；總計有普攻溢出時補「 \| 普攻 Nx」。移除期望施放次數、每秒普攻次數與獨立的普攻溢出倍率列。 | 原作沒有這個視窗。ASPD＝200 − 普攻間隔 ÷ 20，沿用溢出規格的 140 ms 上限；戰鬥公式不變，只改顯示。 | 待提交 | 已交件（第 304 批） |
| 2026-12-09 | 技能提示與角色資訊統一：暴擊階級與施放次數分布改為暴擊效益／雙重詠唱效益的「倍率x．機率%」格式，保留暴擊率與雙重詠唱率，移除期望施放次數；普攻提示沿用 ASPD 格式。 | 原作提示逐階列出分布。新版只列機率大於 0 的階級，倍率取戰鬥實際值。 | 待提交 | 已交件（第 304 批） |
| 2026-12-09 | 狀態列顯示聖靈召喚的靈魂充能層數，技能格加上充能徽章。 | 0 層時不顯示；提示沿用既有狀態列格式並以五語系顯示追加目標數。層數變動時播一次短促放大，`prefers-reduced-motion` 時不播放。 | 待提交 | 已實作（第 310 批） |
| 2026-12-09 | ASPD 分項的「角色自帶」改為武器基礎攻速加上自身 AGI（不含裝備），裝備欄取有裝備相對無裝備的差，其餘加速列局內；表格註解補一句說明。 | 原作沒有這個視窗。ASPD 公式與溢出規則不變，只改分欄方式；總計仍等於戰鬥實際值。 | 待提交 | 已交件（第 314 批） |
| 2026-12-09 | 傷害統計達 1,000 時以 K／M／B 顯示。小數最多兩位，原始數字設定優先。 | 傷害統計使用較低縮寫門檻，與結算傷害一致。 | 待提交 | 已實作（第 319 批） |
| 2026-12-09 | 增益、異常與靈魂充能移到小地圖左側。傷害統計移到小地圖正下方。 | 增益與異常分列，由右向左按新到舊排列。方形圖示顯示右下角層數及倒數扇形。異常使用紅框。名稱與說明由品質提示顯示。角色資訊按鈕仍位於血量面板下方。 | 待提交 | 已實作（第 333 批） |
| 2026-12-09 | 速度及自動操作緊貼小地圖左側，狀態圖示再往左。 | 桌機及窄視窗依該順序配置。直式手機沿用第 333 批的上下排列。傷害統計獨立排在右側欄位下方。 | 待提交 | 已實作（第 345 批） |

### 2026-12-25 戰鬥 HUD 改版

- 依視窗 CSS 尺寸分為桌面、手機直向、手機橫向及大直向。大直向保留滑鼠與快捷鍵。
- 桌面左欄依序放角色、任務、狀態與素質。頭目及計時在中間欄。地圖與傷害在右欄。
- 手機和大直向只開一個抽屜。抽屜以下方或側邊空間為限。戰鬥繼續，戰場仍接收拖曳。關閉抽屜即卸載其內容。回放控制列留在技能列上方，打開抽屜時暫時收起。
- 玩家 HP 置中顯示在血條內。血量與護盾依序填入；合計超過上限即等比縮放。血量顏色只由自身 HP 比例決定。
- 任務顯示現行觸發進度。暫停只在可用時顯示；選卡保留原有動畫與誤觸防護。
- 依據為 [第二輪戰鬥 Figma](https://www.figma.com/design/M7wHCXRgMvJW5PHwPB553X) 及擁有者的 HP 補充。

### 2026-12-25 第二輪審核修正

- 窄版頂列和頭像共用上緣。Zeny、圖示及擊殺數共用文字基線，價格文字沿用高對比權杖。
- 寬度至少 821px 且高度大於寬度時，以 390 CSS px 為參考寬度放大戰鬥介面。場景渲染與座標計算維持原比例。
- 橫向頭目血條置中於剩餘戰場。開啟抽屜時，右側抽屜寬度不計入該區域。
- 玩家有護盾時，血量段的接合邊使用直角。灰紋底層向血量內延伸 1px，補上小數像素取整可能露出的背景。角色腳下的血條使用相同處理。
