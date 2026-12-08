// 來源：build/soul_linker-JI7_ZzFw.js 的 tm、sc、KX。
import type { JobId } from '@entities/job/@x/character';

/** 驗證角色資料的職業與一轉來源。 */
export const CHARACTER_JOB_DATA = [
  {"id":"swordsman","tier":"first","rank":1,"scaling":"melee","starterItemIds":[1101,2101,2301]},
  {"id":"mage","tier":"first","rank":1,"scaling":"magic","starterItemIds":[1601,2301]},
  {"id":"archer","tier":"first","rank":1,"scaling":"ranged","starterItemIds":[1701,2301]},
  {"id":"acolyte","tier":"first","rank":1,"scaling":"magic","starterItemIds":[1501,2301]},
  {"id":"thief","tier":"first","rank":1,"scaling":"melee","starterItemIds":[1201,2301]},
  {"id":"merchant","tier":"first","rank":1,"scaling":"melee","starterItemIds":[1301,2301]},
  {"id":"taekwon","tier":"extended","rank":1,"scaling":"melee","starterItemIds":[2301]},
  {"id":"ninja","tier":"extended","rank":1,"scaling":"ranged","starterItemIds":[1201,2301]},
  {"id":"gunslinger","tier":"extended","rank":1,"scaling":"ranged","starterItemIds":[13101,2301]},
  {"id":"knight","base":"swordsman","tier":"first","rank":2,"scaling":"melee","starterItemIds":[1101,2101,2301]},
  {"id":"crusader","base":"swordsman","tier":"first","rank":2,"scaling":"melee","starterItemIds":[1101,2101,2301]},
  {"id":"wizard","base":"mage","tier":"first","rank":2,"scaling":"magic","starterItemIds":[1601,2301]},
  {"id":"sage","base":"mage","tier":"first","rank":2,"scaling":"magic","starterItemIds":[1601,2301]},
  {"id":"hunter","base":"archer","tier":"first","rank":2,"scaling":"ranged","starterItemIds":[1701,2301]},
  {"id":"bard","base":"archer","tier":"first","rank":2,"scaling":"ranged","starterItemIds":[1701,2301]},
  {"id":"priest","base":"acolyte","tier":"first","rank":2,"scaling":"magic","starterItemIds":[1501,2301]},
  {"id":"monk","base":"acolyte","tier":"first","rank":2,"scaling":"melee","starterItemIds":[1501,2301]},
  {"id":"assassin","base":"thief","tier":"first","rank":2,"scaling":"melee","starterItemIds":[1201,2301]},
  {"id":"rogue","base":"thief","tier":"first","rank":2,"scaling":"melee","starterItemIds":[1201,2301]},
  {"id":"blacksmith","base":"merchant","tier":"first","rank":2,"scaling":"melee","starterItemIds":[1301,2301]},
  {"id":"alchemist","base":"merchant","tier":"first","rank":2,"scaling":"melee","starterItemIds":[1301,2301]},
  {"id":"star_gladiator","base":"taekwon","tier":"extended","rank":2,"scaling":"melee","starterItemIds":[2301]},
  {"id":"soul_linker","base":"taekwon","tier":"extended","rank":2,"scaling":"magic","starterItemIds":[2301]},
] as const satisfies readonly { readonly id: JobId; readonly base?: JobId; readonly tier: string; readonly rank: number; readonly scaling: string; readonly starterItemIds: readonly number[] }[];
