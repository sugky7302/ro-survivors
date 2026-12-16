import { run } from './harness.mjs';
const tally={}; let rolls=0, chestRolls=0;
for (const job of ['wizard','knight','hunter']) for (let seed=1; seed<=8; seed++) {
  const offerLog=[]; run({ job, tier: 3, seed, strategy: 'defense', budget: { dmg: 0.08 }, offerLog });
  for (const o of offerLog){ rolls++; if(o.some(x=>x.startsWith('run_item'))){chestRolls++; for(const x of o) if(x.startsWith('run_item')) tally[x]=(tally[x]||0)+1;} }
}
console.log({rolls,chestRolls}); console.log(Object.entries(tally).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k.replace('run_item:','')+'='+v).join(' '));
