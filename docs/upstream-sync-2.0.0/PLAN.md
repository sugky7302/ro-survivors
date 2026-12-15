# 上游 2.0.0 同步計畫

分叉點 `f2dabb58`（12/14）之後，`main` 多了 121 個 commit。以 `feature/angular-fsd-rewrite` 為主，`main` 只作參考。範圍由 Arvin 於 2026-12-15 確認。開發分支為 `claude/project-thread-ads093`。

## 項目與狀態

| 編號 | 項目 | 上游依據 | 做法 | 狀態 |
| --- | --- | --- | --- | --- |
| U1 | 艾爾帕蘭鐘塔單人遠征與 8 張 T4 卡 | `docs/clock-tower-cards.md`、`standalone-clock-tower*.js`、`standalone-time-stop.js` | 依新規重寫資料、首領行為與卡片觸發 | 未開始 |
| U2 | 研究所 B1 劇情與六隻二轉 MVP | `standalone-biolab*.js` | 走 T33／T39 行為樹與 T65 區域解鎖，套新掉落階梯 | 未開始 |
| U3 | Maya 與世界王單機部分 | `docs/world-boss-design.md` | 只移植單機；全服血量與貢獻獎依賴 `server/`，不移植 | 未開始 |
| U4 | 按需載入素材與 Rust WASM 碰撞 | `docs/rust-collision.md`、`standalone-collision.js`、`standalone-startup-assets.js` | 先比較重寫版 F02／F04 的格網與投影快取，再決定是否導入 | 未開始 |
| U5 | 刺客偽裝修正 | commit `c3fa992f` | 見下節 | 部分完成 |
| U5 | 手機聊天版面 | commit `d13df9fa`、`29575b53` | 單機版沒有南門聊天，不適用 | 不適用 |
| U6 | F05、T27 以瀏覽器模擬結案 | — | 見 `docs/new-system~20261214/F05.md` | 完成 |
| U8 | T4 技能詞綴三條規則（指定技能傷害、繼承一轉技能、普攻每階 +5%） | commit `8596196d` | 依 Arvin 決定納入，改接本版 `ItemTier` 1～4。見裝備規格增補 | 完成 |
| U7 | 清掉殘留命名 | — | 珠寶商語系鍵已清。神祇階級回呼待單獨一批，須通過七組戰鬥基準 | 部分完成 |

## 不移植

- 二轉與進階技能寶石、珠寶商配方：與新規「移除寶石系統」衝突。
- PvP、組隊、聊天中繼、`server/`：單機版不移植。

## U5 刺客偽裝修正

上游修了三件事：偽裝續接、現身時的觸發、偽裝與高階拳刃修練的增益互相覆蓋。

- **增益覆蓋：適用，已修。** 重寫版的 `addOrRefreshBuff` 以相同 id 合併並取最大值與最長時間。偽裝的 20% 傷害與較長的拳刃修練 12% 會合併成「20% 持續到修練結束」。現在偽裝、拳刃修練、致命毒藥的傷害、速度、爆擊各用「技能.素質」的獨立 id（`game/runtime/buff-sources.ts`），快照取最高者而不相加。測試見 `buff-sources.spec.ts`。
- **偽裝續接與現身觸發：不適用。** 上游有 `hiddenUntil` 與待現身觸發。重寫版沒有隱身狀態，偽裝只是閃避增益，埋伏增益在施放時給予。若要採用上游的現身時才給埋伏，需先新增隱身狀態與敵人索敵規則，屬於玩法改動，未做。
