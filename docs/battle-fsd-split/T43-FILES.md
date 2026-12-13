# T43 逐檔對照

路徑以 `ro-survivors-ng/` 為根目錄。此表只列 [T43](T43.md) 的修改。

## 搬移與移除

| 原路徑 | 目前位置 |
| --- | --- |
| `src/features/training-tools/index.ts` | `src/web/ui/training-tools/index.ts` |
| `src/features/training-tools/model/training-tools.ts` | 移除轉匯。使用 `@game/stages`。 |
| `src/features/training-tools/ui/training-tools.component.html` | `src/web/ui/training-tools/ui/training-tools.component.html` |
| `src/features/training-tools/ui/training-tools.component.scss` | `src/web/ui/training-tools/ui/training-tools.component.scss` |
| `src/features/training-tools/ui/training-tools.component.ts` | `src/web/ui/training-tools/ui/training-tools.component.ts` |
| `src/pages/training-ground/api/read-practice-config.ts` | `src/web/pages/training-ground/api/read-practice-config.ts` |
| `src/pages/training-ground/model/practice-config.ts` | 移除轉匯。使用 `@game/stages`。 |
| `src/pages/training-ground/model/training-page-options.ts` | `src/web/pages/training-ground/model/training-page-options.ts` |
| `src/pages/training-ground/ui/training-ground.page.html` | `src/web/pages/training-ground/ui/training-ground.page.html` |
| `src/pages/training-ground/ui/training-ground.page.scss` | `src/web/pages/training-ground/ui/training-ground.page.scss` |
| `src/pages/training-ground/ui/training-ground.page.spec.ts` | `src/web/pages/training-ground/ui/training-ground.page.spec.ts` |
| `src/pages/training-ground/ui/training-ground.page.ts` | `src/web/pages/training-ground/ui/training-ground.page.ts` |
| `src/web/pages/battle/model/battle-view-context.ts` | `src/web/ui/arena-panels/model/battle-view-context.ts` |
| `src/web/pages/battle/model/gear-effects/gear-effect-hud.spec.ts` | `src/web/ui/arena-panels/model/gear-effects/gear-effect-hud.spec.ts` |
| `src/web/pages/battle/model/gear-effects/gear-effect-hud.ts` | `src/web/ui/arena-panels/model/gear-effects/gear-effect-hud.ts` |
| `src/web/pages/battle/model/hud/area-and-bosses.spec.ts` | `src/web/ui/arena-panels/model/hud/area-and-bosses.spec.ts` |
| `src/web/pages/battle/model/hud/area-and-bosses.ts` | `src/web/ui/arena-panels/model/hud/area-and-bosses.ts` |
| `src/web/pages/battle/model/hud/battle-hud.ts` | `src/web/ui/arena-panels/model/hud/battle-hud.ts` |
| `src/web/pages/battle/model/hud/live-dps.ts` | `src/web/ui/arena-panels/model/hud/live-dps.ts` |
| `src/web/pages/battle/model/hud/run-item-hud.spec.ts` | `src/web/ui/arena-panels/model/hud/run-item-hud.spec.ts` |
| `src/web/pages/battle/model/hud/run-item-hud.ts` | `src/web/ui/arena-panels/model/hud/run-item-hud.ts` |
| `src/web/pages/battle/model/hud/skill-tooltip.ts` | `src/web/ui/arena-panels/model/hud/skill-tooltip.ts` |
| `src/web/pages/battle/model/minimap.rules.spec.ts` | `src/web/ui/arena-panels/model/minimap.rules.spec.ts` |
| `src/web/pages/battle/model/minimap.rules.ts` | `src/web/ui/arena-panels/model/minimap.rules.ts` |
| `src/web/pages/battle/model/player-status-hud.spec.ts` | `src/web/ui/arena-panels/model/player-status-hud.spec.ts` |
| `src/web/pages/battle/model/player-status-hud.ts` | `src/web/ui/arena-panels/model/player-status-hud.ts` |
| `src/web/pages/battle/model/progression/upgrade-text.spec.ts` | `src/web/ui/arena-panels/model/progression/upgrade-text.spec.ts` |
| `src/web/pages/battle/model/progression/upgrade-text.ts` | `src/web/ui/arena-panels/model/progression/upgrade-text.ts` |
| `src/web/pages/battle/model/stats/attack-speed.ts` | `src/web/ui/arena-panels/model/stats/attack-speed.ts` |
| `src/web/pages/battle/model/stats/stat-window.ts` | `src/web/ui/arena-panels/model/stats/stat-window.ts` |
| `src/web/pages/battle/model/testing/battle-manifest.ts` | `src/web/ui/arena-panels/model/testing/battle-manifest.ts` |

## 新增

- [src/game/modes/training/practice-controls.ts](../../ro-survivors-ng/src/game/modes/training/practice-controls.ts)
- [src/game/modes/training/practice-targets.ts](../../ro-survivors-ng/src/game/modes/training/practice-targets.ts)
- [src/web/pages/training-ground/index.ts](../../ro-survivors-ng/src/web/pages/training-ground/index.ts)
- [src/web/ui/arena-panels/index.ts](../../ro-survivors-ng/src/web/ui/arena-panels/index.ts)
- [src/web/ui/arena-panels/model/arena-panel-clock.ts](../../ro-survivors-ng/src/web/ui/arena-panels/model/arena-panel-clock.ts)
- [src/web/ui/arena-panels/testing.ts](../../ro-survivors-ng/src/web/ui/arena-panels/testing.ts)

## 修改

- [docs/architecture.md](../../ro-survivors-ng/docs/architecture.md)
- [public/locales/en-us/training.json](../../ro-survivors-ng/public/locales/en-us/training.json)
- [public/locales/es-es/training.json](../../ro-survivors-ng/public/locales/es-es/training.json)
- [public/locales/ja-jp/training.json](../../ro-survivors-ng/public/locales/ja-jp/training.json)
- [public/locales/pt-br/training.json](../../ro-survivors-ng/public/locales/pt-br/training.json)
- [public/locales/zh-tw/training.json](../../ro-survivors-ng/public/locales/zh-tw/training.json)
- [qa/battle-modes-smoke.mjs](../../ro-survivors-ng/qa/battle-modes-smoke.mjs)
- [scripts/check-boundaries.mjs](../../ro-survivors-ng/scripts/check-boundaries.mjs)
- [scripts/check-static-data.test.mjs](../../ro-survivors-ng/scripts/check-static-data.test.mjs)
- [scripts/combat-stats.test.mjs](../../ro-survivors-ng/scripts/combat-stats.test.mjs)
- [src/game/modes/expedition/start.ts](../../ro-survivors-ng/src/game/modes/expedition/start.ts)
- [src/game/modes/index.ts](../../ro-survivors-ng/src/game/modes/index.ts)
- [src/game/modes/run-modes.spec.ts](../../ro-survivors-ng/src/game/modes/run-modes.spec.ts)
- [src/game/modes/training/practice-config.ts](../../ro-survivors-ng/src/game/modes/training/practice-config.ts)
- [src/game/runtime/battle-init.ts](../../ro-survivors-ng/src/game/runtime/battle-init.ts)
- [src/game/runtime/battle-initialization.ts](../../ro-survivors-ng/src/game/runtime/battle-initialization.ts)
- [src/game/runtime/battle-monster-death.ts](../../ro-survivors-ng/src/game/runtime/battle-monster-death.ts)
- [src/game/runtime/battle-runtime-state.ts](../../ro-survivors-ng/src/game/runtime/battle-runtime-state.ts)
- [src/game/runtime/battle-state-view.ts](../../ro-survivors-ng/src/game/runtime/battle-state-view.ts)
- [src/game/runtime/battle-step.ts](../../ro-survivors-ng/src/game/runtime/battle-step.ts)
- [src/game/runtime/simulator.ts](../../ro-survivors-ng/src/game/runtime/simulator.ts)
- [src/pages/training-ground/index.ts](../../ro-survivors-ng/src/pages/training-ground/index.ts)
- [src/web/adapters/battle/battle-arena-session.ts](../../ro-survivors-ng/src/web/adapters/battle/battle-arena-session.ts)
- [src/web/adapters/battle/battle-checkpoint.integration.spec.ts](../../ro-survivors-ng/src/web/adapters/battle/battle-checkpoint.integration.spec.ts)
- [src/web/adapters/battle/battle-session-host.ts](../../ro-survivors-ng/src/web/adapters/battle/battle-session-host.ts)
- [src/web/adapters/battle/lib/battle-visuals.ts](../../ro-survivors-ng/src/web/adapters/battle/lib/battle-visuals.ts)
- [src/web/pages/battle/model/battle-page.rules.spec.ts](../../ro-survivors-ng/src/web/pages/battle/model/battle-page.rules.spec.ts)
- [src/web/pages/battle/model/battle-page.rules.ts](../../ro-survivors-ng/src/web/pages/battle/model/battle-page.rules.ts)
- [src/web/pages/battle/model/expanded-e4-and-cards.integration.spec.ts](../../ro-survivors-ng/src/web/pages/battle/model/expanded-e4-and-cards.integration.spec.ts)
- [src/web/pages/battle/model/loot/drop-reveal.spec.ts](../../ro-survivors-ng/src/web/pages/battle/model/loot/drop-reveal.spec.ts)
- [src/web/pages/battle/model/loot/summary-loot.spec.ts](../../ro-survivors-ng/src/web/pages/battle/model/loot/summary-loot.spec.ts)
- [src/web/pages/battle/model/progression/chest-slots.rules.ts](../../ro-survivors-ng/src/web/pages/battle/model/progression/chest-slots.rules.ts)
- [src/web/pages/battle/model/progression/picker-view.ts](../../ro-survivors-ng/src/web/pages/battle/model/progression/picker-view.ts)
- [src/web/pages/battle/model/skill-damage-upgrade.spec.ts](../../ro-survivors-ng/src/web/pages/battle/model/skill-damage-upgrade.spec.ts)
- [src/web/pages/battle/model/skills/skill-deity-effects.integration.spec.ts](../../ro-survivors-ng/src/web/pages/battle/model/skills/skill-deity-effects.integration.spec.ts)
- [src/web/pages/battle/model/summary/summary-view.ts](../../ro-survivors-ng/src/web/pages/battle/model/summary/summary-view.ts)
- [src/web/pages/battle/model/upgrade-history-merge.spec.ts](../../ro-survivors-ng/src/web/pages/battle/model/upgrade-history-merge.spec.ts)
- [src/web/pages/battle/model/wave41-mechanics.integration.spec.ts](../../ro-survivors-ng/src/web/pages/battle/model/wave41-mechanics.integration.spec.ts)
- [src/web/pages/battle/ui/battle-pause.spec.ts](../../ro-survivors-ng/src/web/pages/battle/ui/battle-pause.spec.ts)
- [src/web/pages/battle/ui/battle.page.ts](../../ro-survivors-ng/src/web/pages/battle/ui/battle.page.ts)

## 專案文件

- [PLAN.md](PLAN.md)
- [TASK.md](TASK.md)
- [MIGRATION.md](MIGRATION.md)
- [WEB.md](WEB.md)
- [T43.md](T43.md)
- [T43-FILES.md](T43-FILES.md)
- [訓練場計畫](../training-ground/PLAN.md)
