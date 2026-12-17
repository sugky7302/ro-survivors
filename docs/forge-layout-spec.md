# 鐵匠「鑄造」頁新版面規格（交接用）

狀態：僅示意圖與規格，尚未實作。請勿改規則，只改畫面。

## 1. 目標
現有鑄造頁是一長串「詞綴範圍＋按鈕」清單，玩家看不懂。改成「裝備在中間、詞綴節點分左右、點節點才出操作」的版面。
只借鑑 Last Epoch 熔爐的版面概念。不得複製其美術、圖示、配色或字型。一律使用本遊戲現有 UI（藍白、`--ro-*` 變數，亮暗色皆要支援）。

## 2. 示意圖（本資料夾）
- `forge-layout-idle.png`：未選取
- `forge-layout-select.png`：選取既有詞綴
- `forge-layout-add.png`：選取空槽

示意圖的槽數（左右各 3）與 FP 上限只是示意。實際槽數見 §5。

## 3. 現況與程式位置（基準分支）
- 基準分支：`claude/project-thread-wxtzt6`（PR #88「重做插卡面板；鐵匠改四個平級分頁並移除鑲嵌」，base 為 `feature/angular-fsd-rewrite`）。
  請從此分支開新分支；PR #88 合併後改為從 `feature/angular-fsd-rewrite` 開。**PR 目標永遠是 `feature/angular-fsd-rewrite`，絕不能是 `main`。**
- 畫面：`ro-survivors-ng/src/web/pages/plaza/dialogs/blacksmith/ui/`
  - `blacksmith-dialog.component.html`：鑄造分頁區塊為 `<section class="work-box" data-fp-workshop>`（約第 125～140 行）。這就是要換掉的清單。
  - `blacksmith-dialog.component.ts`：`fpOptions`（computed，呼叫 `fpOffers`）、`applyFp(gear, offer)`（呼叫 `craftWithFp`）、`tieredForgeRange(affix, low, high)`、`saving()`。
  - `blacksmith-dialog.component.css`、`blacksmith-dialog.component.spec.ts`
- 規則（不要改）：`ro-survivors-ng/src/game/equipment/forge/fp-craft.ts`
  - `fpOffers(stash, gear): FpOffer[]`：只回報合法操作與結果範圍，不擲骰。
  - `craftWithFp(stash, gear, offer, characterId, others)`：付款時重新驗證，扣 1 FP 與 1 枚碎片。
  - `FpOffer = { action: 'add'|'upgrade'|'reroll', index, shard, owned, affix{stat,tier,value,skill?}, low, high }`
  - `BASE_LIMITS`（`game/equipment/base-progress.ts`）：基底 T1／T2／T3 的 FP 上限 6／10／14，詞綴槽數 2／4／4。
- 同一頁還有其他區塊，**保持原樣**：MVP 烙印嫁接（`<details>`、`graft`）、升階裝備的 `tieredForge()` 逐條重擲面板（`data-tiered-forge`）。新版面只換 `data-fp-workshop` 這個區塊（有 `gear.baseProgress` 的裝備）。
- 文字：沿用 `npc.fp.*` 翻譯鍵（`npc.fp.cost`、`npc.fp.stock`、`npc.fp.none`、`npc.fp.add/upgrade/reroll`）。新增文字要同時補各語系。

## 4. 版面（由上而下）
1. **FP 膠囊**（置中）：「鍛造點數 FP n／上限」。n＝`gear.baseProgress.fp`，上限＝`BASE_LIMITS[tier].fp`。
2. **節點區**：
   - 中間：裝備卡（名稱＋精煉＋基底階＋「詞綴 已有／槽數」）。
   - 左右兩欄：詞綴節點，由上往下排列。每欄一條垂直連線把節點串起來，底部以曲線接到下方的「鑄造」核心圓。裝備卡到核心之間有一條直線。
   - 核心圓只是裝飾與視覺收束，不可點。
3. **操作區**（節點區下方、固定高度，避免跳動）：依選取狀態顯示，見 §6。

## 5. 節點與左右排序
- 槽數＝`BASE_LIMITS[baseProgress.tier].affixes`（2 或 4），不是示意圖的 6。
  - 2 槽：左 1、右 1。4 槽：左 2、右 2。
- **排序規則（暫定）**：依 `gear.affixes` 陣列順序交錯。第 1、3 條放左，第 2、4 條放右；空槽接在已有詞綴之後，繼續交錯。
  左右只是排版，沒有前綴／後綴意義。
- **前綴／後綴：待定。** 現有詞綴資料沒有這個欄位。若之後要分，要先改詞綴資料與擲骰規則，不屬於本次範圍。實作時把「第 i 條放哪一側」寫成單一純函式（例如 `forgeSide(index): 'left' | 'right'`），之後好換。
- 節點內容（有詞綴）：
  - 圓：`T{affix.tier ?? 1}`（階級 1～5）。有「升級」可用時，圓右上角加綠色 ↑。
  - 名稱：用既有格式化（`tieredForgeAffixText`／`formatAffix`）。
  - 目前數值與「Tn 範圍 低~高」（範圍取自同 index 的 `reroll` offer 的 low/high）。
  - 狀態標籤：可升（有 `upgrade` offer、`owned ≥ 1`、FP ≥ 1）顯示「可升 T(n+1)」；碎片或 FP 不足顯示「碎片不足」或「FP 不足」；已是 T5 或無 upgrade offer 則不顯示標籤。
  - 階級圓框顏色可依階級微調，但只能用現有品質／階級色（可參考 `web/shared/quality-colors`）。
- 節點內容（空槽，index ≥ 已有詞綴數，且仍有槽）：虛線圓＋「＋」，文字「空詞綴槽／點選後新增詞綴」。只有 `add` offer 存在時才可點；否則灰掉。
- 資料分組：把 `fpOptions()` 依 `offer.index` 分組。
  - 既有詞綴 i：`upgrade`＋`reroll`（`reroll` 在範圍固定時不存在，此時只顯示升級）。
  - 空槽（index＝`affixes.length`）：多筆 `add`（每個可選詞綴一筆）。
  - 同一時間只會有一個空槽有 offer（`add` 的 index 都是 `affixes.length`）。其餘空槽只顯示為灰色佔位。

## 6. 互動與狀態
本地狀態：`selectedSlot: number | null`（signal）。換裝備、切分頁、操作成功後重設或保留（見下）。

| 狀態 | 條件 | 操作區內容 |
|---|---|---|
| 未選取 | `selectedSlot` 為 null | 標題「選擇詞綴」＋一行說明：點節點看操作、每次消耗 1 FP 和 1 枚對應碎片 |
| 選取詞綴 | 點既有節點 | 標題「詞綴名（Tn）」＋「持有碎片：{shard} ×owned」＋「剩餘 FP」。下方兩張卡：①「升級 → T(n+1)」顯示結果範圍與主按鈕（`升級`）；②「同階洗煉」顯示重擲範圍與次按鈕（`洗煉`）。按鈕呼叫 `applyFp(gear, offer)`。 |
| 選取空槽 | 點空槽 | 標題「新增詞綴」。列出所有 `add` offer，每筆一張卡：名稱、T1 範圍、持有碎片、按鈕（`新增`）。`owned = 0` 時按鈕停用並標「碎片不足」。 |
| 儲存中 | `saving()` 為真 | 所有按鈕停用 |
| 無操作 | `fpOptions()` 為空 | 顯示 `npc.fp.none` |

規則：
- 按鈕停用條件與現況相同：`saving() || !gear.baseProgress.fp || !offer.owned`。
- 操作成功後：若該節點仍在，保持選取（數值會刷新）；若選的是空槽，改選剛新增的詞綴。
- 鍵盤：節點用 `<button>`，可 Tab、Enter；選取狀態用 `aria-pressed` 或 `aria-selected`。連線與核心圓設 `aria-hidden="true"`。
- 窄螢幕（手機）：左右兩欄改為單欄由上往下，連線改為單一垂直線；操作區在下方。須用瀏覽器模擬手機驗證。
- 不要在畫面裡自行擲骰或算費用，一律用 `fpOffers`／`craftWithFp` 的結果。

## 7. 技術建議
- 連線用 CSS（偽元素或內嵌 SVG，`viewBox` 隨容器縮放）即可。不要新增圖片檔。
- 新增獨立元件（例如 `blacksmith-forge-board.component`，與 `blacksmith-upgrade-panel.component` 同層），輸入 `gear`、`offers`、`saving`，輸出 `apply(offer)`。對話框只負責呼叫 `applyFp`。
- 沿用現有 `data-fp-action`、`data-shard`、`data-fp-workshop` 屬性，現有測試與其他工具可能依賴。更新 `blacksmith-dialog.component.spec.ts`，並補：節點分組、左右排序、三種狀態、停用條件。

## 8. 驗收
- 遊戲規則與存檔不變：`fp-craft.ts` 無 diff。
- 三種狀態與示意圖一致（可有細節差異）。
- 亮色、暗色、手機寬度皆可用。
- `tieredForge()` 面板與 MVP 烙印嫁接不受影響。
- 若走本專案 PR 流程：PR 目標 `feature/angular-fsd-rewrite`；附 `docs/reports/PR#<編號>.md`（正體中文、簡短、ASD-STE 100，開頭屬性連到 `docs/blacksmith/PLAN.md`）。
