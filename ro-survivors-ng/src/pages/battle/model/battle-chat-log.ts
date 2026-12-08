import type { AssetManifest } from '@shared/lib/assets';
import { localeKeySegment, translateBattleLabel, type TranslateService } from '@shared/lib/i18n';
import type { ChatLog } from '@entities/chat-log';
import { getMonster, MonsterTier } from '@entities/monster';
import { getSkill } from '@entities/skill';
import type { BattleEvent } from './battle-state';

/** 技能名稱和怪物名稱採用既有領域翻譯與資料後備。 */
export function battleChatSkill(translate: TranslateService, id: string): string {
  const key = `skill.${localeKeySegment(id)}.name`;
  const name = translate.translate(key);
  return name === key
    ? translateBattleLabel(getSkill(id)?.name ?? id, (k, args) => translate.translate(k, args), translate.locale())
    : name;
}

/** 轉換戰鬥事件。命中先加入緩衝，避免每個事件更新畫面。 */
export function recordBattleChat(
  chat: ChatLog, events: readonly BattleEvent[], translate: TranslateService, manifest?: AssetManifest,
): void {
  if (!events.length) return;
  const names = new Map<string, string>();
  const skills = new Map<string, string>();
  const elements = new Map<string, string>();
  /** 取事件中的怪物定義，保留不具來源的地形傷害。 */
  const monsterName = (id?: string) => {
    if (!id) return translate.translate('chat.combat.environment');
    const cached = names.get(id);
    if (cached) return cached;
    const key = getMonster(id)?.name ?? `monster.${localeKeySegment(id)}.name`;
    const name = translate.translate(key);
    const display = name === key
      ? translateBattleLabel(id, (k, args) => translate.translate(k, args), translate.locale())
      : name;
    names.set(id, display);
    return display;
  };
  for (const event of events) {
    switch (event.type) {
      case 'damage': {
        if (event.isPlayerTarget) {
          const id = event.skillId.startsWith('mob_') ? event.skillId.slice(4) : undefined;
          chat.combat('received', 'chat.combat.received', event.skillId, { target: monsterName(id) }, event.amount);
        } else {
          const crit = event.critTier ?? Number(event.crit);
          // 同名怪物的命中共用一列。保留同一技能、屬性和暴擊階級的總傷害及次數。
          const key = `${event.targetDefId ?? ''}/${event.skillId}/${crit}/${event.element ?? ''}`;
          const elementId = event.element ?? 'neutral';
          const element = elements.get(elementId) ?? translate.translate(`chat.element.${elementId}`);
          const skill = skills.get(event.skillId) ?? battleChatSkill(translate, event.skillId);
          elements.set(elementId, element);
          skills.set(event.skillId, skill);
          chat.combat('dealt', crit ? 'chat.combat.critical' : 'chat.combat.dealt', key, {
            target: monsterName(event.targetDefId), skill, element, crit,
          }, event.amount);
        }
        break;
      }
      case 'player_avoid': chat.combat('avoid', event.blocked ? 'chat.combat.blocked' : 'chat.combat.dodged',
        `${event.defId ?? ''}/${event.blocked}`, { target: monsterName(event.defId) }); break;
      case 'heal': chat.combat('heal', 'chat.combat.heal', 'hp', {}, event.amount); break;
      case 'life_drain': chat.combat('drain', 'chat.combat.drain', 'hp', {}, event.amount); break;
      case 'monster_die':
        chat.combat('kill', 'chat.combat.kill', event.defId, { target: monsterName(event.defId) });
        if (event.tier !== MonsterTier.Normal) chat.system('chat.system.bossDefeated', { target: monsterName(event.defId) });
        break;
      case 'boss_announce': chat.system('chat.system.bossSpawn', { target: monsterName(event.defId) }); break;
      case 'horde_announce': chat.system('chat.system.horde'); break;
      case 'level_up': chat.system('chat.system.level', { n: event.level }); break;
      case 'chest_open': chat.system('chat.system.chest'); break;
      case 'tower_floor_clear': chat.system('chat.system.floor', { n: event.floor }); break;
      case 'drop_reveal': {
        const key = `equipment.${event.itemId}.name`;
        const localized = translate.translate(key);
        const original = manifest?.items[String(event.itemId)]?.name ?? manifest?.cards[String(event.itemId)]?.name;
        chat.system('chat.system.item', { item: localized === key
          ? translateBattleLabel(original ?? String(event.itemId), (k, args) => translate.translate(k, args), translate.locale())
          : localized });
        break;
      }
      case 'announce': {
        // 舊公告的參數已是顯示文字。只有怪物目錄提供的語言 key 需要查譯文。
        const args = event.args && Object.fromEntries(Object.entries(event.args).map(([key, value]) => [
          key, typeof value === 'string' && value.startsWith('monster.') ? translate.translate(value) : value,
        ]));
        chat.system(event.key, args);
        break;
      }
      case 'loot_message': chat.system(event.key, event.args); break;
    }
  }
}
