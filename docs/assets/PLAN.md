# 資源載入與素材管線（`assets`）

## 1. 目標

集中載入 `assets/manifest.json` 與各類靜態遊戲素材，向渲染器與介面提供圖示、精靈圖集、紙娃娃染色部件、STR 特效與 VFX 貼圖。支援啟動進度回報與按需延遲載入，降低啟動階段的記憶體壓力。

## 2. 範圍

- **包含**：
  - `assets/manifest.json` 索引載入、快取與啟動進度計算。
  - 圖示（`icons`）、物品圖（`items`）、卡片立繪（`cards`）、精靈圖集（`sprites`）、VFX 貼圖（`fxTextures`）與音效／BGM 路徑對應。
  - 紙娃娃部件（`characters.bodies`、`characters.heads`、`characters.dyes`、`equipment.*`、`carts`）載入與 256 色調色盤置換（`.pal.png`）。
  - STR 特效動畫（`assets/str/*/str.json`）中繼資料預載與圖層貼圖按需載入。
  - 非 manifest 規則路徑素材查詢：`assets/stages/<stageId>.jpg`、`assets/runitems/<itemId>.png`。
- **不包含**：
  - 3D 地圖幾何與碰撞檔解析（歸屬 `maps`）。
  - 音訊解碼與播放控制（歸屬 `audio`）。
  - Service Worker 預快取與背景預熱策略（歸屬 `pwa`）。
  - CDN 版本查詢參數以外的線上驗證與遠端資源伺服器切換。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 啟動時透過 `fetch('assets/manifest.json?v=<commit>')` 載入總索引，包含 12 個頂層區段：`sprites`、`icons`、`sounds`、`bgm`、`maps`、`characters`、`items`、`cards`、`equipment`、`carts`、`str`、`fxTextures`。 | `build/soul_linker-JI7_ZzFw.js`：`fetch(\`${Ys}manifest.json${a}\`)`；`assets/manifest.json` 頂層鍵值 |
| 啟動載入將所有 `icons` 與 `items` 圖示轉為 PixiJS 貼圖，並強制設定 `scaleMode = "nearest"` 以保持像素銳利；同時依載入完成數量呼叫進度回呼 `e(Math.min(1, ++d / l))`。 | `build/soul_linker-JI7_ZzFw.js`：`h.source.scaleMode="nearest"`、`this.iconTextures.set(u,h)`、`this.itemTextures.set(Number(u),h)` |
| 當主機名稱為 `127.0.0.1` 時，透過併發排程器將同時載入數量限制為 8；其他主機則直接並行載入。 | `build/soul_linker-JI7_ZzFw.js`：`queueStartupLoad=location.hostname==="127.0.0.1"?DA(8):task=>task()` |
| STR 特效在啟動時只預載 `str.json`（含 `fps`、`layers` 與各圖層貼圖 URL），圖層實際圖片待播放時再按需載入。 | `build/soul_linker-JI7_ZzFw.js`：`this.strs.set(u,{data:{fps:f.fps,layers:v,ready:!1},urls:...,loading:null})` |
| 角色身體、髮型、頭飾、武器、盾牌與手推車皆以索引圖（`.png`）搭配調色盤圖（`.pal.png`，每列 256 色）進行即時換色，輸出至離屏 `<canvas>` 並以 `WeakRef` 快取於 `Eh`，來源原始像素資料於閒置後逾時釋放。 | `build/soul_linker-JI7_ZzFw.js`：`C0(t,e)`、`rV(t)`、`Eh.set(a,new WeakRef(f))`、`jc`、`oV` |
| 職業服裝支援基礎調色盤（多為 4 色）加上 `characters.dyes` 染料表（標記 `creation: true` 者可於創角使用，其餘依成就解鎖）；髮型男女各有多款，每款含 9 組髮色調色盤。 | `build/soul_linker-JI7_ZzFw.js`：`zP()`、`tJ(t,e)`、`oJ(t,e,a)`、`sJ(t)`；`assets/manifest.json` 的 `characters.dyes`、`characters.heads` |
| 裝備紙娃娃分為 `headgear`（144 種）、`weapons`（27 職業）、`shields`（29 職業）與 `dual`（刺客雙持 3 種組合），另有 `carts` 5 款手推車。 | `assets/manifest.json`：`equipment`、`carts`；`build/soul_linker-JI7_ZzFw.js`：`fw=["단검","검","도끼"]` |
| 關卡橫幅圖與局內道具圖不經 `manifest.json`，直接以 `assets/stages/${id}.jpg` 與 `assets/runitems/${id}.png` 載入。 | `build/main-B5fPZH1M.js`：`assets/stages/${e.stage.id}.jpg`、`assets/runitems/${h9[G.id]??"e_dmg"}.png` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 的 `shared/lib/` 與 `shared/ui/` 拆法，將精靈與紙娃娃放在 `sprite-assets`、STR 動畫放在 `str-animation`、總索引載入補在 `asset-manifest`，全部邊界受 `scripts/check-boundaries.mjs` 檢查。

```text
src/shared/lib/asset-manifest/
├── manifest.types.ts            # AssetManifest 12 區段型別定義
├── manifest-loader.ts           # manifest.json 抓取、併發控制與啟動進度 signal
├── asset-url.ts                 # stages / runitems / cards / icons 路徑解析
└── index.ts

src/shared/lib/sprite-assets/
├── equipment-assets.data.ts     # 頭飾、武器、盾牌、雙持路徑對照資料
├── equipment-sprites.ts         # 裝備精靈路徑解析與批次載入
├── load-sprite.ts               # 精靈圖集與 .pal.png 256 色置換（WeakRef 快取）
├── sprite-composition.ts        # 身體、髮型、頭飾、武器、盾牌、手推車圖層合成
└── index.ts

src/shared/lib/str-animation/
├── str-assets.data.ts           # 43 組 STR 動畫路徑表
├── load-str.ts                  # str.json 預載與圖層貼圖按需載入
├── sample-str.ts                # 關鍵影格取樣與動畫時長計算
├── str-visual.ts                # 視覺呈現轉換
└── index.ts

src/shared/ui/character-sprite/
├── lib/sprite-layout.ts
├── character-sprite.component.ts
└── index.ts
```

- **公開 API**：
  - `shared/lib/asset-manifest`：`AssetManifestService`、`AssetManifest`、`DyeDefinition`、`resolveStageBannerUrl`、`resolveRunItemIconUrl`。
  - `shared/lib/sprite-assets`：`loadSprite`、`equipmentWeaponType`、`equipmentSpritePaths`、`loadEquipmentSprites`、`composeSpriteLayers`、`spriteFrameEntry`、`equipmentAttackAction`。
  - `shared/lib/str-animation`：`STR_ASSET_PATHS`、`loadStrAnimation`、`sampleStrLayer`、`sampleStrAnimation`、`strAnimationDuration`。
  - `shared/ui/character-sprite`：`CharacterSpriteComponent`。

## 5. 資料模型

本模組不寫入 `localStorage`，僅讀取靜態檔案 `assets/manifest.json` 與各子目錄 JSON。

```ts
export interface AssetManifest {
  sprites: Record<string, string>;
  icons: Record<string, string>;
  sounds: Record<string, string>;
  bgm: Record<string, string>;
  maps: Record<string, string>;
  characters: {
    bodies: Record<string, Record<'m' | 'f', PalettePartRef>>;
    heads: Record<'m' | 'f', Record<string, PalettePartRef>>;
    dyes: DyeDefinition[];
  };
  items: Record<string, ManifestItemMeta>;
  cards: Record<string, ManifestCardMeta>;
  equipment: {
    headgear: Record<string, Record<'m' | 'f', string>>;
    weapons: Record<string, Record<'m' | 'f', Record<string, string>>>;
    shields: Record<string, Record<'m' | 'f', Record<string, string>>>;
    dual: Record<string, Record<'m' | 'f', Record<string, string>>>;
  };
  carts: string[];
  str: Record<string, string>;
  fxTextures: Record<string, string>;
}

export interface PalettePartRef {
  json: string;
  palettes: number;
}

export interface DyeDefinition {
  id: number;
  name: string;
  creation?: boolean;
  rgb: [number, number, number];
  row: number;
}

export interface ManifestItemMeta {
  name: string;
  slots: number;
  icon: string;
  description: string[];
  art?: string;
}

export interface ManifestCardMeta {
  name: string;
  image: string;
  description: string[];
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `my-ro-survivors/src/shared/lib/sprite-assets/`、`my-ro-survivors/src/shared/lib/str-animation/`、`my-ro-survivors/src/shared/lib/effect-geometry/`、`my-ro-survivors/src/shared/lib/effect-material/`、`my-ro-survivors/src/shared/lib/effect-particles/`、`my-ro-survivors/src/shared/ui/character-sprite/`、`my-ro-survivors/src/shared/ui/sprite-preview/` |
| 已完成 | 已完成精靈與 `.pal.png` 載入、頭飾／武器／盾牌／刺客雙持紙娃娃合成、STR 動畫取樣與載入、角色與怪物預覽元件；通過 `docs/音效與視效稽核.md` 與 `docs/evidence/special-cycles-image-decode.json` 圖片解碼驗證。 |
| 與原作的差異 | `my-ro-survivors` 將裝備與 STR 路徑靜態寫入 `*.data.ts`，缺少統一讀取 `assets/manifest.json` 並回報啟動進度的總索引載入器，也未區分 `127.0.0.1` 併發上限 8 的啟動排程；另缺少手推車（`carts`）與 PixiJS `scaleMode = "nearest"` 貼圖快取封裝。 |
| 後端依賴 | 無（純前端靜態資源載入）。 |
| 可參考的部分 | 可移植 `my-ro-survivors/src/shared/lib/sprite-assets/`、`str-animation/`、`shared/ui/character-sprite/` 與 `sprite-preview/` 的精靈載入、調色盤置換、紙娃娃合成與 STR 影格取樣邏輯；移植至新專案時，須將靜態路徑表改為優先讀取 `assets/manifest.json` 總索引，並補齊 `carts`、啟動進度 signal、`127.0.0.1` 併發排程與 `WeakRef` 快取釋放。 |

## 6. 相依

- **依賴**：無（屬 `shared` 基礎層）。
- **被依賴**：`engine`、`audio`、`title-screen`、`character-select`、`character-create`、`character-panel`、`equipment`、`cards`、`talents`、`talent-calculator`、`pets`、`cosmetics`、`festival`、`wiki`、`stage-select`、`maps`、`monsters`、`skills`、`run-items`、`battle-hud`、`endless-tower`。

## 7. 遷移步驟

1. 在新專案建立 `public/assets/` 並匯入 `ro-survivors-frontend-2026-12-02/assets/` 素材，確認開發伺服器可讀取 `assets/manifest.json`。
2. 在新專案建立 `src/shared/lib/asset-manifest/` 實作 `AssetManifestService`，讀取 `assets/manifest.json`、管理併發上限並以 Angular signal 輸出 `0..1` 啟動載入進度。
3. 在新專案建立 `src/shared/lib/sprite-assets/` 與 `src/shared/ui/character-sprite/`，參考並移植 `my-ro-survivors` 的 `.pal.png` 256 色置換與紙娃娃圖層合成，補齊 `WeakRef` 快取清理、5 款 `carts` 與 144 種頭飾對應。
4. 在新專案建立 `src/shared/lib/str-animation/`，參考並移植 `my-ro-survivors` 的 STR 影格取樣與渲染，改由 `manifest.json#str` 預載 `str.json` 並於播放時按需載入貼圖（同鍵去重）。
5. 實作 `resolveStageBannerUrl` 與 `resolveRunItemIconUrl`，撰寫單元測試確認全部 12 張關卡橫幅與 32 張局內道具圖路徑有效。
6. 執行 `scripts/check-boundaries.mjs` 確認 `shared` 層零向上或跨層依賴。

## 8. 驗收條件

- [ ] 啟動時成功載入 `assets/manifest.json` 並依進度更新 `progress()` signal 從 `0` 至 `1`。
- [ ] 所有預載貼圖維持像素銳利（nearest scaling），縮放不模糊。
- [ ] 相同部件與調色盤列重複請求命中快取，不重複解碼 PNG。
- [ ] 角色紙娃娃正確合成身體、髮型、基礎／染料調色盤、頭飾、武器、盾牌、刺客雙持與手推車。
- [ ] 播放未載入的 STR 特效時按需載入貼圖，重複觸發不產生重複網路請求。
- [ ] `scripts/check-boundaries.mjs` 檢查零違規。

## 9. 未解問題

- 紙娃娃圖層在 8 個方向的 Z-order 與頭部錨點偏移（`ext`/`anchor`）是否與 `my-ro-survivors/src/shared/lib/sprite-assets/sprite-composition.ts` 完全相符，須針對 2026-12-02 build 的 29 種職業身體逐一比對。
- 若重構版同時使用 PixiJS v8 與 Three.js，精靈貼圖快取要共用 `HTMLCanvasElement` 還是分別持有 Pixi `Texture` 與 Three `CanvasTexture`，須與 `engine` 模組共同拍板。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 修正角色腳部裁切、走路懸空和紙娃娃對齊。 | 依原作半格地形高度、直立精靈和部件深度。 | [123f600](https://github.com/sugky7302/ro-survivors/commit/123f6004a51629885eb70a60d330649ed693953a) | 已完成 |
| 2026-12-08 | 補齊法師一轉的施放特效和實際命中音效。 | 依原作加入雷擊術、雷爆術、火箭術、冰箭術、心靈爆破、火焰之壁及靈魂攻擊的特效。 | [123f600](https://github.com/sugky7302/ro-survivors/commit/123f6004a51629885eb70a60d330649ed693953a) | 已完成 |
| 2026-12-08 | 修正冰箭術和火箭術落下貼圖太大、歪斜的問題。 | 依原作落下高度、朝向、大小與錨點。 | [8907dd2](https://github.com/sugky7302/ro-survivors/commit/8907dd28770100b987e81fed36b6c87767a305c7) | 已完成 |
| 2026-12-08 | 補上聖靈召喚及同類投射物的命中特效和命中聲。 | 依原作補上命中分支。 | [725c79d](https://github.com/sugky7302/ro-survivors/commit/725c79d6046ae32e35fb6e37c28ab2644193d7ad) | 已完成 |
| 2026-12-08 | 補上火狩環繞火球、灼燒命中特效及音效。 | 依原作用 fx_sight 火球與灼燒素材。 | [e5d4626](https://github.com/sugky7302/ro-survivors/commit/e5d46267d98679500e7459fdd354e6eff443d9f9) | 已完成 |
| 2026-12-10 | 保留擴充關卡的既有素材來源。 | 擴充地圖及迷宮森林、獸人村既有的六個怪物精靈優先使用改寫版的擴充素材。同名索引不會改變來源。 | 待提交 | 第 400 批 |
