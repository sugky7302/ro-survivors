import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {createGuildWar,standings,newRound,creditCapture} from "../server/guild-war.mjs";
import {freshBuild,warBuild,warStats,WAR_JOBS,WAR_CARDS,STANDARD,SLOTS,HOUR,METAL_HP} from "../ro-survivors-frontend-2026-12-02/standalone-guild-war-rules.js";

const hero={name:"守衛",look:{job:"swordsman",gender:"m",equip:{weapon:1101}},cards:[4147],level:99};
const user=(id,guild=id)=>({seat:id,guild,name:guild,emblem:1});
const build=()=>({...freshBuild("swordsman"),skills:["bash","magnum","sword_dance","shield_bash"]});
const team=(id,captures,kills=0,reached=0)=>({id,name:id,emblem:1,captures,kills,reached});

test("guild war uses the current Tower pools and all distinct monster cards, including MVPs",()=>{
  execFileSync(process.execPath,["scripts/build-guild-war-catalog.mjs","--check"]);
  for(const [job,def] of Object.entries(WAR_JOBS)){
    assert.ok(warBuild(job,{...freshBuild(job),skills:def.skills.slice(0,def.limit)}),job);
  }
  for(const id of Object.keys(WAR_CARDS)){
    const next={...build(),cards:[Number(id)]};
    assert.ok(warBuild("swordsman",next),id);
    assert.ok(Object.values(warStats("swordsman",next)).every(Number.isFinite));
  }
  for(const id of [4146,4147,4168,4128,4625])assert.ok(WAR_CARDS[id].mvp);
  assert.equal(Object.keys(WAR_CARDS).length,147);
});

test("no saved gear, card copies, temporary duplicates, invalid slots or injected skill stats",()=>{
  const validate=patch=>warBuild("swordsman",{...build(),...patch});
  for(const patch of [
    {cards:[4147,4147]},{cards:[4147,94147]},{cards:[94148]},{cards:[888888]},
    {cards:[4146,4128]},{cards:[4060,4025,4147]},{cards:["4146"]},
    {inventory:[{itemId:1101}]},{equipped:{}},{gear:{...build().gear,weapon:1101}},
    {gear:{...build().gear,armor:-1}},{gear:{...build().gear,refine:7}},
    {skills:["bash","bash","bash","bash"]},{skills:["bash","magnum"]},
    {skills:["bash","magnum","endure","meteor_storm"]},{skills:["magnum","bash","endure","shield_bash"]},
  ])assert.equal(validate(patch),null,JSON.stringify(patch));
  assert.ok(validate({cards:[4147,4025,4146,4003,4006,4100,4004,4015,4010]}));
  for(const slot of Object.keys(SLOTS))for(const index of STANDARD[slot].keys())
    assert.ok(validate({gear:{...build().gear,[slot]:index}}));
  assert.equal(warStats("swordsman",validate({cards:[4146]})).mayaCounter,.1);
});

test("scoring adds only the opening owner's point, then owner, kills, earliest to reach tied total",()=>{
  const a=team("a",2,0,7),b=team("b",3,10,5),c=team("c",3,9,4);
  assert.deepEqual(standings([b,c,a],"a").map(x=>x.id),["a","b","c"]);
  assert.equal(standings([b,c,a],"a")[0].score,3);
  assert.equal(a.captures,2);
  assert.equal(standings([b,c,a],"other")[0].id,"b");
  c.kills=10;
  assert.equal(standings([b,c,a],"other")[0].id,"c");
  assert.equal(standings([b,c,team("d",4,0,8)],"a")[0].id,"d");
  const r=newRound(HOUR+500,a);
  assert.equal(r.holder,"a");
  assert.equal(creditCapture(r,r.rows[0]),false);
  r.rows.push(team("b",0));
  assert.equal(creditCapture(r,r.rows[1]),true);
  assert.equal(creditCapture(r,r.rows[1]),false);
  assert.equal(creditCapture(r,r.rows[0]),true);
  assert.equal(creditCapture(r,r.rows[1]),true);
  assert.deepEqual(r.rows.map(x=>[x.captures,x.reached]),[[1,2],[2,3]]);
  assert.equal(standings(r.rows,"a")[0].id,"a");
});

test("one shared metal, respawning monsters, rejoin, disk recovery and exact hourly rollover",t=>{
  const dir=mkdtempSync(join(tmpdir(),"ro-war-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  let at=HOUR+1000;
  const options={now:()=>at,random:()=>0,file:join(dir,"castle.json")};
  let arena=createGuildWar(options);
  const b=build();
  assert.equal(arena.status().end,2*HOUR);
  assert.equal(arena.join(user("a"),hero,b,0).error,"ended");
  const {id}=arena.join(user("a"),hero,b,HOUR);
  assert.ok(id);
  assert.equal(arena.roster()[0].look.equip,undefined);
  assert.equal(arena.join(user("a","b"),hero,b,HOUR).error,"switched");
  assert.equal(arena.join(user("a"),hero,{...b,cards:[4147]},HOUR).error,"locked");
  arena.control(id,{t:"focus",id:0});
  let captures=0;
  for(let i=0;i<1000;i++){
    at+=100;
    if(i<25)arena.control(id,{t:"move",x:-1,y:0});
    const frame=arena.tick();
    if(i===25){assert.ok(frame.hp<METAL_HP);assert.ok(frame.entities.some(e=>e[0]<0));}
    captures+=frame.events.filter(e=>e.kind==="capture").length;
    if(captures)assert.equal(frame.hp,METAL_HP);
  }
  assert.equal(captures,1);
  assert.equal(arena.rank()[0].kills,0);
  assert.equal(arena.rank()[0].bonus,0);
  assert.equal(arena.status().holder,"a");
  arena.leave(id);arena.save();arena=createGuildWar(options);
  assert.equal(arena.status().holder,"a");
  assert.equal(arena.join(user("a"),hero,b,HOUR).id,id);
  at=2*HOUR-1;
  assert.equal(arena.status().start,HOUR);
  at++;
  const next=arena.status();
  assert.equal(next.previous.winner.id,"a");
  assert.equal(next.owner.id,"a");
  assert.equal(next.holder,"a");
  assert.deepEqual(next.rows.map(r=>[r.score,r.bonus,r.captures,r.kills]),[[1,1,0,0]]);
  assert.equal(arena.roster().length,0);
  at+=HOUR;
  assert.equal(createGuildWar(options).status().previous.winner.id,"a");
});

test("combat is server timed, enemy players take 10%, no ally damage, no kills for monsters",()=>{
  let at=0;
  const arena=createGuildWar({now:()=>at,random:()=>.25});
  const b=build(); b.gear.weapon=1;b.gear.shield=1;b.gear.armor=0;b.gear.shoes=1;
  const a=arena.join(user("a"),hero,b,0).id;
  const ally=arena.join(user("ally","a"),hero,b,0).id;
  const enemy=arena.join(user("b"),hero,b,0).id;
  arena.control(a,{t:"focus",id:enemy});
  let last,counter=0,respawned=false,down=false;
  for(let i=0;i<750;i++){
    at+=100;
    last=arena.tick();
    for(const hit of last.events.filter(e=>e.kind==="hit")){
      if(hit.from===a&&hit.to===enemy&&hit.skill==="basic"){assert.equal(hit.amount,10);counter++;}
      assert.ok(!(hit.from===a&&hit.to===ally||hit.from===ally&&hit.to===a));
    }
    const target=last.entities.find(e=>e[0]===enemy);
    if(target[3]===0)down=true;
    else if(down)respawned=true;
  }
  assert.ok(counter>0);
  assert.ok(respawned);
  assert.ok(arena.rank().find(r=>r.id==="a").kills>0);
  assert.equal(arena.status().metal,METAL_HP);
});

test("live socket uses redeemed membership, rejects forged damage and closes with the old round's winner",async t=>{
  const {createPartyServer}=await import("../server/party-server.mjs");
  const {WebSocket}=await import("ws");
  const {randomUUID}=await import("node:crypto");
  const {once}=await import("node:events");
  let at=HOUR-350;
  const arena=createGuildWar({now:()=>at,owner:team("castle",0)});
  const secret=randomUUID();
  const server=createPartyServer({guildWar:{arena,redeem:token=>token===secret?user("seat","castle"):null}});
  const url=await server.listen();
  t.after(()=>server.close());
  function open(token,buildData){
    const ws=new WebSocket(url.replace("http:","ws:")+"/guild-war/socket",{origin:"http://localhost:8214"});
    ws.once("open",()=>ws.send(JSON.stringify({t:"join",token,guild:"fake",start:0,profile:hero,build:buildData})));
    return ws;
  }
  const read=async ws=>JSON.parse((await once(ws,"message"))[0].toString());
  const invalid=open(randomUUID(),build());
  assert.equal((await read(invalid)).error,"membership");
  const bad=open(secret,{...build(),cards:[4146,4146]});
  assert.equal((await read(bad)).error,"build");
  const spoof=open(secret,build());
  const info=await read(spoof);
  assert.equal(info.rows.length,1);
  assert.equal(info.rows[0].name,"castle");
  assert.ok(!JSON.stringify(info).includes(secret));
  spoof.send(JSON.stringify({t:"damage",amount:1e15}));
  await once(spoof,"close");
  assert.equal(arena.status().metal,METAL_HP);
  const player=open(secret,build());
  const welcome=await read(player);
  assert.equal(info.me,welcome.me);
  const result=new Promise((resolve,reject)=>{
    player.on("message",data=>{
      const msg=JSON.parse(data);
      if(msg.t==="result")resolve(msg);
    });
    player.on("close",()=>reject(Error("No result")));
  });
  at=HOUR;
  const done=await result;
  assert.equal(done.winner.id,"castle");
  assert.equal(done.rows[0].bonus,1);
  const next=await (await fetch(url+"/guild-war")).json();
  assert.equal(next.start,HOUR);
  assert.equal(next.previous.winner.id,"castle");
  assert.equal(next.rows[0].score,1);
});
