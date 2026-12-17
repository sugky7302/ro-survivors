import assert from "node:assert/strict";
import {WAR_CARDS} from "../ro-survivors-frontend-2026-12-02/standalone-guild-war-catalog.js";
const save=page=>page.evaluate(()=>[localStorage.getItem("ro-survivors.characters.v1"),localStorage.getItem("ro-survivors.account.v1")]);

export async function verifyWar({a,b,alice,bob,guildDB,war,click,guild,screen}){
  assert.equal(guildDB.rpc("ro_guild_war_pass",bob),null);
  const pass=guildDB.rpc("ro_guild_war_pass",alice);
  assert.equal(guildDB.redeem(pass).name,"星光旅團");
  assert.equal(guildDB.redeem(pass),null);
  await b.locator("#town-guild").click();
  await click(b,"創會教學");
  await click(b,"完成並領取");
  await guild(b).getByPlaceholder(/公會名稱（/).fill("新月軍團");
  await click(b,"建立公會");
  await click(b,"確認創立");
  await guild(b).getByText("新月軍團",{exact:true}).waitFor();
  const before=await Promise.all([save(a),save(b)]);
  async function prepare(page,size){
    const dialog=page.locator("#guild-war");
    await page.locator("#guild-war-open").click();
    await dialog.waitFor();
    const skill=dialog.locator("[data-skill]:enabled");
    await screen(page,"war-skills-"+size);
    const next=dialog.getByRole("button",{name:"選擇裝備",exact:true});
    assert.ok(await next.isDisabled());
    for(let i=0;i<3;i++)await skill.nth(i).click();
    await next.click();
    await dialog.locator('[data-slot="weapon"][data-variant="1"]').click();
    await screen(page,"war-gear-"+size);
    await dialog.getByRole("button",{name:"選擇卡片",exact:true}).click();
    assert.equal(await dialog.locator("[data-card]").count(),Object.keys(WAR_CARDS).length);
    await dialog.getByRole("button",{name:"只看王卡"}).click();
    const maya=dialog.locator('[data-card="4146"]');
    await maya.click();
    assert.equal(await maya.getAttribute("aria-pressed"),"true");
    await dialog.locator('[data-card="4128"]').click();
    await dialog.getByText(/盾牌插槽已滿/).waitFor();
    await maya.click();
    assert.equal(await maya.getAttribute("aria-pressed"),"false");
    await maya.click();
    await dialog.locator('[data-card="4147"]').click();
    await screen(page,"war-cards-"+size);
    assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.querySelector("section").scrollWidth<=d.querySelector("section").clientWidth+1));
    await dialog.locator("#war-enter").click();
    await dialog.locator(".war-player").getByText(/HP/).waitFor();
  }
  await prepare(a,"desktop");
  await prepare(b,"mobile");
  for(const page of [a,b]){
    await page.locator(".war-ranks").getByText(/新月軍團/).waitFor();
    await page.locator(".war-ranks").getByText(/星光旅團/).waitFor();
    await page.locator(".war-focus").click();
  }
  await a.waitForFunction(()=>document.querySelector("#guild-war meter")?.value<18000);
  await b.waitForFunction(()=>document.querySelector("#guild-war meter")?.value<18000);
  assert.ok(war.arena.status().metal<18000);
  await a.waitForFunction(()=>document.querySelector("#guild-war meter")?.value<16500);
  await screen(a,"war-battle-desktop");
  await screen(b,"war-battle-mobile");
  await b.locator("#guild-war .ro-title button").click();
  await b.locator("#guild-war").waitFor({state:"detached"});
  await b.locator("#guild-war-open").click();
  await b.locator("#war-enter").click();
  await b.locator(".war-player").getByText(/HP/).waitFor();
  assert.equal(war.arena.roster().filter(r=>r.id>0).length,2);
  war.nextHour();
  for(const page of [a,b]){
    await page.locator("#guild-war").getByText(/整點結算/).waitFor();
    await page.locator("#guild-war .ro-title button").click();
    await page.locator("#guild-war").waitFor({state:"detached"});
    assert.ok(await guild(page).isVisible());
  }
  assert.deepEqual(await Promise.all([save(a),save(b)]),before);
  console.log("Two guilds share the metal and scoreboard. Desktop and mobile draft, one-use passes and unchanged saves passed.");
}
