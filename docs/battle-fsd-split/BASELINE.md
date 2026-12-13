# 遊戲架構遷移前基準

2026-12-12 在 `ea693a5b` 執行。開始時工作樹有更新中的 `PLAN.md` 和未追蹤的 `TASK.md`。`ro-survivors-ng/src/` 沒有未提交變更。以下路徑及指令以 `ro-survivors-ng/` 為根目錄。

## T00 檢查結果

| 檢查 | 實測結果 |
| --- | --- |
| `pnpm run check` | 結束碼 0。20 項工具測試及 354 個測試檔內的 5,379 項測試全部通過。 |
| 架構邊界 | 1,170 個來源檔案，4,786 條本機依賴。 |
| 靜態資料 | 58 份資料與 JSON Schema、90 組數值快照相符。資料語系檢查另列 0 個檔案，T12 需確認其實際掃描範圍。 |
| 語系及離線 | 14,452 個翻譯鍵、839 個介面來源檔與 1,202 個單機 API 來源檔通過檢查。 |
| 正式建置 | `dist/ro-survivors-ng/browser/`。初始資源 896.99 kB，預估傳輸量 201.25 kB。 |
| `node scripts/battle-arena-baseline.mjs` | 7 組事件與快照 SHA-256 均符合[已提交的指紋](../../ro-survivors-ng/scripts/battle-arena-baseline.json)。未重錄樣本。 |

測試環境回報 `HTMLCanvasElement.getContext` 未實作。工具也回報 Three.js 的 CommonJS 載入方式已棄用。這兩項訊息未造成測試失敗。實際圖形、記憶體與幀時間仍需獨立驗收。

## 來源與部署

`git ls-files src` 有 1,375 個來源檔，另有建置時產生的 `src/app/build-info.generated.ts`。遷移時一併修正產生器及忽略清單，不將產生檔納入版本控制。

| 目錄 | 已追蹤檔案 |
| --- | ---: |
| app | 8 |
| entities | 378 |
| features | 130 |
| pages | 134 |
| shared | 141 |
| widgets | 581 |
| 根目錄入口、HTML 與樣式 | 3 |

[正式路由](../../ro-survivors-ng/src/app/app.routes.ts)為 `/`、`/characters`、`/battle`、`/town`、`/training-ground`、`/talents`、`/credits`、`/legal`。保留未知路由回到首頁的行為。

`game-assets` 指向 `../ro-survivors-frontend-2026-12-02/assets`，`game-splash` 指向同一外層專案的 `splash`。正式建置另需整合這兩份素材。保留 `public/` 的語系、PWA 與 Service Worker。

## 固定回歸樣本

[回歸工具](../../ro-survivors-ng/scripts/battle-arena-baseline.mjs)使用固定輸入。一般局樣本為 `prontera`、`mvp_arena`、`endless`、`prt_castle`。其餘三組為 `resume`、`arena-baseline-60`、`arena-baseline-30`。這些驗證涵蓋事件與快照，不能替代 T04 效能量測。

## T02 資源與音效

| 擁有者 | 已核對的實作 | 切換時驗證 |
| --- | --- | --- |
| [DamageNumberSpritePool](../../ro-survivors-ng/src/renderer/damage-numbers/damage-number-sprite-pool.ts) | 閒置精靈最多 120 個。歸還時脫離父節點、隱藏並清除材質的貼圖引用。 | 超量或池已關閉時釋放自有材質。重用不得出現前一筆數字。 |
| [DamageNumberTextures](../../ro-survivors-ng/src/renderer/damage-numbers/damage-number-textures.ts) | 活躍貼圖有使用者計數。閒置繪製表面上限沿用浮字池上限。 | 相同內容共用時不可提前銷毀。清場後活躍與閒置貼圖都要釋放。 |
| [BattleScene.dispose](../../ro-survivors-ng/src/renderer/scene/battle-scene.ts) | 場景統一清理關卡演出、技能、角色、掉落、批次與材質。 | 比對重載、正常離場、素材延遲完成和重複清理。 |
| [GameAudio](../../ro-survivors-ng/src/web/adapters/audio/game-audio.ts) | 預設同一 voiceKey 最多 4 聲。非同步載入後重查上限。以實際起音時間限流。 | 音源結束時歸還名額。核對連擊音高、重載、連續靜音與恢復。 |
| [戰鬥音效設定](../../ro-survivors-ng/src/widgets/battle-arena/model/battle-audio.ts) | 寶石拾取上限 2 聲、最小間隔 40 ms。暴擊上限 3 聲、最小間隔 50 ms。 | 保留每批呈現的拾取數限制。音效變體不得消耗戰鬥 RNG。 |

## T00 工具風險

[資料語系檢查器](../../ro-survivors-ng/scripts/check-data-localization.mjs)只匹配 `model/data/*.ts`。目前掃描 0 份不代表所有 JSON 已驗證。T12 要按真實資料路徑增加正例和漏掃反例，並分開報告語系鍵與資料內容的覆蓋率。
