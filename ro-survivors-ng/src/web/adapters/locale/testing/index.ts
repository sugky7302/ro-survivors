import { createKeyTranslator, type LocaleCatalog } from '@web/adapters/locale';
import type { Locale } from '@web/adapters/locale';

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
import esAchievement from '../../../../../public/locales/es-es/achievement.json';
import esChat from '../../../../../public/locales/es-es/chat.json';
import esChangelogStandalone from '../../../../../public/locales/es-es/changelog/standalone.json';
import esFestival from '../../../../../public/locales/es-es/festival.json';
import esMap from '../../../../../public/locales/es-es/map.json';
import esStage from '../../../../../public/locales/es-es/stage.json';
import esTower from '../../../../../public/locales/es-es/tower.json';
import esWiki from '../../../../../public/locales/es-es/wiki.json';
import enAchievement from '../../../../../public/locales/en-us/achievement.json';
import enChat from '../../../../../public/locales/en-us/chat.json';
import enChangelogStandalone from '../../../../../public/locales/en-us/changelog/standalone.json';
import enFestival from '../../../../../public/locales/en-us/festival.json';
import enMap from '../../../../../public/locales/en-us/map.json';
import enStage from '../../../../../public/locales/en-us/stage.json';
import enTower from '../../../../../public/locales/en-us/tower.json';
import enWiki from '../../../../../public/locales/en-us/wiki.json';
import zhAchievement from '../../../../../public/locales/zh-tw/achievement.json';
import zhChat from '../../../../../public/locales/zh-tw/chat.json';
import zhChangelogStandalone from '../../../../../public/locales/zh-tw/changelog/standalone.json';
import zhFestival from '../../../../../public/locales/zh-tw/festival.json';
import zhMap from '../../../../../public/locales/zh-tw/map.json';
import zhStage from '../../../../../public/locales/zh-tw/stage.json';
import zhTower from '../../../../../public/locales/zh-tw/tower.json';
import zhWiki from '../../../../../public/locales/zh-tw/wiki.json';
import ptAchievement from '../../../../../public/locales/pt-br/achievement.json';
import ptChat from '../../../../../public/locales/pt-br/chat.json';
import ptChangelogStandalone from '../../../../../public/locales/pt-br/changelog/standalone.json';
import ptFestival from '../../../../../public/locales/pt-br/festival.json';
import ptMap from '../../../../../public/locales/pt-br/map.json';
import ptStage from '../../../../../public/locales/pt-br/stage.json';
import ptTower from '../../../../../public/locales/pt-br/tower.json';
import ptWiki from '../../../../../public/locales/pt-br/wiki.json';
import jaAchievement from '../../../../../public/locales/ja-jp/achievement.json';
import jaChat from '../../../../../public/locales/ja-jp/chat.json';
import jaChangelogStandalone from '../../../../../public/locales/ja-jp/changelog/standalone.json';
import jaFestival from '../../../../../public/locales/ja-jp/festival.json';
import jaMap from '../../../../../public/locales/ja-jp/map.json';
import jaStage from '../../../../../public/locales/ja-jp/stage.json';
import jaTower from '../../../../../public/locales/ja-jp/tower.json';
import jaWiki from '../../../../../public/locales/ja-jp/wiki.json';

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
  ['locales/es-es/skill/deity.json', () => import('../../../../../public/locales/es-es/skill/deity.json').then((entry) => entry.default)],
  ['locales/es-es/equipment.json', esEquipment],
  ['locales/es-es/pet.json', esPet],
  ['locales/es-es/monster.json', esMonster],
  ['locales/es-es/talent.json', esTalent],
  ['locales/es-es/card.json', esCard],
  ['locales/es-es/plaza.json', esPlaza],
  ['locales/es-es/npc.json', esNpc],
  ['locales/es-es/achievement.json', esAchievement],
  ['locales/es-es/chat.json', esChat],
  ['locales/es-es/changelog/archive.json', () => import('../../../../../public/locales/es-es/changelog/archive.json').then((entry) => entry.default)],
  ['locales/es-es/changelog/standalone.json', esChangelogStandalone],
  ['locales/es-es/festival.json', esFestival],
  ['locales/es-es/map.json', esMap],
  ['locales/es-es/stage.json', esStage],
  ['locales/es-es/tower.json', esTower],
  ['locales/es-es/wiki.json', esWiki],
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
  ['locales/en-us/skill/deity.json', () => import('../../../../../public/locales/en-us/skill/deity.json').then((entry) => entry.default)],
  ['locales/en-us/equipment.json', enEquipment],
  ['locales/en-us/pet.json', enPet],
  ['locales/en-us/monster.json', enMonster],
  ['locales/en-us/talent.json', enTalent],
  ['locales/en-us/card.json', enCard],
  ['locales/en-us/plaza.json', enPlaza],
  ['locales/en-us/npc.json', enNpc],
  ['locales/en-us/achievement.json', enAchievement],
  ['locales/en-us/chat.json', enChat],
  ['locales/en-us/changelog/archive.json', () => import('../../../../../public/locales/en-us/changelog/archive.json').then((entry) => entry.default)],
  ['locales/en-us/changelog/standalone.json', enChangelogStandalone],
  ['locales/en-us/festival.json', enFestival],
  ['locales/en-us/map.json', enMap],
  ['locales/en-us/stage.json', enStage],
  ['locales/en-us/tower.json', enTower],
  ['locales/en-us/wiki.json', enWiki],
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
  ['locales/zh-tw/skill/deity.json', () => import('../../../../../public/locales/zh-tw/skill/deity.json').then((entry) => entry.default)],
  ['locales/zh-tw/equipment.json', zhEquipment],
  ['locales/zh-tw/pet.json', zhPet],
  ['locales/zh-tw/monster.json', zhMonster],
  ['locales/zh-tw/talent.json', zhTalent],
  ['locales/zh-tw/card.json', zhCard],
  ['locales/zh-tw/plaza.json', zhPlaza],
  ['locales/zh-tw/npc.json', zhNpc],
  ['locales/zh-tw/achievement.json', zhAchievement],
  ['locales/zh-tw/chat.json', zhChat],
  ['locales/zh-tw/changelog/archive.json', () => import('../../../../../public/locales/zh-tw/changelog/archive.json').then((entry) => entry.default)],
  ['locales/zh-tw/changelog/standalone.json', zhChangelogStandalone],
  ['locales/zh-tw/festival.json', zhFestival],
  ['locales/zh-tw/map.json', zhMap],
  ['locales/zh-tw/stage.json', zhStage],
  ['locales/zh-tw/tower.json', zhTower],
  ['locales/zh-tw/wiki.json', zhWiki],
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
  ['locales/pt-br/skill/deity.json', () => import('../../../../../public/locales/pt-br/skill/deity.json').then((entry) => entry.default)],
  ['locales/pt-br/equipment.json', ptEquipment],
  ['locales/pt-br/pet.json', ptPet],
  ['locales/pt-br/monster.json', ptMonster],
  ['locales/pt-br/talent.json', ptTalent],
  ['locales/pt-br/card.json', ptCard],
  ['locales/pt-br/plaza.json', ptPlaza],
  ['locales/pt-br/npc.json', ptNpc],
  ['locales/pt-br/achievement.json', ptAchievement],
  ['locales/pt-br/chat.json', ptChat],
  ['locales/pt-br/changelog/archive.json', () => import('../../../../../public/locales/pt-br/changelog/archive.json').then((entry) => entry.default)],
  ['locales/pt-br/changelog/standalone.json', ptChangelogStandalone],
  ['locales/pt-br/festival.json', ptFestival],
  ['locales/pt-br/map.json', ptMap],
  ['locales/pt-br/stage.json', ptStage],
  ['locales/pt-br/tower.json', ptTower],
  ['locales/pt-br/wiki.json', ptWiki],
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
  ['locales/ja-jp/skill/deity.json', () => import('../../../../../public/locales/ja-jp/skill/deity.json').then((entry) => entry.default)],
  ['locales/ja-jp/equipment.json', jaEquipment],
  ['locales/ja-jp/pet.json', jaPet],
  ['locales/ja-jp/monster.json', jaMonster],
  ['locales/ja-jp/talent.json', jaTalent],
  ['locales/ja-jp/card.json', jaCard],
  ['locales/ja-jp/plaza.json', jaPlaza],
  ['locales/ja-jp/npc.json', jaNpc],
  ['locales/ja-jp/achievement.json', jaAchievement],
  ['locales/ja-jp/chat.json', jaChat],
  ['locales/ja-jp/changelog/archive.json', () => import('../../../../../public/locales/ja-jp/changelog/archive.json').then((entry) => entry.default)],
  ['locales/ja-jp/changelog/standalone.json', jaChangelogStandalone],
  ['locales/ja-jp/festival.json', jaFestival],
  ['locales/ja-jp/map.json', jaMap],
  ['locales/ja-jp/stage.json', jaStage],
  ['locales/ja-jp/tower.json', jaTower],
  ['locales/ja-jp/wiki.json', jaWiki],
]);

/** 讓元件測試用相同的正式 JSON，並隔離瀏覽器的語系檔請求。 */
export function useLocaleFixtures(): void {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const fixture = catalogues.get(url);
      const catalog = typeof fixture === 'function' ? await fixture() : fixture;
      return catalog ? Response.json(catalog) : new Response(null, { status: 404 });
    }));
  });
  afterEach(() => vi.unstubAllGlobals());
}

/** 在純規則測試直接使用正式譯文，不需要建立 Angular 元件。 */
export function localeFixtureTranslator(locale: Locale) {
  const folders: Record<Locale, string> = { es: 'es-es', en: 'en-us', 'zh-TW': 'zh-tw', 'pt-BR': 'pt-br', ja: 'ja-jp' };

  /** 取得可同步載入的領域。發行公告分片另由元件測試載入。 */
  function catalog(folder: string): LocaleCatalog {
    const prefix = `locales/${folder}/`;
    const entries = [...catalogues].flatMap(([file, value]) => {
      if (!file.startsWith(prefix) || typeof value === 'function') return [];
      const domain = file.slice(prefix.length, -'.json'.length);
      return domain.includes('/') ? [] : [[domain, value as LocaleCatalog] as const];
    });
    return Object.fromEntries(entries);
  }

  return createKeyTranslator(catalog(folders[locale]), catalog(folders['zh-TW']), undefined, locale === 'es' || locale === 'pt-BR');
}
