# 地圖（`maps`）

## 1. 目標

載入並提供 19 張 3D 地圖的地形、碰撞、光影、水面與小地圖資料。

## 2. 範圍

- **包含**：`assets/maps/*/` 的載入、地圖資料模型（高度、可行走遮罩、牆、光影、小地圖）、無盡塔多主題切換。
- **不包含**：3D 渲染本身（`engine`）、關卡縮圖（`stage-select`）、環境音發射（`audio`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 每張地圖一組檔：`map.json`、`cells.bin`、`heights.bin`、`altitude.bin`、`walls.bin`、`walk.bin`、`atlas.png`、`light.png`、`shadow.png`、`minimap.png`、`models.json`、`models/`、`ambient.json`、`water/` | `assets/maps/*/`（`t28` §31） |
| 地圖資料結構：陰影、光照、格、高度、牆、小地圖、可行走遮罩、海拔、縮放、特效 | `build/soul_linker-JI7_ZzFw.js`：`{shadow,light,cells,heights,walls,minimap,walk:{w,h,mask},altitude:{w,h,...},zoom:r.zoom??10,effects:r.effects??[]}` |
| 可行走遮罩為 `Uint8Array` | `build/soul_linker-JI7_ZzFw.js`：`mask:new Uint8Array(await(await fetch(...)).arrayBuffer())` |
| 19 張地圖 | `assets/maps/`：`prontera`、`prontera_plaza`、`prontera_field`、`prt_fild08`、`prt_sewer`、`prt_throne`、`pay_fild08`、`payon_field`、`payon_cave`、`byalan_field`、`sunken`、`sunken_deck`、`geffen_field`、`gef_fild08`、`gef_fild09_sur`、`goblin_camp`、`goblin_pit`、`festival`、`endless` |
| 無盡塔多主題地板與水面（動態切換） | `assets/maps/endless/`：`cells_prontera/payon/payon_cave/byalan/sewer/sunken.bin` 與 `water_*` 目錄（`t28` §31） |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：地圖渲染與碰撞在 `shared/lib/world-renderer`，原野繪製在 `pages/expedition/lib`，關卡定義在 `pages/expedition/model`。

src/shared/lib/world-renderer/
├── world-renderer.ts       # 場景、碰撞查詢
├── map-water.ts            # 水面序列
├── wall-geometry.ts        # 牆面幾何
└── map-effects.ts          # 地圖特效

src/pages/expedition/lib/
└── field-renderer.ts       # 原野／關卡繪製

src/pages/expedition/model/
└── battle-world.ts         # MONSTER_DEFINITIONS、stageDefinition（含 map、waves）

- **公開 API**：`WorldRenderer`、`stageDefinition(id)`、`nearestBattlePosition(map, x, y)`。

## 5. 資料模型

```ts
interface MapDef {
  id: string;
  themes: string[];
  ambient: string;
  minimap: string | null;
  walk: { w: number; h: number; mask: Uint8Array } | null;
  altitude: { w: number; h: number } | null;
  zoom: number;
  effects: unknown[];
}

interface MapData {
  cells: Float32Array;
  heights: Float32Array;
  walls: Float32Array;
  shadow: string;
  light: string;
  atlas: string;
}
```

無獨立 localStorage key；地圖進度存於 `ro-survivors.stages-seen.v1.<charId>`。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/shared/lib/world-renderer/`（world-renderer、map-water、wall-geometry、map-effects）、`src/pages/expedition/lib/field-renderer.ts`、`src/pages/expedition/model/battle-world.ts` |
| 已完成 | 場景顯示、相機、碰撞查詢、水面、牆面、地圖特效、13 張火焰貼圖與四份氣泡 STR、兩張特殊地圖 17 個 GPU 構造場景（1410 影格零錯誤） |
| 與原作的差異 | 原作地圖含 `models.json`/`models.bin`/`models/`（3D 物件）；my-ro-survivors 未見 models 資料夾，需確認 3D 模型是否已納入 |
| 後端依賴 | 無（地圖資源為靜態 `assets/`） |
| 可參考的部分 | 可移植 `world-renderer`（場景、碰撞、水面、牆面、地圖特效）、`field-renderer.ts` 與 `battle-world.ts` 的關卡定義；移植時補 `models/` 3D 物件與無盡塔多主題地板切換 |

## 6. 相依

- **依賴**：`assets`（manifest 與檔路徑）、`engine`（Three.js 渲染）。
- **被依賴**：`battle`、`story`、`stage-select`、`plaza`、`endless-tower`、`battle-hud`（小地圖）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/shared/lib/world-renderer/` 與 `src/pages/expedition/lib/`、`src/pages/expedition/model/` 目錄。
3. 參考 `my-ro-survivors` 的 `world-renderer` 與 `field-renderer.ts`，移植場景、碰撞、水面與原野繪製。
4. 確認 `models/` 3D 物件的載入。
5. 支援 `endless` 多主題地板切換。

## 8. 驗收條件

- [ ] 可載入全部 19 張地圖並取得碰撞遮罩與高度。
- [ ] 碰撞查詢可阻擋不可走格。
- [ ] 小地圖正確對應地圖範圍與座標。
- [ ] 無盡塔可切換樓層主題。

## 9. 未解問題

- `cells.bin`／`heights.bin` 的精確位元組格式未完整解碼。
- `models/` 3D 物件的載入與渲染未確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 同步金字塔的牆面阻擋與續玩資料。 | 依原作阻擋隔牆近戰、位移與斜角。保存地面資源、詠唱、圖騰、頭目和倒數狀態。 | [0b5d0e9](https://github.com/sugky7302/ro-survivors/commit/0b5d0e91ff3a05a84216271092438460ecde0809) | 已完成（U2、U3） |
| 2026-12-10 | 合併 1.4.0 後維持迷宮森林及獸人村的擴充地圖呈現。 | 優先載入改寫版擴充地圖，保留水面模型、牆面貼圖、光影資料及既有碰撞。 | 待提交 | 第 400 批 |
