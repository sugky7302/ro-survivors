import {CENTER,WAR_ACTIONS} from "./standalone-guild-war-rules.js";

const width=CENTER.x*2,height=CENTER.y*2;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function circle(ctx,x,y,r,color,stroke=0){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
  if(stroke){ctx.lineWidth=stroke;ctx.strokeStyle=color;ctx.stroke();}
  else{ctx.fillStyle=color;ctx.fill();}
}
function polygon(ctx,points,color){
  ctx.beginPath();
  for(const [x,y] of points)ctx.lineTo(x,y);
  ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function floor(){
  const image=document.createElement("canvas");
  image.width=width;image.height=height;
  const ctx=image.getContext("2d");
  ctx.fillStyle="#394052";ctx.fillRect(0,0,width,height);
  for(let y=0;y<height;y+=40)for(let x=0;x<width;x+=64){
    ctx.fillStyle=["#666e80","#6e7383","#777b89","#717888"][(x/64*7+y/40*13+Math.floor(x*y/12000))%4];
    ctx.fillRect(x+1,y+1,62,38);
    ctx.fillStyle="#ffffff22";ctx.fillRect(x+1,y+1,62,2);
    ctx.fillStyle="#28283833";ctx.fillRect(x+1,y+37,62,2);
    if((x/64+y/40)%3===1)polygon(ctx,[[x+40,y],[x+38,y+6],[x+28,y+10],[x+38,y+4]],"#454d5b88");
  }
  ctx.translate(CENTER.x,CENTER.y);
  for(let i=0;i<4;i++){
    ctx.fillStyle="#393d56";ctx.fillRect(-106,0,212,660);
    ctx.fillStyle="#752d45";ctx.fillRect(-102,0,204,660);
    for(const sign of [-1,1]){
      ctx.fillStyle="#d7af6a";ctx.fillRect(96*sign-1,0,3,660);
      ctx.fillRect(78*sign,0,1,660);
      ctx.fillStyle="#a04b50";ctx.fillRect(73*sign,0,3,660);
      for(let k=0;k<640;k+=28)polygon(ctx,[[87*sign,k],[93*sign,k+10],[87*sign,k+20],[81*sign,k+10]],"#c7925e");
    }
    for(let k=240;k<=600;k+=80){
      polygon(ctx,[[0,k-29],[44,k],[0,k+29],[-44,k]],"#914053");
      polygon(ctx,[[0,k-26],[40,k],[0,k+26],[-40,k]],"#752d45");
    }
    ctx.rotate(Math.PI/2);
  }
  for(const [r,c] of [[214,"#242c3f88"],[207,"#34384d"],[202,"#c29c68"],[199,"#50576c"],[177,"#b99c73"],[174,"#444d65"]])circle(ctx,0,0,r,c);
  for(let i=0;i<32;i++){
    polygon(ctx,[[0,-198],[6,-189],[0,-180],[-6,-189]],i%4?"#978569":"#ffde94");
    if(i%4===0){
      polygon(ctx,[[-45,-59],[0,-166],[45,-59]],"#95846b");
      polygon(ctx,[[-42,-59],[0,-159],[0,-59]],"#65708b");
      polygon(ctx,[[42,-59],[0,-159],[0,-59]],"#3c4259");
    }
    ctx.rotate(Math.PI/16);
  }
  for(const [r,c] of [[106,"#c5a674"],[103,"#545d73"],[98,"#3e465b"],[76,"#ad9058"],[73,"#333953"]])circle(ctx,0,0,r,c);
  ctx.translate(-CENTER.x,-CENTER.y);
  const vignette=ctx.createRadialGradient(640,480,160,640,480,770);
  vignette.addColorStop(0,"#22253900");vignette.addColorStop(1,"#121c36bb");
  ctx.fillStyle=vignette;ctx.fillRect(0,0,width,height);
  for(let i=0;i<4;i++){
    const size=i%2?height:width;
    for(let x=0;x<size;x+=40){
      ctx.fillStyle="#181e30";ctx.fillRect(x,0,40,26);
      ctx.fillStyle="#67728b";ctx.fillRect(x,1,38,15);
      ctx.fillStyle="#c1ae8e";ctx.fillRect(x,15,38,2);
      if(x%160===0){ctx.fillStyle="#282e48";ctx.fillRect(x,0,38,35);ctx.fillStyle="#a69170";ctx.fillRect(x+3,0,32,26);}
    }
    ctx.translate(size,0);ctx.rotate(Math.PI/2);
  }
  return image;
}
function crystal(ctx,time,active){
  ctx.save();ctx.translate(CENTER.x,CENTER.y);
  const color=active?"#ffe17b":"#85dcff";
  circle(ctx,0,0,49,"#191e37");circle(ctx,0,-4,46,"#977146");circle(ctx,0,-6,40,"#433d4f");
  circle(ctx,0,-6,34,color,2);
  const y=-47+Math.sin(time/480)*5;
  const light=ctx.createRadialGradient(0,y,6,0,y,98);
  light.addColorStop(0,color+"cc");light.addColorStop(1,color+"00");
  ctx.fillStyle=light;ctx.fillRect(-99,y-99,198,198);
  ctx.translate(0,y);
  polygon(ctx,[[0,-48],[29,-2],[0,41],[-29,-2]],"#613425");
  polygon(ctx,[[0,-45],[-26,-2],[0,-10]],"#ffffcf");
  polygon(ctx,[[0,-45],[26,-2],[0,-10]],color);
  polygon(ctx,[[0,-10],[-26,-2],[0,38]],active?"#ffc139":"#469bfa");
  polygon(ctx,[[0,-10],[26,-2],[0,38]],active?"#d3752d":"#2a60ab");
  polygon(ctx,[[0,-41],[7,-8],[0,31],[-8,-8]],"#ffffffab");
  for(let i=0;i<14;i++){
    const angle=i*2.4+time/2000;
    circle(ctx,Math.cos(angle)*38,40-((i*13+time/26)%114),i%3?1:2,color);
  }
  ctx.restore();
}
async function monster(kind){
  if(!["skel_soldier","skeleton_general","orc_warrior"].includes(kind))return;
  const base=new URL("./assets/sprites/",import.meta.url);
  const sheet=await (await fetch(new URL(kind+".json",base))).json();
  const img=new Image();img.src=new URL(sheet.image,base).href;await img.decode();
  return (ctx,p,action,now)=>{
    const anim=sheet.actions[action]??sheet.actions.idle;
    const frames=anim.dirs[p.face]??anim.dirs[0];
    const [x,y,w,h,ax,ay,flip]=sheet.frames[frames[Math.floor(now/anim.delay)%frames.length]];
    ctx.save();ctx.translate(p.x,p.y);
    const scale=p.kind==="skeleton_general"?.92:.78;
    ctx.scale(flip?-scale:scale,scale);ctx.drawImage(img,x,y,w,h,-ax,-ay,w,h);ctx.restore();
  };
}

export function mountWarArena(root,session,build,native,emblem,send){
  const ui=document.createElement("div");
  ui.className="war-arena";
  ui.innerHTML='<canvas aria-label="公會戰場，方向鍵或拖曳移動，點選目標集火"></canvas>'+
    '<div class="war-hud"><b></b><meter min="0" aria-label="華麗金屬血量"></meter><span></span></div>'+
    '<button type="button" class="war-ranks"></button><div class="war-player"></div>'+
    '<div role="status" class="war-toast"></div><button type="button" class="war-focus">鎖定金屬</button>';
  const dock=document.createElement("div");
  dock.className="war-dock";
  const skills=new Map();
  for(const id of build.skills){
    const img=document.createElement("img"),skill=native.skill(id);
    img.alt=img.title=skill.name;
    if(skill.icon)img.src=skill.icon;
    skills.set(id,img);dock.append(img);
  }
  ui.append(dock);
  root.append(ui);
  const get=k=>ui.querySelector(k),canvas=get("canvas"),ctx=canvas.getContext("2d");
  const meter=get("meter"),notice=get(".war-toast"),rank=get(".war-ranks"),focus=get(".war-focus");
  const own=get(".war-player"),art=floor(),people=new Map(),sprites=new Map(),effects=[];
  const keys=new Set(),controller=new AbortController(),listen={signal:controller.signal};
  let x0=0,y0=0,zoom=1,pointer,goal,lock=null,stick=null,request,last=0,lastSend=0,moving=false;
  let world=session,received=performance.now(),rows=session.rows,expanded=false,until=0,hold=undefined,me;
  meter.max=session.maxMetal;
  const guildName=id=>rows.find(r=>r.id===id)?.name??"無";
  function notify(value){
    notice.textContent=value;
    until=performance.now()+3900;
  }
  function updateRank(){
    rank.replaceChildren();
    const label=document.createElement("b");label.textContent=expanded?"收合戰況 ▴":"攻佔排行 ▾";
    rank.append(label);
    for(const [i,row] of rows.slice(0,expanded?rows.length:3).entries()){
      const line=document.createElement("span");
      line.append(emblem(row.emblem),(i+1)+" "+row.name+"　"+row.score+" 分");
      if(expanded)line.append("　攻佔 "+row.captures+(row.bonus?" +1":"")+" · 擊殺 "+row.kills);
      rank.append(line);
    }
  }
  rank.onclick=()=>{expanded=!expanded;updateRank();};
  function toggleTarget(id) {
    lock=lock===id?null:id;
    send({t:"focus",id:lock});
    focus.textContent=lock===0?"解除鎖定":"鎖定金屬";
  }
  focus.onclick=()=>{toggleTarget(0);if(lock===0)goal=CENTER;else goal=null;};
  function receive(packet) {
    if(packet.t==="roster"){
      rows=packet.rows;updateRank();
      const next=new Set();
      for(const entity of packet.entities){
        next.add(entity.id);
        if(people.has(entity.id))continue;
        const p={...entity};
        people.set(p.id,p);
        if(p.id===session.me)me=p;
        if(p.kind){
          if(!sprites.has(p.kind))sprites.set(p.kind,monster(p.kind).catch(()=>null));
          sprites.get(p.kind).then(draw=>p.draw=draw);
        }else{
          native.compose(p.look).then(parts=>{
            p.draw=(context,unit,action,time)=>native.draw(context,parts,action,unit.face,Math.floor(time/115),unit.x,unit.y,.95);
          }).catch(()=>{});
        }
      }
      for(const id of people.keys())if(!next.has(id))people.delete(id);
      return;
    }
    if(packet.t!=="frame")return;
    world=packet;received=performance.now();
    for(const [id,x,y,hp,face,respawn,buff,guard,slow] of world.entities){
      const p=people.get(id);if(!p)continue;
      p.x??=x;p.y??=y;
      Object.assign(p,{tx:x,ty:y,hp,face,respawn,buff,guard,slow});
    }
    if(!me)return;
    if(hold!==world.holder){
      hold=world.holder;focus.disabled=me.guild===hold;
      if(focus.disabled&&lock===0){toggleTarget(0);goal=null;}
      focus.textContent=focus.disabled?"防守金屬":lock===0?"解除鎖定":"鎖定金屬";
    }
    if(!me.hp || (lock!==null&&lock!==0&&!people.get(lock)?.hp)){
      if(lock!==null)toggleTarget(lock);
      goal=null;
      if(!focus.disabled)focus.textContent="鎖定金屬";
    }
    meter.value=world.hp;
    const seconds=Math.max(0,Math.ceil((session.end-world.at)/1000));
    get(".war-hud b").textContent="華麗金屬　"+Math.ceil(world.hp)+" / "+session.maxMetal;
    get(".war-hud span").textContent="防守 "+guildName(hold)+"　·　"+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    own.textContent=world.paused?"服務暫停，等待恢復":me.hp?"HP "+me.hp+" / "+me.mhp:
      "陣亡　"+Math.max(0,Math.ceil((me.respawn-world.at)/1000))+" 秒後復活";
    for(const event of world.events){
      if(event.kind==="capture")notify(event.guild+" 攻佔成功！　最後一擊 "+event.by);
      if(event.kind==="kill")notify(event.by+" 擊倒 "+event.victim);
      const source=people.get(event.from);
      if(event.from===session.me && skills.has(event.skill)){
        const icon=skills.get(event.skill);
        if(!icon.getAnimations().length)icon.animate([{filter:"brightness(2)"},{filter:"none"}],{duration:370});
      }
      if(source && event.kind==="support"){
        effects.push({...event,x:source.x,y:source.y,born:received});
      }
      if(source && event.kind==="hit"){
        source.attack=received+240;
        effects.push({...event,sx:source.x,sy:source.y,born:received});
      }
    }
    if(effects.length>90)effects.splice(0,effects.length-90);
  }
  const directions={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
  root.addEventListener("keydown",e=>{
    if(directions[e.code]){e.preventDefault();keys.add(e.code);goal=null;}
  },listen);
  root.addEventListener("keyup",e=>{keys.delete(e.code);e.stopPropagation();},listen);
  window.addEventListener("blur",()=>{keys.clear();stick=goal=pointer=null;},listen);
  canvas.onpointerdown=e=>{
    if(!me||pointer)return;
    canvas.setPointerCapture(e.pointerId);
    pointer={id:e.pointerId,x:e.offsetX,y:e.offsetY};
    const x=e.offsetX/zoom+x0,y=e.offsetY/zoom+y0;
    const enemy=[...people.values()].filter(t=>t.guild!==me.guild&&t.hp).find(t=>Math.hypot(t.x-x,t.y-26-y)<38);
    if(enemy)toggleTarget(enemy.id);
    else if(Math.hypot(x-CENTER.x,y-CENTER.y+20)<64 && hold!==me.guild){toggleTarget(0);goal=lock===0?CENTER:null;}
    else goal={x,y};
  };
  canvas.onpointermove=e=>{
    if(pointer?.id!==e.pointerId)return;
    const x=e.offsetX-pointer.x,y=e.offsetY-pointer.y;
    if(Math.hypot(x,y)>9){stick={x,y};goal=null;}
  };
  canvas.onlostpointercapture=()=>{stick=pointer=null;};
  function input(now){
    let dx=stick?.x??0,dy=stick?.y??0;
    if(goal){
      dx=goal.x-me.x;dy=goal.y-me.y;
      if(Math.hypot(dx,dy)<(goal===CENTER?95:20)){dx=dy=0;goal=null;}
    }
    for(const code of keys){dx+=directions[code][0];dy+=directions[code][1];}
    const len=Math.hypot(dx,dy);
    if((len && now-lastSend>90)||(!len&&moving)){
      lastSend=now;moving=!!len;
      send({t:"move",x:dx/(len||1),y:dy/(len||1)});
    }
  }
  function draw(now){
    request=requestAnimationFrame(draw);
    if(!me||me.x===undefined)return;
    input(now);
    if(now>until&&notice.textContent)notice.textContent="";
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio);
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    const ease=1-Math.exp(-Math.max(0,now-last)/64);last=now;
    for(const p of people.values()){
      if(p.tx===undefined)continue;
      p.x+=(p.tx-p.x)*ease;p.y+=(p.ty-p.y)*ease;
    }
    zoom=Math.max(.82,Math.min(w/width,h/height));
    x0=clamp(me.x-w/zoom/2,-28,Math.max(-28,width+28-w/zoom));
    y0=clamp(me.y-h/zoom/2,-48,Math.max(-48,height+48-h/zoom));
    if(width*zoom<w)x0=(width-w/zoom)/2;
    if(height*zoom<h)y0=(height-h/zoom)/2;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle="#141b2b";ctx.fillRect(0,0,w,h);
    ctx.scale(zoom,zoom);ctx.translate(-x0,-y0);ctx.imageSmoothingEnabled=false;
    ctx.textAlign="center";ctx.font="bold 15px sans-serif";ctx.lineJoin="round";
    const caption=(v,x,y,color)=>{
      ctx.lineWidth=3;ctx.strokeStyle="#111827";ctx.strokeText(v,x,y);
      ctx.fillStyle=color;ctx.fillText(v,x,y);
    };
    ctx.drawImage(art,0,0);
    crystal(ctx,now,hold!==me.guild);
    const labels=[];
    if(lock===0)circle(ctx,CENTER.x,CENTER.y,55,"#ffedac",3);
    for(const p of [...people.values()].sort((a,b)=>a.y-b.y)){
      if(!p.hp||p.tx===undefined)continue;
      const x=p.x,y=p.y,ally=me.guild===p.guild,color=me===p?"#82f4ae":ally?"#8cdfff":p.kind?"#ffbb69":"#ff7e8b";
      ctx.fillStyle="#0d112365";ctx.beginPath();ctx.ellipse(x,y,21,9,0,0,Math.PI*2);ctx.fill();
      if(!p.kind||lock===p.id){
        ctx.strokeStyle=lock===p.id?"#fff9a4":color;ctx.lineWidth=2;ctx.stroke();
      }
      const action=p.attack>now?"attack":Math.hypot(p.x-p.tx,p.y-p.ty)>1?"walk":"idle";
      if(p.draw)p.draw(ctx,p,action,now);
      else circle(ctx,x,y-19,14,color);
      if(p.guard>world.at)circle(ctx,x,y-28,32,"#aedaff",2);
      if(!p.kind || p.hp<p.mhp){
        ctx.fillStyle="#10162b";ctx.fillRect(x-26,y+4,52,7);
        ctx.fillStyle=color;ctx.fillRect(x-25,y+5,50*p.hp/p.mhp,5);
      }
      if(p.name && p.x>=x0 && p.x<=x0+w/zoom)labels.push({x,y:y-72,name:guildName(p.guild)+" · "+p.name,color,self:me===p});
    }
    const placed=[];
    for(const label of labels.sort((a,b)=>Number(b.self)-Number(a.self)||b.y-a.y)){
      const half=ctx.measureText(label.name).width/2;
      let y=label.y;
      for(const prev of placed)if(Math.abs(prev.x-label.x)<prev.half+half+4 && Math.abs(y-prev.y)<18)y=prev.y-18;
      if(y<label.y-76)continue;
      const x=clamp(label.x,x0+half+5,x0+w/zoom-half-5);
      placed.push({x,y,half});
      caption(label.name,x,y,label.color);
    }
    for(let i=effects.length-1;i>=0;i--){
      const e=effects[i],age=now-e.born;
      if(age>520){effects.splice(i,1);continue;}
      if(e.kind==="support"){
        ctx.globalAlpha=1-age/520;
        circle(ctx,e.x,e.y,16+age*.09,"#82ffcf",3);ctx.globalAlpha=1;
        continue;
      }
      const element=WAR_ACTIONS[e.skill]?.element;
      const glow=({fire:"#ff9e4d",holy:"#fff79b",water:"#6cefff",wind:"#d1b5ff",poison:"#ce9bff"})[element];
      const color=e.to===me.id?"#ff7984":e.to===0?"#ffde68":"#fff2df";
      if(e.skill!=="basic"&&age<360){
        ctx.globalAlpha=.65*(1-age/360);
        const shade=glow??color;
        circle(ctx,e.x,e.y-22,10+age*.15,shade,2);
        for(let k=0;k<8;k++){
          const a=k*Math.PI/4+age/800,r=14+age*.17;
          circle(ctx,e.x+r*Math.cos(a),e.y-22+r*Math.sin(a),2.5,shade);
        }
        ctx.globalAlpha=1;
      }
      if(age<160){
        ctx.strokeStyle=color;ctx.lineWidth=e.skill==="basic"?1.5:3.5;
        ctx.beginPath();ctx.moveTo(e.sx,e.sy-23);ctx.lineTo(e.x,e.y-24);ctx.stroke();
        circle(ctx,e.x,e.y-24,6+age*.07,color,1.5);
      }
      if(e.to===me.id||e.from===me.id){
        ctx.globalAlpha=1-age/540;caption(e.amount,e.x+14,e.y-38-age*.10,color);ctx.globalAlpha=1;
      }
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const size=Math.min(128,w*.25);
    ctx.fillStyle="#111827c9";ctx.fillRect(w-size-10,h-size*.75-62,size,size*.75);
    const dot=(p,color,r)=>circle(ctx,w-size-10+p.x/width*size,h-size*.75-62+p.y/width*size*.75,r,color);
    dot(CENTER,"#ffdd64",4);
    for(const p of people.values())if(p.hp&&p.name)dot(p,me===p?"#75ffb3":p.guild===me.guild?"#7ad9ff":"#ff7779",me===p?4:3);
    if(pointer&&stick){circle(ctx,pointer.x,pointer.y,35,"#ffffff88",2);circle(ctx,pointer.x+clamp(stick.x,-32,32),pointer.y+clamp(stick.y,-32,32),14,"#ffffff99");}
  }
  updateRank();notify("方向鍵或拖曳移動　·　點敵人或金屬集火");
  request=requestAnimationFrame(draw);
  return {receive,notify,destroy(){controller.abort();cancelAnimationFrame(request);ui.remove();}};
}
