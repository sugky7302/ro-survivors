/**
 * 地圖中繼資料（19 張 3D 地圖）。
 * 來源：assets/manifest.json#maps 與 assets/maps/<id>/map.json。
 * 識別名稱：`map.json` 的 `name,width,height,zoom,collision,altitude,models,ambient,themes`。
 */
import type { MapDef } from '../map';

export const MAPS: readonly MapDef[] = [
  { id: "byalan_field", name: "byalan_field", width: 140, height: 140, zoom: 10, collision: { file: "walk.bin", w: 280, h: 280 }, altitude: { file: "altitude.bin", w: 280, h: 280 }, models: "models.json", ambient: "ambient.json" },
  { id: "endless", name: "endless", width: 80, height: 80, zoom: 10, collision: { file: "walk.bin", w: 160, h: 160 }, altitude: { file: "altitude.bin", w: 160, h: 160 }, models: "models.json", ambient: "ambient.json", themes: [{ id: "prontera", cells: "cells_prontera.bin" }, { id: "sewer", cells: "cells_sewer.bin" }, { id: "sunken", cells: "cells_sunken.bin" }, { id: "byalan", cells: "cells_byalan.bin" }, { id: "payon", cells: "cells_payon.bin" }, { id: "payon_cave", cells: "cells_payon_cave.bin" }] },
  { id: "festival", name: "festival", width: 136, height: 136, zoom: 10, collision: { file: "walk.bin", w: 272, h: 272 }, altitude: { file: "altitude.bin", w: 272, h: 272 }, models: "models.json", ambient: "ambient.json" },
  { id: "gef_fild08", name: "gef_fild08", width: 190, height: 190, zoom: 10, collision: { file: "walk.bin", w: 380, h: 380 }, altitude: { file: "altitude.bin", w: 380, h: 380 }, models: "models.json", ambient: "ambient.json" },
  { id: "gef_fild09_sur", name: "gef_fild09_sur", width: 170, height: 128, zoom: 10, collision: { file: "walk.bin", w: 340, h: 256 }, altitude: { file: "altitude.bin", w: 340, h: 256 }, models: "models.json", ambient: "ambient.json" },
  { id: "geffen_field", name: "geffen_field", width: 136, height: 136, zoom: 10, collision: { file: "walk.bin", w: 272, h: 272 }, altitude: { file: "altitude.bin", w: 272, h: 272 }, models: "models.json", ambient: "ambient.json" },
  { id: "goblin_camp", name: "goblin_camp", width: 136, height: 136, zoom: 10, collision: { file: "walk.bin", w: 272, h: 272 }, altitude: { file: "altitude.bin", w: 272, h: 272 }, models: "models.json", ambient: "ambient.json" },
  { id: "goblin_pit", name: "goblin_pit", width: 80, height: 80, zoom: 10, collision: { file: "walk.bin", w: 160, h: 160 }, altitude: { file: "altitude.bin", w: 160, h: 160 }, models: "models.json", ambient: "ambient.json" },
  { id: "pay_fild08", name: "pay_fild08", width: 140, height: 200, zoom: 10, collision: { file: "walk.bin", w: 280, h: 400 }, altitude: { file: "altitude.bin", w: 280, h: 400 }, models: "models.json", ambient: "ambient.json" },
  { id: "payon_cave", name: "payon_cave", width: 160, height: 160, zoom: 10, collision: { file: "walk.bin", w: 320, h: 320 }, altitude: { file: "altitude.bin", w: 320, h: 320 }, models: "models.json", ambient: "ambient.json" },
  { id: "payon_field", name: "payon_field", width: 140, height: 140, zoom: 10, collision: { file: "walk.bin", w: 280, h: 280 }, altitude: { file: "altitude.bin", w: 280, h: 280 }, models: "models.json", ambient: "ambient.json" },
  { id: "prontera", name: "prontera", width: 156, height: 196, zoom: 10, collision: { file: "walk.bin", w: 312, h: 392 }, altitude: { file: "altitude.bin", w: 312, h: 392 }, models: "models.json", ambient: "ambient.json" },
  { id: "prontera_field", name: "prontera_field", width: 140, height: 140, zoom: 10, collision: { file: "walk.bin", w: 280, h: 280 }, altitude: { file: "altitude.bin", w: 280, h: 280 }, models: "models.json", ambient: "ambient.json" },
  { id: "prontera_plaza", name: "prontera_plaza", width: 64, height: 64, zoom: 10, collision: { file: "walk.bin", w: 128, h: 128 }, altitude: { file: "altitude.bin", w: 128, h: 128 }, models: "models.json", ambient: "ambient.json" },
  { id: "prt_fild08", name: "prt_fild08", width: 200, height: 200, zoom: 10, collision: { file: "walk.bin", w: 400, h: 400 }, altitude: { file: "altitude.bin", w: 400, h: 400 }, models: "models.json", ambient: "ambient.json" },
  { id: "prt_sewer", name: "prt_sewer", width: 136, height: 136, zoom: 10, collision: { file: "walk.bin", w: 272, h: 272 }, altitude: { file: "altitude.bin", w: 272, h: 272 }, models: "models.json", ambient: "ambient.json" },
  { id: "prt_throne", name: "prt_throne", width: 172, height: 116, zoom: 10, collision: { file: "walk.bin", w: 344, h: 232 }, altitude: { file: "altitude.bin", w: 344, h: 232 }, models: "models.json", ambient: "ambient.json" },
  { id: "sunken", name: "sunken", width: 270, height: 100, zoom: 10, collision: { file: "walk.bin", w: 540, h: 200 }, altitude: { file: "altitude.bin", w: 540, h: 200 }, models: "models.json", ambient: "ambient.json" },
  { id: "sunken_deck", name: "sunken_deck", width: 96, height: 96, zoom: 10, collision: { file: "walk.bin", w: 192, h: 192 }, altitude: { file: "altitude.bin", w: 192, h: 192 }, models: "models.json", ambient: "ambient.json" },
];
