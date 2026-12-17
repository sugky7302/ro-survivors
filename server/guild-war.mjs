// One authority per castle. No client reports damage, HP, kills or a winner.
import {existsSync,readFileSync,writeFileSync,renameSync} from "node:fs";
import {CENTER,HOUR,METAL_HP,PVP_RATIO,RESPAWN,WAR_ACTIONS,skillMode,warBuild,warStats}
  from "../ro-survivors-frontend-2026-12-02/standalone-guild-war-rules.js";
import {validatePartyProfile} from "../ro-survivors-frontend-2026-12-02/standalone-party-protocol.js";

export function standings(rows,original) {
  return rows.map(row=>({...row,bonus:Number(row.id===original),score:row.captures+Number(row.id===original)}))
    .sort((a,b)=>b.score-a.score || b.bonus-a.bonus || b.kills-a.kills || a.reached-b.reached);
}

export function newRound(now,owner=null,previous=null) {
  const start=Math.floor(now/HOUR)*HOUR;
  const rows=owner?[{...owner,captures:0,kills:0,reached:0}]:[];
  return {start,end:start+HOUR,owner,holder:owner?.id??null,hp:METAL_HP,sequence:0,rows,previous};
}

export function creditCapture(round,row) {
  if (round.holder===row.id) return false;
  row.captures++;
  row.reached=++round.sequence;
  round.holder=row.id;
  round.hp=METAL_HP;
  return true;
}

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const living=p=>p.hp>0;
const identity=({id,name,emblem})=>({id,name,emblem});
const pose=a=>[a.id,Math.round(a.x),Math.round(a.y),Math.ceil(a.hp),a.face,a.respawn||0,a.buff||0,a.guard||0,a.slow||0];
const monsterTypes=[
  ["skel_soldier",420,26,74],["orc_warrior",540,34,64],["skeleton_general",1700,53,57],
];

export function createGuildWar({now=Date.now,random=Math.random,file=null,owner=null,log=()=>{}}={}) {
  let round=newRound(now(),owner),last=now(),lastSave=last,dirty=false,failed=false;
  let seats=new Map(),serial=0,revision=0,events=[],mobSerial=0,nextSpawn=0;
  const players=new Map(),monsters=new Map();
  if(file&&existsSync(file)){
    // Fail closed rather than silently replacing a corrupt impact ledger.
    const saved=JSON.parse(readFileSync(file,"utf8"));
    if(saved.v!==1||!Array.isArray(saved.round?.rows)||saved.round.end!==saved.round.start+HOUR||
       !(saved.round.hp>0&&saved.round.hp<=METAL_HP))throw Error("Invalid guild war journal");
    round=saved.round;
    seats=new Map(saved.seats);
    serial=saved.serial;
  }
  function save() {
    if(!file)return;
    const body=JSON.stringify({v:1,round,seats:[...seats],serial});
    writeFileSync(file+".tmp",body,{mode:0o600,flush:true});
    renameSync(file+".tmp",file);
    lastSave=now();
    dirty=failed=false;
  }
  function persist(){
    if(!file)return;
    try{save();}catch(error){
      if(!failed)log("Guild war paused: "+error.message);
      failed=true;
    }
  }
  function record(kind,detail){
    events.push({kind,...detail});
    if(events.length>160)events.shift();
  }
  const rank=()=>standings(round.rows,round.owner?.id);
  function boundary(at) {
    if(failed){
      if(at-lastSave>1000){lastSave=at;persist();}
      if(failed)return;
    }
    if(at<round.end)return;
    const rows=rank();
    const top=rows[0];
    // With a vacant castle and no captures, a unique kill lead breaks the
    // zero-score tie. No guild reached a capture if everyone stayed at zero.
    const winner=top && (top.score>0 || top.kills>(rows[1]?.kills??0)) ? identity(top) : null;
    const result={start:round.start,end:round.end,winner,rows};
    round=newRound(at,winner,result);
    players.clear();monsters.clear();seats.clear();events=[];
    revision++;serial=0;mobSerial=0;nextSpawn=0;last=at;
    persist();
  }
  function status() {
    const at=now();boundary(at);
    return {now:at,start:round.start,end:round.end,owner:round.owner,holder:round.holder,
      metal:round.hp,maxMetal:METAL_HP,rows:rank(),previous:round.previous,paused:failed};
  }
  function place(p,at) {
    const a=random()*Math.PI*2;
    p.x=CENTER.x+Math.cos(a)*490;p.y=CENTER.y+Math.sin(a)*355;
    p.hp=p.mhp;p.face=0;p.respawn=0;p.protect=at+2200;
    p.next=at+500;p.guard=p.slow=p.buff=p.speedUp=p.curse=p.stun=p.silence=0;
    p.bleed=p.dot=null;p.target=null;p.input=null;p.cloneHp=0;
    p.cooldowns=p.build.skills.map((_,i)=>at+600+i*250);
  }
  function join(user,rawProfile,loadout,start) {
    const at=now();boundary(at);
    if(failed)return {error:"unavailable"};
    if(start!==round.start)return {error:"ended"};
    const clean=validatePartyProfile(rawProfile);
    const job=clean?.look.promotion??clean?.look.job;
    const build=clean&&warBuild(job,loadout);
    if(!build)return {error:"build"};
    const {gender,hair,hairColor,cloth,advancedOutfit}=clean.look;
    const look={job,gender,hair,hairColor,cloth,advancedOutfit};
    const old=seats.get(user.seat);
    if(old&&old.guild!==user.guild)return {error:"switched"};
    if(old&&(old.look.job!==job||JSON.stringify(old.build)!==JSON.stringify(build)))return {error:"locked",build:old.build,job:old.look.job};
    let row=round.rows.find(r=>r.id===user.guild);
    if(!row){
      row={id:user.guild,name:user.name,emblem:user.emblem,captures:0,kills:0,reached:0};
      round.rows.push(row);
    }
    let p=old;
    if(!p) {
      const stats=warStats(job,build);
      p={id:++serial,name:clean.name,look,guild:user.guild,build,stats,mhp:stats.mhp,
        revive:stats.revives||0,clockAt:0,freezeAt:0,cloneAt:0,punkAt:0,cloneUntil:0,cloneHp:0};
      place(p,at);
      seats.set(user.seat,p);
    }
    p.input=null;p.target=null;p.offline=0;
    players.set(p.id,p);revision++;
    dirty=true;
    return {id:p.id};
  }
  function leave(id){
    const p=players.get(id);
    if(!p)return;
    p.input=null;p.target=null;p.offline=now()+5000;
  }
  function control(id,input){
    const p=players.get(id);
    if(!p||p.offline||!living(p)||now()>=round.end||failed)return;
    if(input.t==="move" && Number.isFinite(input.x)&&Number.isFinite(input.y)){
      p.input={x:clamp(input.x,-1,1),y:clamp(input.y,-1,1),until:now()+400};
    }else if(input.t==="focus"&&(input.id===null||Number.isSafeInteger(input.id))){
      p.target=input.id;
    }
  }
  function spawn(at) {
    if(at<nextSpawn || monsters.size>=Math.min(45,6+players.size*2))return;
    nextSpawn=at+850;
    const i=++mobSerial, a=random()*Math.PI*2;
    const [kind,hp,damage,speed]=monsterTypes[i%9===0?2:i%2];
    monsters.set(-i,{id:-i,x:CENTER.x+Math.cos(a)*350,y:CENTER.y+Math.sin(a)*260,
      hp,mhp:hp,kind,damage,speed,face:0,next:at+1200,elite:i%9===0});
    revision++;
  }
  function move(p,dx,dy,len) {
    const d=Math.hypot(dx,dy);
    if(!d)return;
    const step=Math.min(d,len);
    p.x=clamp(p.x+dx/d*step,36,CENTER.x*2-36);
    p.y=clamp(p.y+dy/d*step,40,CENTER.y*2-40);
    const r=distance(p,CENTER);
    if(r<48){
      p.x=CENTER.x+48*(p.x-CENTER.x)/(r||1);
      p.y=CENTER.y+48*(p.y-CENTER.y)/(r||1);
    }
    p.face=(Math.round(Math.atan2(-dx,dy)*4/Math.PI)+8)%8;
  }
  function heal(p,amount){
    if(living(p))p.hp=Math.min(p.mhp,p.hp+amount);
  }
  function metal(p,amount,at) {
    if(round.holder===p.guild)return 0;
    const dealt=Math.min(round.hp,amount);
    round.hp-=dealt;
    dirty=true;
    if(round.hp===0){
      const row=round.rows.find(r=>r.id===p.guild);
      creditCapture(round,row);
      record("capture",{guild:row.name,by:p.name});
      persist();
    }
    return dealt;
  }
  function hit(from,to,raw,at,skill="basic",reaction=false) {
    if(!living(from)||!Number.isFinite(raw)||raw<=0)return;
    const player=from.id>0, s=from.stats??{},d=to.stats??{};
    const magic=WAR_ACTIONS[skill]?.magic || skill==="counter";
    let damage=raw;
    if(!reaction && player){
      damage*=(1+(s.damageMult||0))*(magic?s.magic:1)*(from.buff>at?1.25:1);
      if(random()<(s.critChance||0))damage*=1.5+(s.critMult||0);
      if(random()<(s.doubleChance||0))damage*=2;
    }
    if(to===CENTER){
      if(round.holder===from.guild)return;
      damage=metal(from,damage,at);
    }else{
      if(!living(to)||to.protect>at||player&&from.guild===to.guild)return;
      if(to.id>0){
        if(player)damage*=PVP_RATIO;
        if(!reaction){
          if(to.cloneUntil>at && to.cloneHp>0){to.cloneHp-=damage;return;}
          if(random()<(d.flee||0)){
            if(d.punkSpeed&&at>=to.punkAt){to.speedUp=at+2000;to.punkAt=at+6000;}
            if(d.marionette&&at>=to.cloneAt){to.cloneUntil=at+2000;to.cloneHp=to.mhp;to.cloneAt=at+8000;}
            return;
          }
          if(d.mayaCounter && random()<d.mayaCounter){hit(to,from,d.attack*10,at,"counter",true);return;}
        }
        damage*= (1-(d.damageReduction||0))*(1+(d.extraDamageTaken||0))*(to.guard>at?.60:1);
        if(!player)damage*=1-(from.elite?d.demonResist||0:d.neutralResist||0);
        damage*=100/(100+(d.armor||0)*2);
        if(d.clockGuard&&damage>=to.mhp*.2&&at>=to.clockAt){damage*=1-d.clockGuard;to.clockAt=at+8000;}
      }else{
        if(to.elite)damage*=1+(s.bossEliteMult||0)+(magic?s.magicBossDamage||0:s.physicalBossDamage||0);
        if(!magic)damage*=1+(s.physicalMobDamage||0);
        if(to.kind==="orc_warrior")damage*=1+(s.orcDamage||0);
        else damage*=1+(s.bossUndeadMult||0);
      }
      damage*=to.curse>at?1.25:1;
      to.hp=Math.max(0,to.hp-damage);
      if(!living(to)){
        if(to.id>0){
          if(to.revive>0){to.revive--;to.hp=to.mhp;to.protect=at+1000;persist();}
          else{
            to.respawn=at+RESPAWN;
            if(player){
              round.rows.find(r=>r.id===from.guild).kills++;
              record("kill",{by:from.name,victim:to.name});
              persist();
            }
          }
        }else{
          monsters.delete(to.id);revision++;
          heal(from,35*(1+(s.potionMult||0)));
        }
      }else if(!reaction){
        if(random()<(s.stunChance||0))to.stun=at+500;
        if(magic&&s.timeholderMatk&&at>=from.freezeAt){
          from.freezeAt=at+10000;
          for(const mob of monsters.values())if(distance(from,mob)<280)mob.stun=at+1500;
        }
        if(skillModeSafe(skill)==="control")to.slow=at+1800*(1-(d.nightmareSlowResist||0));
        if(skill==="lokis_veil")to.silence=at+1000*(1-(d.silenceResist||0));
        if(skillModeSafe(skill)==="zone"||["fire","poison"].includes(WAR_ACTIONS[skill]?.element))
          to.dot={source:from.id,next:at+1000,ticks:3,power:raw*.12*(1+(s.dotDmg||0))};
        if(random()<(d.nightmareCurseChance||0))from.curse=from.slow=at+4000;
        if(!magic && random()<(d.killerMantisChance||0))from.bleed={source:to.id,next:at+1000,ticks:3,power:to.mhp};
        if(d.meleeReflect&&distance(from,to)<=145)hit(to,from,damage*d.meleeReflect,at,"reflect",true);
        if(random()<(d.darkLordMeteorChance||0))hit(to,from,450,at,"meteor_storm",true);
      }
    }
    if(player && !reaction && random()<(s.hunterFlyChance||0))heal(from,damage*.10);
    record("hit",{from:from.id,to:to.id??0,x:Math.round(to.x),y:Math.round(to.y),amount:Math.round(damage),skill});
  }
  function skillModeSafe(key){return key==="basic"?"basic":skillMode(key);}
  function nearest(p,group,reach) {
    let best=null,range=reach;
    for(const entity of group){
      const d=distance(p,entity);
      if(d<=reach&&entity.id===p.target)return entity;
      if(d<=range){best=entity;range=d;}
    }
    return best;
  }
  function cast(p,skill,at,targets) {
    const mode=skillModeSafe(skill), s=p.stats,cd=WAR_ACTIONS[skill]?.cd??1;
    if(["heal","guard","buff","speed"].includes(mode)){
      const allies=[...players.values()].filter(a=>a.guild===p.guild&&living(a)&&distance(a,p)<200);
      if(mode==="heal"){
        if(!allies.some(a=>a.hp<a.mhp))return false;
        for(const a of allies)heal(a,100+12*cd);
      }else{
        const key=mode==="guard"?"guard":mode==="speed"?"speedUp":"buff";
        for(const a of mode==="buff"?allies:[p])a[key]=at+Math.min(4000,cd*550);
      }
      record("support",{from:p.id,skill});return true;
    }
    const reach=mode==="basic"?s.reach:mode==="orbit"?140:WAR_ACTIONS[skill].melee?165:280*(1+(s.projSpeedMult||0));
    const target=nearest(p,targets,reach);
    if(!target)return false;
    p.protect=0;
    const area={control:145,aoe:120,zone:110,orbit:145}[mode];
    const power=mode==="basic"?1:({single:1.35,multi:1.22,projectile:1.15,control:.52,aoe:.87,zone:.75,orbit:.8}[mode])*(.75+.27*cd);
    const center=mode==="orbit"?p:target;
    const damage=s.attack*power;
    for(const t of area?targets.filter(t=>distance(t,center)<=area*(1+(s.areaMult||0))):[target]){
      hit(p,t,damage,at,skill);
    }
    return true;
  }
  function simulate(at,dt) {
    if(!players.size)return;
    dirty=true;
    spawn(at);
    for(const p of [...players.values(),...monsters.values()]){
      if(p.offline && at>=p.offline){players.delete(p.id);revision++;continue;}
      if(!living(p)){
        if(p.respawn && at>=p.respawn)place(p,at);
        continue;
      }
      for(const key of ["dot","bleed"]){
        const effect=p[key];
        if(effect && effect.next<=at){
          const source=players.get(effect.source);
          if(source)hit(source,p,effect.power,at,key,true);
          effect.next+=1000;
          if(--effect.ticks<=0)p[key]=null;
        }
      }
      if(!living(p)||p.stun>at||p.offline)continue;
      const slow=p.slow>at ? .5 : 1;
      if(p.id<0){
        const target=nearest(p,[...players.values()].filter(living),Infinity);
        if(!target)continue;
        if(distance(p,target)>42)move(p,target.x-p.x,target.y-p.y,dt*p.speed*slow);
        else if(p.next<=at){hit(p,target,p.damage,at);p.next=at+1050;}
        continue;
      }
      const s=p.stats,walking=p.input?.until>at&&!!(p.input.x||p.input.y);
      if(walking)move(p,p.input.x*1000,p.input.y*1000,dt*s.speed*slow*(p.speedUp>at?1.2:1));
      heal(p,dt*((s.regen||0)+(walking?s.regenMoving||0:0)));
      const targets=[...players.values()].filter(t=>t.guild!==p.guild&&living(t)&&t.protect<=at);
      targets.push(...monsters.values());
      if(round.holder!==p.guild)targets.push(CENTER);
      if(at>=p.next&&cast(p,"basic",at,targets))p.next=at+850/(1+(s.basicAttackSpeed||0))/(p.speedUp>at?1.25:1);
      if(p.silence>at)continue;
      p.build.skills.forEach((skill,i)=>{
        if(!living(p)||at<p.cooldowns[i])return;
        if(cast(p,skill,at,targets))p.cooldowns[i]=at+WAR_ACTIONS[skill].cd*1000/(s.haste+(WAR_ACTIONS[skill].magic?s.castHaste||0:0));
      });
    }
  }
  function separate(){
    // Keep feet visible when players converge on the same point.
    const units=[...players.values(),...monsters.values()].filter(living);
    for(const [i,a] of units.entries())for(let j=i+1;j<units.length;j++){
      const b=units[j],min=a.id>0&&b.id>0?42:27;
      if(Math.abs(a.x-b.x)>=min||Math.abs(a.y-b.y)>=min)continue;
      const d=distance(a,b);
      if(d>=min)continue;
      const dx=d?(a.x-b.x)/d:1,dy=d?(a.y-b.y)/d:0;
      const n=(min-d)*.45;
      for(const [p,sign] of [[a,1],[b,-1]]){
        const x=clamp(p.x+dx*n*sign,36,2*CENTER.x-36),y=clamp(p.y+dy*n*sign,40,2*CENTER.y-40);
        if(Math.hypot(x-CENTER.x,y-CENTER.y)>=48){p.x=x;p.y=y;}
      }
    }
  }
  function tick() {
    const at=now();
    boundary(at);
    if(!failed){
      const elapsed=clamp(at-last,0,200);
      if(elapsed){simulate(at,elapsed/1000);separate();}
      if(dirty&&at-lastSave>=5000)persist();
    }
    last=at;
    const updates=events;events=[];
    return {start:round.start,at,hp:round.hp,holder:round.holder,revision,events:updates,
      entities:[...players.values(),...monsters.values()].map(pose),paused:failed};
  }
  function roster(){
    return [...players.values(),...monsters.values()].map(p=>p.id>0?
      {id:p.id,name:p.name,guild:p.guild,look:p.look,mhp:p.mhp}:{id:p.id,kind:p.kind,mhp:p.mhp});
  }
  return {join,leave,control,status,tick,save,roster,rank,get start(){return round.start;}};
}
