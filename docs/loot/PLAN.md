# 掉落與拾取（`loot`）

## 1. 目標

管理怪物掉落、zeny、寶箱、拾取範圍與稀有掉落揭曉。

## 2. 範圍

- **包含**：擊殺掉落（zeny／消耗品／裝備／卡片／素材）、拾取範圍、波次結束限時撿寶、寶箱（付 zeny 開啟）、稀有掉落揭曉、素材（礦石／寶石）。
- **不包含**：組隊擲骰（`group-loot` 單機移除）、裝備／卡片資料本身（`equipment`、`cards`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 掉落 zeny、消耗品、裝備、卡片 | `build/soul_linker-JI7_ZzFw.js`：`"Botín obtenido":"Loot obtained"`、`drops`、`pickup` |
| 波次結束限時撿寶 | `build/soul_linker-JI7_ZzFw.js`：`"Tiempo para recoger el botín":"Time left to pick up the loot"`、`"Victoria! You have {n} s to pick up the loot"` |
| 拾取範圍屬性 | `build/soul_linker-JI7_ZzFw.js`：`"+{0}% de radio de recogida.":"+{0}% pickup radius."` |
| 一次拾取全場掉落 | `build/soul_linker-JI7_ZzFw.js`：`"Recoges de golpe todo el botín de alrededor"` |
| 寶箱需付 zeny 開啟 | `build/soul_linker-JI7_ZzFw.js`：`"Necesitas {have}/{cost} zeny para abrir el cofre"`、`"cofre {n} z":"chest {n} z"`、`"Cofre del tesoro":"Treasure chest"` |
| 寶箱折扣 | `build/soul_linker-JI7_ZzFw.js`：`"Los cofres cuestan un {0}% menos"` |
| zeny 為貨幣 | `build/soul_linker-JI7_ZzFw.js`：`"Zeny"`、`zeny`（6） |
| 素材（礦石／寶石） | `build/soul_linker-JI7_ZzFw.js`：`"Mineral de refine"`、`"Tipo de gema"`、`"Vendedor de minerales"` |
| 稀有掉落揭曉動畫 | `index.html` / CSS：`#drop-reveal`、`dr-burst`、`dr-shine`、`dr-spin`（`t28` #15） |
| 掉落預覽（怪物可掉） | `build/soul_linker-JI7_ZzFw.js`：`"Puede soltar":"Can drop"` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：掉落邏輯在 `pages/expedition/model/combat`，掉落曲線在 `entities/expedition`（被頁面、Wiki 與後端共用）。

src/pages/expedition/model/combat/
├── loot-system.ts             # spawnEnemyLoot
└── chest-system.ts            # openCombatChest

src/pages/expedition/model/
└── battle-loot.ts             # 掉落結算

src/entities/expedition/model/
└── loot-curve.ts              # 裝備／卡片／品質掉落曲線（A、B、G、保底）

- **公開 API**：`spawnEnemyLoot(...)`、`openCombatChest(...)`、`lootMultiplier(...)`（經各自 index）。

## 5. 資料模型

```ts
type LootKind = 'zeny' | 'consumable' | 'gear' | 'card' | 'material';

interface DropEntry {
  kind: LootKind;
  id: string;
  count: number;
  x: number; y: number;
  rare: boolean;
}

interface LootConfig {
  pickupRadius: number;
  chestCost: number;
  chestDiscount: number;
}

interface LootState {
  drops: DropEntry[];
  zeny: number;
  materials: Record<string, number>;
  revealQueue: DropEntry[];
}
```

對應 localStorage：`ro-survivors.account.v1`（`inventory`、`materials`、`cards`、`kafra`）、`ro-survivors.run.v1.<charId>`（`runLoot`、`pickups`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/model/combat/loot-system.ts`、`chest-system.ts`、`src/pages/expedition/model/battle-loot.ts`、`src/entities/expedition/model/loot-curve.ts` |
| 已完成 | 掉落曲線（難度倍率 A/B/G、普通卡 0.01%／頭目卡 0.1%、品質保底與保留率）、寶箱、素材、掉落結算 |
| 與原作的差異 | 原作有稀有掉落揭曉全畫面動畫（`#drop-reveal`）與寶箱折扣字串；my-ro-survivors 需確認揭曉動畫與折扣是否已接入 |
| 後端依賴 | `server/characters`（多人掉落擲骰與郵件分配）——單機版只用本機，移除 Need/Greed/Pass |
| 可參考的部分 | 可移植 `loot-system.ts`（`spawnEnemyLoot`）、`chest-system.ts`（`openCombatChest`）、`battle-loot.ts` 與 `entities/expedition/model/loot-curve.ts`（難度倍率 A/B/G、品質保底）；移植時補稀有掉落揭曉動畫，移除組隊擲骰 |

## 6. 相依

- **依賴**：`monsters`（擊殺）、`equipment`、`cards`、`run-items`、`engine`。
- **被依賴**：`battle`、`waves`（波次結束撿寶）、`boss`（Boss 掉落）、`level-up-picker`（寶箱選卡）、`battle-hud`（zeny 顯示）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/model/combat/` 與 `src/entities/expedition/model/` 目錄。
3. 參考 `my-ro-survivors` 的 `loot-system.ts`、`chest-system.ts` 與 `loot-curve.ts`，移植掉落與難度倍率。
4. 補稀有掉落揭曉動畫。
5. 掉落改本機直接入帳，不建組隊擲骰。

## 8. 驗收條件

- [ ] 怪物死亡掉落 zeny／道具並可拾取。
- [ ] 拾取範圍與範圍加成生效。
- [ ] 寶箱需付 zeny 開啟，折扣生效。
- [ ] 稀有掉落觸發揭曉動畫。

## 9. 未解問題

- 各怪物的掉落表與機率未還原。
- 拾取磁吸的動畫與延遲規則未確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-07 | 補齊擴充頭目的掉落預覽，以及冰暴騎士和卡崙的卡片與冰凍效果。 | 新增擴充頭目及其 RO 掉落和效果。 | [f6ca2ea](https://github.com/sugky7302/ro-survivors/commit/f6ca2eaf25c35c2f92caa68c8f72c82acb26b40f)、[842e078](https://github.com/sugky7302/ro-survivors/commit/842e078308888e6881821e5159a7f4ff6962a7f4)、[d5c4ffe](https://github.com/sugky7302/ro-survivors/commit/d5c4ffe4b13840a90bc3baa785670959abc05124) | 已完成 |
| 2026-12-08 | 提供 1／2／3 倍速、略過展示、自動選卡和自動寶箱。倍速維持相同掉落率。 | 依 1.2.0 單機戰鬥操作。新版以多個 60 Hz 固定步推進倍速。 | [b908a65](https://github.com/sugky7302/ro-survivors/commit/b908a65829ef7c9f36361a637dbab8305deb7800) | 已完成（U7、U9） |
| 2026-12-08 | 使用 cannon-es 讓掉落物彈跳後停在實際拾取點。 | 新增只影響畫面的物理。實際座標和拾取判定沿用戰鬥規則。 | [67a2c81](https://github.com/sugky7302/ro-survivors/commit/67a2c81595f5d4fd57091edd20f8a36e9440147c)、[c6731ca](https://github.com/sugky7302/ro-survivors/commit/c6731cab2a529a394142726c4876a68381f6a412)、[30eeeae](https://github.com/sugky7302/ro-survivors/commit/30eeeaeaefcbdd1aaf8f146b3be8bc7b41c01b8e) | 已完成 |
| 2026-12-08 | 打怪掉落經驗結晶。結晶飛到玩家才增加經驗。精英與特定怪物掉寶箱。 | 依原作修正結晶圖示、分級、飛行與寶箱條件。 | [893553f](https://github.com/sugky7302/ro-survivors/commit/893553fb1469b5fed240728d9b9b54dccc940c50) | 已完成 |
| 2026-12-08 | 拾取經驗結晶時播放清脆的入袋聲。限制密集拾取的播放量。 | 原作預設拾取沒有音效。新版新增 ef_coin2。 | [a993b23](https://github.com/sugky7302/ro-survivors/commit/a993b23f97a762dbc92b3a862b110cb0385201d8) | 已完成 |
| 2026-12-08 | 寶箱依費率扣款。金幣不夠時明示所需金額。提示放大上移，避免蓋住角色和怪物群公告。 | 原作提供不足金額提示。新版使用較大字級與獨立位置。 | [30eeeae](https://github.com/sugky7302/ro-survivors/commit/30eeeaeaefcbdd1aaf8f146b3be8bc7b41c01b8e)、[570ebd4](https://github.com/sugky7302/ro-survivors/commit/570ebd4a7eb05716e9227bd4be0928f887767908) | 已完成 |
| 2026-12-08 | 掉落光柱加亮、加高，放在寶箱和掉落精靈上方。 | 採原作雙層光柱尺寸。新版兩層使用加色混合，最高 260。 | [30eeeae](https://github.com/sugky7302/ro-survivors/commit/30eeeaeaefcbdd1aaf8f146b3be8bc7b41c01b8e) | 已完成 |
| 2026-12-08 | 暫停和結算可查看已取得的戰利品。圖示用懸浮視窗顯示裝備、卡片、蛋與寶石詳情。 | 新版暫停也顯示當局戰利品。詳情採藍白樣式、品質色、鍵盤與觸控操作。 | [c3d99e0](https://github.com/sugky7302/ro-survivors/commit/c3d99e0c4905eea5fcea51357ca092396fff0ae3) | 已完成 |
| 2026-12-08 | 使用指定的初版八階品質色票，統一掉落光柱、選卡外框、標籤與提示名稱。 | 依序採粗糙 #9D9D9D、普通 #FFFFFF、優秀 #1EFF00、稀有 #0070DD、史詩 #A335EE、傳說 #FF8000、神兵 #E6CC80、傳家寶 #00CCFF。淺底維持文字對比。 | [8722be0](https://github.com/sugky7302/ro-survivors/commit/8722be08358145fe86dd59ff8227723811a736d4)、[be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已由雙色票取代 |
| 2026-12-08 | 在寵物管理員開放訓練。解鎖後寵物會撿回角色範圍外的經驗結晶與金幣。 | 原作沒有寵物訓練與協助拾取。新版以寵物管理員承接指定入口。 | [aa27330](https://github.com/sugky7302/ro-survivors/commit/aa2733074fcc8281f6ed7afdbba80a88d4afe842) | 已完成 |
| 2026-12-09 | 地上的金幣顯示一顆旋轉金幣，入袋播放 `ef_coin.wav`。 | 重用 `fx_coin` 六格圖集，以最近鄰放大 2.5 倍。減少動態效果時停在第一格。金幣入袋單獨節流，音量 0.25、兩個聲部、起音間隔 40 毫秒。 | 待提交 | 已交件（第 291 批） |
| 2026-12-09 | 地上結晶縮小 25%，金幣縮小至目前尺寸的一半。 | 三色結晶顯示倍率為 0.75。金幣圖集的倍率由 2.5 改為 1.25，沿用最近鄰取樣。影子、磁吸與拾取規則沿用既有設定。 | 待提交 | 已實作（第 305 批） |
| 2026-12-08 | 依淺底與深底使用兩套品質色票。邊框取階級色 30%，標籤底色取 12%。 | 原作直接用實色邊框。新版淺色面板採 #f0f3fa，深色面板、掉落揭示與 3D 光柱採 #151c2d。 | [be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已完成 |
| 2026-12-09 | 同步上游 1.3.0 的 T3 關卡裝備品質擲骰。 | 原作把 T3 標記誤當成伺服器鑑定用的最高階佔位，單機因此每次都掉聖物。新版改用專屬權重：一般難度壓低最低可掉落階級，每個 T3 詞條追加 50% 傳說，兩個以上詞條開放聖物；簡易模式與 T1／T2 維持原比率。 | 待提交 | 已移植（第 298 批） |
| 2026-12-09 | 滿 HP 時不拾取地上的肉。 | 新局跳過吸附及拾取，寵物沿用結晶與金幣範圍。既有 45 秒保底以最近一次掉肉計時，劇情模式維持 25 秒。肉沒有獨立上限或消失時間。 | 待提交 | 第 316 批 |
| 2026-12-09 | 首領不是必掉裝備。 | 原作難度倍率會讓首領裝備機率飽和成 100%；新版把首領整組裝備改成單次擲骰並限制在 90% 上限，預設難度維持原作公式（mastering 約 78.8%、eclipse 約 64%）。新局、快照與塔樓重播寫入 `bossLootRules`；缺少旗標的舊資料維持原本的飽和規則。百科補上「依機率掉落，不是每隻必掉」。 | 待提交 | 已實作（第 315 批） |
| 2026-12-10 | 同步上游 1.4.0 單機平衡與掉落。 | 新局套用一般 70%／簡易 50% 怪物基準、拳套與拳刃掉落及新版品質權重。只加倍普通怪裝備掉落率。既有首領擲骰上限及舊續玩和重播的規則保留。 | 待提交 | 已實作 |
| 2026-12-10 | 移植上游 1.4.0 #30 擴充遭遇裝備掉落。 | 獸人英雄、巴風特與小巴風特加入原作裝備表。七組怪物沿用相同裝備來源。百科與實戰共用新增資料，首領每輪擲骰上限維持 90%。新局以 `expansionGearRules` 記錄掉落版本，舊續玩與塔樓重播沿用記錄原規則。 | 待提交 | 已實作（第 402 批） |
