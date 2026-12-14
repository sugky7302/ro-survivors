import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { BIOLAB_ID, BIOLAB_STORY_ID } from "../ro-survivors-frontend-2026-12-02/standalone-biolab.js";

const root = new URL("../", import.meta.url);
const results = new URL("test-results/biolab/", root);
await mkdir(results, { recursive: true });
const server = spawn("python3", ["serve_local.py", "--no-browser", "--port", "0"], { cwd: fileURLToPath(root) });
const expected = ["whikebain", "kavac", "armaia", "erend", "rawrel", "ygnizem"];
let browser;
try {
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Game server did not start")), 30000);
    server.stdout.on("data", bytes => {
      const match = String(bytes).match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (match) { clearTimeout(timer); resolve(match[0]); }
    });
    server.once("error", reject);
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    headless: true, args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ serviceWorkers: "block", locale: "zh-TW", viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("pageerror", error => { errors.push(error.message); console.error(error); });
  page.on("console", msg => {
    if (msg.type() === "error" && /biolab scene|NaN|shader|WebGL/i.test(msg.text())) errors.push(msg.text());
  });
  page.on("response", response => {
    if (response.status() >= 400 && response.url().includes("/assets/")) errors.push(response.url());
  });
  const source = await readFile(new URL("ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", root), "utf8");
  await page.route("**/build/main-B5fPZH1M.js", route => route.fulfill({
    contentType: "text/javascript", body: source + `
      window.labTest = {
        game: () => W, st, P3, Ff, An, We, cl,
        make(id, slot, unlocked) {
          const hero = {
            ...OI("knight"), id, slot, job:"knight", name:"實驗室" + slot,
            promotion:"knight", look:{gender:"m",hair:1,hairColor:0,cloth:0},
            record:II(), createdAt:Date.now(), level:64, jobLevel:64,
            advancedJob:"lord_knight", glastRescued:true, stagesCleared:["glast_heim"],
            mvpsDefeated:["dark_lord","doppelganger",...(unlocked ? ["timeholder"] : [])],
          };
          io(hero);
        },
        open(id) { cl(); ve("gameover"); Gt.hide(); OV(id); },
        async regular() {
          cl(); Gt.hide();
          await Zi(st("lab"),undefined,{...An,bank:1},BIOLAB_ID);
          await W.world3d.whenReady();
          W.god=true;
          W.walk.updateFlow(W.player.x,W.player.y);
        },
      };
    `,
  }));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.labTest && !document.querySelector("#sp-play").disabled);
  const screenshot = name => page.screenshot({ path: fileURLToPath(new URL(name + ".jpg", results)), quality: 85 });
  const dialogue = async name => {
    await page.waitForFunction(() => {
      const scene = window.labTest.game().story;
      return scene.sayDone && !scene.typing;
    });
    await screenshot(name);
  };
  const indices = await page.evaluate(() => {
    const t = window.labTest;
    t.make("lab", 0, true);
    t.make("locked", 1, false);
    t.make("skip", 2, true);
    t.open("locked");
    return t.We.map(s => s.id);
  });
  const card = id => page.locator('#stg-list [data-i="' + indices.indexOf(id) + '"]');
  const story = page.locator("#stg-story"), skip = page.locator("#stg-skip");
  await card("clock_tower").click();
  assert.equal(await story.isVisible(), false);
  await card(BIOLAB_ID).click();
  assert.equal(await story.isDisabled(), true);
  assert.equal(await card(BIOLAB_ID).evaluate(el => Number(el.previousElementSibling.dataset.i)), indices.indexOf("clock_tower"));
  await page.evaluate(() => window.labTest.open("lab"));
  await card(BIOLAB_ID).click();
  assert.equal(await story.isEnabled(), true);
  assert.equal(await skip.isVisible(), false);
  assert.equal(await page.locator("#stg-go").isDisabled(), true);
  const bosses = page.locator("#stg-detail .stg-bosses");
  assert.deepEqual(await bosses.locator("[data-mob]").evaluateAll(nodes => nodes.map(n => n.dataset.mob)), expected);
  assert.equal(await bosses.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await card(BIOLAB_ID).scrollIntoViewIfNeeded();
  await screenshot("chapter");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await bosses.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await screenshot("chapter-mobile");
  await page.setViewportSize({ width: 1280, height: 860 });
  await story.click();
  await page.waitForFunction(() => window.labTest.game()?.story?.sayDone);
  const initial = await page.evaluate(() => {
    const game = window.labTest.game();
    game.god = game.autoPick = game.autoChest = true;
    return [game.stageId,game.world3d.map.name,game.difficulty.easy,game.time];
  });
  assert.deepEqual(initial, [BIOLAB_STORY_ID,"prt_throne",1,0]);
  await dialogue("audience");
  const advance = async phase => {
    await page.evaluate(phase => {
      const game = window.labTest.game();
      const timer = setInterval(() => {
        if (game.story.phase === phase || game.state === "over") clearInterval(timer);
        else if (game.story.sayDone) game.story.advance();
      }, 70);
    }, phase);
    await page.waitForFunction(phase => window.labTest.game().story.phase === phase, phase);
  };
  await advance("tanks");
  await dialogue("laboratory");
  await advance("search");
  console.log("Arrived in the laboratory.");
  assert.equal(await page.evaluate(() => window.labTest.game().world3d.map.name), "lhz_dun01");
  const fight = () => page.evaluate(() => {
    const game = window.labTest.game(), scene = game.story;
    const ids = [];
    for (let index = 0; index < 3; index++) {
      scene.nextAt = game.time;
      scene.update(.05);
      const boss = game.bosses[0];
      if (!boss || !game.spawnable(boss.x, boss.y)) throw Error("Missing or unreachable experiment");
      if (game.bossBrains.get(boss).skills.length < 2) throw Error("Missing boss skills");
      ids.push(boss.def.id);
      game.forceKill(boss);
    }
    return ids;
  });
  assert.deepEqual(await fight(), expected.slice(0, 3));
  const route = await page.evaluate(() => {
    const game = window.labTest.game(), goal = game.story.guardDoor;
    const path = game.walk.pathTo(game.player.x, game.player.y, goal.x, goal.y);
    if (!path?.length) return false;
    game.moveTo(goal.x, goal.y);
    return game.movePath?.length > 0;
  });
  assert.equal(route, true);
  console.log("First three bosses defeated. Following the path to the guard.");
  await page.waitForFunction(() => window.labTest.game().story.phase === "guard" && window.labTest.game().story.sayDone);
  await dialogue("guard");
  await advance("passage");
  assert.deepEqual(await fight(), expected.slice(3));
  await page.waitForFunction(() => window.labTest.game().story.phase === "ending" && window.labTest.game().story.sayDone);
  await dialogue("director");
  await advance("done");
  console.log("Director scene completed.");
  const clear = await page.evaluate(() => {
    const t = window.labTest, game = t.game();
    const hero = t.st("lab"), index = t.We.findIndex(stage => stage.id === "biolab_b1");
    return {
      clears: hero.stagesCleared, mvps: hero.mvpsDefeated, killed: game.bossKills,
      drops: [game.runLoot,game.runCards,game.runEggs,game.runJewels].flat().length,
      regular: [549,550].map(gs => t.Ff(hero,gs).includes(index)),
      canSkip: ["locked","skip"].map(id => t.P3(id,"biolab_story")),
    };
  });
  assert.ok(clear.clears.includes(BIOLAB_STORY_ID));
  assert.ok(!clear.mvps.includes("ygnizem"));
  assert.equal(clear.drops, 0);
  assert.equal(clear.killed, 6);
  assert.deepEqual(clear.regular, [false,true]);
  assert.deepEqual(clear.canSkip, [false,true]);
  await page.evaluate(() => window.labTest.open("skip"));
  await card(BIOLAB_ID).click();
  assert.equal(await skip.isVisible(), true);
  await skip.click();
  await page.locator("#npc-options button.primary").click();
  await page.waitForFunction(() => window.labTest.st("skip").stagesCleared.includes("biolab_story"));
  console.log("Second character skipped the chapter.");
  await page.evaluate(() => window.labTest.regular());
  const expedition = await page.evaluate(() => {
    const g = window.labTest.game(), fights = [];
    if (g.story || g.isStory || g.script.bosses.length !== 6) throw Error("Unexpected regular expedition");
    for (const { t } of g.script.bosses) {
      g.time = t;
      g.spawn(.05);
      const boss = g.bosses[0];
      if (!boss || !g.spawnable(boss.x,boss.y)) throw Error("No boss at " + t);
      g.damageEnemy(boss,boss.maxHp*2,{src:"bash",final:true});
      if (!boss.tierFury) throw Error("Missing T4 fury");
      g.time += 1;
      g.forceKill(boss);
      fights.push(boss.def.id);
    }
    return fights;
  });
  assert.deepEqual(expedition, expected);
  assert.deepEqual(errors, []);
  console.log("Biolab chapter, guided rescue, six bosses, skip and normal expedition passed.");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
