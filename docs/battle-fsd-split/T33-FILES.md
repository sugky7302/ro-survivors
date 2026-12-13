# T33 戰鬥原始碼逐檔對照

[回到 T33 報告](T33.md)。左欄相對於 `src/widgets/battle-arena/`。右欄相對於 `src/game/`。共 262 個來源檔，包含 85 個測試檔及兩份標籤資料。

## 狀態與操作

原 `model/battle-state.ts` 依用途拆開。各子系統直接引用所需型別。

- [`bosses/telegraph.ts`](../../ro-survivors-ng/src/game/bosses/telegraph.ts)
- [`characters/player-state.ts`](../../ro-survivors-ng/src/game/characters/player-state.ts)
- [`combat/area-state.ts`](../../ro-survivors-ng/src/game/combat/area-state.ts)
- [`combat/combo-state.ts`](../../ro-survivors-ng/src/game/combat/combo-state.ts)
- [`loot/pickup-state.ts`](../../ro-survivors-ng/src/game/loot/pickup-state.ts)
- [`modes/endless-tower/endless-state.ts`](../../ro-survivors-ng/src/game/modes/endless-tower/endless-state.ts)
- [`monsters/monster-state.ts`](../../ro-survivors-ng/src/game/monsters/monster-state.ts)
- [`pets/pet-state.ts`](../../ro-survivors-ng/src/game/pets/pet-state.ts)
- [`progression/picker-state.ts`](../../ro-survivors-ng/src/game/progression/picker-state.ts)
- [`runtime/battle-init.ts`](../../ro-survivors-ng/src/game/runtime/battle-init.ts)
- [`runtime/battle-state.ts`](../../ro-survivors-ng/src/game/runtime/battle-state.ts)
- [`runtime/battle-summary.ts`](../../ro-survivors-ng/src/game/runtime/battle-summary.ts)
- [`runtime/simulator.ts`](../../ro-survivors-ng/src/game/runtime/simulator.ts)
- [`skills/skill-state.ts`](../../ro-survivors-ng/src/game/skills/skill-state.ts)
- [`spawning/wave-state.ts`](../../ro-survivors-ng/src/game/spawning/wave-state.ts)

## model

| 原路徑 | 遊戲核心 |
| --- | --- |
| `model/affix-slot-drop.integration.spec.ts` | [`loot/affix-slot-drop.integration.spec.ts`](../../ro-survivors-ng/src/game/loot/affix-slot-drop.integration.spec.ts) |
| `model/affix-tier-drop.integration.spec.ts` | [`loot/affix-tier-drop.integration.spec.ts`](../../ro-survivors-ng/src/game/loot/affix-tier-drop.integration.spec.ts) |
| `model/battle-hooks-behaviors.integration.spec.ts` | [`runtime/battle-hooks-behaviors.integration.spec.ts`](../../ro-survivors-ng/src/game/runtime/battle-hooks-behaviors.integration.spec.ts) |
| `model/battle-skill-audio.spec.ts` | [`skills/battle-skill-audio.spec.ts`](../../ro-survivors-ng/src/game/skills/battle-skill-audio.spec.ts) |
| `model/battle-skill-audio.ts` | [`skills/battle-skill-audio.ts`](../../ro-survivors-ng/src/game/skills/battle-skill-audio.ts) |
| `model/battle-state.ts` | [`runtime/battle-state.ts`](../../ro-survivors-ng/src/game/runtime/battle-state.ts)。其他欄位見[狀態與操作](#狀態與操作)。 |
| `model/boss-attacks.integration.spec.ts` | [`bosses/boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/boss-attacks.integration.spec.ts) |
| `model/boss-gear-drop.integration.spec.ts` | [`loot/boss-gear-drop.integration.spec.ts`](../../ro-survivors-ng/src/game/loot/boss-gear-drop.integration.spec.ts) |
| `model/boss-runtime/behavior-tree.spec.ts` | [`bosses/behavior-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/behavior-tree.spec.ts) |
| `model/boss-runtime/behavior-tree.ts` | [`bosses/behavior-tree.ts`](../../ro-survivors-ng/src/game/bosses/behavior-tree.ts) |
| `model/boss-runtime/boss-atom-executor.ts` | [`bosses/boss-atom-executor.ts`](../../ro-survivors-ng/src/game/bosses/boss-atom-executor.ts) |
| `model/boss-runtime/boss-atom-queue.ts` | [`bosses/boss-atom-queue.ts`](../../ro-survivors-ng/src/game/bosses/boss-atom-queue.ts) |
| `model/boss-runtime/boss-tree-snapshot.ts` | [`bosses/boss-tree-snapshot.ts`](../../ro-survivors-ng/src/game/bosses/boss-tree-snapshot.ts) |
| `model/boss-runtime/cast.ts` | [`bosses/cast.ts`](../../ro-survivors-ng/src/game/bosses/cast.ts) |
| `model/boss-runtime/catalog.ts` | [`bosses/catalog.ts`](../../ro-survivors-ng/src/game/bosses/catalog.ts) |
| `model/boss-runtime/controller.spec.ts` | [`bosses/controller.spec.ts`](../../ro-survivors-ng/src/game/bosses/controller.spec.ts) |
| `model/boss-runtime/controller.ts` | [`bosses/controller.ts`](../../ro-survivors-ng/src/game/bosses/controller.ts) |
| `model/boss-runtime/encounter-script-tree.spec.ts` | [`bosses/encounter-script-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/encounter-script-tree.spec.ts) |
| `model/boss-runtime/field-encounter-atoms.ts` | `bosses/field-encounter-atoms.ts` 已由 [T39.3 共用動作與版本 1 轉換](T39-FIELD.md) 取代 |
| `model/boss-runtime/field-encounter-queue.ts` | `bosses/field-encounter-queue.ts` 已由 [T39.3 共用動作與版本 1 轉換](T39-FIELD.md) 取代 |
| `model/boss-runtime/field-encounter-tree.spec.ts` | [`bosses/field-encounter-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/field-encounter-tree.spec.ts) |
| `model/boss-runtime/geometry.spec.ts` | [`bosses/geometry.spec.ts`](../../ro-survivors-ng/src/game/bosses/geometry.spec.ts) |
| `model/boss-runtime/geometry.ts` | [`bosses/geometry.ts`](../../ro-survivors-ng/src/game/bosses/geometry.ts) |
| `model/boss-runtime/goblin-attacks.ts` | [`bosses/goblin-attacks.ts`](../../ro-survivors-ng/src/game/bosses/goblin-attacks.ts) |
| `model/boss-runtime/goblin-encounter-atoms.ts` | [`bosses/atoms/siege.ts`](../../ro-survivors-ng/src/game/bosses/atoms/siege.ts) |
| `model/boss-runtime/goblin-encounter-queue.ts` | [`bosses/goblin-encounter-queue.ts`](../../ro-survivors-ng/src/game/bosses/goblin-encounter-queue.ts) |
| `model/boss-runtime/goblin-encounter-runtime.ts` | [`bosses/goblin-encounter-runtime.ts`](../../ro-survivors-ng/src/game/bosses/goblin-encounter-runtime.ts) |
| `model/boss-runtime/goblin-encounter-tree.spec.ts` | [`bosses/goblin-encounter-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/goblin-encounter-tree.spec.ts) |
| `model/boss-runtime/jump-boss-tree.spec.ts` | [`bosses/jump-boss-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/jump-boss-tree.spec.ts) |
| `model/boss-runtime/kobold-encounter-atoms.ts` | [`bosses/atoms/formation.ts`](../../ro-survivors-ng/src/game/bosses/atoms/formation.ts) |
| `model/boss-runtime/kobold-encounter-queue.ts` | [`bosses/kobold-encounter-queue.ts`](../../ro-survivors-ng/src/game/bosses/kobold-encounter-queue.ts) |
| `model/boss-runtime/kobold-encounter-runtime.ts` | [`bosses/kobold-encounter-runtime.ts`](../../ro-survivors-ng/src/game/bosses/kobold-encounter-runtime.ts) |
| `model/boss-runtime/kobold-encounter-tree.spec.ts` | [`bosses/kobold-encounter-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/kobold-encounter-tree.spec.ts) |
| `model/boss-runtime/label.ts` | [`bosses/label.ts`](../../ro-survivors-ng/src/game/bosses/label.ts) |
| `model/boss-runtime/lake-encounter-atoms.ts` | `bosses/lake-encounter-atoms.ts` 已由 [T39.3 湖面招式](T39-BACSOJIN.md) 取代 |
| `model/boss-runtime/moon-bell.ts` | [`bosses/moon-bell.ts`](../../ro-survivors-ng/src/game/bosses/moon-bell.ts) |
| `model/boss-runtime/phase-two-atoms.ts` | [`bosses/phase-two-atoms.ts`](../../ro-survivors-ng/src/game/bosses/phase-two-atoms.ts) |
| `model/boss-runtime/phase-two-tree.spec.ts` | [`bosses/phase-two-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/phase-two-tree.spec.ts) |
| `model/boss-runtime/pyramid-encounter-atoms.ts` | `bosses/pyramid-encounter-atoms.ts` 已由 [T39.3 共用動作與首領資料](T39-PYRAMID.md) 取代 |
| `model/boss-runtime/pyramid-encounter-queue.ts` | [`bosses/pyramid-encounter-queue.ts`](../../ro-survivors-ng/src/game/bosses/pyramid-encounter-queue.ts) |
| `model/boss-runtime/sea-fox-tree.spec.ts` | [`bosses/sea-fox-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/sea-fox-tree.spec.ts) |
| `model/boss-runtime/strouf-tree.spec.ts` | [`bosses/strouf-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/strouf-tree.spec.ts) |
| `model/boss-runtime/upstream-boss-attacks.spec.ts` | [`bosses/upstream-boss-attacks.spec.ts`](../../ro-survivors-ng/src/game/bosses/upstream-boss-attacks.spec.ts) |
| `model/boss-runtime/workshop-encounter-atoms.ts` | `bosses/workshop-encounter-atoms.ts` 已由 [T39.3 共用動作與舊檔轉換](T39-WORKSHOP.md) 取代 |
| `model/boss-runtime/workshop-encounter-queue.ts` | `bosses/workshop-encounter-queue.ts` 已由 [T39.3 共用動作與舊檔轉換](T39-WORKSHOP.md) 取代 |
| `model/boss-runtime/workshop-encounter-tree.spec.ts` | [`bosses/workshop-encounter-tree.spec.ts`](../../ro-survivors-ng/src/game/bosses/workshop-encounter-tree.spec.ts) |
| `model/bundle-acceptance.integration.spec.ts` | [`runtime/bundle-acceptance.integration.spec.ts`](../../ro-survivors-ng/src/game/runtime/bundle-acceptance.integration.spec.ts) |
| `model/byalan-boss-attacks.integration.spec.ts` | [`bosses/byalan-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/byalan-boss-attacks.integration.spec.ts) |
| `model/combat/cluster-targeting.spec.ts` | [`combat/cluster-targeting.spec.ts`](../../ro-survivors-ng/src/game/combat/cluster-targeting.spec.ts) |
| `model/combat/cluster-targeting.ts` | [`combat/cluster-targeting.ts`](../../ro-survivors-ng/src/game/combat/cluster-targeting.ts) |
| `model/combat/combo-system.ts` | [`combat/combo-system.ts`](../../ro-survivors-ng/src/game/combat/combo-system.ts) |
| `model/combat/damage-pipeline.spec.ts` | [`combat/damage-pipeline.spec.ts`](../../ro-survivors-ng/src/game/combat/damage-pipeline.spec.ts) |
| `model/combat/incoming-damage-log.ts` | [`combat/incoming-damage-log.ts`](../../ro-survivors-ng/src/game/combat/incoming-damage-log.ts) |
| `model/combat/target-priority.integration.spec.ts` | [`combat/target-priority.integration.spec.ts`](../../ro-survivors-ng/src/game/combat/target-priority.integration.spec.ts) |
| `model/combat/target-priority.ts` | [`combat/target-priority.ts`](../../ro-survivors-ng/src/game/combat/target-priority.ts) |
| `model/combat-overflow.integration.spec.ts` | [`runtime/combat-overflow.integration.spec.ts`](../../ro-survivors-ng/src/game/runtime/combat-overflow.integration.spec.ts) |
| `model/endless-tower.ts` | [`modes/endless-tower/endless-tower.ts`](../../ro-survivors-ng/src/game/modes/endless-tower/endless-tower.ts) |
| `model/field-boss-encounters.integration.spec.ts` | [`bosses/field-boss-encounters.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/field-boss-encounters.integration.spec.ts) |
| `model/forge-skill-budget.spec.ts` | [`equipment/forge-skill-budget.spec.ts`](../../ro-survivors-ng/src/game/equipment/forge-skill-budget.spec.ts) |
| `model/forge-skill-budget.ts` | [`equipment/forge-skill-budget.ts`](../../ro-survivors-ng/src/game/equipment/forge-skill-budget.ts) |
| `model/gear-effects/gear-effect-runtime.spec.ts` | [`equipment/gear-effects/gear-effect-runtime.spec.ts`](../../ro-survivors-ng/src/game/equipment/gear-effects/gear-effect-runtime.spec.ts) |
| `model/gear-effects/gear-effect-runtime.ts` | [`equipment/gear-effects/gear-effect-runtime.ts`](../../ro-survivors-ng/src/game/equipment/gear-effects/gear-effect-runtime.ts) |
| `model/gear-effects/gear-effect-state.ts` | [`equipment/gear-effects/gear-effect-state.ts`](../../ro-survivors-ng/src/game/equipment/gear-effects/gear-effect-state.ts) |
| `model/geffen-boss-attacks.integration.spec.ts` | [`bosses/geffen-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/geffen-boss-attacks.integration.spec.ts) |
| `model/goblin-boss-attacks.integration.spec.ts` | [`bosses/goblin-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/goblin-boss-attacks.integration.spec.ts) |
| `model/loot/gear-effects-drop.spec.ts` | [`loot/gear-effects-drop.spec.ts`](../../ro-survivors-ng/src/game/loot/gear-effects-drop.spec.ts) |
| `model/loot/loot-system.spec.ts` | [`loot/loot-system.spec.ts`](../../ro-survivors-ng/src/game/loot/loot-system.spec.ts) |
| `model/loot/loot-system.ts` | [`loot/loot-system.ts`](../../ro-survivors-ng/src/game/loot/loot-system.ts) |
| `model/louyang-boss-attacks.integration.spec.ts` | [`bosses/louyang-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/louyang-boss-attacks.integration.spec.ts) |
| `model/mob-scaling.spec.ts` | [`spawning/mob-scaling.spec.ts`](../../ro-survivors-ng/src/game/spawning/mob-scaling.spec.ts) |
| `model/monster-attributes-parity.spec.ts` | [`spawning/monster-attributes-parity.spec.ts`](../../ro-survivors-ng/src/game/spawning/monster-attributes-parity.spec.ts) |
| `model/monster-chase.integration.spec.ts` | [`spawning/monster-chase.integration.spec.ts`](../../ro-survivors-ng/src/game/spawning/monster-chase.integration.spec.ts) |
| `model/multi-hit-death.integration.spec.ts` | [`combat/multi-hit-death.integration.spec.ts`](../../ro-survivors-ng/src/game/combat/multi-hit-death.integration.spec.ts) |
| `model/mvp-boss-attacks.integration.spec.ts` | [`bosses/mvp-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/mvp-boss-attacks.integration.spec.ts) |
| `model/native-encounter.spec.ts` | [`spawning/native-encounter.spec.ts`](../../ro-survivors-ng/src/game/spawning/native-encounter.spec.ts) |
| `model/payon-boss-attacks.integration.spec.ts` | [`bosses/payon-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/payon-boss-attacks.integration.spec.ts) |
| `model/payon-cave-boss-attacks.integration.spec.ts` | [`bosses/payon-cave-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/payon-cave-boss-attacks.integration.spec.ts) |
| `model/pet-training.integration.spec.ts` | [`pets/pet-training.integration.spec.ts`](../../ro-survivors-ng/src/game/pets/pet-training.integration.spec.ts) |
| `model/picker-controller.spec.ts` | [`progression/picker-controller.spec.ts`](../../ro-survivors-ng/src/game/progression/picker-controller.spec.ts) |
| `model/picker-job-lineage.spec.ts` | [`progression/picker-job-lineage.spec.ts`](../../ro-survivors-ng/src/game/progression/picker-job-lineage.spec.ts) |
| `model/picker-passive-lines.spec.ts` | [`progression/picker-passive-lines.spec.ts`](../../ro-survivors-ng/src/game/progression/picker-passive-lines.spec.ts) |
| `model/pickup-loot.integration.spec.ts` | [`loot/pickup-loot.integration.spec.ts`](../../ro-survivors-ng/src/game/loot/pickup-loot.integration.spec.ts) |
| `model/player/battle-pet.ts` | [`pets/battle-pet.ts`](../../ro-survivors-ng/src/game/pets/battle-pet.ts) |
| `model/player/falcon-timing.ts` | [`skills/falcon-timing.ts`](../../ro-survivors-ng/src/game/skills/falcon-timing.ts) |
| `model/player/pet-speech.spec.ts` | [`pets/pet-speech.spec.ts`](../../ro-survivors-ng/src/game/pets/pet-speech.spec.ts) |
| `model/player/pet-speech.ts` | [`pets/pet-speech.ts`](../../ro-survivors-ng/src/game/pets/pet-speech.ts) |
| `model/player/talent-hooks.spec.ts` | [`talents/talent-hooks.spec.ts`](../../ro-survivors-ng/src/game/talents/talent-hooks.spec.ts) |
| `model/player/talent-hooks.ts` | [`talents/talent-hooks.ts`](../../ro-survivors-ng/src/game/talents/talent-hooks.ts) |
| `model/progression/level-up-options.ts` | [`progression/level-up-options.ts`](../../ro-survivors-ng/src/game/progression/level-up-options.ts) |
| `model/progression/picker-system.ts` | [`progression/picker-system.ts`](../../ro-survivors-ng/src/game/progression/picker-system.ts) |
| `model/progression/run-picker-snapshot.spec.ts` | [`progression/run-picker-snapshot.spec.ts`](../../ro-survivors-ng/src/game/progression/run-picker-snapshot.spec.ts) |
| `model/progression/run-picker-snapshot.ts` | [`progression/run-picker-snapshot.ts`](../../ro-survivors-ng/src/game/progression/run-picker-snapshot.ts) |
| `model/projectile-targets.spec.ts` | [`combat/projectile-targets.spec.ts`](../../ro-survivors-ng/src/game/combat/projectile-targets.spec.ts) |
| `model/pyramid-boss-attacks.integration.spec.ts` | [`bosses/pyramid-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/pyramid-boss-attacks.integration.spec.ts) |
| `model/pyramid-snapshot.ts` | [`saves/run-session/pyramid-snapshot.ts`](../../ro-survivors-ng/src/game/saves/run-session/pyramid-snapshot.ts) |
| `model/sewer-boss-attacks.integration.spec.ts` | [`bosses/sewer-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/sewer-boss-attacks.integration.spec.ts) |
| `model/sfx.spec.ts` | [`runtime/sfx.spec.ts`](../../ro-survivors-ng/src/game/runtime/sfx.spec.ts) |
| `model/simulation/battle-atom-restore.ts` | [`runtime/battle-atom-restore.ts`](../../ro-survivors-ng/src/game/runtime/battle-atom-restore.ts) |
| `model/simulation/battle-buffs.ts` | [`runtime/battle-buffs.ts`](../../ro-survivors-ng/src/game/runtime/battle-buffs.ts) |
| `model/simulation/battle-deity-effects.ts` | [`runtime/battle-deity-effects.ts`](../../ro-survivors-ng/src/game/runtime/battle-deity-effects.ts) |
| `model/simulation/battle-endless.ts` | [`runtime/battle-endless.ts`](../../ro-survivors-ng/src/game/runtime/battle-endless.ts) |
| `model/simulation/battle-finish.ts` | [`runtime/battle-finish.ts`](../../ro-survivors-ng/src/game/runtime/battle-finish.ts) |
| `model/simulation/battle-fixed-step.ts` | [`runtime/battle-fixed-step.ts`](../../ro-survivors-ng/src/game/runtime/battle-fixed-step.ts) |
| `model/simulation/battle-initialization.ts` | [`runtime/battle-initialization.ts`](../../ro-survivors-ng/src/game/runtime/battle-initialization.ts) |
| `model/simulation/battle-monster-damage.ts` | [`runtime/battle-monster-damage.ts`](../../ro-survivors-ng/src/game/runtime/battle-monster-damage.ts) |
| `model/simulation/battle-monster-death.ts` | [`runtime/battle-monster-death.ts`](../../ro-survivors-ng/src/game/runtime/battle-monster-death.ts) |
| `model/simulation/battle-monsters.ts` | [`runtime/battle-monsters.ts`](../../ro-survivors-ng/src/game/runtime/battle-monsters.ts) |
| `model/simulation/battle-picker-actions.ts` | [`runtime/battle-picker-actions.ts`](../../ro-survivors-ng/src/game/runtime/battle-picker-actions.ts) |
| `model/simulation/battle-picker-rolls.ts` | [`runtime/battle-picker-rolls.ts`](../../ro-survivors-ng/src/game/runtime/battle-picker-rolls.ts) |
| `model/simulation/battle-pickup-collection.ts` | [`runtime/battle-pickup-collection.ts`](../../ro-survivors-ng/src/game/runtime/battle-pickup-collection.ts) |
| `model/simulation/battle-player-damage.ts` | [`runtime/battle-player-damage.ts`](../../ro-survivors-ng/src/game/runtime/battle-player-damage.ts) |
| `model/simulation/battle-player-motion.ts` | [`runtime/battle-player-motion.ts`](../../ro-survivors-ng/src/game/runtime/battle-player-motion.ts) |
| `model/simulation/battle-player-statuses.ts` | [`runtime/battle-player-statuses.ts`](../../ro-survivors-ng/src/game/runtime/battle-player-statuses.ts) |
| `model/simulation/battle-projectiles.ts` | [`runtime/battle-projectiles.ts`](../../ro-survivors-ng/src/game/runtime/battle-projectiles.ts) |
| `model/simulation/battle-run-controls.ts` | [`runtime/battle-run-controls.ts`](../../ro-survivors-ng/src/game/runtime/battle-run-controls.ts) |
| `model/simulation/battle-run-items.ts` | [`runtime/battle-run-items.ts`](../../ro-survivors-ng/src/game/runtime/battle-run-items.ts) |
| `model/simulation/battle-runtime-state.ts` | [`runtime/battle-runtime-state.ts`](../../ro-survivors-ng/src/game/runtime/battle-runtime-state.ts) |
| `model/simulation/battle-simulation-context.ts` | [`runtime/battle-simulation-context.ts`](../../ro-survivors-ng/src/game/runtime/battle-simulation-context.ts) |
| `model/simulation/battle-simulator.spec.ts` | [`runtime/battle-simulator.spec.ts`](../../ro-survivors-ng/src/game/runtime/battle-simulator.spec.ts) |
| `model/simulation/battle-simulator.ts` | [`runtime/battle-simulator.ts`](../../ro-survivors-ng/src/game/runtime/battle-simulator.ts) |
| `model/simulation/battle-skill-host.ts` | [`runtime/battle-skill-host.ts`](../../ro-survivors-ng/src/game/runtime/battle-skill-host.ts) |
| `model/simulation/battle-snapshot-restore.ts` | [`runtime/battle-snapshot-restore.ts`](../../ro-survivors-ng/src/game/runtime/battle-snapshot-restore.ts) |
| `model/simulation/battle-snapshot-write.ts` | [`runtime/battle-snapshot-write.ts`](../../ro-survivors-ng/src/game/runtime/battle-snapshot-write.ts) |
| `model/simulation/battle-stat-projection.ts` | [`runtime/battle-stat-projection.ts`](../../ro-survivors-ng/src/game/runtime/battle-stat-projection.ts) |
| `model/simulation/battle-state-view.ts` | [`runtime/battle-state-view.ts`](../../ro-survivors-ng/src/game/runtime/battle-state-view.ts) |
| `model/simulation/battle-step.ts` | [`runtime/battle-step.ts`](../../ro-survivors-ng/src/game/runtime/battle-step.ts) |
| `model/simulation/battle-story-actions.ts` | [`runtime/battle-story-actions.ts`](../../ro-survivors-ng/src/game/runtime/battle-story-actions.ts) |
| `model/simulation/battle-talent-effects.ts` | [`runtime/battle-talent-effects.ts`](../../ro-survivors-ng/src/game/runtime/battle-talent-effects.ts) |
| `model/simulation/battle-targeting.ts` | [`runtime/battle-targeting.ts`](../../ro-survivors-ng/src/game/runtime/battle-targeting.ts) |
| `model/simulation/battle-test-actions.ts` | [`runtime/battle-test-actions.ts`](../../ro-survivors-ng/src/game/runtime/battle-test-actions.ts) |
| `model/simulation/battle-vending.ts` | [`runtime/battle-vending.ts`](../../ro-survivors-ng/src/game/runtime/battle-vending.ts) |
| `model/simulation/battle-zones.ts` | [`runtime/battle-zones.ts`](../../ro-survivors-ng/src/game/runtime/battle-zones.ts) |
| `model/skill-atoms.integration.spec.ts` | [`skills/skill-atoms.integration.spec.ts`](../../ro-survivors-ng/src/game/skills/skill-atoms.integration.spec.ts) |
| `model/skill-closure-audio.integration.spec.ts` | [`skills/skill-closure-audio.integration.spec.ts`](../../ro-survivors-ng/src/game/skills/skill-closure-audio.integration.spec.ts) |
| `model/skill-cooldown-range.spec.ts` | [`skills/skill-cooldown-range.spec.ts`](../../ro-survivors-ng/src/game/skills/skill-cooldown-range.spec.ts) |
| `model/skill-impact-timing.integration.spec.ts` | [`skills/skill-impact-timing.integration.spec.ts`](../../ro-survivors-ng/src/game/skills/skill-impact-timing.integration.spec.ts) |
| `model/skill-levels.integration.spec.ts` | [`skills/skill-levels.integration.spec.ts`](../../ro-survivors-ng/src/game/skills/skill-levels.integration.spec.ts) |
| `model/skill-wiki-targets.spec.ts` | [`skills/skill-wiki-targets.spec.ts`](../../ro-survivors-ng/src/game/skills/skill-wiki-targets.spec.ts) |
| `model/skills/active-skill-casts.ts` | [`skills/active-skill-casts.ts`](../../ro-survivors-ng/src/game/skills/active-skill-casts.ts) |
| `model/skills/casts/acolyte/index.ts` | [`skills/casts/acolyte/index.ts`](../../ro-survivors-ng/src/game/skills/casts/acolyte/index.ts) |
| `model/skills/casts/archer/index.ts` | [`skills/casts/archer/index.ts`](../../ro-survivors-ng/src/game/skills/casts/archer/index.ts) |
| `model/skills/casts/archer/projectiles.ts` | [`skills/casts/archer/projectiles.ts`](../../ro-survivors-ng/src/game/skills/casts/archer/projectiles.ts) |
| `model/skills/casts/gunslinger/index.ts` | [`skills/casts/gunslinger/index.ts`](../../ro-survivors-ng/src/game/skills/casts/gunslinger/index.ts) |
| `model/skills/casts/mage/index.ts` | [`skills/casts/mage/index.ts`](../../ro-survivors-ng/src/game/skills/casts/mage/index.ts) |
| `model/skills/casts/mage/sage.ts` | [`skills/casts/mage/sage.ts`](../../ro-survivors-ng/src/game/skills/casts/mage/sage.ts) |
| `model/skills/casts/mage/second-job.ts` | [`skills/casts/mage/second-job.ts`](../../ro-survivors-ng/src/game/skills/casts/mage/second-job.ts) |
| `model/skills/casts/merchant/index.ts` | [`skills/casts/merchant/index.ts`](../../ro-survivors-ng/src/game/skills/casts/merchant/index.ts) |
| `model/skills/casts/ninja/index.ts` | [`skills/casts/ninja/index.ts`](../../ro-survivors-ng/src/game/skills/casts/ninja/index.ts) |
| `model/skills/casts/registry.spec.ts` | [`skills/casts/registry.spec.ts`](../../ro-survivors-ng/src/game/skills/casts/registry.spec.ts) |
| `model/skills/casts/registry.ts` | [`skills/casts/registry.ts`](../../ro-survivors-ng/src/game/skills/casts/registry.ts) |
| `model/skills/casts/shared/area.ts` | [`skills/casts/shared/area.ts`](../../ro-survivors-ng/src/game/skills/casts/shared/area.ts) |
| `model/skills/casts/shared/dedicated-adapter.ts` | [`skills/casts/shared/dedicated-adapter.ts`](../../ro-survivors-ng/src/game/skills/casts/shared/dedicated-adapter.ts) |
| `model/skills/casts/shared/handler.ts` | [`skills/casts/shared/handler.ts`](../../ro-survivors-ng/src/game/skills/casts/shared/handler.ts) |
| `model/skills/casts/shared/strongest-target.ts` | [`skills/casts/shared/strongest-target.ts`](../../ro-survivors-ng/src/game/skills/casts/shared/strongest-target.ts) |
| `model/skills/casts/swordsman/dedicated.ts` | [`skills/casts/swordsman/dedicated.ts`](../../ro-survivors-ng/src/game/skills/casts/swordsman/dedicated.ts) |
| `model/skills/casts/swordsman/index.ts` | [`skills/casts/swordsman/index.ts`](../../ro-survivors-ng/src/game/skills/casts/swordsman/index.ts) |
| `model/skills/casts/swordsman/standard.ts` | [`skills/casts/swordsman/standard.ts`](../../ro-survivors-ng/src/game/skills/casts/swordsman/standard.ts) |
| `model/skills/casts/taekwon/index.ts` | [`skills/casts/taekwon/index.ts`](../../ro-survivors-ng/src/game/skills/casts/taekwon/index.ts) |
| `model/skills/casts/thief/index.ts` | [`skills/casts/thief/index.ts`](../../ro-survivors-ng/src/game/skills/casts/thief/index.ts) |
| `model/skills/dedicated-skill-cast.ts` | [`skills/dedicated-skill-cast.ts`](../../ro-survivors-ng/src/game/skills/dedicated-skill-cast.ts) |
| `model/skills/dedicated-skill-casts.ts` | [`skills/dedicated-skill-casts.ts`](../../ro-survivors-ng/src/game/skills/dedicated-skill-casts.ts) |
| `model/skills/falcon-skill-casts.ts` | [`skills/falcon-skill-casts.ts`](../../ro-survivors-ng/src/game/skills/falcon-skill-casts.ts) |
| `model/skills/ground-skill-casts.ts` | [`skills/ground-skill-casts.ts`](../../ro-survivors-ng/src/game/skills/ground-skill-casts.ts) |
| `model/skills/merchant-skill-casts.ts` | [`skills/merchant-skill-casts.ts`](../../ro-survivors-ng/src/game/skills/merchant-skill-casts.ts) |
| `model/skills/movement-skill-casts.ts` | [`skills/movement-skill-casts.ts`](../../ro-survivors-ng/src/game/skills/movement-skill-casts.ts) |
| `model/skills/rules/skill-area.ts` | [`skills/rules/skill-area.ts`](../../ro-survivors-ng/src/game/skills/rules/skill-area.ts) |
| `model/skills/rules/skill-calculations.spec.ts` | [`skills/rules/skill-calculations.spec.ts`](../../ro-survivors-ng/src/game/skills/rules/skill-calculations.spec.ts) |
| `model/skills/rules/skill-deity.ts` | [`skills/rules/skill-deity.ts`](../../ro-survivors-ng/src/game/skills/rules/skill-deity.ts) |
| `model/skills/rules/skill-upgrade-roll.ts` | [`skills/rules/skill-upgrade-roll.ts`](../../ro-survivors-ng/src/game/skills/rules/skill-upgrade-roll.ts) |
| `model/skills/rules/skill-values.ts` | [`skills/rules/skill-values.ts`](../../ro-survivors-ng/src/game/skills/rules/skill-values.ts) |
| `model/skills/rules/standalone-balance.ts` | [`skills/rules/standalone-balance.ts`](../../ro-survivors-ng/src/game/skills/rules/standalone-balance.ts) |
| `model/skills/second-job-casts.integration.spec.ts` | [`skills/second-job-casts.integration.spec.ts`](../../ro-survivors-ng/src/game/skills/second-job-casts.integration.spec.ts) |
| `model/skills/second-job-casts.ts` | [`skills/second-job-casts.ts`](../../ro-survivors-ng/src/game/skills/second-job-casts.ts) |
| `model/skills/skill-area-atoms.ts` | [`skills/skill-area-atoms.ts`](../../ro-survivors-ng/src/game/skills/skill-area-atoms.ts) |
| `model/skills/skill-area-plans.ts` | [`skills/skill-area-plans.ts`](../../ro-survivors-ng/src/game/skills/skill-area-plans.ts) |
| `model/skills/skill-atom-executor.ts` | [`skills/skill-atom-executor.ts`](../../ro-survivors-ng/src/game/skills/skill-atom-executor.ts) |
| `model/skills/skill-atom-snapshot.ts` | [`skills/skill-atom-snapshot.ts`](../../ro-survivors-ng/src/game/skills/skill-atom-snapshot.ts) |
| `model/skills/skill-atom-types.ts` | [`skills/skill-atom-types.ts`](../../ro-survivors-ng/src/game/skills/skill-atom-types.ts) |
| `model/skills/skill-bolt-targets.ts` | [`skills/skill-bolt-targets.ts`](../../ro-survivors-ng/src/game/skills/skill-bolt-targets.ts) |
| `model/skills/skill-cone-targets.ts` | [`skills/skill-cone-targets.ts`](../../ro-survivors-ng/src/game/skills/skill-cone-targets.ts) |
| `model/skills/skill-deity-effects.spec.ts` | [`skills/skill-deity-effects.spec.ts`](../../ro-survivors-ng/src/game/skills/skill-deity-effects.spec.ts) |
| `model/skills/skill-deity-effects.ts` | [`skills/skill-deity-effects.ts`](../../ro-survivors-ng/src/game/skills/skill-deity-effects.ts) |
| `model/skills/skill-execution-host.spec.ts` | [`skills/skill-execution-host.spec.ts`](../../ro-survivors-ng/src/game/skills/skill-execution-host.spec.ts) |
| `model/skills/skill-execution-host.ts` | [`skills/skill-execution-host.ts`](../../ro-survivors-ng/src/game/skills/skill-execution-host.ts) |
| `model/skills/skill-executor.spec.ts` | [`skills/skill-executor.spec.ts`](../../ro-survivors-ng/src/game/skills/skill-executor.spec.ts) |
| `model/skills/skill-executor.ts` | [`skills/skill-executor.ts`](../../ro-survivors-ng/src/game/skills/skill-executor.ts) |
| `model/skills/skill-host-values.ts` | [`skills/skill-host-values.ts`](../../ro-survivors-ng/src/game/skills/skill-host-values.ts) |
| `model/skills/skill-modifiers.ts` | [`skills/skill-modifiers.ts`](../../ro-survivors-ng/src/game/skills/skill-modifiers.ts) |
| `model/skills/skill-projectile-atom.ts` | [`skills/skill-projectile-atom.ts`](../../ro-survivors-ng/src/game/skills/skill-projectile-atom.ts) |
| `model/skills/skill-projectile-casts.ts` | [`skills/skill-projectile-casts.ts`](../../ro-survivors-ng/src/game/skills/skill-projectile-casts.ts) |
| `model/skills/skill-slots.ts` | [`skills/skill-slots.ts`](../../ro-survivors-ng/src/game/skills/skill-slots.ts) |
| `model/skills/skill-strike-atoms.ts` | [`skills/skill-strike-atoms.ts`](../../ro-survivors-ng/src/game/skills/skill-strike-atoms.ts) |
| `model/skills/skill-upgrades.ts` | [`skills/skill-upgrades.ts`](../../ro-survivors-ng/src/game/skills/skill-upgrades.ts) |
| `model/skills/standalone-balance.spec.ts` | [`skills/standalone-balance.spec.ts`](../../ro-survivors-ng/src/game/skills/standalone-balance.spec.ts) |
| `model/skills/support-skill-casts.ts` | [`skills/support-skill-casts.ts`](../../ro-survivors-ng/src/game/skills/support-skill-casts.ts) |
| `model/spawning/goblin-throne-waves.spec.ts` | [`spawning/goblin-throne-waves.spec.ts`](../../ro-survivors-ng/src/game/spawning/goblin-throne-waves.spec.ts) |
| `model/spawning/monster-chase-navigation.ts` | [`spawning/monster-chase-navigation.ts`](../../ro-survivors-ng/src/game/spawning/monster-chase-navigation.ts) |
| `model/spawning/monster-settlement.spec.ts` | [`spawning/monster-settlement.spec.ts`](../../ro-survivors-ng/src/game/spawning/monster-settlement.spec.ts) |
| `model/spawning/monster-settlement.ts` | [`spawning/monster-settlement.ts`](../../ro-survivors-ng/src/game/spawning/monster-settlement.ts) |
| `model/spawning/wave-spawner.ts` | [`spawning/wave-spawner.ts`](../../ro-survivors-ng/src/game/spawning/wave-spawner.ts) |
| `model/stage-ramp.spec.ts` | [`spawning/stage-ramp.spec.ts`](../../ro-survivors-ng/src/game/spawning/stage-ramp.spec.ts) |
| `model/start-skills.spec.ts` | [`skills/start-skills.spec.ts`](../../ro-survivors-ng/src/game/skills/start-skills.spec.ts) |
| `model/sunken-boss-attacks.integration.spec.ts` | [`bosses/sunken-boss-attacks.integration.spec.ts`](../../ro-survivors-ng/src/game/bosses/sunken-boss-attacks.integration.spec.ts) |
| `model/talent-hooks-integration.spec.ts` | [`talents/talent-hooks-integration.spec.ts`](../../ro-survivors-ng/src/game/talents/talent-hooks-integration.spec.ts) |
| `model/testing/snapshot-fixture.ts` | [`testing/snapshot-fixture.ts`](../../ro-survivors-ng/src/game/testing/snapshot-fixture.ts) |
| `model/tower-floors-card.spec.ts` | [`modes/endless-tower/tower-floors-card.spec.ts`](../../ro-survivors-ng/src/game/modes/endless-tower/tower-floors-card.spec.ts) |
| `model/tower-floors-mode.spec.ts` | [`modes/endless-tower/tower-floors-mode.spec.ts`](../../ro-survivors-ng/src/game/modes/endless-tower/tower-floors-mode.spec.ts) |
| `model/wall-continuity.integration.spec.ts` | [`runtime/wall-continuity.integration.spec.ts`](../../ro-survivors-ng/src/game/runtime/wall-continuity.integration.spec.ts) |
| `model/wave-loot-picker-combo.spec.ts` | [`runtime/wave-loot-picker-combo.spec.ts`](../../ro-survivors-ng/src/game/runtime/wave-loot-picker-combo.spec.ts) |
| `model/wave-spawner-boss.spec.ts` | [`spawning/wave-spawner-boss.spec.ts`](../../ro-survivors-ng/src/game/spawning/wave-spawner-boss.spec.ts) |
| `model/wave-spawner-horde.spec.ts` | [`spawning/wave-spawner-horde.spec.ts`](../../ro-survivors-ng/src/game/spawning/wave-spawner-horde.spec.ts) |
| `model/wave37-mechanics.integration.spec.ts` | [`runtime/wave37-mechanics.integration.spec.ts`](../../ro-survivors-ng/src/game/runtime/wave37-mechanics.integration.spec.ts) |
| `model/zero-damage-skills.integration.spec.ts` | [`skills/zero-damage-skills.integration.spec.ts`](../../ro-survivors-ng/src/game/skills/zero-damage-skills.integration.spec.ts) |

## stages

| 原路徑 | 遊戲核心 |
| --- | --- |
| `stages/byalan/index.ts` | [`stages/byalan/index.ts`](../../ro-survivors-ng/src/game/stages/byalan/index.ts) |
| `stages/byalan/kraken-encounter.ts` | `bosses/byalan/kraken-encounter.ts` 已由 [T39.2 Kraken 招式](T39-KRAKEN.md) 取代 |
| `stages/deep_tide_rift/deep-tide-atoms.ts` | [`bosses/deep_tide_rift/deep-tide-atoms.ts`](../../ro-survivors-ng/src/game/bosses/deep_tide_rift/deep-tide-atoms.ts) |
| `stages/deep_tide_rift/deep-tide-attacks.ts` | [`bosses/deep_tide_rift/deep-tide-attacks.ts`](../../ro-survivors-ng/src/game/bosses/deep_tide_rift/deep-tide-attacks.ts)。原檔保留畫面設定。 |
| `stages/deep_tide_rift/deep-tide-rift.integration.spec.ts` | [`stages/deep_tide_rift/deep-tide-rift.integration.spec.ts`](../../ro-survivors-ng/src/game/stages/deep_tide_rift/deep-tide-rift.integration.spec.ts) |
| `stages/deep_tide_rift/deep-tide-tree.spec.ts` | [`stages/deep_tide_rift/deep-tide-tree.spec.ts`](../../ro-survivors-ng/src/game/stages/deep_tide_rift/deep-tide-tree.spec.ts) |
| `stages/deep_tide_rift/encounter.ts` | [`bosses/deep_tide_rift/encounter.ts`](../../ro-survivors-ng/src/game/bosses/deep_tide_rift/encounter.ts) |
| `stages/deep_tide_rift/index.ts` | [`stages/deep_tide_rift/stage.ts`](../../ro-survivors-ng/src/game/stages/deep_tide_rift/stage.ts) |
| `stages/deep_tide_rift/pillar-runtime.ts` | [`bosses/deep_tide_rift/pillar-runtime.ts`](../../ro-survivors-ng/src/game/bosses/deep_tide_rift/pillar-runtime.ts) |
| `stages/festival/festival-encounter-atoms.ts` | [`bosses/atoms/season.ts`](../../ro-survivors-ng/src/game/bosses/atoms/season.ts) |
| `stages/festival/festival-encounter-queue.ts` | [`modes/festival/festival-encounter-queue.ts`](../../ro-survivors-ng/src/game/modes/festival/festival-encounter-queue.ts) |
| `stages/festival/festival-encounter-runtime.ts` | [`modes/festival/festival-encounter-runtime.ts`](../../ro-survivors-ng/src/game/modes/festival/festival-encounter-runtime.ts) |
| `stages/festival/festival-encounter-tree.spec.ts` | [`modes/festival/festival-encounter-tree.spec.ts`](../../ro-survivors-ng/src/game/modes/festival/festival-encounter-tree.spec.ts) |
| `stages/festival/festival-loot.ts` | [`modes/festival/festival-loot.ts`](../../ro-survivors-ng/src/game/modes/festival/festival-loot.ts) |
| `stages/festival/festival-rare.ts` | [`modes/festival/festival-rare.ts`](../../ro-survivors-ng/src/game/modes/festival/festival-rare.ts) |
| `stages/festival/festival-registry.spec.ts` | [`modes/festival/festival-registry.spec.ts`](../../ro-survivors-ng/src/game/modes/festival/festival-registry.spec.ts) |
| `stages/festival/index.ts` | [`modes/festival/index.ts`](../../ro-survivors-ng/src/game/modes/festival/index.ts) |
| `stages/festival/ink-encounter-atoms.ts` | [T39.3 共用筆畫與區域動作](T39-INK.md) |
| `stages/festival/ink-encounter-queue.ts` | [`bosses/stroke-queue.ts`](../../ro-survivors-ng/src/game/bosses/stroke-queue.ts) |
| `stages/festival/ink-script.ts` | [`monsters/stroke-patterns.ts`](../../ro-survivors-ng/src/game/monsters/stroke-patterns.ts) |
| `stages/festival/snake-lord.ts` | [`bosses/stroke-path.ts`](../../ro-survivors-ng/src/game/bosses/stroke-path.ts) |
| `stages/festival/spring-hops.ts` | [`modes/festival/spring-hops.ts`](../../ro-survivors-ng/src/game/modes/festival/spring-hops.ts) |
| `stages/gameplay-registry.ts` | [`stages/gameplay-registry.ts`](../../ro-survivors-ng/src/game/stages/gameplay-registry.ts) |
| `stages/geffen/geffen-encounter.ts` | [`bosses/geffen/geffen-encounter.ts`](../../ro-survivors-ng/src/game/bosses/geffen/geffen-encounter.ts) |
| `stages/geffen/index.ts` | [`stages/geffen/index.ts`](../../ro-survivors-ng/src/game/stages/geffen/index.ts) |
| `stages/goblin_camp/index.ts` | [`stages/goblin_camp/index.ts`](../../ro-survivors-ng/src/game/stages/goblin_camp/index.ts) |
| `stages/goblin_throne/encounter.ts` | [`bosses/goblin_throne/encounter.ts`](../../ro-survivors-ng/src/game/bosses/goblin_throne/encounter.ts) |
| `stages/goblin_throne/index.ts` | [`stages/goblin_throne/index.ts`](../../ro-survivors-ng/src/game/stages/goblin_throne/index.ts) |
| `stages/goblin_throne/spawning.ts` | [`stages/goblin_throne/spawning.ts`](../../ro-survivors-ng/src/game/stages/goblin_throne/spawning.ts) |
| `stages/louyang/index.ts` | [`stages/louyang/index.ts`](../../ro-survivors-ng/src/game/stages/louyang/index.ts) |
| `stages/maze/index.ts` | [`stages/maze/index.ts`](../../ro-survivors-ng/src/game/stages/maze/index.ts) |
| `stages/orc_village/index.ts` | [`stages/orc_village/index.ts`](../../ro-survivors-ng/src/game/stages/orc_village/index.ts) |
| `stages/payon/index.ts` | [`stages/payon/index.ts`](../../ro-survivors-ng/src/game/stages/payon/index.ts) |
| `stages/payon_cave/index.ts` | [`stages/payon_cave/index.ts`](../../ro-survivors-ng/src/game/stages/payon_cave/index.ts) |
| `stages/payon_cave/moon-bell-guardian.ts` | [`bosses/payon_cave/moon-bell-guardian.ts`](../../ro-survivors-ng/src/game/bosses/payon_cave/moon-bell-guardian.ts) |
| `stages/pyramid/attacks.ts` | [`bosses/pyramid/attacks.ts`](../../ro-survivors-ng/src/game/bosses/pyramid/attacks.ts) |
| `stages/pyramid/combat-snapshot.ts` | [`saves/run-session/pyramid-combat-snapshot.ts`](../../ro-survivors-ng/src/game/saves/run-session/pyramid-combat-snapshot.ts) |
| `stages/pyramid/index.ts` | [`stages/pyramid/index.ts`](../../ro-survivors-ng/src/game/stages/pyramid/index.ts) |
| `stages/pyramid/modifiers.ts` | [`stages/pyramid/modifiers.ts`](../../ro-survivors-ng/src/game/stages/pyramid/modifiers.ts) |
| `stages/pyramid/spawning.ts` | [`stages/pyramid/spawning.ts`](../../ro-survivors-ng/src/game/stages/pyramid/spawning.ts) |
| `stages/sewer/index.ts` | [`stages/sewer/index.ts`](../../ro-survivors-ng/src/game/stages/sewer/index.ts) |
| `stages/sewer/spawning.ts` | [`stages/sewer/spawning.ts`](../../ro-survivors-ng/src/game/stages/sewer/spawning.ts) |
| `stages/stage-module.ts` | [`stages/stage-module.ts`](../../ro-survivors-ng/src/game/stages/stage-module.ts)。原檔保留畫面設定。 |
| `stages/toy_factory/atoms.ts` | `bosses/toy_factory/atoms.ts` 已由 [T39.3 共用動作與舊檔轉換](T39-WORKSHOP.md) 取代 |
| `stages/toy_factory/attacks.ts` | [`bosses/toy_factory/attacks.ts`](../../ro-survivors-ng/src/game/bosses/toy_factory/attacks.ts) |
| `stages/toy_factory/index.ts` | [`stages/toy_factory/index.ts`](../../ro-survivors-ng/src/game/stages/toy_factory/index.ts) |
| `stages/toy_factory/runtime.ts` | `bosses/toy_factory/runtime.ts` 已由 [T39.3 共用動作與舊檔轉換](T39-WORKSHOP.md) 取代 |

## data

| 原路徑 | 遊戲核心 |
| --- | --- |
| `data/boss-attack-labels.json` | [`bosses/boss-attack-labels.json`](../../ro-survivors-ng/src/game/bosses/boss-attack-labels.json) |
| `data/legacy-run-labels.json` | [`progression/legacy-run-labels.json`](../../ro-survivors-ng/src/game/progression/legacy-run-labels.json) |

## 已移除的轉匯

以下入口已沒有舊使用端。共用程式改用領域檔案或 `@engine`。

- `model/battle-sound-cues.ts`
- `model/combat/combat-area.ts`
- `model/combat/combat-feedback.ts`
- `model/deep-tide-attack-data.ts`
- `model/nearest-walkable.ts`
- `model/skills/skill-deity.ts`
- `model/skills/standalone-balance.ts`
- `model/spawning/separation.ts`
- `model/talent-effects.ts`

## 舊戰場使用端

以下檔案改用 [model/game.ts](../../ro-survivors-ng/src/widgets/battle-arena/model/game.ts)，或保留演出與整合測試。T34 接手畫面，T35 與 T37 接手模式及單局，T43 接手訓練場。T51 移除最後的轉接。

- [`index.ts`](../../ro-survivors-ng/src/widgets/battle-arena/index.ts)
- [`lib/actors/battle-falcon-flights.spec.ts`](../../ro-survivors-ng/src/web/adapters/battle/lib/actors/battle-falcon-flights.spec.ts)
- [`lib/actors/battle-falcon-flights.ts`](../../ro-survivors-ng/src/renderer/sprites/battle-falcon-flights.ts)
- [`lib/actors/battle-monster-visuals.ts`](../../ro-survivors-ng/src/renderer/sprites/battle-monster-visuals.ts)
- [`lib/actors/battle-player-visuals.ts`](../../ro-survivors-ng/src/renderer/sprites/battle-player-visuals.ts)
- [`lib/actors/monster-ground-aura.ts`](../../ro-survivors-ng/src/renderer/sprites/monster-ground-aura.ts)
- [`lib/actors/monster-hp-overlay.spec.ts`](../../ro-survivors-ng/src/web/adapters/battle/lib/actors/monster-hp-overlay.spec.ts)
- [`lib/actors/monster-hp-overlay.ts`](../../ro-survivors-ng/src/renderer/sprites/monster-hp-overlay.ts)
- [`lib/encounters/battle-boss-visuals.ts`](../../ro-survivors-ng/src/renderer/effects/encounters/battle-boss-visuals.ts)
- [`lib/encounters/boss-warning-material.ts`](../../ro-survivors-ng/src/renderer/effects/encounters/boss-warning-material.ts)
- [`lib/encounters/moon-bell-visual.ts`](../../ro-survivors-ng/src/renderer/effects/encounters/moon-bell-visual.ts)
- [`lib/hit-feedback/battle-hit-feedback.integration.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/hit-feedback/battle-hit-feedback.integration.spec.ts)
- [`lib/hit-feedback/cumulative-hit-pitch.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/hit-feedback/cumulative-hit-pitch.spec.ts)
- [`lib/hit-feedback/player-hit-feedback.spec.ts`](../../ro-survivors-ng/src/renderer/effects/hit-feedback/player-hit-feedback.spec.ts)
- [`lib/hit-feedback/player-hit-feedback.ts`](../../ro-survivors-ng/src/renderer/effects/hit-feedback/player-hit-feedback.ts)
- [`lib/pickups/battle-cosmetic-physics.integration.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/pickups/battle-cosmetic-physics.integration.spec.ts)
- [`lib/pickups/battle-cosmetic-physics.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/pickups/battle-cosmetic-physics.spec.ts)
- [`lib/pickups/battle-cosmetic-physics.ts`](../../ro-survivors-ng/src/renderer/effects/pickups/battle-cosmetic-physics.ts)
- [`lib/pickups/battle-pickup-visuals.ts`](../../ro-survivors-ng/src/renderer/effects/pickups/battle-pickup-visuals.ts)
- [`lib/scene/battle-display-settings.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/scene/battle-display-settings.spec.ts)
- [`lib/scene/battle-interpolation.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/scene/battle-interpolation.spec.ts)
- [`lib/scene/battle-scene-damage-numbers.ts`](../../ro-survivors-ng/src/renderer/scene/battle-scene-damage-numbers.ts)
- [`lib/scene/battle-scene-effects.ts`](../../ro-survivors-ng/src/renderer/scene/battle-scene-effects.ts)
- [`lib/scene/battle-scene.spec.ts`](../../ro-survivors-ng/src/web/adapters/battle/lib/scene/battle-scene.spec.ts)
- [`lib/scene/battle-scene.ts`](../../ro-survivors-ng/src/renderer/scene/battle-scene.ts)
- [`lib/skill-visuals/battle-cast-bars.ts`](../../ro-survivors-ng/src/renderer/effects/skills/battle-cast-bars.ts)
- [`lib/skill-visuals/battle-cast-visuals.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/skill-visuals/battle-cast-visuals.spec.ts)
- [`lib/skill-visuals/battle-cast-visuals.ts`](../../ro-survivors-ng/src/renderer/effects/skills/battle-cast-visuals.ts)
- [`lib/skill-visuals/mage-skill-visuals.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/skill-visuals/mage-skill-visuals.spec.ts)
- [`lib/skill-visuals/mage-skill-visuals.ts`](../../ro-survivors-ng/src/renderer/effects/skills/mage-skill-visuals.ts)
- [`lib/skill-visuals/skill-field-visuals.ts`](../../ro-survivors-ng/src/renderer/effects/skills/skill-field-visuals.ts)
- [`model/arena-expedition-config.ts`](../../ro-survivors-ng/src/game/modes/expedition/expedition-config.ts)
- [`model/arena-tower-recording.ts`](../../ro-survivors-ng/src/game/modes/endless-tower/recording.ts)
- [`model/cheat-commands.integration.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/model/cheat-commands.integration.spec.ts)
- [`model/gear-effects/gear-effect-integration.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/model/gear-effects/gear-effect-integration.spec.ts)
- [`model/skill-level-affix.integration.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/model/skill-level-affix.integration.spec.ts)
- [`model/wave46-mechanics.integration.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/model/wave46-mechanics.integration.spec.ts)
- [`stages/deep_tide_rift/deep-tide-attacks.ts`](../../ro-survivors-ng/src/renderer/stages/deep_tide_rift/deep-tide-attacks.ts)
- [`stages/festival/festival-visuals.ts`](../../ro-survivors-ng/src/renderer/stages/festival/festival-visuals.ts)
- [`stages/geffen/kobold-duel-visual.ts`](../../ro-survivors-ng/src/renderer/stages/geffen/kobold-duel-visual.ts)
- [`stages/prt_castle/castle-elite-fight-view.ts`](../../ro-survivors-ng/src/renderer/stages/prt_castle/castle-elite-fight-view.ts)
- [`stages/registry.spec.ts`](../../ro-survivors-ng/src/widgets/battle-arena/stages/registry.spec.ts)
- [`stages/registry.ts`](../../ro-survivors-ng/src/web/adapters/battle/stages/registry.ts)
- [`stages/stage-module.ts`](../../ro-survivors-ng/src/web/adapters/battle/stages/stage-module.ts)
- [`stages/stage-view.ts`](../../ro-survivors-ng/src/renderer/stages/stage-view.ts)
- [`ui/battle-arena-session.ts`](../../ro-survivors-ng/src/web/adapters/battle/battle-arena-session.ts)
- [`ui/battle-player-hit.integration.spec.ts`](../../ro-survivors-ng/src/web/adapters/battle/battle-player-hit.integration.spec.ts)
- [`ui/battle-story-boss.integration.spec.ts`](../../ro-survivors-ng/src/web/adapters/battle/battle-story-boss.integration.spec.ts)
