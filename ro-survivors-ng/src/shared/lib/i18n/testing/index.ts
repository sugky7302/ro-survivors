import { afterEach, beforeEach, vi } from 'vitest';
import esGlobal from '../../../../../public/locales/es-es/global.json';
import esTitle from '../../../../../public/locales/es-es/title.json';
import esCharacter from '../../../../../public/locales/es-es/character.json';
import esSettings from '../../../../../public/locales/es-es/settings.json';
import esAttribute from '../../../../../public/locales/es-es/attribute.json';
import esJob from '../../../../../public/locales/es-es/job.json';
import esSkill from '../../../../../public/locales/es-es/skill.json';
import esEquipment from '../../../../../public/locales/es-es/equipment.json';
import enGlobal from '../../../../../public/locales/en-us/global.json';
import enTitle from '../../../../../public/locales/en-us/title.json';
import enCharacter from '../../../../../public/locales/en-us/character.json';
import enSettings from '../../../../../public/locales/en-us/settings.json';
import enAttribute from '../../../../../public/locales/en-us/attribute.json';
import enJob from '../../../../../public/locales/en-us/job.json';
import enSkill from '../../../../../public/locales/en-us/skill.json';
import enEquipment from '../../../../../public/locales/en-us/equipment.json';
import zhGlobal from '../../../../../public/locales/zh-tw/global.json';
import zhTitle from '../../../../../public/locales/zh-tw/title.json';
import zhCharacter from '../../../../../public/locales/zh-tw/character.json';
import zhSettings from '../../../../../public/locales/zh-tw/settings.json';
import zhAttribute from '../../../../../public/locales/zh-tw/attribute.json';
import zhJob from '../../../../../public/locales/zh-tw/job.json';
import zhSkill from '../../../../../public/locales/zh-tw/skill.json';
import zhEquipment from '../../../../../public/locales/zh-tw/equipment.json';
import ptGlobal from '../../../../../public/locales/pt-br/global.json';
import ptTitle from '../../../../../public/locales/pt-br/title.json';
import ptCharacter from '../../../../../public/locales/pt-br/character.json';
import ptSettings from '../../../../../public/locales/pt-br/settings.json';
import ptAttribute from '../../../../../public/locales/pt-br/attribute.json';
import ptJob from '../../../../../public/locales/pt-br/job.json';
import ptSkill from '../../../../../public/locales/pt-br/skill.json';
import ptEquipment from '../../../../../public/locales/pt-br/equipment.json';
import jaGlobal from '../../../../../public/locales/ja-jp/global.json';
import jaTitle from '../../../../../public/locales/ja-jp/title.json';
import jaCharacter from '../../../../../public/locales/ja-jp/character.json';
import jaSettings from '../../../../../public/locales/ja-jp/settings.json';
import jaAttribute from '../../../../../public/locales/ja-jp/attribute.json';
import jaJob from '../../../../../public/locales/ja-jp/job.json';
import jaSkill from '../../../../../public/locales/ja-jp/skill.json';
import jaEquipment from '../../../../../public/locales/ja-jp/equipment.json';

const catalogues = new Map<string, unknown>([
  // es-es 的已發佈領域。
  ['locales/es-es/global.json', esGlobal],
  ['locales/es-es/title.json', esTitle],
  ['locales/es-es/character.json', esCharacter],
  ['locales/es-es/settings.json', esSettings],
  ['locales/es-es/attribute.json', esAttribute],
  ['locales/es-es/job.json', esJob],
  ['locales/es-es/skill.json', esSkill],
  ['locales/es-es/equipment.json', esEquipment],
  // en-us 的已發佈領域。
  ['locales/en-us/global.json', enGlobal],
  ['locales/en-us/title.json', enTitle],
  ['locales/en-us/character.json', enCharacter],
  ['locales/en-us/settings.json', enSettings],
  ['locales/en-us/attribute.json', enAttribute],
  ['locales/en-us/job.json', enJob],
  ['locales/en-us/skill.json', enSkill],
  ['locales/en-us/equipment.json', enEquipment],
  // zh-tw 的已發佈領域。
  ['locales/zh-tw/global.json', zhGlobal],
  ['locales/zh-tw/title.json', zhTitle],
  ['locales/zh-tw/character.json', zhCharacter],
  ['locales/zh-tw/settings.json', zhSettings],
  ['locales/zh-tw/attribute.json', zhAttribute],
  ['locales/zh-tw/job.json', zhJob],
  ['locales/zh-tw/skill.json', zhSkill],
  ['locales/zh-tw/equipment.json', zhEquipment],
  // pt-br 的已發佈領域。
  ['locales/pt-br/global.json', ptGlobal],
  ['locales/pt-br/title.json', ptTitle],
  ['locales/pt-br/character.json', ptCharacter],
  ['locales/pt-br/settings.json', ptSettings],
  ['locales/pt-br/attribute.json', ptAttribute],
  ['locales/pt-br/job.json', ptJob],
  ['locales/pt-br/skill.json', ptSkill],
  ['locales/pt-br/equipment.json', ptEquipment],
  // ja-jp 的已發佈領域。
  ['locales/ja-jp/global.json', jaGlobal],
  ['locales/ja-jp/title.json', jaTitle],
  ['locales/ja-jp/character.json', jaCharacter],
  ['locales/ja-jp/settings.json', jaSettings],
  ['locales/ja-jp/attribute.json', jaAttribute],
  ['locales/ja-jp/job.json', jaJob],
  ['locales/ja-jp/skill.json', jaSkill],
  ['locales/ja-jp/equipment.json', jaEquipment],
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
