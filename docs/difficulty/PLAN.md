# 關卡難度詞綴與獎勵倍率系統（`difficulty`）

## 1. 目標

讓玩家在進入關卡前自由調整 5 項敵人強度滑桿、Tier 3 進階挑戰開關、遊戲節奏倍速、輕鬆模式與升級存檔模式（Bank），即時換算獎勵倍率，並將偏好持久化供下次出征延續。

## 2. 範圍

- **包含**：
  - 5 項核心難度滑桿（`Fi`）：敵人數量（`count`）、敵人傷害（`damage`）、敵人血量（`hp`）、敵人速度（`speed`）、事件頻率（`events`），單機版開放至完整的 `soloMax` 上限。
  - Tier 3 進階挑戰開關（`diff-t3`）：`bossUp`、`revenge`、`totem`、`caster` 四項獨立開關與額外加成（每項 +20% `wN = 0.2`）。
  - 輔助與節奏設定：遊戲節奏（`pace`：`1` / `2` / `3` 倍）、升級累積銀行模式（`bank`: `0 | 1`）、輕鬆模式（`easy`: `0 | 1`）與選卡數（`pick`: `1..2`）。
  - 獎勵倍率即時計算公式（`DT(cfg)` 與 `Dr(cfg) = DT(cfg) / pace`）。
  - 難度調整 UI（整合於 `features/select-expedition`）與 `ro-survivors.difficulty.v1` 持久化。
- **不包含**：
  - 組隊難度提案（`Proponer al grupo`）、多人上限鎖定與隊員重新準備檢查（單機版已移除）。
  - 無盡之塔專屬詛咒系統（歸屬 `endless-tower`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 5 項滑桿定義於 `Fi`，各自具備 `min`、多人 `max` 與單人 `soloMax`：`count`（1～3 / 單人 3.5）、`damage`（1～1.5 / 1.75）、`hp`（1～2 / 2.5）、`speed`（1～1.5 / 1.75）、`events`（1～2 / 2.5）；預設值 `An` 全為 `1`。 | `build/main-B5fPZH1M.js`：`Fi=[{key:"count",min:1,max:3,soloMax:3.5},...]`、`An={count:1,damage:1,hp:1,speed:1,events:1}` |
| 獎勵基礎倍率 `DT(cfg)` 從 `1` 起算，每項滑桿佔 `1/5` 權重：從 `min` 到 `max` 合計最多 `+1.0`（達 `2.0x`），超過 `max` 至 `soloMax` 段以 `MN - 2`（`MN = 2.5`，即額外 `+0.5`）等比累加至最高 `2.5x`；最終掉落倍率 `Dr(cfg) = DT(cfg) / pace`（`pace ∈ [1, 2, 3]`）。 | `build/main-B5fPZH1M.js`：`MN=2.5`、`hh=[1,2,3]`、`function DT(a)`、`function Dr(a)` |
| Tier 3 關卡額外提供 4 項挑戰開關：`bossUp`、`revenge`、`totem`、`caster`（位元遮罩 `kN`、計數 `Cu`、每項係數 `wN = 0.2`，`Eu(base, n) = ceil(base * (1 + 0.2 * n))`）。 | `build/main-B5fPZH1M.js`：`wN=.2`、`Eu(a,e)`、`Cu(a)`、`kN(a)`、`xN(a)`、`diff-t3` |
| 額外設定包含：`bank`（`0\|1`，累積升級點數稍後一次選擇）、`easy`（`0\|1`，輕鬆模式，搭配預設組 `$N={count:2.5,damage:1,hp:1,speed:1,events:2}`）、`pick`（`$c={min:1,max:2}`）與 `pace`（`1\|2\|3`）。 | `build/main-B5fPZH1M.js`：`$N`、`BT`、`$c={min:1,max:2}`、`Sn(a,e)` |
| 偏好設定以 JSON 存入 `localStorage` 鍵 `ro-survivors.difficulty.v1`，讀取時由 `Nr()` 與 `Sn(cfg, true)` 正規化並夾限於合法區間。 | `build/main-B5fPZH1M.js`：`NT="ro-survivors.difficulty.v1"`、`Nr()`、`OT(a)`、`Sn(a,e)` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 既有的 `entities/expedition` 與 `features/select-expedition` 結構，不為難度滑桿額外拆出孤立 slice。

```text
src/entities/expedition/
├── model/
│   ├── difficulty.ts           # DifficultySettings、5 滑桿上下限、clamp(Sn)、DT/Dr 與 T3 詞綴公式
│   └── difficulty.repository.ts # ro-survivors.difficulty.v1 讀寫
└── index.ts

src/features/select-expedition/
├── ui/
│   ├── select-expedition.component.ts  # 關卡選擇與難度設定視窗（含 T3 詞綴、pace、bank、easy）
│   └── select-expedition.component.html
└── index.ts
```

- **公開 API**：由 `src/entities/expedition/index.ts` 匯出 `DEFAULT_DIFFICULTY`、`DIFFICULTY_FIELDS`、`DifficultySettings`、`normalizeDifficulty`、`difficultyLootMultiplier`、`calculateFinalDropMult`、`DifficultyRepository`。

## 5. 資料模型

對應 `localStorage` key：`ro-survivors.difficulty.v1`。

```ts
export type DifficultySliderKey = 'count' | 'damage' | 'hp' | 'speed' | 'events';
export type DifficultyPace = 1 | 2 | 3;

export interface DifficultySettings {
  count: number;          // 原作 1 .. 3.5
  damage: number;         // 原作 1 .. 1.75
  hp: number;             // 原作 1 .. 2.5
  speed: number;          // 原作 1 .. 1.75
  events: number;         // 原作 1 .. 2.5
  pace: DifficultyPace;   // 1 | 2 | 3
  bank: 0 | 1;
  easy: 0 | 1;
  pick?: number;          // 1 .. 2
  bossUp?: 0 | 1;
  revenge?: 0 | 1;
  totem?: 0 | 1;
  caster?: 0 | 1;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/entities/expedition/model/difficulty.ts`、`loot-curve.ts`、`my-ro-survivors/src/features/select-expedition/ui/select-expedition.component.ts`；規則見 `my-ro-survivors/docs/遠征難度.md` |
| 已完成 | 已實作難度設定模型、本機儲存、快速「最高難度／重設為 100%」按鈕與 729 組滑桿曲線測試（`tests/late-loot-curve.test.mjs`）。 |
| 與原作的差異 | 規則大幅分歧：`my-ro-survivors` 依使用者先前自訂規格，將五項滑桿拉高至 `100%–2000%` 並新增第 6 項「刷關等級 1–20」，掉落改採 4 條獨立幾何平均曲線（普通裝 20x、王裝 12.5x、普通卡 6x 含數量修正、王卡 75x）；相對地，Build `7e733d390` 上限為 `soloMax`（最高 `2.5x`）並包含 `pace`（1/2/3 倍）、`bank`、`easy`、`pick` 與 Tier 3 四項詞綴（`bossUp`/`revenge`/`totem`/`caster`）。 |
| 後端依賴 | 原有由 `server/characters/application/battle-service.mjs` 與 `server/party` 覆核難度並計算掉落；單機版改由前端戰鬥引擎與 `entities/expedition` 直接計算。 |
| 可參考的部分 | 可參考 `my-ro-survivors/src/entities/expedition/model/difficulty.ts` 的欄位正規化、預設／最高按鈕互動與 `tests/late-loot-curve.test.mjs` 的參數矩陣測試寫法；移植至新專案時，預設須將上限與倍率公式改為 Build `7e733d390` 的 `Fi`（`soloMax` 最高 2.5x）、`DT`/`Dr`、`pace`（1/2/3）、`bank`、`easy`、`pick` 與 Tier 3 四項詞綴（若使用者決定另行保留 2000% 曲線再擇一整合）。 |

## 6. 相依

- **依賴**：`storage`、`ui-kit`、`i18n`。
- **被依賴**：`stage-select`、`battle`、`waves`、`boss`、`loot`、`level-up-picker`。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/expedition/model/difficulty.ts`，參考 `my-ro-survivors` 的正規化結構，依 Build `7e733d390` 實作 `Fi` 5 滑桿上下限、`DT`/`Dr` 倍率、`pace`/`bank`/`easy`/`pick` 與 Tier 3 四項詞綴並撰寫單元測試。
2. 在新專案建立 `src/entities/expedition/model/difficulty.repository.ts`，實作 `ro-survivors.difficulty.v1` 本機讀寫與防損毀夾限處理。
3. 在新專案的 `SelectExpeditionComponent` 中建立難度對話框 UI，包含 5 滑桿、即時獎勵倍率、節奏按鈕（×1/×2/×3）、輕鬆模式、升級累積（Bank）與 Tier 3 詞綴區塊（不納入組隊提案分支）。
4. 串接戰鬥啟動參數與 `run-snapshot`，確認難度設定於暫存與恢復後完整保留。

## 8. 驗收條件

- [ ] 拖曳 5 項滑桿或切換節奏時，獎勵倍率即時更新且符合 `DT(cfg) / pace` 公式。
- [ ] 單機模式全部滑桿可達 `soloMax`（總倍率最高 `2.5x`）。
- [ ] 非 Tier 3 關卡自動隱藏或停用 4 項 Tier 3 詞綴開關。
- [ ] 確認出征後寫入 `ro-survivors.difficulty.v1`，重載瀏覽器仍保留偏好。
- [ ] 啟用 `bank = 1` 或 `easy = 1` 時正確反映於戰鬥初始狀態與升級流程。

## 9. 未解問題

- **需使用者決定**：單機開源版難度系統要嚴格對齊原作 Build `7e733d390`（`soloMax` 最高 2.5x + `pace`/`bank`/`easy` + T3 詞綴），還是保留 `my-ro-survivors` 的 2000%＋刷關等級 20 與四條獨立掉落曲線？
- Tier 3 四項詞綴（`bossUp`、`revenge`、`totem`、`caster`）在戰鬥內的實際觸發與強度公式須與 `waves`/`boss` 模組共同核對 `main-B5fPZH1M.js`。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 按「出發」後才開啟難度選單。記住上次設定，取消可回到選關。 | 原作在選關內嵌難度滑桿。新版改為獨立視窗。 | [e95f739](https://github.com/sugky7302/ro-survivors/commit/e95f739ebd7a36a29e5e8eeba16ce51fb74cc918) | 已完成 |
| 2026-12-09 | 將難度滑桿、預設值與 Tier 3 詞條改存 JSON。 | 新版以語言 key 顯示滑桿名稱與詞條說明。保留單機範圍和獎勵常數。 | 待提交 | 已交件（D5、第 255 批） |
| 2026-12-09 | 確認簡易模式敵人數 250% 為原作設定。 | 原作簡易模式為 250% 敵人、半血半傷、半獎勵。 | 待提交 | 已交件（第 280 批） |
