import { warBuild, warDraft } from "./standalone-guild-war-rules.js";

// A membership UUID identifies one account's current guild seat. Never store
// passes, profiles, live combat stats or rewards with these local preferences.
const fallback=new Map();
export const WAR_RECORD_SLOTS=5;
export function warLoadout(member,job,storage=()=>globalThis.localStorage,gender){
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
  // Manual records are independent of the auto-saved draft and hourly lock.
  // Keep each in its own key so a broken entry can't erase another slot.
  function recordKey(n){
    if(!Number.isInteger(n)||n<1||n>WAR_RECORD_SLOTS)throw RangeError("無效的紀錄格。");
    return key+".record."+n;
  }
  function readRecord(n){
    const k=recordKey(n);
    let raw;
    try{raw=storage().getItem(k);}catch{throw Error("無法讀取紀錄，請檢查瀏覽器的儲存權限。");}
    if(raw==null)return null;
    try{
      const {name,build,at}=JSON.parse(raw);
      const kit=warDraft(job,build,gender);
      if(kit&&typeof name==="string"&&name.length<=16&&Number.isFinite(at)){
        return {name,build:kit,at};
      }
    }catch{}
    return {invalid:true};
  }
  function saveRecord(n,name,input){
    const k=recordKey(n),build=warDraft(job,input,gender);
    if(!build)throw Error("配置無法儲存，請檢查天賦、技能及裝備。");
    const entry={name:name.trim().slice(0,16)||"配置 "+n,build,at:Date.now()};
    try{storage().setItem(k,JSON.stringify(entry));}
    catch{throw Error("儲存失敗，請檢查瀏覽器空間或儲存權限。");}
  }
  function deleteRecord(n){
    const k=recordKey(n);
    try{storage().removeItem(k);}catch{throw Error("刪除失敗，請檢查瀏覽器的儲存權限。");}
  }
  return {read,save,readRecord,saveRecord,deleteRecord};
}
