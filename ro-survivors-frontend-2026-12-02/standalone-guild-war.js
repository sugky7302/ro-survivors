import {partyServerURL} from "./standalone-party-client.js";
import {WAR_JOBS,WAR_CARDS,WAR_ACTIONS,STANDARD,SLOTS,WAR_STAGE,WAR_MONSTERS,WAR_WEAPONS,WAR_PROTOCOL,freshBuild,warBuild,warStats,
  warAppearance,gearOptions,warSlots,skillFits,equipWeapon,validWarTalents} from "./standalone-guild-war-rules.js";
import {mountNativeWar} from "./standalone-guild-war-view.js";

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

// Keep only a local draft for a quick return. The server owns the locked kit.
let recent;
export function openGuildWar({profile,guild,member,native,current,emblem,ticket,onClose,suspend,resume}){
  const {gender}=profile.look, job=profile.look.promotion??profile.look.job, def=WAR_JOBS[job];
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
  let treeJob=job,branch=0,closeTalents;
  let build=freshBuild(job),page="talents",endpoint,round,arena,socket,renew,retry,timeout,disposed=false;
  let locked=false,connecting=false,retries=0,statusRequest=0,scene,returning=false;
  const cards=Object.entries(WAR_CARDS).map(([key,spec])=>{
    const id=Number(key),info=native.card(id);
    return {id,...spec,...info};
  });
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
          const top=content.scrollTop;step("skills");content.scrollTop=top;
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
        if(!slots[k]){
          line.append(text("b","盾牌"),text("small","雙手武器無法搭配盾牌或盾牌卡。"));
          content.append(line);
          continue;
        }
        line.append(text("b",slots[k][0]+" ×"+slots[k][1]));
        const options=text("div",null,"war-options");
        for(const i of gearOptions(job,k,gender)){
          const [name,desc]=variants[i];
          const conflict=k==="weapon"&&build.skills.find(id=>!skillFits(id,i));
          const b=button("",()=>{
            const count=build.cards.length;
            if(k==="weapon")equipWeapon(build,i);
            else build.gear[k]=i;
            const top=content.scrollTop;step("gear");content.scrollTop=top;
            if(count>build.cards.length)notify("已改用雙手武器，盾牌及盾牌卡已卸下。");
          });
          b.disabled=locked||!!conflict;b.className="war-choice";b.dataset.slot=k;b.dataset.variant=i;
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
      tools.append(button("更新戰況",()=>loadStatus(true)),button("返回準備",()=>step("talents"),true));
    }
  }
  function renderTalents(){
    // The character tab supplies the translated instructions, reset controls
    // and responsive tree layout. Only this copy can change the war draft.
    const hero=native.preview(profile,{...build,weaponId:WAR_WEAPONS[build.gear.weapon].id});
    const board=text("div",null,"talent-trees");
    const row=document.querySelector("#cp-tab-talents .cp-reset-row").cloneNode(true);
    const reset=row.querySelector("#cp-reset"),specReset=row.querySelector("#cp-spec-reset");
    reset.removeAttribute("id");specReset.removeAttribute("id");
    reset.dataset.warReset="";specReset.dataset.warSpecReset="";
    const tip=text("div",null,"tooltip hidden");
    content.append(board,row,tip);

    // A body-level popup would sit behind the modal guild window.
    function confirm(title,message,action,accept){
      panel.close();
      const dialog=text("dialog",null,"ro-window npc-window");
      const body=text("div",null,"ro-body"),buttons=text("div",null,"btn-row pad");
      body.append(text("div",message,"npc-text"));
      buttons.append(text("span",null,"spacer"),button("取消",()=>dialog.close()),
        button(action,()=>{dialog.close();accept();},true));
      dialog.append(text("div",title,"ro-title"),body,buttons);
      dialog.setAttribute("aria-label",title);
      dialog.onclose=()=>dialog.remove();
      content.append(dialog);
      dialog.showModal();
      buttons.lastElementChild.focus();
    }
    function render(effect){
      panel.render(treeJob,branch,effect);
      const active=WAR_JOBS[treeJob]?treeJob:job;
      notify(locked?"本場配置已鎖定。":native.jobName(active,gender)+"剩餘 "+native.trees.skillLeft(hero,active)+" 點");
    }
    function update(effect){
      build.talents=hero.talents;
      build.spec=hero.spec??null;
      render(effect);
    }
    const panel=native.createTalentPanel({
      read:()=>hero,board,tooltip:tip,reset,specReset,locked,
      onChange:update,
      onJob(id){treeJob=id;branch=id===job?(build.spec??0):0;render();},
      onBranch(index){branch=index;render();},
      onSpec(index){
        const name=board.querySelector(".tree-col.t"+index+" .tree-head b").textContent;
        confirm("專精","選擇「"+name+"」為本場專精？可免費重置。","選擇",()=>{
          hero.spec=branch=index;
          update({pick:index});
        });
      },
    });
    closeTalents=panel.close;
    const load=button("帶入目前天賦",()=>{
      panel.close();
      const original=current?.talents??{};
      const spec=def.base&&[0,1,2].includes(current?.spec)?current.spec:null;
      const talents=native.trees.normalizeTalents(job,original,spec);
      if(!validWarTalents(job,talents,spec))return notify("目前配點無法套用，請手動配點。");
      const total=Object.values(talents).reduce((n,r)=>n+r,0);
      if(!total&&spec===null)return notify("角色尚無可帶入的天賦，已保留本場配點。");
      hero.talents=talents;
      if(spec===null)delete hero.spec;
      else hero.spec=spec;
      treeJob=job;branch=spec??0;
      update();
      content.scrollTop=0;
      const skipped=Object.keys(original).some(id=>original[id]>0&&original[id]!==talents[id]);
      notify("已帶入 "+total+" 點"+(skipped?"，已略過進階、其他專精或超額配點。":"，可繼續調整。"));
    });
    load.dataset.warImport="";
    load.disabled=reset.disabled=specReset.disabled=locked;
    row.insertBefore(load,specReset);
    reset.onclick=()=>{
      const next=native.trees.resetTalents(hero,treeJob);
      if(Object.keys(next).length===Object.keys(hero.talents).length)return;
      confirm(reset.textContent,"重置本場"+native.jobName(treeJob,gender)+"的天賦並取回點數？","重置",()=>{
        hero.talents=next;
        update();
      });
    };
    specReset.onclick=()=>confirm(specReset.textContent,"重置本場專精並取回二轉天賦點數？","重置",()=>{
      const old=hero.spec;
      delete hero.spec;
      hero.talents=native.trees.resetTalents(hero,job);
      update({reset:[old]});
    });
    render();
  }
  function renderCards(){
    const slots=warSlots(build.gear.weapon);
    const capacity=Object.values(slots).reduce((n,[,count])=>n+count,0);
    const available=cards.filter(card=>slots[card.slot]);
    const query=text("input");query.type="search";query.placeholder="搜尋卡名或效果";query.setAttribute("aria-label",query.placeholder);
    const slot=text("select");slot.setAttribute("aria-label","卡片部位");slot.add(new Option("全部部位",""));
    for(const [k,[name]] of Object.entries(slots))slot.add(new Option(name,k));
    const mvp=button("只看王卡",()=>{mvp.setAttribute("aria-pressed",String(mvp.getAttribute("aria-pressed")!=="true"));filter();});
    mvp.setAttribute("aria-pressed","false");
    const rack=text("div",null,"war-rack"),bar=text("div",null,"war-filters"),list=text("div",null,"war-cards");
    bar.append(query,slot,mvp);
    content.append(text("p","每種卡限一張，含王卡。戰前配置本小時固定。撿經驗寶石升級，用 Zeny 開寶箱。陣亡保留成長，離場或整點結算後清空。"),rack,bar,list);
    const enter=button("進入戰場",()=>connect(),true);enter.id="war-enter";
    tools.append(enter);
    const options=available.map(card=>{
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
  async function loadStatus(show=false){
    const request=++statusRequest;
    try{
      const cfg=await (await fetch(new URL("./standalone-party-config.json",import.meta.url),{signal:AbortSignal.timeout(6000)})).json();
      if(!cfg.enabled)throw Error();
      const url=new URL("guild-war",partyServerURL(cfg.serverUrl));
      const response=await fetch(url,{signal:AbortSignal.timeout(6000)});
      if(!response.ok)throw Error();
      const next=await response.json();
      if(disposed||request!==statusRequest)return null;
      if(next.protocol!==WAR_PROTOCOL){
        notify(labels.upgrade);
        return null;
      }
      if(!Number.isFinite(next.start)||!Array.isArray(next.rows))throw Error();
      const first=!round;
      if(round?.start!==next.start)locked=false;
      if(!connecting && first && recent?.member===member && recent.start===next.start && recent.job===job&&warBuild(job,recent.build,gender)){
        restoreLocked(recent.build);
        step("cards");
        notify("本場配置已鎖定，可直接重新進場。");
      }
      round=next;endpoint=url;
      header();
      if(show || (page==="score"&&!connecting))step("score");
      return next;
    }catch{
      if(!disposed&&request===statusRequest)notify("公會戰服務尚未開放或無法連線。");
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
    else{step("cards");notify(detail);}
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
      const state=await loadStatus();
      if(disposed||returning)return;
      if(!state || state.paused)return fail(status.textContent===labels.upgrade?labels.upgrade:"公會戰服務尚未開放或暫停中。");
      if(start!==undefined&&state.start!==start)return leave("finish",state.previous);
      const pass=await ticket();
      if(disposed||returning)return;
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
          if(packet.error==="locked"&&packet.job===job&&warBuild(job,packet.build,gender)){
            restoreLocked(packet.build);
            return fail("本場配置已恢復，請再按進入戰場。");
          }
          return fail(packet.error==="locked"?"請換回本場原職業。":labels[packet.error]??"無法加入公會戰。");
        }
        if(packet.t==="result")return leave("finish",packet);
        if(packet.t==="welcome"){
          clearTimeout(timeout);
          connecting=false;retries=0;locked=true;
          recent={member,job,start:packet.start,build:structuredClone(build)};
          // Older v2 battle nodes omit the cosmetic layers in their welcome.
          if(!packet.profile.look.equip)packet.profile.look=display.look;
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
    recent=null;
    head.replaceChildren(text("b","整點結算　·　"+(result?.winner ? result.winner.name+" 取得城池" : "本場無人取得城池")));
    content.replaceChildren(score(result?.rows??[]));content.scrollTop=0;
    tools.replaceChildren(button("下一場",()=>{locked=false;round=null;header();step("talents");void loadStatus();},true));
  }
  root.addEventListener("close",()=>{
    if(!scene&&!root.open)dispose();
  });
  root.addEventListener("keydown",e=>e.stopPropagation());
  root.showModal();
  header();step("talents");void loadStatus();
  return {close,get inBattle(){return !!scene;}};
}
