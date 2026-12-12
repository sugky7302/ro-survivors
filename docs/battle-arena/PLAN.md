# 戰場核心下移與關卡分組（`battle-arena`）

狀態為規劃，本文件不包含實作。程式依據為 `53f8443c` 的 `ro-survivors-ng/src/`。本計畫接續已完成的 [戰鬥頁 FSD 拆分](../battle-fsd-split/PLAN.md)。

## 1. 目標

本計畫有兩個目標：

- 讓 `pages/battle` 和新的 `pages/training-ground` 共用同一套戰鬥模擬與戰場畫面。
- 讓單一關卡的首領、地圖機制和劇情集中在同一個資料夾，讓新增或修改一個關卡時只需要處理一個資料夾。

## 2. 範圍

- **包含**：
  - 把戰鬥模擬、戰場渲染與畫布元件從 `pages/battle` 移到 `widgets/battle-arena`。
  - 建立 `stages/<stage-id>/` 與關卡註冊表。
  - 收斂技能執行的依賴。
- **不包含**：
  - 訓練場頁面本身的功能。訓練場的功能見 [訓練場計畫](../training-ground/PLAN.md)。
  - 戰鬥規則、數值、畫面與存檔格式的變更。每一步都是純重構。

## 3. 觸發原因

[戰鬥頁 FSD 拆分](../battle-fsd-split/PLAN.md#10-跨頁需求出現時的分層條件)第 10 節規定：第二個頁面需要執行同一套戰鬥模擬時，才把核心下移。2026-12-10 使用者決定把訓練場做成獨立頁面，所以這個條件已經成立。

FSD 不允許同一層的 slice 互相匯入，所以 `pages/training-ground` 不能匯入 `pages/battle`。兩個頁面需要的程式碼，必須放在它們共同的下層。

## 4. 分層判斷

### 4.1 為什麼放在 widgets，不放在 entities

戰鬥模擬依賴約 20 個 entity，例如 `character`、`difficulty`、`account-stash`、`skill`、`monster`。它也依賴 `@features/run-progress` 和 `@features/cheat-commands`。

- entities 層不能匯入 features。entity 之間互相匯入時，也必須透過 `@x`。
- widgets 層可以匯入 entities 和 features。
- 一個包含畫布、模擬與特效的戰場，屬於「可重用、自成一體的大型區塊」，符合 widget 的定義。

因此核心放在 `widgets/battle-arena`。

### 4.2 widget 之間不能互相匯入

`widgets/battle-arena` 不能匯入 `battle-hud`、`dps-meter`、`level-up-picker`、`drop-reveal`、`pause-summary` 等其他 widget。所以這些 widget 由頁面組裝：

1. `battle-arena` 透過公開 API 輸出畫面資料與事件。
2. 頁面讀取這些輸出，再傳給 HUD 類 widget。

目前 `pages/battle` 已經用這種方式傳資料給 HUD，所以下移後介面方向不變。

### 4.3 判斷原則

一段程式碼要放在哪一層，依下列順序判斷：

1. 找出所有會使用它的 slice。
2. 選擇所有使用者都能匯入，而且能滿足它自身依賴的最低一層。

依這個原則，`bosses/` 中的共用核心目前放在 `battle-arena`。例如 `geometry.ts` 和 `cast.ts` 都依賴 `battle-state` 的型別。

`behavior-tree.ts` 只依賴 `@entities/monster` 的節點型別，例如 `BossTreeNode`。2026-12-10 用 grep 確認，`bosses/` 以外只有 `entities/monster` 的 schema 使用行為樹。技能目前不使用行為樹：技能由 `skill-atom-executor` 直接執行，首領由行為樹選招後交給 `boss-atom-executor` 執行，兩者沒有共用程式碼。

行為樹的位置依使用者決定：

| 情況 | 位置 |
| --- | --- |
| 只有首領使用 | `battle-arena/model/boss-runtime/` |
| 戰場內的其他系統也要使用，例如技能、寵物、召喚物 | 改成不綁定首領的通用執行器，放在 `battle-arena/model/behavior-tree/`。各系統提供自己的 host 與節點型別。 |
| 戰場以外也要使用，例如 wiki 或行為樹編輯器 | 通用執行器放在 `shared/lib/behavior-tree/`。首領節點的 schema 留在 `entities/monster`。 |

前兩種情況都在同一個 widget 內，所以不會產生層級問題。只有第三種情況需要下移。

### 4.4 靜態資料的位置

[data-json 決定](../data-json/PLAN.md)規定：靜態資料放在 slice 的 `data/`，文字使用 i18n key。怪物和關卡的定義也被其他 slice 使用，例如 wiki、掉落預覽與關卡選擇。因此 `entities/monster` 和 `entities/stage` 的 JSON 留在原位置。關卡資料夾只放執行邏輯，以及只有該關卡使用的資料。

## 5. 目標結構

```text
widgets/battle-arena/
  index.ts                 # 公開 API：元件、ArenaConfig、輸出的畫面資料型別
  ui/                      # 畫布宿主元件（從 battle.page.ts 抽出）
  lib/                     # 戰場渲染（原 pages/battle/lib，排除關卡專屬視覺）
  model/
    simulation/
    combat/
    skills/
    player/
    loot/
    progression/
    spawning/
    boss-runtime/          # behavior-tree、boss-atom-executor、boss-atom-queue、controller、geometry、cast、label、boss-tree-snapshot
    story-runtime/         # story-controller、story-quest.rules、共用劇情型別
  stages/
    registry.ts            # 唯一列出所有關卡模組的地方
    stage-module.ts        # StageModule 介面
    sunken/                # 首領、地圖機制、劇情（sunken_story）、專屬視覺
    prt_castle/            # 首領、劇情（prt_castle）、castle-elite-fight 與其畫面
    goblin_throne/
    pyramid/
    ...

pages/battle/              # 正式流程：進場、結算、暫停摘要、存檔、塔樓進度、HUD 組裝
pages/training-ground/     # 見訓練場計畫
```

### 5.1 關卡資料夾

- 資料夾名稱使用 `entities/stage` 的關卡 ID，例如 `prontera`、`sewer`、`payon_cave`、`goblin_throne`。擴充關卡也使用自己的 ID。
- 資料夾內不分 `ui/`、`lib/`、`model/`。一個關卡的首領行為、地圖機制、遭遇、劇情與專屬視覺都放在同一層。
- 劇情放進對應的關卡資料夾。例如 `story-data.ts` 中的 `sunken_story` 移到 `sunken/`，`prt_castle` 移到 `prt_castle/`。
- 每個關卡資料夾用 `index.ts` 匯出一個 `StageModule`。
- 只有一個關卡使用的視覺放進該關卡資料夾。例如 `kobold-duel-visual`、`moon-bell-visual` 和 `castle-elite-fight-view`。

### 5.2 `StageModule` 與註冊表

`StageModule` 描述關卡提供給戰場的能力。A7 已登錄第一個關卡 `prt_castle`，接入劇情、首領演出、視覺及 v1 快照復原。A8 已接上沉船劇情及下水道首領的生成位置。正式頁持續負責獎勵與結算。見[實作章節](./IMPLEMENTATION.md#2-stagemodule-的掛鉤及註冊)。

`stages/registry.ts` 集中登錄已遷移的關卡。每個關卡的資料夾以正式 ID 命名，並以 `index.ts` 匯出模組。擴充關卡也使用同一層。A8 依實際關卡需求加入生成及地圖機制。

註冊表採同步載入。關卡按需載入由後續批次評估。

### 5.3 共用與專屬的分界

`bosses/` 中有一些檔案被多個關卡使用，例如 `field-encounter-*`、`festival-encounter-*`、`phase-two-atoms`。分組前，先用 grep 確認每個檔案被哪些關卡 ID 使用，再依下列規則處理：

| 使用者 | 位置 |
| --- | --- |
| 只有一個關卡 | `stages/<stage-id>/` |
| 兩個以上關卡，而且是同一種遭遇規則 | `model/boss-runtime/` |
| 節慶等跨關卡活動 | `stages/festival/`，透過註冊表掛到多個關卡 |

### 5.4 技能

技能分成兩部分，處理方式不同：

- **定義與純計算**：例如 `skill-modifiers`、`skill-upgrades`、`skill-area-plans` 和 `skill-deity`。確認它們不依賴 `battle-state` 後，移到 `entities/skill`。
- **執行**：執行時需要戰場，所以留在 `battle-arena/model/skills/`。`skill-execution-host.ts` 是技能與戰場之間的介面。它目前仍然匯入 `battle-state`、`player-init` 與 `damage-pipeline` 的型別。要把這些型別收斂成 host 自己的介面，讓施放程式只依賴 host。
- **施放程式**：依職業分組，例如 `casts/mage/`、`casts/merchant/`。

技能執行只依賴 host 介面之後，訓練場測試技能時也比較容易提供替身目標。

## 6. 相依與協調

- [首領行為樹](../boss-behavior-tree/PLAN.md)還在分批遷移 `bosses/`。移動某個關卡的首領檔案前，先確認該批次已完成。
- `scripts/check-boundaries.mjs` 必須接受 `stages/`、`boss-runtime/`、`story-runtime/` 這些自訂目錄。第一步先確認這一點。
- `scripts/check-static-data.test.mjs` 寫死了 `picker-system.ts`、`skill-executor.ts` 和 `picker-view.rules.ts` 的路徑。移動這些檔案時，同一批要更新腳本。
- `docs/` 中指向 `pages/battle/model/` 與 `pages/battle/lib/` 的現行連結，必須在搬移的那一批一起更新。歷史紀錄保留當時的路徑。

## 7. 遷移步驟

每一步是一個獨立 commit。每一步完成後，在 `ro-survivors-ng/` 執行 `pnpm run check`。

1. **建立基準。** 執行 `pnpm run check` 並記錄結果。確認 `check-boundaries.mjs` 接受第 6 節的自訂目錄。
2. **盤點頁面流程與戰場核心。** 逐一列出 `pages/battle/model` 根目錄的檔案屬於哪一邊，並把清單寫進本文件。初步判斷如下，實際歸屬以匯入和呼叫點為準：
   - 頁面流程：`battle-entry`、`battle-page.rules`、`tower-display.rules`、結算與存檔相關模組。
   - 戰場核心：其他所有模組。
3. **建立 `widgets/battle-arena` 骨架。** 先訂出 `ArenaConfig` 和輸出的畫面資料型別，再建立 `index.ts`。輸出的畫面資料必須足以讓頁面組裝 HUD 類 widget。
4. **搬移 model 核心。** 使用 `git mv` 把戰場核心移到 `widgets/battle-arena/model/`，然後修正匯入。這一步不修改邏輯。
5. **搬移渲染。** 使用 `git mv` 把 `pages/battle/lib` 移到 `widgets/battle-arena/lib/`。
6. **抽出畫布元件。** 從 `battle.page.ts` 抽出畫布宿主、遊戲迴圈與輸入處理，放到 `widgets/battle-arena/ui/`。`BattlePage` 改為組裝戰場 widget 與 HUD 類 widget。
7. **建立 `StageModule` 與註冊表。** 先只放一個關卡。建議從 `prt_castle` 開始，因為它同時有首領、劇情和專屬視覺，可以驗證介面是否足夠。
8. **逐關卡搬移。** 每個關卡一個 commit。依第 5.3 節的規則分類共用與專屬檔案。劇情跟著所屬關卡一起搬移。
9. **收斂技能依賴。** 依第 5.4 節處理。先移動純計算，再收斂 host 介面，最後依職業分組施放程式。
10. **建立訓練場。** 依 [訓練場計畫](../training-ground/PLAN.md)實作。

## 8. 驗收條件

- 每一步的 `pnpm run check` 結果與搬移前相同。
- `pages/battle` 與 `pages/training-ground` 都只透過 `widgets/battle-arena/index.ts` 使用戰場。
- `widgets/battle-arena` 沒有匯入任何 page 或其他 widget。
- 同一種子與輸入產生一致的戰鬥狀態、事件順序、傷害與掉落結果。舊的續玩快照與重播仍然相容。
- 新增一個關卡只需要新增 `stages/<stage-id>/`，並在 `stages/registry.ts` 加一行。
- 共用核心中沒有 `if (stageId === ...)` 這類關卡專屬分支。
- 新增或修改的具名宣告依 `AGENTS.md` 補齊中文文件註解。

## 9. 待驗證事項

- A5 搬移場景後，核對場景整合測試的歸屬。
- `StageModule` 的欄位。在第 7 步用 `prt_castle` 驗證。
- A0 完成後，重查首領檔案的呼叫者。
- 犬妖決鬥的專屬視覺位置。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 與原作差異 | 狀態 |
| --- | --- | --- | --- |
| 2026-12-10 | 訓練場做成獨立頁面。戰鬥核心因此下移到 `widgets/battle-arena`，讓兩個頁面共用。 | — | 規劃完成 |
| 2026-12-10 | 首領、地圖機制與關卡資料依關卡分組，放在 `stages/<stage-id>/`。資料夾內不分 `ui/lib/model`。 | — | 規劃完成 |
| 2026-12-10 | 劇情放進對應的 `stages/<stage-id>/`。 | — | 規劃完成 |
| 2026-12-10 | 關卡資料夾命名為 `stages`。 | — | 規劃完成 |
| 2026-12-10 | `behavior-tree`、`geometry`、`cast` 等首領共用核心放在 `battle-arena/model/boss-runtime/`。兩個頁面都透過戰場 widget 使用它們。 | — | 規劃完成 |
| 2026-12-10 | 技能目前不使用行為樹。若技能或其他系統之後需要行為樹，依第 4.3 節的表格決定位置。 | — | 規劃完成 |
| 2026-12-11 | 擴充關卡與基本關卡同層，都放在 `stages/<stage-id>/`，開放與否由現有擴充設定決定。 | — | 規劃完成 |
| 2026-12-11 | 月鈴視覺留在共用渲染（野外與塔都使用）；犬妖決鬥的專屬場地部分，待確認舊重播與競技場用法後再決定。 | — | 規劃完成 |
| 2026-12-11 | 重構時清掉舊的首領版本：只保留最新的首領行為樹，移除 `bossTreeRules` 舊版本分支與舊控制器。舊存檔中進行中的戰鬥與舊塔樓重播不再支援，實作時須定義遇到舊快照與舊重播的處理（例如提示後捨棄該局、標示重播失效），不可讓程式崩潰。 | — | 規劃完成 |
| 2026-12-11 | 清掉舊首領版本後，舊存檔中進行中的戰鬥停用「繼續」，提示玩家選「結算」（取回該局已得經驗與戰利品）或「放棄」，先顯示兩者結果，可關閉視窗日後處理。舊塔樓重播直接刪除（依重播計算的最佳紀錄一併移除）。 | — | 規劃完成 |
| 2026-12-11 | 建立戰場核心的固定種子回歸基準、逐檔清冊及公開介面。檔案搬移在 A4 開始。 | 內部結構調整。第 410 批新增快照欄位，四個新局的快照 SHA 隨之更新。七組事件 SHA 相符。 | A1～A3 完成，A0 已完成 |
| 2026-12-11 | 將戰場模擬、規則、核心測試與配對資料移入 `widgets/battle-arena`。 | 內部結構調整。七組回歸樣本的事件與快照 SHA 相符。 | A4a、A4b 已完成（第 414 批） |
| 2026-12-11 | 下移場景渲染。編輯中的三個傷害浮字檔案待下一批處理。 | 內部結構調整。場景依原有次序呈現，同種子事件與快照 SHA 相符。 | A5 完成（第 416 批） |
| 2026-12-11 | 下移畫布、固定步、輸入與塔樓錄放。正式戰鬥透過宿主運行。 | 內部結構調整。既有固定步、存檔與重播可重現同一事件序及快照。 | A6 完成（第 417 批） |
| 2026-12-11 | 以城堡作為第一個 `StageModule`，把劇情、首領演出、專屬視覺及快照復原集中在關卡層。 | 內部結構調整。沿用原作的過場與劇情獎勵，既有城堡快照採原有 v1 欄位接回戰鬥。 | A7 完成（第 418 批） |
| 2026-12-12 | 將沉船劇情、機關與小地圖區域放進同層的 `stages/sunken/`。 | 內部結構調整。沉船與劇情沿用各自的 ID，劇情專用首領血量和一般關卡波次維持既有規則。 | A8 沉船完成（第 420 批） |
| 2026-12-12 | 將下水道塔羅的同組生成點放進同層的 `stages/sewer/`。 | 內部結構調整。原作的同組位置、可走點回退與版本條件維持既有規則。 | A8 下水道完成（第 420 批） |
| 2026-12-12 | 沉船小地圖依目前語系顯示船艙樓層及島嶼名稱。 | 三個區域名稱使用五種語系的翻譯鍵。 | 第 430 批已實作，待整合 |
| 2026-12-12 | A8 將深潮裂口的生成、潮柱和專屬預警放入關卡模組。 | 內部結構調整。維持潮柱 ID、工作次序及快照欄位。 | 第 421 批已實作，待整合 |
| 2026-12-12 | A8 將玩具工廠的頭目招式與場地效果放入關卡模組。 | 內部結構調整。塔樓、競技場與其他地圖的同名首領沿用既有招式。 | 第 421 批已實作，待整合 |
| 2026-12-12 | 將海底洞窟背景音樂與 Kraken 遭遇規則歸入關卡資料夾。 | 內部結構調整。保留克拉肯招式、召喚、傷害和跨場地行為。 | A8 海底洞窟完成（第 422 批） |
| 2026-12-12 | 登錄斐揚原野的場地模組與背景音樂。 | 內部結構調整。保留虎王、天使波利、惡魔波利和流浪之狼的共用招式與快照。 | A8 斐揚原野完成（第 422 批） |
| 2026-12-12 | 將斐揚洞穴的背景音樂和月鈴守衛生成移到關卡資料夾。 | 內部結構調整。沿用原作月鈴階段與守衛數值。金字塔可繼續讀取斐揚洞穴的波次資料。 | A8 斐揚洞穴完成（第 422 批） |
| 2026-12-12 | 將吉芬犬妖來援、決鬥、旗幟及其續玩與視覺放進關卡資料夾。 | 內部結構調整。保留決鬥與旗幟在各模式中的原有適用條件、快照欄位及視覺。 | A8 吉芬完成（第 422 批） |

第 408 批完成 A0。首領行為樹只執行版本 16。一般戰鬥與塔樓沿用各自的模式規則。過期的進行中戰鬥可結算或放棄。過期的塔樓重播與衍生最佳紀錄會清除。
| 2026-12-12 | A8 將迷宮、獸人村、哥布林營地、王座及金字塔接到同層關卡模組。 | 內部結構調整。依既有規則產生事件、保存快照及執行跨場地招式。 | 第 423 批已實作，待整合 |
