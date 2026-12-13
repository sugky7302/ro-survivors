---
version: 1
slug: "rs-frontend-2026-12-02-standalone-duel-js-7539d932"
primary_target: "ro-survivors-frontend-2026-12-02/standalone-duel.js"
related_targets: ["ro-survivors-frontend-2026-12-02/standalone-party-ui.js","ro-survivors-frontend-2026-12-02/standalone-town-pvp-ui.js"]
---

# 1v1 direct duel

Operate. The user approved a separate direct 1v1 mode: each player chooses twenty native skill cards and twenty native run-chest cards, then explicitly readies before the shared countdown. Preserve existing monster-transfer 1v1/2v2, characters and permanent saves. No production deployment or Oracle restart.

THESIS: Two visible player characters fight each other only after both have completed their own 20 + 20 opening build.

OWN-WORLD: Inherit the native RO blue beveled windows, card picker, character sprites, Orc Village and battle controls. No new raster assets, identity or visual-system change.

STORY: Create a duel from the party menu or invite a selected town player. The opponent accepts. Each player chooses twenty skill cards and twenty run-chest cards at their own pace, with progress and connection state visible. Completed players press Ready; one ready player cannot start. Both ready initiates three seconds, then movement and native automatic skills attack the other character. No ordinary monsters, battle leveling or loot. A defeat, a three-minute HP-percentage timeout or a prolonged disconnect gives one shared outcome and Return to town. Reload preserves selected cards and the pending offer.

FIRST VIEWPORT: Existing party menu identifies direct duel separately from the monster-transfer choices. In the battle, native cards remain the primary action; the compact RO status panel reports skill/chest counts, opponent progress and readiness. After drafting the Ready button is visible and operable on desktop, portrait and landscape; after countdown both native player sprites are visible in the same ground space. Native card entrance/selection animation is the signature transition; no new decorative motion.

FORM: seed: none (pinned). This precisely specified extension uses the incumbent composition. Code-led, no comp round or image generation required.

TYPE: Reuse existing native text sizes and RO font stack, tabular counts and the current primary/disabled button treatment; long player names wrap.

MATERIAL: Reuse the opaque native RO windows, existing card faces and pixel characters. GROUND: Preserve Orc Village's natural ground and incumbent high-contrast light panels.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance. This is an ordinary extension; preserve the existing visual system and do not create or rewrite DESIGN.md.


## Verification — 2026-12-14

- Full unit suite: 662/662 passed. Deployment checks: 111 cached files, 95 JavaScript files.
- Real two-client manual draft: each player made twenty native skill choices and twenty native chest choices; one ready player did not start combat, both ready started the shared countdown. Native attacks and opponent visual replay, partial-draft and active-combat reload, shared result, return to town and unchanged character/pet/account saves passed.
- Real town inbox direct invitation/acceptance and decline passed. Existing monster-transfer character 1v1 regression passed.
- Reactive native fixture: Bastion absorbed without HP loss, High Orc reflection returned once against its original receipt, and Heal received exactly one half-strength acknowledgement. Server tests cover shield refill prevention, reflection chains, evasion, timed defensive buffs, limits, invalid packets, admission capabilities, disconnects, leaving and timeout.
- Inspected 25 captures across 1280×900, 390×844 and 844×390. Native card/status overlap in short landscape was corrected in a scoped rule and recaptured; irrelevant treasure/money/kill chips are hidden only in direct duels. The existing RO assets, fonts, control grammar and card animation remain.
- Fresh finish review returned **fix** for F1 only (long English name wrapping). Added `overflow-wrap: anywhere` to the duel status paragraph; recaptured the same three battle views using the legal sixteen-character name WWWWWWWWWWWWWWWW. Runtime width assertions passed. Reviewer verdict pass: **ship**, F1 **resolved**; no new defect hunt.
- One detector run returned zero findings on changed UI JS. Final narrow CSS rules were reviewed visually. Unrelated pre-existing contrast findings remain standing; no ignores were added. No new rasters, DESIGN.md rewrite, production deployment or Oracle restart.
