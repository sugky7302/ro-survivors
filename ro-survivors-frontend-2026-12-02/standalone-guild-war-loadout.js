import {warDraft,warBuild} from "./standalone-guild-war-rules.js";

// A membership UUID identifies one account's current guild seat. Never store
// passes, profiles, live combat stats or rewards with these local preferences.
const fallback=new Map();
export function warLoadout(member,job,storage=()=>globalThis.localStorage){
  const key="ro-survivors.guild-war-kit.v1."+member+"."+job;
  function read(){
    let raw=fallback.get(key);
    if(!raw)try{raw=storage().getItem(key);}catch{return null;}
    if(!raw)return null;
    try{
      const saved=JSON.parse(raw);
      const build=warDraft(job,saved?.build);
      if(!build)return null;
      const start=Number.isSafeInteger(saved.start)&&warBuild(job,build)?saved.start:null;
      return {build,start};
    }catch{return null;}
  }
  function save(input,start=null){
    const build=warDraft(job,input);
    if(!build)return;
    const raw=JSON.stringify({build,start});
    try{
      storage().setItem(key,raw);
      fallback.delete(key);
    }catch{
      // Storage can be blocked or full. Retain this tab's last choice.
      fallback.set(key,raw);
    }
  }
  return {read,save};
}
