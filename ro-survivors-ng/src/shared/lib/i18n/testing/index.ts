import { afterEach, beforeEach, vi } from 'vitest';
import esBattle from '../../../../../public/locales/es-es/battle.json';
import esHud from '../../../../../public/locales/es-es/hud.json';
import esGlobal from '../../../../../public/locales/es-es/global.json';
import esTitle from '../../../../../public/locales/es-es/title.json';
import esCharacter from '../../../../../public/locales/es-es/character.json';
import esSettings from '../../../../../public/locales/es-es/settings.json';
import esAttribute from '../../../../../public/locales/es-es/attribute.json';
import esJob from '../../../../../public/locales/es-es/job.json';
import esSkill from '../../../../../public/locales/es-es/skill.json';
import esEquipment from '../../../../../public/locales/es-es/equipment.json';
import esPet from '../../../../../public/locales/es-es/pet.json';
import esMonster from '../../../../../public/locales/es-es/monster.json';
import esTalent from '../../../../../public/locales/es-es/talent.json';
import esCard from '../../../../../public/locales/es-es/card.json';
import esPlaza from '../../../../../public/locales/es-es/plaza.json';
import esNpc from '../../../../../public/locales/es-es/npc.json';
import enBattle from '../../../../../public/locales/en-us/battle.json';
import enHud from '../../../../../public/locales/en-us/hud.json';
import enGlobal from '../../../../../public/locales/en-us/global.json';
import enTitle from '../../../../../public/locales/en-us/title.json';
import enCharacter from '../../../../../public/locales/en-us/character.json';
import enSettings from '../../../../../public/locales/en-us/settings.json';
import enAttribute from '../../../../../public/locales/en-us/attribute.json';
import enJob from '../../../../../public/locales/en-us/job.json';
import enSkill from '../../../../../public/locales/en-us/skill.json';
import enEquipment from '../../../../../public/locales/en-us/equipment.json';
import enPet from '../../../../../public/locales/en-us/pet.json';
import enMonster from '../../../../../public/locales/en-us/monster.json';
import enTalent from '../../../../../public/locales/en-us/talent.json';
import enCard from '../../../../../public/locales/en-us/card.json';
import enPlaza from '../../../../../public/locales/en-us/plaza.json';
import enNpc from '../../../../../public/locales/en-us/npc.json';
import zhBattle from '../../../../../public/locales/zh-tw/battle.json';
import zhHud from '../../../../../public/locales/zh-tw/hud.json';
import zhGlobal from '../../../../../public/locales/zh-tw/global.json';
import zhTitle from '../../../../../public/locales/zh-tw/title.json';
import zhCharacter from '../../../../../public/locales/zh-tw/character.json';
import zhSettings from '../../../../../public/locales/zh-tw/settings.json';
import zhAttribute from '../../../../../public/locales/zh-tw/attribute.json';
import zhJob from '../../../../../public/locales/zh-tw/job.json';
import zhSkill from '../../../../../public/locales/zh-tw/skill.json';
import zhEquipment from '../../../../../public/locales/zh-tw/equipment.json';
import zhPet from '../../../../../public/locales/zh-tw/pet.json';
import zhMonster from '../../../../../public/locales/zh-tw/monster.json';
import zhTalent from '../../../../../public/locales/zh-tw/talent.json';
import zhCard from '../../../../../public/locales/zh-tw/card.json';
import zhPlaza from '../../../../../public/locales/zh-tw/plaza.json';
import zhNpc from '../../../../../public/locales/zh-tw/npc.json';
import ptBattle from '../../../../../public/locales/pt-br/battle.json';
import ptHud from '../../../../../public/locales/pt-br/hud.json';
import ptGlobal from '../../../../../public/locales/pt-br/global.json';
import ptTitle from '../../../../../public/locales/pt-br/title.json';
import ptCharacter from '../../../../../public/locales/pt-br/character.json';
import ptSettings from '../../../../../public/locales/pt-br/settings.json';
import ptAttribute from '../../../../../public/locales/pt-br/attribute.json';
import ptJob from '../../../../../public/locales/pt-br/job.json';
import ptSkill from '../../../../../public/locales/pt-br/skill.json';
import ptEquipment from '../../../../../public/locales/pt-br/equipment.json';
import ptPet from '../../../../../public/locales/pt-br/pet.json';
import ptMonster from '../../../../../public/locales/pt-br/monster.json';
import ptTalent from '../../../../../public/locales/pt-br/talent.json';
import ptCard from '../../../../../public/locales/pt-br/card.json';
import ptPlaza from '../../../../../public/locales/pt-br/plaza.json';
import ptNpc from '../../../../../public/locales/pt-br/npc.json';
import jaBattle from '../../../../../public/locales/ja-jp/battle.json';
import jaHud from '../../../../../public/locales/ja-jp/hud.json';
import jaGlobal from '../../../../../public/locales/ja-jp/global.json';
import jaTitle from '../../../../../public/locales/ja-jp/title.json';
import jaCharacter from '../../../../../public/locales/ja-jp/character.json';
import jaSettings from '../../../../../public/locales/ja-jp/settings.json';
import jaAttribute from '../../../../../public/locales/ja-jp/attribute.json';
import jaJob from '../../../../../public/locales/ja-jp/job.json';
import jaSkill from '../../../../../public/locales/ja-jp/skill.json';
import jaEquipment from '../../../../../public/locales/ja-jp/equipment.json';
import jaPet from '../../../../../public/locales/ja-jp/pet.json';
import jaMonster from '../../../../../public/locales/ja-jp/monster.json';
import jaTalent from '../../../../../public/locales/ja-jp/talent.json';
import jaCard from '../../../../../public/locales/ja-jp/card.json';
import jaPlaza from '../../../../../public/locales/ja-jp/plaza.json';
import jaNpc from '../../../../../public/locales/ja-jp/npc.json';

const catalogues = new Map<string, unknown>([
  // es-es 的已發佈領域。
  ['locales/es-es/global.json', esGlobal],
  ['locales/es-es/battle.json', esBattle],
  ['locales/es-es/hud.json', esHud],
  ['locales/es-es/title.json', esTitle],
  ['locales/es-es/character.json', esCharacter],
  ['locales/es-es/settings.json', esSettings],
  ['locales/es-es/attribute.json', esAttribute],
  ['locales/es-es/job.json', esJob],
  ['locales/es-es/skill.json', esSkill],
  ['locales/es-es/equipment.json', esEquipment],
  ['locales/es-es/pet.json', esPet],
  ['locales/es-es/monster.json', esMonster],
  ['locales/es-es/talent.json', esTalent],
  ['locales/es-es/card.json', esCard],
  ['locales/es-es/plaza.json', esPlaza],
  ['locales/es-es/npc.json', esNpc],
  // en-us 的已發佈領域。
  ['locales/en-us/global.json', enGlobal],
  ['locales/en-us/battle.json', enBattle],
  ['locales/en-us/hud.json', enHud],
  ['locales/en-us/title.json', enTitle],
  ['locales/en-us/character.json', enCharacter],
  ['locales/en-us/settings.json', enSettings],
  ['locales/en-us/attribute.json', enAttribute],
  ['locales/en-us/job.json', enJob],
  ['locales/en-us/skill.json', enSkill],
  ['locales/en-us/equipment.json', enEquipment],
  ['locales/en-us/pet.json', enPet],
  ['locales/en-us/monster.json', enMonster],
  ['locales/en-us/talent.json', enTalent],
  ['locales/en-us/card.json', enCard],
  ['locales/en-us/plaza.json', enPlaza],
  ['locales/en-us/npc.json', enNpc],
  // zh-tw 的已發佈領域。
  ['locales/zh-tw/global.json', zhGlobal],
  ['locales/zh-tw/battle.json', zhBattle],
  ['locales/zh-tw/hud.json', zhHud],
  ['locales/zh-tw/title.json', zhTitle],
  ['locales/zh-tw/character.json', zhCharacter],
  ['locales/zh-tw/settings.json', zhSettings],
  ['locales/zh-tw/attribute.json', zhAttribute],
  ['locales/zh-tw/job.json', zhJob],
  ['locales/zh-tw/skill.json', zhSkill],
  ['locales/zh-tw/equipment.json', zhEquipment],
  ['locales/zh-tw/pet.json', zhPet],
  ['locales/zh-tw/monster.json', zhMonster],
  ['locales/zh-tw/talent.json', zhTalent],
  ['locales/zh-tw/card.json', zhCard],
  ['locales/zh-tw/plaza.json', zhPlaza],
  ['locales/zh-tw/npc.json', zhNpc],
  // pt-br 的已發佈領域。
  ['locales/pt-br/global.json', ptGlobal],
  ['locales/pt-br/battle.json', ptBattle],
  ['locales/pt-br/hud.json', ptHud],
  ['locales/pt-br/title.json', ptTitle],
  ['locales/pt-br/character.json', ptCharacter],
  ['locales/pt-br/settings.json', ptSettings],
  ['locales/pt-br/attribute.json', ptAttribute],
  ['locales/pt-br/job.json', ptJob],
  ['locales/pt-br/skill.json', ptSkill],
  ['locales/pt-br/equipment.json', ptEquipment],
  ['locales/pt-br/pet.json', ptPet],
  ['locales/pt-br/monster.json', ptMonster],
  ['locales/pt-br/talent.json', ptTalent],
  ['locales/pt-br/card.json', ptCard],
  ['locales/pt-br/plaza.json', ptPlaza],
  ['locales/pt-br/npc.json', ptNpc],
  // ja-jp 的已發佈領域。
  ['locales/ja-jp/global.json', jaGlobal],
  ['locales/ja-jp/battle.json', jaBattle],
  ['locales/ja-jp/hud.json', jaHud],
  ['locales/ja-jp/title.json', jaTitle],
  ['locales/ja-jp/character.json', jaCharacter],
  ['locales/ja-jp/settings.json', jaSettings],
  ['locales/ja-jp/attribute.json', jaAttribute],
  ['locales/ja-jp/job.json', jaJob],
  ['locales/ja-jp/skill.json', jaSkill],
  ['locales/ja-jp/equipment.json', jaEquipment],
  ['locales/ja-jp/pet.json', jaPet],
  ['locales/ja-jp/monster.json', jaMonster],
  ['locales/ja-jp/talent.json', jaTalent],
  ['locales/ja-jp/card.json', jaCard],
  ['locales/ja-jp/plaza.json', jaPlaza],
  ['locales/ja-jp/npc.json', jaNpc],
]);

/** 讓元件測試用相同的正式 JSON，並隔離瀏覽器的語系檔請求。 */
export function useLocaleFixtures(): void {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const catalog = catalogues.get(url);
      return catalog ? Response.json(catalog) : new Response(null, { status: 404 });
    }));
  });
  afterEach(() => vi.unstubAllGlobals());
}
