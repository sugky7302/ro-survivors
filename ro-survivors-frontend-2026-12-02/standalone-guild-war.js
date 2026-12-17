import {partyServerURL} from "./standalone-party-client.js";
import {WAR_JOBS,WAR_CARDS,WAR_ACTIONS,STANDARD,SLOTS,WAR_STAGE,WAR_MONSTERS,WAR_WEAPONS,WAR_PROTOCOL,freshBuild,warBuild,warStats,
  warAppearance,gearOptions,warSlots,skillFits,equipWeapon,validWarTalents} from "./standalone-guild-war-rules.js";
import {mountNativeWar} from "./standalone-guild-war-view.js";
import {warLoadout} from "./standalone-guild-war-loadout.js";

const labels={
  upgrade:"前端與戰鬥服務版本不同，請重新整理或等候伺服器更新。",
  membership:"會籍已變更，請重新確認。",unavailable:"戰鬥服務暫時無法驗證會籍。",
  build:"請確認職業天賦、技能、裝備與插槽。", ended:"上一場已結束，請重新開啟公會戰。",
  switched:"本場已代表另一公會參戰。",replaced:"已在其他視窗出戰。",
  expired:"連線已過期，請重新進場。",rate:"操作太頻繁，請稍後重試。",
};
const text=(tag,copy,cls)=>{
  const e=document.createElement(tag);
  if(copy!=null)e.textContent=copy;
  if(cls)e.className=cls;
  return e;
};
function button(copy,click,primary=false){
  const b=text("button",copy,"ro-btn small"+(primary?" primary":""));
  b.type="button";b.onclick=click;return b;
}
function picture(source) {
  const img=document.createElement("img");img.alt="";img.loading="lazy";
  if(source)img.src=source;
  return img;
}
function timeOf(ms) {
  return new Date(ms).toLocaleTimeString("zh-TW",{timeZone:"Asia/Taipei",hour12:false,hour:"2-digit",minute:"2-digit"});
}

export function openGuildWar({profile,guild,member,native,emblem,ticket,onClose,suspend,resume}){
  const job=profile.look.promotion??profile.look.job, def=WAR_JOBS[job];
  if(!def)throw Error("job");
  const root=text("dialog",null,"ro-window");
  root.id="guild-war";root.setAttribute("aria-label","公會戰");
  root.innerHTML='<div class="ro-title"><strong>公會戰 · 普隆德拉</strong><button type="button" class="ro-btn small">返回公會</button></div>'+
    '<div class="war-sheet"><div class="war-round"></div><nav></nav><section></section>'+
    '<div class="war-bottom"><span role="status"></span></div></div>';
  const get=key=>root.querySelector(key), content=get("section"), status=get('[role="status"]');
  const tools=get(".war-bottom"),head=get(".war-round"),nav=get("nav");
  const close=()=>scene?void leave("close"):root.close();
  get(".ro-title button").onclick=close;
  document.body.append(root);
  const memory=warLoadout(member,job),saved=memory.read();
  let build=saved?.build??freshBuild(job),page=0,endpoint,round,arena,socket,renew,retry,timeout,disposed=false;
  let locked=saved?.start!=null,connecting=false,retries=0,pendingStatus,validUntil=0,scene,returning=false;
  let cards;
  const readyPage=()=>build.skills.length===def.limit?4:0;
  const remember=()=>memory.save(build,locked?round?.start:null);
  const selectedCount=slot=>build.cards.filter(id=>WAR_CARDS[id].slot===slot).length;
  function notify(copy){status.textContent=copy;}
  function score(rows){
    const table=text("table",null,"war-ranking");
    table.innerHTML="<thead><tr><th>公會</th><th>攻佔</th><th>原城主</th><th>總分</th><th>擊殺</th></tr></thead>";
    for(const row of rows){
      const tr=table.insertRow();
      tr.insertCell().append(emblem(row.emblem)," "+row.name);
      for(const number of [row.captures,row.bonus?"+1":"—",row.score,row.kills])tr.insertCell().textContent=number;
    }
    return table;
  }
  function header(){
    head.replaceChildren(
      text("b",guild+"　·　"+profile.name+"（"+native.jobName(job,gender)+"）"),
      text("span",round?timeOf(round.start)+"–"+timeOf(round.end)+"　原城主　"+(round.owner?.name??"無"):"每個整點開戰"));
  }
  function restoreLocked(kit){
    build=structuredClone(kit);
    locked=true;
    treeJob=job;branch=build.spec??0;
  }
  function step(next){
    if(connecting)return;
    closeTalents?.();closeTalents=null;
    page=next;
    root.classList.toggle("panel-window",page==="talents");
    content.className=page==="talents"?"ro-body panel-body":"";
    content.replaceChildren();content.scrollTop=0;
    nav.replaceChildren();tools.replaceChildren(status);
    notify("");
    const pages={talents:"① 職業天賦",skills:"② 出戰技能",gear:"③ 制式裝備",cards:"④ 選擇卡片",score:"戰況"};
    for(const [key,title] of Object.entries(pages)){
      const b=button(title,()=>step(key),page===key);
      b.disabled=key==="cards"&&build.skills.length!==def.limit;
      b.dataset.warTab=key;
      b.setAttribute("aria-pressed",String(key===page));
      nav.append(b);
    }
    if(page==="talents"){
      renderTalents();
      tools.append(button("選擇技能",()=>step("skills"),true));
    }else if(page==="skills"){
      const list=text("div",null,"war-skills");
      content.append(text("p","選滿 "+def.limit+" 招，起始技能可取消。入場後自動施放，打怪升級可強化技能，達到 Lv.20 可選神祇。"),list);
      for(const id of def.skills){
        const meta=native.skill(id),used=build.skills.includes(id),fits=skillFits(id,build.gear.weapon);
        const choice=button("",()=>{
          if(used)build.skills=build.skills.filter(s=>s!==id);
          else if(build.skills.length<def.limit)build.skills.push(id);
          else return notify("已選滿，請先取消一招。");
          remember();
          const top=content.scrollTop;step(0);content.scrollTop=top;
        });
        choice.dataset.skill=id;choice.className="war-choice";choice.disabled=locked||!fits;
        choice.setAttribute("aria-pressed",String(used));
        const description=text("span");
        description.append(text("b",meta.name),text("small",fits?"基礎冷卻 "+WAR_ACTIONS[id].cd+" 秒":WAR_ACTIONS[id].shield?"需裝備盾牌":"需戰鎚、拳套或魔法書"));
        choice.append(picture(meta.icon),description,text("strong",used?"✓":"＋"));
        list.append(choice);
      }
      const next=button("選擇裝備",()=>step("gear"),true);
      next.disabled=build.skills.length!==def.limit;
      tools.append(next);
      notify("已選 "+build.skills.length+" / "+def.limit+" 招");
    }else if(page==="gear"){
      const slots=warSlots(build.gear.weapon);
      content.append(text("p",native.jobName(job,gender)+"的城戰配給 · 數字為卡槽數。個人裝備、精煉、寶石和寵物不會帶入。"));
      for(const [k,variants] of Object.entries(STANDARD)){
        const line=text("div",null,"war-gear");
        line.append(text("b",SLOTS[k][0]+" ×"+SLOTS[k][1]));
        variants.forEach(([name,desc],i)=>{
          const b=button("",()=>{build.gear[k]=i;remember();const top=content.scrollTop;step(1);content.scrollTop=top;});
          b.disabled=locked;b.className="war-choice";b.dataset.slot=k;b.dataset.variant=i;
          b.setAttribute("aria-pressed",String(build.gear[k]===i));
          const copy=text("span");copy.append(text("b",name),text("small",conflict?"請先取消「"+native.skill(conflict).name+"」":desc));
          b.append(copy);
          options.append(b);
        }
        line.append(options);
        content.append(line);
      }
      const stats=warStats(job,build),ready=build.skills.length===def.limit;
      notify("生命 "+stats.mhp+"　·　"+STANDARD.weapon[build.gear.weapon][0]);
      tools.append(button(ready?"選擇卡片":"選擇技能",()=>step(ready?"cards":"skills"),true));
    }else if(page==="cards"){
      renderCards();
    }else if(page===4){
      renderSummary();
    }else{
      content.append(text("p","每小時一場。擊破華麗金屬的最後一擊記 1 次，金屬回滿，攻佔者改為防守。打敵方玩家為 10% 傷害，同會免傷。"),
        text("p","原城主開場 +1 分並優先贏得同分。其他公會同分比玩家擊殺數，再比誰先達到該攻佔次數。"));
      if(round){
        content.append(text("h3","本場防守　"+(round.rows.find(r=>r.id===round.holder)?.name??"尚無")+"　·　華麗金屬 "+Math.ceil(round.metal)+" / "+round.maxMetal));
        if(round.rows.length)content.append(score(round.rows));
        if(round.previous){
          content.append(text("h3","上一場城主　"+(round.previous.winner?.name??"無人攻佔")),score(round.previous.rows));
        }
      }
      tools.append(button("更新戰況",()=>loadStatus(true)),button("返回準備",()=>step(readyPage()),true));
    }
  }
  function enterButton(){
    const enter=button("進入戰場",()=>connect(),true);
    enter.id="war-enter";
    tools.append(enter);
  }
  function renderSummary(){
    const summary=text("div",null,"war-summary");
    function group(label,items){
      const row=text("div",null,"war-items");
      for(const {icon,name} of items){
        const item=text("span");
        if(icon)item.append(picture(icon));
        item.append(name);
        row.append(item);
      }
      summary.append(text("h3",label),row);
    }
    group("技能",build.skills.map(id=>native.skill(id)));
    group("制式裝備",Object.keys(STANDARD).map(k=>({name:STANDARD[k][build.gear[k]][0]})));
    group("卡片　"+build.cards.length+" / 9",build.cards.map(id=>native.card(id)));
    content.append(summary);
    notify(locked&&round?"本場配置已鎖定，可直接重新進場。":"已載入上次配置，可直接進場。");
    enterButton();
  }
  function renderCards(){
    // Compute descriptions and build the full catalog only on the editor tab.
    cards??=Object.entries(WAR_CARDS).map(([key,spec])=>{
      const id=Number(key);
      return {id,...spec,...native.card(id)};
    });
    const query=text("input");query.type="search";query.placeholder="搜尋卡名或效果";query.setAttribute("aria-label",query.placeholder);
    const slot=text("select");slot.setAttribute("aria-label","卡片部位");slot.add(new Option("全部部位",""));
    for(const [k,[name]] of Object.entries(slots))slot.add(new Option(name,k));
    const mvp=button("只看王卡",()=>{mvp.setAttribute("aria-pressed",String(mvp.getAttribute("aria-pressed")!=="true"));filter();});
    mvp.setAttribute("aria-pressed","false");
    const rack=text("div",null,"war-rack"),bar=text("div",null,"war-filters"),list=text("div",null,"war-cards");
    bar.append(query,slot,mvp);
    content.append(text("p","每種卡限一張，含王卡。戰前配置本小時固定。撿經驗寶石升級，用 Zeny 開寶箱。陣亡保留成長，離場或整點結算後清空。"),rack,bar,list);
    enterButton();
    const options=cards.map(card=>{
      const b=button("",()=>toggle(card));
      b.className="war-choice";b.dataset.card=card.id;
      const desc=text("span");
      desc.append(text("b",(card.mvp?"★ ":"")+card.name),text("small",SLOTS[card.slot][0]+" · "+card.effects));
      b.append(picture(card.icon),desc,text("strong","＋"));
      list.append(b);
      return {card,b};
    });
    function filter(){
      const word=query.value.trim().toLowerCase();
      let count=0;
      for(const {card,b} of options){
        b.hidden=!!((slot.value&&card.slot!==slot.value)||(mvp.getAttribute("aria-pressed")==="true"&&!card.mvp)||
          ![card.name,card.effects,String(card.id)].join(" ").toLowerCase().includes(word));
        if(!b.hidden)count++;
      }
      notify("已裝 "+build.cards.length+" / "+capacity+"　·　顯示 "+count+" / "+available.length+" 種");
    }
    function toggle(card){
      if(locked)return;
      if(build.cards.includes(card.id))build.cards=build.cards.filter(n=>n!==card.id);
      else if(selectedCount(card.slot)>=SLOTS[card.slot][1])return notify(SLOTS[card.slot][0]+"插槽已滿，請先移除卡片。");
      else build.cards.push(card.id);
      remember();
      refresh();
    }
    function refresh(){
      for(const {card,b} of options){
        const chosen=build.cards.includes(card.id);
        b.setAttribute("aria-pressed",String(chosen));b.lastChild.textContent=chosen?"✓":"＋";b.disabled=locked;
      }
      rack.replaceChildren();
      for(const [key,[name,n]] of Object.entries(slots)){
        const b=button(name+" "+selectedCount(key)+"/"+n,()=>{slot.value=key;query.value="";mvp.setAttribute("aria-pressed","false");filter();});
        rack.append(b);
      }
      for(const id of build.cards){
        const card=cards.find(c=>c.id===id),b=button(card.name+" ×",()=>toggle(card),true);
        b.disabled=locked;rack.append(b);
      }
      filter();
    }
    slot.onchange=query.oninput=filter;
    refresh();
  }
  // Opening the dialog and immediately pressing Enter share a single lookup.
  // Only reuse a short-lived result within the same server hour. Joining
  // always needs a fresh pass and a server-confirmed round and loadout.
  function loadStatus(force=false){
    if(!force&&round&&!round.paused&&performance.now()<validUntil)return Promise.resolve(round);
    if(!pendingStatus)pendingStatus=fetchStatus().finally(()=>{pendingStatus=null;});
    return pendingStatus;
  }
  async function fetchStatus(){
    validUntil=0;
    try{
      if(!endpoint){
        const cfg=await (await fetch(new URL("./standalone-party-config.json",import.meta.url),{signal:AbortSignal.timeout(6000)})).json();
        if(disposed)return null;
        if(!cfg.enabled)throw Error();
        endpoint=new URL("guild-war",partyServerURL(cfg.serverUrl));
      }
      const began=performance.now();
      const response=await fetch(endpoint,{cache:"no-store",signal:AbortSignal.timeout(6000)});
      if(!response.ok)throw Error();
      const next=await response.json();
      if(disposed)return null;
      if(next.protocol!==WAR_PROTOCOL){
        notify(labels.upgrade);
        return null;
      }
      if(!Number.isFinite(next.start)||!Array.isArray(next.rows))throw Error();
      const wasLocked=locked;
      if((round?.start??saved?.start)!==next.start)locked=false;
      round=next;
      validUntil=began+Math.min(5000,next.end-next.now-1000);
      header();
      if(!connecting){
        if(page===3||wasLocked!==locked)step(page);
        else if(page===4&&locked)notify("本場配置已鎖定，可直接重新進場。");
      }
      return next;
    }catch{
      if(!disposed)notify("公會戰服務尚未開放或無法連線。");
      return null;
    }
  }
  function stop(){
    clearTimeout(timeout);clearTimeout(retry);clearInterval(renew);
    const old=socket;socket=null;old?.close();
    connecting=false;tools.inert=nav.inert=content.inert=false;
  }
  function report(message){
    if(arena)arena.notify(message);
    else notify(message);
  }
  function dispose(){
    if(disposed)return;
    disposed=true;closeTalents?.();stop();root.remove();onClose();
  }
  async function leave(mode,detail){
    if(returning||disposed)return;
    returning=true;
    stop();
    const previous=scene;
    arena?.destroy();arena=null;
    if(previous){
      await previous.loading?.catch(()=>{});
      await previous.exit?.();
      scene=null;
      if(!resume()){dispose();return;}
    }
    returning=false;
    if(mode==="close"){dispose();return;}
    if(!root.open)root.showModal();
    if(mode==="finish")finish(detail);
    else{step(readyPage());notify(detail);}
  }
  function fail(reason){void leave("error",reason);}
  function launch(packet) {
    if(scene){
      arena?.reconnect(packet);
      return;
    }
    const stats=warStats(job,build);
    // Only issued pieces are applied here. Monster cards are applied
    // once using the game's own card definitions in the native loadout.
    const issued=warStats(job,{...build,cards:[]});
    const kit={...build,stage:WAR_STAGE,pool:Object.keys(WAR_MONSTERS),
      mhp:stats.mhp,weaponId:WAR_WEAPONS[build.gear.weapon].id,
      applyEquipment(s){
        s.atk+=issued.attack;s.matk+=100*issued.magic;
        s.damageMult+=issued.damageMult??0;
        s.armor+=issued.armor??0;s.damageReduction+=issued.damageReduction??0;
        s.speedMult+=issued.speedMult??0;s.haste+=issued.haste-1;
        s.ext.basicAttackSpeed=(s.ext.basicAttackSpeed??0)+(issued.basicAttackSpeed??0);
        s.critChance+=issued.critChance??0;s.areaMult+=issued.areaMult??0;
        s.flee+=issued.flee??0;s.regen+=issued.regen??0;
      }};
    const quit=()=>void leave("close");
    const send=msg=>{if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(msg));};
    let roster,frame;
    // Both dialogs must be out of the browser's top layer before the native
    // canvas takes focus. Keep the same authenticated transport while loading.
    scene={};
    root.close();suspend();
    const runtime=native.launch({session:packet,build:kit,quit,active:()=>!returning&&!disposed,
      create(game,adapters){
        arena=mountNativeWar({game,session:packet,build:kit,native:adapters,emblem,send,quit});
        return arena;
      }});
    scene=runtime;
    runtime.buffer=event=>{if(event.t==="roster")roster=event;if(event.t==="frame")frame=event;};
    runtime.loading.then(()=>{
      if(scene!==runtime||returning||disposed)return;
      runtime.buffer=null;
      if(roster)arena.receive(roster);
      if(frame)arena.receive(frame);
    }).catch(error=>{
      console.warn("[guild war] Could not enter castle",error);
      if(!returning)fail("無法載入普隆德拉王座廳，請重新進場。");
    });
  }
  async function connect(rejoin=false){
    if(disposed||returning||connecting)return;
    if(!warBuild(job,build,gender))return report(labels.build);
    connecting=true;
    tools.inert=nav.inert=content.inert=true;
    report(rejoin?"連線中斷，正在重新加入…":"正在確認公會資格…");
    const start=round?.start;
    try{
      // A pass is single-use. Only request it on entry, in parallel with
      // status if that lookup is still running or needs refreshing.
      const [state,pass]=await Promise.all([loadStatus(),ticket()]);
      if(disposed||returning)return;
      if(!state || state.paused)return fail(status.textContent===labels.upgrade?labels.upgrade:"公會戰服務尚未開放或暫停中。");
      if(start!==undefined&&state.start!==start)return leave("finish",state.previous);
      if(!pass)return fail(labels.membership);
      const url=new URL(endpoint);
      url.protocol=url.protocol==="https:"?"wss:":"ws:";
      url.pathname+="/socket";
      const ws=socket=new WebSocket(url);
      timeout=setTimeout(()=>{if(ws===socket)ws.close();},9000);
      const display={name:profile.name,look:warAppearance(job,profile.look,build.gear.weapon)};
      ws.onopen=()=>ws.send(JSON.stringify({t:"join",v:WAR_PROTOCOL,start:round.start,token:pass,profile:display,build}));
      ws.onmessage=event=>{
        if(disposed||socket!==ws)return;
        const packet=JSON.parse(event.data);
        if(packet.t==="error"){
          if(packet.error==="locked"&&packet.job===job&&warBuild(job,packet.build)){
            build=packet.build;locked=true;remember();
            return fail("本場配置已恢復，請再按進入戰場。");
          }
          return fail(packet.error==="locked"?"請換回本場原職業。":labels[packet.error]??"無法加入公會戰。");
        }
        if(packet.t==="result")return leave("finish",packet);
        if(packet.t==="welcome"){
          clearTimeout(timeout);
          connecting=false;retries=0;locked=true;
          memory.save(build,packet.start);
          try{launch(packet);}catch(error){
            console.warn("[guild war] Scene unavailable",error);
            return fail("無法切換戰場，請返回選角畫面再試。");
          }
          renew=setInterval(async()=>{
            try{
              const token=await ticket();
              if(ws!==socket)return;
              if(token)ws.send(JSON.stringify({t:"renew",token}));
              else fail(labels.membership);
            }catch{if(socket===ws)ws.close();}
          },20000);
        }else if(scene?.buffer)scene.buffer(packet);else arena?.receive(packet);
      };
      ws.onclose=()=>{
        if(disposed||socket!==ws)return;
        stop();
        if(!arena||++retries>3)return fail("戰場連線中斷，請重新加入。");
        arena.suspend();
        report("連線中斷，正在重新加入…");
        retry=setTimeout(()=>connect(true),1200*retries);
      };
    }catch{if(!disposed)fail("無法驗證會籍，請重新開啟公會戰。");}
  }
  function finish(result){
    nav.replaceChildren();
    head.replaceChildren(text("b","整點結算　·　"+(result?.winner ? result.winner.name+" 取得城池" : "本場無人取得城池")));
    content.replaceChildren(score(result?.rows??[]));content.scrollTop=0;
    tools.replaceChildren(button("下一場",()=>{locked=false;round=null;header();step(readyPage());void loadStatus();},true));
  }
  root.addEventListener("close",()=>{
    if(!scene&&!root.open)dispose();
  });
  root.addEventListener("keydown",e=>e.stopPropagation());
  root.showModal();
  void loadStatus();header();step(readyPage());
  return {close,get inBattle(){return !!scene;}};
}
