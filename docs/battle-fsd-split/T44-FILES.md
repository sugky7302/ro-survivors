# T44 逐檔對照

[T44 驗收與範圍](T44.md)　以下路徑以 `ro-survivors-ng/` 為根目錄。

## 搬移及新啟動入口

原有 `src/app/`、`src/main.ts`、`src/index.html` 繼續用於正式建置。T50 切換啟動入口。原路徑仍有使用端時保留轉匯。

| 原檔案 | 新檔案 |
| --- | --- |
| `src/app/app.config.ts` | [src/web/app/app.config.ts](../../ro-survivors-ng/src/web/app/app.config.ts) |
| `src/app/app.css` | [src/web/app/app.css](../../ro-survivors-ng/src/web/app/app.css) |
| `src/app/app.html` | [src/web/app/app.html](../../ro-survivors-ng/src/web/app/app.html) |
| `src/app/app.routes.ts` | [src/web/app/app.routes.ts](../../ro-survivors-ng/src/web/app/app.routes.ts) |
| `src/app/app.ts` | [src/web/app/app.ts](../../ro-survivors-ng/src/web/app/app.ts) |
| `src/app/build-info.fallback.ts` | [src/web/app/build-info.fallback.ts](../../ro-survivors-ng/src/web/app/build-info.fallback.ts) |
| `src/app/pwa/bootstrap-pwa.ts` | [src/web/app/pwa/bootstrap-pwa.ts](../../ro-survivors-ng/src/web/app/pwa/bootstrap-pwa.ts) |
| `src/entities/jewel/model/jewel-display.ts` | [src/web/ui/jewel/index.ts](../../ro-survivors-ng/src/web/ui/jewel/index.ts) |
| `src/entities/stage/model/stage-text.ts` | [src/web/ui/stage/index.ts](../../ro-survivors-ng/src/web/ui/stage/index.ts) |
| `src/features/character-create/index.ts` | [src/web/pages/character-select/panels/character-create/index.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/character-create/index.ts) |
| `src/features/character-create/model/draft-appearance.spec.ts` | [src/web/pages/character-select/panels/character-create/model/draft-appearance.spec.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/character-create/model/draft-appearance.spec.ts) |
| `src/features/character-create/model/draft-appearance.ts` | [src/web/pages/character-select/panels/character-create/model/draft-appearance.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/character-create/model/draft-appearance.ts) |
| `src/features/character-create/ui/character-create.component.css` | [src/web/pages/character-select/panels/character-create/ui/character-create.component.css](../../ro-survivors-ng/src/web/pages/character-select/panels/character-create/ui/character-create.component.css) |
| `src/features/character-create/ui/character-create.component.html` | [src/web/pages/character-select/panels/character-create/ui/character-create.component.html](../../ro-survivors-ng/src/web/pages/character-select/panels/character-create/ui/character-create.component.html) |
| `src/features/character-create/ui/character-create.component.spec.ts` | [src/web/pages/character-select/panels/character-create/ui/character-create.component.spec.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/character-create/ui/character-create.component.spec.ts) |
| `src/features/character-create/ui/character-create.component.ts` | [src/web/pages/character-select/panels/character-create/ui/character-create.component.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/character-create/ui/character-create.component.ts) |
| `src/features/character-create/ui/character-preview.component.ts` | [src/web/pages/character-select/panels/character-create/ui/character-preview.component.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/character-create/ui/character-preview.component.ts) |
| `src/features/character-create/ui/palette-swatch.component.ts` | [src/web/pages/character-select/panels/character-create/ui/palette-swatch.component.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/character-create/ui/palette-swatch.component.ts) |
| `src/features/difficulty/api/difficulty.repository.spec.ts` | [src/web/adapters/difficulty/difficulty.repository.spec.ts](../../ro-survivors-ng/src/web/adapters/difficulty/difficulty.repository.spec.ts) |
| `src/features/difficulty/index.ts` | [src/web/pages/plaza/dialogs/difficulty/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/difficulty/index.ts) |
| `src/features/difficulty/ui/difficulty-dialog.component.ts` | [src/web/pages/plaza/dialogs/difficulty/ui/difficulty-dialog.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/difficulty/ui/difficulty-dialog.component.ts) |
| `src/features/difficulty/ui/difficulty-panel.component.spec.ts` | [src/web/pages/plaza/dialogs/difficulty/ui/difficulty-panel.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/difficulty/ui/difficulty-panel.component.spec.ts) |
| `src/features/difficulty/ui/difficulty-panel.component.ts` | [src/web/pages/plaza/dialogs/difficulty/ui/difficulty-panel.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/difficulty/ui/difficulty-panel.component.ts) |
| `src/features/legal-notice/index.ts` | [src/web/ui/legal-notice/index.ts](../../ro-survivors-ng/src/web/ui/legal-notice/index.ts) |
| `src/features/legal-notice/ui/legal-notice.component.spec.ts` | [src/web/ui/legal-notice/ui/legal-notice.component.spec.ts](../../ro-survivors-ng/src/web/ui/legal-notice/ui/legal-notice.component.spec.ts) |
| `src/features/legal-notice/ui/legal-notice.component.ts` | [src/web/ui/legal-notice/ui/legal-notice.component.ts](../../ro-survivors-ng/src/web/ui/legal-notice/ui/legal-notice.component.ts) |
| `src/features/legal-notice/ui/publication-translate.pipe.ts` | [src/web/ui/legal-notice/ui/publication-translate.pipe.ts](../../ro-survivors-ng/src/web/ui/legal-notice/ui/publication-translate.pipe.ts) |
| `src/features/loadout-presets/api/local-preset-repository.ts` | [src/web/adapters/loadout-presets/index.ts](../../ro-survivors-ng/src/web/adapters/loadout-presets/index.ts) |
| `src/features/loadout-presets/index.ts` | [src/web/ui/loadout-presets/index.ts](../../ro-survivors-ng/src/web/ui/loadout-presets/index.ts) |
| `src/features/loadout-presets/ui/loadout-presets-dialog.component.ts` | [src/web/ui/loadout-presets/ui/loadout-presets-dialog.component.ts](../../ro-survivors-ng/src/web/ui/loadout-presets/ui/loadout-presets-dialog.component.ts) |
| `src/features/manage-cosmetics/index.ts` | [src/web/ui/manage-cosmetics/index.ts](../../ro-survivors-ng/src/web/ui/manage-cosmetics/index.ts) |
| `src/features/manage-cosmetics/ui/character-paperdoll.component.ts` | [src/web/ui/manage-cosmetics/ui/character-paperdoll.component.ts](../../ro-survivors-ng/src/web/ui/manage-cosmetics/ui/character-paperdoll.component.ts) |
| `src/features/manage-cosmetics/ui/cosmetic-wardrobe.component.css` | [src/web/ui/manage-cosmetics/ui/cosmetic-wardrobe.component.css](../../ro-survivors-ng/src/web/ui/manage-cosmetics/ui/cosmetic-wardrobe.component.css) |
| `src/features/manage-cosmetics/ui/cosmetic-wardrobe.component.html` | [src/web/ui/manage-cosmetics/ui/cosmetic-wardrobe.component.html](../../ro-survivors-ng/src/web/ui/manage-cosmetics/ui/cosmetic-wardrobe.component.html) |
| `src/features/manage-cosmetics/ui/cosmetic-wardrobe.component.ts` | [src/web/ui/manage-cosmetics/ui/cosmetic-wardrobe.component.ts](../../ro-survivors-ng/src/web/ui/manage-cosmetics/ui/cosmetic-wardrobe.component.ts) |
| `src/features/manage-cosmetics/ui/stylist-form.component.ts` | [src/web/ui/manage-cosmetics/ui/stylist-form.component.ts](../../ro-survivors-ng/src/web/ui/manage-cosmetics/ui/stylist-form.component.ts) |
| `src/features/manage-cosmetics/ui/stylist-swatch.component.ts` | [src/web/ui/manage-cosmetics/ui/stylist-swatch.component.ts](../../ro-survivors-ng/src/web/ui/manage-cosmetics/ui/stylist-swatch.component.ts) |
| `src/features/manage-pets/index.ts` | [src/web/ui/manage-pets/index.ts](../../ro-survivors-ng/src/web/ui/manage-pets/index.ts) |
| `src/features/manage-pets/model/pet-labels.ts` | [src/web/ui/manage-pets/model/pet-labels.ts](../../ro-survivors-ng/src/web/ui/manage-pets/model/pet-labels.ts) |
| `src/features/manage-pets/ui/pet-preview.component.ts` | [src/web/ui/manage-pets/ui/pet-preview.component.ts](../../ro-survivors-ng/src/web/ui/manage-pets/ui/pet-preview.component.ts) |
| `src/features/manage-pets/ui/pet-roster.component.ts` | [src/web/ui/manage-pets/ui/pet-roster.component.ts](../../ro-survivors-ng/src/web/ui/manage-pets/ui/pet-roster.component.ts) |
| `src/features/read-changelog/data/changelog-index.data.json` | [src/web/ui/read-changelog/data/changelog-index.data.json](../../ro-survivors-ng/src/web/ui/read-changelog/data/changelog-index.data.json) |
| `src/features/read-changelog/data/changelog-index.schema.json` | [src/web/ui/read-changelog/data/changelog-index.schema.json](../../ro-survivors-ng/src/web/ui/read-changelog/data/changelog-index.schema.json) |
| `src/features/read-changelog/index.ts` | [src/web/ui/read-changelog/index.ts](../../ro-survivors-ng/src/web/ui/read-changelog/index.ts) |
| `src/features/read-changelog/model/changelog-index.schema.ts` | [src/web/ui/read-changelog/changelog-index.schema.ts](../../ro-survivors-ng/src/web/ui/read-changelog/changelog-index.schema.ts) |
| `src/features/read-changelog/model/changelog.spec.ts` | [src/web/ui/read-changelog/model/changelog.spec.ts](../../ro-survivors-ng/src/web/ui/read-changelog/model/changelog.spec.ts) |
| `src/features/read-changelog/model/changelog.ts` | [src/web/ui/read-changelog/model/changelog.ts](../../ro-survivors-ng/src/web/ui/read-changelog/model/changelog.ts) |
| `src/features/read-changelog/ui/changelog.component.spec.ts` | [src/web/ui/read-changelog/ui/changelog.component.spec.ts](../../ro-survivors-ng/src/web/ui/read-changelog/ui/changelog.component.spec.ts) |
| `src/features/read-changelog/ui/changelog.component.ts` | [src/web/ui/read-changelog/ui/changelog.component.ts](../../ro-survivors-ng/src/web/ui/read-changelog/ui/changelog.component.ts) |
| `src/features/save-transfer/index.ts` | [src/web/ui/save-transfer/index.ts](../../ro-survivors-ng/src/web/ui/save-transfer/index.ts) |
| `src/features/save-transfer/lib/legacy-zeny-notice.ts` | [src/web/ui/save-transfer/lib/legacy-zeny-notice.ts](../../ro-survivors-ng/src/web/ui/save-transfer/lib/legacy-zeny-notice.ts) |
| `src/features/save-transfer/model/forge-transfer.spec.ts` | [src/web/adapters/save-transfer/model/forge-transfer.spec.ts](../../ro-survivors-ng/src/web/adapters/save-transfer/model/forge-transfer.spec.ts) |
| `src/features/save-transfer/model/real-save-transfer.integration.spec.ts` | [src/web/adapters/save-transfer/model/real-save-transfer.integration.spec.ts](../../ro-survivors-ng/src/web/adapters/save-transfer/model/real-save-transfer.integration.spec.ts) |
| `src/features/save-transfer/model/transfer-save.spec.ts` | [src/web/adapters/save-transfer/model/transfer-save.spec.ts](../../ro-survivors-ng/src/web/adapters/save-transfer/model/transfer-save.spec.ts) |
| `src/features/save-transfer/test-data/angular-browser-export.json` | [src/web/adapters/save-transfer/test-data/angular-browser-export.json](../../ro-survivors-ng/src/web/adapters/save-transfer/test-data/angular-browser-export.json) |
| `src/features/save-transfer/test-data/original-browser-export.json` | [src/web/adapters/save-transfer/test-data/original-browser-export.json](../../ro-survivors-ng/src/web/adapters/save-transfer/test-data/original-browser-export.json) |
| `src/features/save-transfer/ui/save-transfer.component.css` | [src/web/ui/save-transfer/ui/save-transfer.component.css](../../ro-survivors-ng/src/web/ui/save-transfer/ui/save-transfer.component.css) |
| `src/features/save-transfer/ui/save-transfer.component.html` | [src/web/ui/save-transfer/ui/save-transfer.component.html](../../ro-survivors-ng/src/web/ui/save-transfer/ui/save-transfer.component.html) |
| `src/features/save-transfer/ui/save-transfer.component.spec.ts` | [src/web/ui/save-transfer/ui/save-transfer.component.spec.ts](../../ro-survivors-ng/src/web/ui/save-transfer/ui/save-transfer.component.spec.ts) |
| `src/features/save-transfer/ui/save-transfer.component.ts` | [src/web/ui/save-transfer/ui/save-transfer.component.ts](../../ro-survivors-ng/src/web/ui/save-transfer/ui/save-transfer.component.ts) |
| `src/features/talent-tree/index.ts` | [src/web/ui/talent-tree/index.ts](../../ro-survivors-ng/src/web/ui/talent-tree/index.ts) |
| `src/features/talent-tree/model/tooltip-placement.spec.ts` | [src/web/ui/talent-tree/model/tooltip-placement.spec.ts](../../ro-survivors-ng/src/web/ui/talent-tree/model/tooltip-placement.spec.ts) |
| `src/features/talent-tree/ui/talent-tree-board.component.ts` | [src/web/ui/talent-tree/ui/talent-tree-board.component.ts](../../ro-survivors-ng/src/web/ui/talent-tree/ui/talent-tree-board.component.ts) |
| `src/index.html` | [src/web/index.html](../../ro-survivors-ng/src/web/index.html) |
| `src/main.ts` | [src/web/main.ts](../../ro-survivors-ng/src/web/main.ts) |
| `src/pages/character-select/index.ts` | [src/web/pages/character-select/index.ts](../../ro-survivors-ng/src/web/pages/character-select/index.ts) |
| `src/pages/character-select/model/roster-progress.spec.ts` | [src/web/pages/character-select/model/roster-progress.spec.ts](../../ro-survivors-ng/src/web/pages/character-select/model/roster-progress.spec.ts) |
| `src/pages/character-select/model/roster-progress.ts` | [src/web/pages/character-select/model/roster-progress.ts](../../ro-survivors-ng/src/web/pages/character-select/model/roster-progress.ts) |
| `src/pages/character-select/ui/characters.page.css` | [src/web/pages/character-select/ui/characters.page.css](../../ro-survivors-ng/src/web/pages/character-select/ui/characters.page.css) |
| `src/pages/character-select/ui/characters.page.html` | [src/web/pages/character-select/ui/characters.page.html](../../ro-survivors-ng/src/web/pages/character-select/ui/characters.page.html) |
| `src/pages/character-select/ui/characters.page.spec.ts` | [src/web/pages/character-select/ui/characters.page.spec.ts](../../ro-survivors-ng/src/web/pages/character-select/ui/characters.page.spec.ts) |
| `src/pages/character-select/ui/characters.page.ts` | [src/web/pages/character-select/ui/characters.page.ts](../../ro-survivors-ng/src/web/pages/character-select/ui/characters.page.ts) |
| `src/pages/character-select/ui/slot-character-preview.component.ts` | [src/web/pages/character-select/ui/slot-character-preview.component.ts](../../ro-survivors-ng/src/web/pages/character-select/ui/slot-character-preview.component.ts) |
| `src/pages/credits/index.ts` | [src/web/pages/credits/index.ts](../../ro-survivors-ng/src/web/pages/credits/index.ts) |
| `src/pages/credits/ui/credits.page.spec.ts` | [src/web/pages/credits/ui/credits.page.spec.ts](../../ro-survivors-ng/src/web/pages/credits/ui/credits.page.spec.ts) |
| `src/pages/credits/ui/credits.page.ts` | [src/web/pages/credits/ui/credits.page.ts](../../ro-survivors-ng/src/web/pages/credits/ui/credits.page.ts) |
| `src/pages/legal/index.ts` | [src/web/pages/legal/index.ts](../../ro-survivors-ng/src/web/pages/legal/index.ts) |
| `src/pages/legal/ui/legal.page.spec.ts` | [src/web/pages/legal/ui/legal.page.spec.ts](../../ro-survivors-ng/src/web/pages/legal/ui/legal.page.spec.ts) |
| `src/pages/legal/ui/legal.page.ts` | [src/web/pages/legal/ui/legal.page.ts](../../ro-survivors-ng/src/web/pages/legal/ui/legal.page.ts) |
| `src/pages/plaza/index.ts` | [src/web/pages/plaza/index.ts](../../ro-survivors-ng/src/web/pages/plaza/index.ts) |
| `src/pages/plaza/model/plaza-shortcuts.ts` | [src/web/pages/plaza/model/plaza-shortcuts.ts](../../ro-survivors-ng/src/web/pages/plaza/model/plaza-shortcuts.ts) |
| `src/pages/plaza/ui/armory-dialog.component.spec.ts` | [src/web/pages/plaza/ui/armory-dialog.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/armory-dialog.component.spec.ts) |
| `src/pages/plaza/ui/armory-dialog.component.ts` | [src/web/pages/plaza/ui/armory-dialog.component.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/armory-dialog.component.ts) |
| `src/pages/plaza/ui/plaza-hud.component.spec.ts` | [src/web/pages/plaza/ui/plaza-hud.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/plaza-hud.component.spec.ts) |
| `src/pages/plaza/ui/plaza-hud.component.ts` | [src/web/pages/plaza/ui/plaza-hud.component.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/plaza-hud.component.ts) |
| `src/pages/plaza/ui/town-destroy.spec.ts` | [src/web/pages/plaza/ui/town-destroy.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/town-destroy.spec.ts) |
| `src/pages/plaza/ui/town-display-settings.spec.ts` | [src/web/pages/plaza/ui/town-display-settings.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/town-display-settings.spec.ts) |
| `src/pages/plaza/ui/town-input-canvas.spec.ts` | [src/web/pages/plaza/ui/town-input-canvas.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/town-input-canvas.spec.ts) |
| `src/pages/plaza/ui/town-route.component.ts` | [src/web/pages/plaza/ui/town-route.component.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/town-route.component.ts) |
| `src/pages/plaza/ui/town.component.spec.ts` | [src/web/pages/plaza/ui/town.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/town.component.spec.ts) |
| `src/pages/plaza/ui/town.component.ts` | [src/web/pages/plaza/ui/town.component.ts](../../ro-survivors-ng/src/web/pages/plaza/ui/town.component.ts) |
| `src/pages/talent-calculator/index.ts` | [src/web/pages/talent-calculator/index.ts](../../ro-survivors-ng/src/web/pages/talent-calculator/index.ts) |
| `src/pages/talent-calculator/model/talent-calculator.store.ts` | [src/web/pages/talent-calculator/model/talent-calculator.store.ts](../../ro-survivors-ng/src/web/pages/talent-calculator/model/talent-calculator.store.ts) |
| `src/pages/talent-calculator/ui/talent-calculator-page.component.spec.ts` | [src/web/pages/talent-calculator/ui/talent-calculator-page.component.spec.ts](../../ro-survivors-ng/src/web/pages/talent-calculator/ui/talent-calculator-page.component.spec.ts) |
| `src/pages/talent-calculator/ui/talent-calculator-page.component.ts` | [src/web/pages/talent-calculator/ui/talent-calculator-page.component.ts](../../ro-survivors-ng/src/web/pages/talent-calculator/ui/talent-calculator-page.component.ts) |
| `src/pages/title/index.ts` | [src/web/pages/title/index.ts](../../ro-survivors-ng/src/web/pages/title/index.ts) |
| `src/pages/title/model/update-progress.spec.ts` | [src/web/pages/title/model/update-progress.spec.ts](../../ro-survivors-ng/src/web/pages/title/model/update-progress.spec.ts) |
| `src/pages/title/model/update-progress.ts` | [src/web/pages/title/model/update-progress.ts](../../ro-survivors-ng/src/web/pages/title/model/update-progress.ts) |
| `src/pages/title/ui/title-showcase.component.css` | [src/web/pages/title/ui/title-showcase.component.css](../../ro-survivors-ng/src/web/pages/title/ui/title-showcase.component.css) |
| `src/pages/title/ui/title-showcase.component.html` | [src/web/pages/title/ui/title-showcase.component.html](../../ro-survivors-ng/src/web/pages/title/ui/title-showcase.component.html) |
| `src/pages/title/ui/title-showcase.component.spec.ts` | [src/web/pages/title/ui/title-showcase.component.spec.ts](../../ro-survivors-ng/src/web/pages/title/ui/title-showcase.component.spec.ts) |
| `src/pages/title/ui/title-showcase.component.ts` | [src/web/pages/title/ui/title-showcase.component.ts](../../ro-survivors-ng/src/web/pages/title/ui/title-showcase.component.ts) |
| `src/pages/title/ui/title.page.css` | [src/web/pages/title/ui/title.page.css](../../ro-survivors-ng/src/web/pages/title/ui/title.page.css) |
| `src/pages/title/ui/title.page.html` | [src/web/pages/title/ui/title.page.html](../../ro-survivors-ng/src/web/pages/title/ui/title.page.html) |
| `src/pages/title/ui/title.page.spec.ts` | [src/web/pages/title/ui/title.page.spec.ts](../../ro-survivors-ng/src/web/pages/title/ui/title.page.spec.ts) |
| `src/pages/title/ui/title.page.ts` | [src/web/pages/title/ui/title.page.ts](../../ro-survivors-ng/src/web/pages/title/ui/title.page.ts) |
| `src/shared/lib/i18n/translate.service.spec.ts` | [src/web/adapters/locale/translate.service.spec.ts](../../ro-survivors-ng/src/web/adapters/locale/translate.service.spec.ts) |
| `src/shared/lib/pwa/index.ts` | [src/web/adapters/pwa/index.ts](../../ro-survivors-ng/src/web/adapters/pwa/index.ts) |
| `src/shared/lib/pwa/local-preview.spec.ts` | [src/web/adapters/pwa/local-preview.spec.ts](../../ro-survivors-ng/src/web/adapters/pwa/local-preview.spec.ts) |
| `src/shared/lib/pwa/local-preview.ts` | [src/web/adapters/pwa/local-preview.ts](../../ro-survivors-ng/src/web/adapters/pwa/local-preview.ts) |
| `src/shared/lib/pwa/worker-channel.spec.ts` | [src/web/adapters/pwa/worker-channel.spec.ts](../../ro-survivors-ng/src/web/adapters/pwa/worker-channel.spec.ts) |
| `src/shared/lib/pwa/worker-channel.ts` | [src/web/adapters/pwa/worker-channel.ts](../../ro-survivors-ng/src/web/adapters/pwa/worker-channel.ts) |
| `src/shared/styles/base.css` | [src/web/shared/styles/base.css](../../ro-survivors-ng/src/web/shared/styles/base.css) |
| `src/shared/styles/battle-hud-statuses.css` | [src/web/shared/styles/battle-hud-statuses.css](../../ro-survivors-ng/src/web/shared/styles/battle-hud-statuses.css) |
| `src/shared/styles/index.css` | [src/web/shared/styles/index.css](../../ro-survivors-ng/src/web/shared/styles/index.css) |
| `src/shared/styles/quality-colors.css` | [src/web/shared/styles/quality-colors.css](../../ro-survivors-ng/src/web/shared/styles/quality-colors.css) |
| `src/shared/styles/ro-primitives.css` | [src/web/shared/styles/ro-primitives.css](../../ro-survivors-ng/src/web/shared/styles/ro-primitives.css) |
| `src/shared/styles/ro-workshop.css` | [src/web/shared/styles/ro-workshop.css](../../ro-survivors-ng/src/web/shared/styles/ro-workshop.css) |
| `src/shared/styles/tokens.css` | [src/web/shared/styles/tokens.css](../../ro-survivors-ng/src/web/shared/styles/tokens.css) |
| `src/shared/ui/brand/brand.css` | [src/web/ui/controls/brand/brand.css](../../ro-survivors-ng/src/web/ui/controls/brand/brand.css) |
| `src/shared/ui/brand/ro-brand.component.ts` | [src/web/ui/controls/brand/ro-brand.component.ts](../../ro-survivors-ng/src/web/ui/controls/brand/ro-brand.component.ts) |
| `src/shared/ui/overlay/overlay-state.spec.ts` | [src/web/ui/controls/overlay/overlay-state.spec.ts](../../ro-survivors-ng/src/web/ui/controls/overlay/overlay-state.spec.ts) |
| `src/shared/ui/ro-button/ro-button.directive.spec.ts` | [src/web/ui/controls/ro-button/ro-button.directive.spec.ts](../../ro-survivors-ng/src/web/ui/controls/ro-button/ro-button.directive.spec.ts) |
| `src/shared/ui/ro-expedition-window/ro-expedition-window.component.css` | [src/web/ui/controls/ro-expedition-window/ro-expedition-window.component.css](../../ro-survivors-ng/src/web/ui/controls/ro-expedition-window/ro-expedition-window.component.css) |
| `src/shared/ui/ro-expedition-window/ro-expedition-window.component.ts` | [src/web/ui/controls/ro-expedition-window/ro-expedition-window.component.ts](../../ro-survivors-ng/src/web/ui/controls/ro-expedition-window/ro-expedition-window.component.ts) |
| `src/shared/ui/ro-sprite-preview/ro-sprite-preview.component.ts` | [src/web/ui/controls/ro-sprite-preview/ro-sprite-preview.component.ts](../../ro-survivors-ng/src/web/ui/controls/ro-sprite-preview/ro-sprite-preview.component.ts) |
| `src/shared/ui/ro-tabs/ro-tabs.component.spec.ts` | [src/web/ui/controls/ro-tabs/ro-tabs.component.spec.ts](../../ro-survivors-ng/src/web/ui/controls/ro-tabs/ro-tabs.component.spec.ts) |
| `src/shared/ui/ro-window/ro-window.component.spec.ts` | [src/web/ui/controls/ro-window/ro-window.component.spec.ts](../../ro-survivors-ng/src/web/ui/controls/ro-window/ro-window.component.spec.ts) |
| `src/widgets/achievements/index.ts` | [src/web/pages/plaza/dialogs/achievements/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/achievements/index.ts) |
| `src/widgets/achievements/ui/achievements.component.css` | [src/web/pages/plaza/dialogs/achievements/ui/achievements.component.css](../../ro-survivors-ng/src/web/pages/plaza/dialogs/achievements/ui/achievements.component.css) |
| `src/widgets/achievements/ui/achievements.component.html` | [src/web/pages/plaza/dialogs/achievements/ui/achievements.component.html](../../ro-survivors-ng/src/web/pages/plaza/dialogs/achievements/ui/achievements.component.html) |
| `src/widgets/achievements/ui/achievements.component.spec.ts` | [src/web/pages/plaza/dialogs/achievements/ui/achievements.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/achievements/ui/achievements.component.spec.ts) |
| `src/widgets/achievements/ui/achievements.component.ts` | [src/web/pages/plaza/dialogs/achievements/ui/achievements.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/achievements/ui/achievements.component.ts) |
| `src/widgets/blacksmith/index.ts` | [src/web/pages/plaza/dialogs/blacksmith/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/blacksmith/index.ts) |
| `src/widgets/blacksmith/ui/blacksmith-dialog.component.spec.ts` | [src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-dialog.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-dialog.component.spec.ts) |
| `src/widgets/blacksmith/ui/blacksmith-dialog.component.ts` | [src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-dialog.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-dialog.component.ts) |
| `src/widgets/blacksmith/ui/blacksmith-upgrade-panel.component.css` | [src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-upgrade-panel.component.css](../../ro-survivors-ng/src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-upgrade-panel.component.css) |
| `src/widgets/blacksmith/ui/blacksmith-upgrade-panel.component.html` | [src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-upgrade-panel.component.html](../../ro-survivors-ng/src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-upgrade-panel.component.html) |
| `src/widgets/blacksmith/ui/blacksmith-upgrade-panel.component.ts` | [src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-upgrade-panel.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/blacksmith/ui/blacksmith-upgrade-panel.component.ts) |
| `src/widgets/character-panel/index.ts` | [src/web/pages/plaza/dialogs/character-panel/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/index.ts) |
| `src/widgets/character-panel/model/card-panel-details.ts` | [src/web/pages/plaza/dialogs/character-panel/model/card-panel-details.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/model/card-panel-details.ts) |
| `src/widgets/character-panel/model/character-panel.types.ts` | [src/web/pages/plaza/dialogs/character-panel/model/character-panel.types.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/model/character-panel.types.ts) |
| `src/widgets/character-panel/ui/card-socket-panel.component.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/card-socket-panel.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/card-socket-panel.component.ts) |
| `src/widgets/character-panel/ui/cards-tab.component.spec.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/cards-tab.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/cards-tab.component.spec.ts) |
| `src/widgets/character-panel/ui/cards-tab.component.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/cards-tab.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/cards-tab.component.ts) |
| `src/widgets/character-panel/ui/character-panel.component.css` | [src/web/pages/plaza/dialogs/character-panel/ui/character-panel.component.css](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/character-panel.component.css) |
| `src/widgets/character-panel/ui/character-panel.component.spec.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/character-panel.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/character-panel.component.spec.ts) |
| `src/widgets/character-panel/ui/character-panel.component.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/character-panel.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/character-panel.component.ts) |
| `src/widgets/character-panel/ui/equip-tab.component.spec.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/equip-tab.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/equip-tab.component.spec.ts) |
| `src/widgets/character-panel/ui/equip-tab.component.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/equip-tab.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/equip-tab.component.ts) |
| `src/widgets/character-panel/ui/gear-socket-panel.component.html` | [src/web/pages/plaza/dialogs/character-panel/ui/gear-socket-panel.component.html](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/gear-socket-panel.component.html) |
| `src/widgets/character-panel/ui/gear-socket-panel.component.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/gear-socket-panel.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/gear-socket-panel.component.ts) |
| `src/widgets/character-panel/ui/inv-tab.component.spec.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/inv-tab.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/inv-tab.component.spec.ts) |
| `src/widgets/character-panel/ui/inv-tab.component.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/inv-tab.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/inv-tab.component.ts) |
| `src/widgets/character-panel/ui/stats-tab.component.spec.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/stats-tab.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/stats-tab.component.spec.ts) |
| `src/widgets/character-panel/ui/stats-tab.component.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/stats-tab.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/stats-tab.component.ts) |
| `src/widgets/character-panel/ui/talents-tab.component.ts` | [src/web/pages/plaza/dialogs/character-panel/ui/talents-tab.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/character-panel/ui/talents-tab.component.ts) |
| `src/widgets/cosmetics/index.ts` | [src/web/pages/plaza/dialogs/cosmetics/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/cosmetics/index.ts) |
| `src/widgets/cosmetics/ui/cosmetics.component.spec.ts` | [src/web/pages/plaza/dialogs/cosmetics/ui/cosmetics.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/cosmetics/ui/cosmetics.component.spec.ts) |
| `src/widgets/cosmetics/ui/cosmetics.component.ts` | [src/web/pages/plaza/dialogs/cosmetics/ui/cosmetics.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/cosmetics/ui/cosmetics.component.ts) |
| `src/widgets/entry-backdrop/index.ts` | [src/web/ui/entry-backdrop/index.ts](../../ro-survivors-ng/src/web/ui/entry-backdrop/index.ts) |
| `src/widgets/entry-backdrop/ui/entry-backdrop.component.spec.ts` | [src/web/ui/entry-backdrop/ui/entry-backdrop.component.spec.ts](../../ro-survivors-ng/src/web/ui/entry-backdrop/ui/entry-backdrop.component.spec.ts) |
| `src/widgets/entry-backdrop/ui/entry-backdrop.component.ts` | [src/web/ui/entry-backdrop/ui/entry-backdrop.component.ts](../../ro-survivors-ng/src/web/ui/entry-backdrop/ui/entry-backdrop.component.ts) |
| `src/widgets/entry-toolbar/index.ts` | [src/web/ui/entry-toolbar/index.ts](../../ro-survivors-ng/src/web/ui/entry-toolbar/index.ts) |
| `src/widgets/entry-toolbar/ui/entry-toolbar.component.spec.ts` | [src/web/ui/entry-toolbar/ui/entry-toolbar.component.spec.ts](../../ro-survivors-ng/src/web/ui/entry-toolbar/ui/entry-toolbar.component.spec.ts) |
| `src/widgets/entry-toolbar/ui/entry-toolbar.component.ts` | [src/web/ui/entry-toolbar/ui/entry-toolbar.component.ts](../../ro-survivors-ng/src/web/ui/entry-toolbar/ui/entry-toolbar.component.ts) |
| `src/widgets/festival/index.ts` | [src/web/pages/plaza/dialogs/festival/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/festival/index.ts) |
| `src/widgets/festival/model/festival.rules.spec.ts` | [src/web/pages/plaza/dialogs/festival/model/festival.rules.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/festival/model/festival.rules.spec.ts) |
| `src/widgets/festival/model/festival.rules.ts` | [src/web/pages/plaza/dialogs/festival/model/festival.rules.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/festival/model/festival.rules.ts) |
| `src/widgets/festival/ui/festival-dialog.component.spec.ts` | [src/web/pages/plaza/dialogs/festival/ui/festival-dialog.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/festival/ui/festival-dialog.component.spec.ts) |
| `src/widgets/festival/ui/festival-dialog.component.ts` | [src/web/pages/plaza/dialogs/festival/ui/festival-dialog.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/festival/ui/festival-dialog.component.ts) |
| `src/widgets/jeweler/index.ts` | [src/web/pages/plaza/dialogs/jeweler/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/jeweler/index.ts) |
| `src/widgets/jeweler/ui/jeweler-dialog.component.spec.ts` | [src/web/pages/plaza/dialogs/jeweler/ui/jeweler-dialog.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/jeweler/ui/jeweler-dialog.component.spec.ts) |
| `src/widgets/jeweler/ui/jeweler-dialog.component.ts` | [src/web/pages/plaza/dialogs/jeweler/ui/jeweler-dialog.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/jeweler/ui/jeweler-dialog.component.ts) |
| `src/widgets/npc-shop/index.ts` | [src/web/pages/plaza/dialogs/npc-shop/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/npc-shop/index.ts) |
| `src/widgets/npc-shop/ui/npc-shop.component.css` | [src/web/pages/plaza/dialogs/npc-shop/ui/npc-shop.component.css](../../ro-survivors-ng/src/web/pages/plaza/dialogs/npc-shop/ui/npc-shop.component.css) |
| `src/widgets/npc-shop/ui/npc-shop.component.html` | [src/web/pages/plaza/dialogs/npc-shop/ui/npc-shop.component.html](../../ro-survivors-ng/src/web/pages/plaza/dialogs/npc-shop/ui/npc-shop.component.html) |
| `src/widgets/npc-shop/ui/npc-shop.component.spec.ts` | [src/web/pages/plaza/dialogs/npc-shop/ui/npc-shop.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/npc-shop/ui/npc-shop.component.spec.ts) |
| `src/widgets/npc-shop/ui/npc-shop.component.ts` | [src/web/pages/plaza/dialogs/npc-shop/ui/npc-shop.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/npc-shop/ui/npc-shop.component.ts) |
| `src/widgets/petkeeper/index.ts` | [src/web/pages/plaza/dialogs/petkeeper/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/petkeeper/index.ts) |
| `src/widgets/petkeeper/model/petkeeper-name-key.ts` | [src/web/pages/plaza/dialogs/petkeeper/model/petkeeper-name-key.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/petkeeper/model/petkeeper-name-key.ts) |
| `src/widgets/petkeeper/ui/pet-training-panel.component.css` | [src/web/pages/plaza/dialogs/petkeeper/ui/pet-training-panel.component.css](../../ro-survivors-ng/src/web/pages/plaza/dialogs/petkeeper/ui/pet-training-panel.component.css) |
| `src/widgets/petkeeper/ui/pet-training-panel.component.html` | [src/web/pages/plaza/dialogs/petkeeper/ui/pet-training-panel.component.html](../../ro-survivors-ng/src/web/pages/plaza/dialogs/petkeeper/ui/pet-training-panel.component.html) |
| `src/widgets/petkeeper/ui/pet-training-panel.component.ts` | [src/web/pages/plaza/dialogs/petkeeper/ui/pet-training-panel.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/petkeeper/ui/pet-training-panel.component.ts) |
| `src/widgets/petkeeper/ui/petkeeper.component.css` | [src/web/pages/plaza/dialogs/petkeeper/ui/petkeeper.component.css](../../ro-survivors-ng/src/web/pages/plaza/dialogs/petkeeper/ui/petkeeper.component.css) |
| `src/widgets/petkeeper/ui/petkeeper.component.html` | [src/web/pages/plaza/dialogs/petkeeper/ui/petkeeper.component.html](../../ro-survivors-ng/src/web/pages/plaza/dialogs/petkeeper/ui/petkeeper.component.html) |
| `src/widgets/petkeeper/ui/petkeeper.component.spec.ts` | [src/web/pages/plaza/dialogs/petkeeper/ui/petkeeper.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/petkeeper/ui/petkeeper.component.spec.ts) |
| `src/widgets/petkeeper/ui/petkeeper.component.ts` | [src/web/pages/plaza/dialogs/petkeeper/ui/petkeeper.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/petkeeper/ui/petkeeper.component.ts) |
| `src/widgets/profile-bar/index.ts` | [src/web/pages/character-select/panels/profile-bar/index.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/profile-bar/index.ts) |
| `src/widgets/profile-bar/model/portrait.ts` | [src/web/pages/character-select/panels/profile-bar/model/portrait.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/profile-bar/model/portrait.ts) |
| `src/widgets/profile-bar/ui/monster-portrait.component.ts` | [src/web/pages/character-select/panels/profile-bar/ui/monster-portrait.component.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/profile-bar/ui/monster-portrait.component.ts) |
| `src/widgets/profile-bar/ui/profile-bar.component.ts` | [src/web/pages/character-select/panels/profile-bar/ui/profile-bar.component.ts](../../ro-survivors-ng/src/web/pages/character-select/panels/profile-bar/ui/profile-bar.component.ts) |
| `src/widgets/special-dungeons/index.ts` | [src/web/pages/plaza/dialogs/special-dungeons/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/special-dungeons/index.ts) |
| `src/widgets/special-dungeons/ui/special-dungeons-dialog.component.css` | [src/web/pages/plaza/dialogs/special-dungeons/ui/special-dungeons-dialog.component.css](../../ro-survivors-ng/src/web/pages/plaza/dialogs/special-dungeons/ui/special-dungeons-dialog.component.css) |
| `src/widgets/special-dungeons/ui/special-dungeons-dialog.component.html` | [src/web/pages/plaza/dialogs/special-dungeons/ui/special-dungeons-dialog.component.html](../../ro-survivors-ng/src/web/pages/plaza/dialogs/special-dungeons/ui/special-dungeons-dialog.component.html) |
| `src/widgets/special-dungeons/ui/special-dungeons-dialog.component.ts` | [src/web/pages/plaza/dialogs/special-dungeons/ui/special-dungeons-dialog.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/special-dungeons/ui/special-dungeons-dialog.component.ts) |
| `src/widgets/stage-select/api/stages-seen.repository.ts` | [src/web/adapters/stages-seen/index.ts](../../ro-survivors-ng/src/web/adapters/stages-seen/index.ts) |
| `src/widgets/stage-select/index.ts` | [src/web/pages/plaza/dialogs/stage-select/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/stage-select/index.ts) |
| `src/widgets/stage-select/ui/stage-select-dialog.component.css` | [src/web/pages/plaza/dialogs/stage-select/ui/stage-select-dialog.component.css](../../ro-survivors-ng/src/web/pages/plaza/dialogs/stage-select/ui/stage-select-dialog.component.css) |
| `src/widgets/stage-select/ui/stage-select-dialog.component.html` | [src/web/pages/plaza/dialogs/stage-select/ui/stage-select-dialog.component.html](../../ro-survivors-ng/src/web/pages/plaza/dialogs/stage-select/ui/stage-select-dialog.component.html) |
| `src/widgets/stage-select/ui/stage-select-dialog.component.spec.ts` | [src/web/pages/plaza/dialogs/stage-select/ui/stage-select-dialog.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/stage-select/ui/stage-select-dialog.component.spec.ts) |
| `src/widgets/stage-select/ui/stage-select-dialog.component.ts` | [src/web/pages/plaza/dialogs/stage-select/ui/stage-select-dialog.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/stage-select/ui/stage-select-dialog.component.ts) |
| `src/widgets/towerkeeper/index.ts` | [src/web/pages/plaza/dialogs/towerkeeper/index.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/towerkeeper/index.ts) |
| `src/widgets/towerkeeper/ui/towerkeeper.component.css` | [src/web/pages/plaza/dialogs/towerkeeper/ui/towerkeeper.component.css](../../ro-survivors-ng/src/web/pages/plaza/dialogs/towerkeeper/ui/towerkeeper.component.css) |
| `src/widgets/towerkeeper/ui/towerkeeper.component.html` | [src/web/pages/plaza/dialogs/towerkeeper/ui/towerkeeper.component.html](../../ro-survivors-ng/src/web/pages/plaza/dialogs/towerkeeper/ui/towerkeeper.component.html) |
| `src/widgets/towerkeeper/ui/towerkeeper.component.spec.ts` | [src/web/pages/plaza/dialogs/towerkeeper/ui/towerkeeper.component.spec.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/towerkeeper/ui/towerkeeper.component.spec.ts) |
| `src/widgets/towerkeeper/ui/towerkeeper.component.ts` | [src/web/pages/plaza/dialogs/towerkeeper/ui/towerkeeper.component.ts](../../ro-survivors-ng/src/web/pages/plaza/dialogs/towerkeeper/ui/towerkeeper.component.ts) |
| `src/widgets/wiki/data/wiki-combat.data.json` | [src/web/ui/wiki/data/wiki-combat.data.json](../../ro-survivors-ng/src/web/ui/wiki/data/wiki-combat.data.json) |
| `src/widgets/wiki/data/wiki-combat.schema.json` | [src/web/ui/wiki/data/wiki-combat.schema.json](../../ro-survivors-ng/src/web/ui/wiki/data/wiki-combat.schema.json) |
| `src/widgets/wiki/data/wiki-loot.data.json` | [src/web/ui/wiki/data/wiki-loot.data.json](../../ro-survivors-ng/src/web/ui/wiki/data/wiki-loot.data.json) |
| `src/widgets/wiki/data/wiki-loot.schema.json` | [src/web/ui/wiki/data/wiki-loot.schema.json](../../ro-survivors-ng/src/web/ui/wiki/data/wiki-loot.schema.json) |
| `src/widgets/wiki/index.ts` | [src/web/ui/wiki/index.ts](../../ro-survivors-ng/src/web/ui/wiki/index.ts) |
| `src/widgets/wiki/model/wiki-combat.schema.ts` | [src/web/ui/wiki/wiki-combat.schema.ts](../../ro-survivors-ng/src/web/ui/wiki/wiki-combat.schema.ts) |
| `src/widgets/wiki/model/wiki-combat.ts` | [src/web/ui/wiki/model/wiki-combat.ts](../../ro-survivors-ng/src/web/ui/wiki/model/wiki-combat.ts) |
| `src/widgets/wiki/model/wiki-equipment-labels.ts` | [src/web/ui/wiki/model/wiki-equipment-labels.ts](../../ro-survivors-ng/src/web/ui/wiki/model/wiki-equipment-labels.ts) |
| `src/widgets/wiki/model/wiki-loot.schema.ts` | [src/web/ui/wiki/wiki-loot.schema.ts](../../ro-survivors-ng/src/web/ui/wiki/wiki-loot.schema.ts) |
| `src/widgets/wiki/model/wiki-loot.ts` | [src/web/ui/wiki/model/wiki-loot.ts](../../ro-survivors-ng/src/web/ui/wiki/model/wiki-loot.ts) |
| `src/widgets/wiki/model/wiki-presentation.ts` | [src/web/ui/wiki/model/wiki-presentation.ts](../../ro-survivors-ng/src/web/ui/wiki/model/wiki-presentation.ts) |
| `src/widgets/wiki/model/wiki-translations.ts` | [src/web/ui/wiki/model/wiki-translations.ts](../../ro-survivors-ng/src/web/ui/wiki/model/wiki-translations.ts) |
| `src/widgets/wiki/model/wiki.catalog.spec.ts` | [src/web/ui/wiki/model/wiki.catalog.spec.ts](../../ro-survivors-ng/src/web/ui/wiki/model/wiki.catalog.spec.ts) |
| `src/widgets/wiki/model/wiki.catalog.ts` | [src/web/ui/wiki/model/wiki.catalog.ts](../../ro-survivors-ng/src/web/ui/wiki/model/wiki.catalog.ts) |
| `src/widgets/wiki/ui/wiki-chart.component.css` | [src/web/ui/wiki/ui/wiki-chart.component.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-chart.component.css) |
| `src/widgets/wiki/ui/wiki-chart.component.ts` | [src/web/ui/wiki/ui/wiki-chart.component.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-chart.component.ts) |
| `src/widgets/wiki/ui/wiki-combat.component.css` | [src/web/ui/wiki/ui/wiki-combat.component.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-combat.component.css) |
| `src/widgets/wiki/ui/wiki-combat.component.html` | [src/web/ui/wiki/ui/wiki-combat.component.html](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-combat.component.html) |
| `src/widgets/wiki/ui/wiki-combat.component.ts` | [src/web/ui/wiki/ui/wiki-combat.component.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-combat.component.ts) |
| `src/widgets/wiki/ui/wiki-dialog-sections.css` | [src/web/ui/wiki/ui/wiki-dialog-sections.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-dialog-sections.css) |
| `src/widgets/wiki/ui/wiki-dialog.component.css` | [src/web/ui/wiki/ui/wiki-dialog.component.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-dialog.component.css) |
| `src/widgets/wiki/ui/wiki-dialog.component.spec.ts` | [src/web/ui/wiki/ui/wiki-dialog.component.spec.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-dialog.component.spec.ts) |
| `src/widgets/wiki/ui/wiki-dialog.component.ts` | [src/web/ui/wiki/ui/wiki-dialog.component.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-dialog.component.ts) |
| `src/widgets/wiki/ui/wiki-jobs.component.css` | [src/web/ui/wiki/ui/wiki-jobs.component.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-jobs.component.css) |
| `src/widgets/wiki/ui/wiki-jobs.component.html` | [src/web/ui/wiki/ui/wiki-jobs.component.html](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-jobs.component.html) |
| `src/widgets/wiki/ui/wiki-jobs.component.ts` | [src/web/ui/wiki/ui/wiki-jobs.component.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-jobs.component.ts) |
| `src/widgets/wiki/ui/wiki-loot.component.css` | [src/web/ui/wiki/ui/wiki-loot.component.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-loot.component.css) |
| `src/widgets/wiki/ui/wiki-loot.component.html` | [src/web/ui/wiki/ui/wiki-loot.component.html](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-loot.component.html) |
| `src/widgets/wiki/ui/wiki-loot.component.ts` | [src/web/ui/wiki/ui/wiki-loot.component.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-loot.component.ts) |
| `src/widgets/wiki/ui/wiki-reference-expanded-cards.spec.ts` | [src/web/ui/wiki/ui/wiki-reference-expanded-cards.spec.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-reference-expanded-cards.spec.ts) |
| `src/widgets/wiki/ui/wiki-reference.component.css` | [src/web/ui/wiki/ui/wiki-reference.component.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-reference.component.css) |
| `src/widgets/wiki/ui/wiki-reference.component.html` | [src/web/ui/wiki/ui/wiki-reference.component.html](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-reference.component.html) |
| `src/widgets/wiki/ui/wiki-reference.component.ts` | [src/web/ui/wiki/ui/wiki-reference.component.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-reference.component.ts) |
| `src/widgets/wiki/ui/wiki-reference.css` | [src/web/ui/wiki/ui/wiki-reference.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-reference.css) |
| `src/widgets/wiki/ui/wiki-skills.component.css` | [src/web/ui/wiki/ui/wiki-skills.component.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-skills.component.css) |
| `src/widgets/wiki/ui/wiki-skills.component.html` | [src/web/ui/wiki/ui/wiki-skills.component.html](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-skills.component.html) |
| `src/widgets/wiki/ui/wiki-skills.component.ts` | [src/web/ui/wiki/ui/wiki-skills.component.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-skills.component.ts) |
| `src/widgets/wiki/ui/wiki-slider.component.css` | [src/web/ui/wiki/ui/wiki-slider.component.css](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-slider.component.css) |
| `src/widgets/wiki/ui/wiki-slider.component.ts` | [src/web/ui/wiki/ui/wiki-slider.component.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-slider.component.ts) |
| `src/widgets/wiki/ui/wiki-sprite.component.ts` | [src/web/ui/wiki/ui/wiki-sprite.component.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-sprite.component.ts) |
| `src/widgets/wiki/ui/wiki-stage-labels.spec.ts` | [src/web/ui/wiki/ui/wiki-stage-labels.spec.ts](../../ro-survivors-ng/src/web/ui/wiki/ui/wiki-stage-labels.spec.ts) |

## 移除轉匯及重複宣告

只有轉匯的舊檔案已改由使用端直接引用下列入口。`plaza.routes.ts` 的第二份路由沒有使用端，路由統一由啟動模組組裝。

| 移除檔案 | 替代入口 |
| --- | --- |
| `src/features/character-create/model/creation.ts` | `@game/characters` |
| `src/features/difficulty/api/difficulty.repository.ts` | `@web/adapters/difficulty` |
| `src/features/loadout-presets/model/preset.rules.ts` | `@game/equipment` |
| `src/features/loadout-presets/model/preset.types.ts` | `@game/equipment` |
| `src/features/manage-cosmetics/model/paperdoll-appearance.ts` | `@web/adapters/manage-cosmetics` |
| `src/features/manage-cosmetics/model/stylist.ts` | `@web/adapters/manage-cosmetics` |
| `src/features/save-transfer/model/forge-transfer.ts` | `@game/inventory` |
| `src/features/save-transfer/model/preview.rules.ts` | `@game/inventory` |
| `src/features/save-transfer/model/transfer-save.ts` | `@web/adapters/save-transfer` |
| `src/features/talent-tree/model/tooltip-placement.ts` | `@web/ui/controls` |
| `src/pages/plaza/lib/plaza-scene.ts` | `@web/adapters/plaza` |
| `src/pages/plaza/model/armory.rules.ts` | `@game/inventory` |
| `src/pages/plaza/model/click-move.ts` | `@engine`、`@game/stages` |
| `src/pages/plaza/model/npc-registry.ts` | `@game/stages` |
| `src/pages/plaza/model/plaza-camera.ts` | `@renderer` |
| `src/pages/plaza/model/plaza-labels.ts` | `@renderer` |
| `src/pages/plaza/model/plaza-pet-patrol.ts` | `@game/stages` |
| `src/pages/plaza/model/south-gate.ts` | `@game/stages` |
| `src/pages/plaza/model/story-skip.rules.ts` | `@game/stages` |
| `src/pages/plaza/model/town-engine.ts` | `@game/stages`、`@renderer` |
| `src/pages/plaza/plaza.routes.ts` | `src/web/app/app.routes.ts` |
| `src/widgets/blacksmith/model/blacksmith-upgrade.rules.ts` | `@game/equipment` |
| `src/widgets/blacksmith/model/blacksmith.rules.ts` | `@game/equipment` |
| `src/widgets/character-panel/model/character-panel.rules.ts` | `@game/characters`、`@game/equipment` |
| `src/widgets/character-panel/model/combat-stats.ts` | `@game/stages` |
| `src/widgets/character-panel/model/gear-socket.rules.ts` | `@game/equipment` |
| `src/widgets/festival/model/rewards.ts` | `@game/stages` |
| `src/widgets/jeweler/model/jeweler.rules.ts` | `@game/equipment` |
| `src/widgets/special-dungeons/model/special-dungeons.rules.ts` | `@game/stages` |
| `src/widgets/stage-select/model/stage-select.rules.ts` | `@game/stages` |

## 其他新增或修改

下列檔案包含共用入口、建置與資料工具、主題測試、例外清單及驗證腳本。

- [docs/architecture.md](../../ro-survivors-ng/docs/architecture.md)
- [docs/data-baseline.json](../../ro-survivors-ng/docs/data-baseline.json)
- [qa/web-routes-smoke.mjs](../../ro-survivors-ng/qa/web-routes-smoke.mjs)
- [scripts/check-boundaries.mjs](../../ro-survivors-ng/scripts/check-boundaries.mjs)
- [scripts/check-data-localization.mjs](../../ro-survivors-ng/scripts/check-data-localization.mjs)
- [scripts/check-offline-api.mjs](../../ro-survivors-ng/scripts/check-offline-api.mjs)
- [scripts/check-static-data.test.mjs](../../ro-survivors-ng/scripts/check-static-data.test.mjs)
- [scripts/check-theme-contrast.test.mjs](../../ro-survivors-ng/scripts/check-theme-contrast.test.mjs)
- [scripts/combat-stats.test.mjs](../../ro-survivors-ng/scripts/combat-stats.test.mjs)
- [scripts/generate-data-schemas.mjs](../../ro-survivors-ng/scripts/generate-data-schemas.mjs)
- [scripts/ui-text-exceptions.json](../../ro-survivors-ng/scripts/ui-text-exceptions.json)
- [scripts/wiki-coverage.py](../../ro-survivors-ng/scripts/wiki-coverage.py)
- [scripts/write-build-info.mjs](../../ro-survivors-ng/scripts/write-build-info.mjs)
- [src/shared/ui/index.ts](../../ro-survivors-ng/src/shared/ui/index.ts)
- [src/styles.css](../../ro-survivors-ng/src/styles.css)
- [src/web/styles.css](../../ro-survivors-ng/src/web/styles.css)
- [src/web/ui/controls/index.ts](../../ro-survivors-ng/src/web/ui/controls/index.ts)

## 計畫與驗收文件

- [PLAN.md](PLAN.md)
- [TASK.md](TASK.md)
- [MIGRATION.md](MIGRATION.md)
- [WEB.md](WEB.md)
- [TOOLS.md](TOOLS.md)
- [T44.md](T44.md)
- [T44-FILES.md](T44-FILES.md)
