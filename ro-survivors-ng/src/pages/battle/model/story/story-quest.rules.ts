/** 任務框文字（原作 story-controller 的 QUESTS）。純函式供頁面與控制器共用。 */

export const STORY_QUEST_KEYS: Readonly<Record<string, string>> = {
  explore: 'Explora el barco con Lain',
  prison: 'Rescata a Lain: Ghostring se la ha llevado a la sala del este',
  ghost: 'Derrota a Ghostring',
  stairs: 'Baja a la bodega por la escalera',
  barrier: 'Busca a Haru en la bodega',
  locks: 'Activa los mecanismos de la barrera ({n}/3)',
  cabin: 'Entra en la sala de Drake',
  drake: 'Derrota a Drake',
  defend: 'Aguanta el asalto orco junto al rey: {time}',
  orc: 'Vence a {mvp}',
  finished: 'Historia superada',
};

export interface StoryObjectiveText {
  readonly key: string;
  readonly n: number;
  readonly mvp: string;
  readonly time: string;
  readonly charge: number;
}

/** 產生任務框文字與參數（原作 StoryController.objective）。 */
export function buildStoryObjective(
  phase: string,
  activatedCount: number,
  remainingMs: number,
  chargeMs: number,
  chargeTotalMs: number,
): StoryObjectiveText {
  return {
    key: STORY_QUEST_KEYS[phase] ?? '',
    n: activatedCount,
    mvp: 'High Orc',
    time: `${Math.ceil(remainingMs / 1000)}s`,
    charge: chargeTotalMs > 0 ? chargeMs / chargeTotalMs : 0,
  };
}
