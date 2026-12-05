// 原作對話及任務鍵取自 build/soul_linker-JI7_ZzFw.js。
// 船艙位置參考 my-ro-survivors 的 story-data.ts，傳送點直接使用原作 map.json。
export const STORY_MAPS = { sunken_story: 'sunken', prt_castle: 'prt_throne' } as const;
export type StoryId = keyof typeof STORY_MAPS;
export type StoryPoint = { readonly x: number; readonly y: number };
export type Cell = readonly [number, number];

export const SUNKEN_CELLS = {
  island: [474, 48],
  entrance: [69, 168],
  stairs: [68.5, 24],
  prison: [164, 136],
  barrier: [301.5, 98],
  drake: [302, 45],
} as const;
export const LOCK_CELLS = [[249, 58], [354, 58], [243, 154]] as const;
export const CASTLE_OUTSIDE = [248, 92] as const;
export const STORY_BOSS_HP: Readonly<Record<string, number>> = { ghostring: 1700, drake: 8000 };
export const LOCK_RADIUS = 1.8 * 32;
export const LOCK_CHARGE_MS = 1500;

type Line = readonly [speaker: string, text: string];

export const SCENES = {
  shipIntro: [
    ['Selene', 'Bienvenidos a vuestra primera misión oficial. Soy Selene, de la élite de Prontera: hoy estáis a mis órdenes.'],
    ['Lain', '¡Eh, tú! ¿También has venido al barco? Me llamo Lain.'],
    ['Lain', 'Mi hermano Haru vino a investigar los rumores de este barco hace tres días... y no ha vuelto.'],
    ['Lain', 'Dicen que por la noche se oye a la tripulación de Drake, el capitán pirata. Ayúdame a buscarlo, ¿vale? Yo te cubro.'],
  ],
  kidnap: [
    ['Lain', 'Esta es la escalera a la bodega... Haru tuvo que bajar por aquí.'],
    ['Ghostring', 'Otra alma viva en mi barco... Qué cálida. ¡Vendrás conmigo!'],
    ['Lain', '¡Ayúdame...! ¡Me lleva hacia el este del barco!'],
  ],
  ghost: [
    ['Lain', '¡Estás aquí! ¡Cuidado, es muy rápido!'],
    ['Ghostring', '¿Vienes a por ella? Su alma ya es mía... y la tuya también lo será.'],
  ],
  rescue: [
    ['Lain', '¡Gracias! Pensaba que me quedaba aquí para siempre...'],
    ['Lain', 'Al caer ese fantasma se ha abierto la escalera de la bodega. Haru tiene que estar ahí abajo. ¡Vamos!'],
  ],
  barrier: [
    ['Lain', 'Una barrera mágica... Al otro lado se oyen voces. ¡Esa es la voz de Haru!'],
    ['Lain', 'Parece un mecanismo de cerraduras. Tiene tres activadores... deben de estar en las otras salas de esta planta.'],
    ['Lain', 'Si los activamos los tres, la barrera debería caer.'],
    ['Lain', 'Quédate encima del círculo un momento a ver si se activa.'],
  ],
  open: [
    ['Lain', '¡La barrera se ha disuelto!'],
    ['Lain', 'Este debería ser el último. ¡Volvamos a la barrera!'],
  ],
  drake: [
    ['Lain', '¡Haru!'],
    ['Haru', '¿Lain? ¡No...! ¡Es una trampa, vete de aquí!'],
    ['Drake', 'Jo, jo, jo... Más almas para mi tripulación. Este pistolero ya es mío, y vosotros iréis detrás.'],
    ['Lain', '¡Suelta a mi hermano, pirata!'],
  ],
  shipEnd: [
    ['Drake', '¡Argh...! Esta vez habéis ganado, marineros de agua dulce.'],
    ['Drake', 'Pero el mar siempre cobra sus deudas. ¡Nos volveremos a ver!'],
    ['Lain', '¡Haru! ¿Estás bien?'],
    ['Haru', 'Ahora sí. Llevaba días encerrado aquí abajo... Pensé que nadie vendría.'],
    ['Lain', 'Gracias, de verdad. Te debemos una muy grande.'],
  ],
  castleIntro: [
    ['Haru', '¿Has visto, Lain? ¡Invitados por el rey en persona! Después de lo del barco ya somos famosos.'],
    ['Lain', 'Famosos por meterte tú solo en el camarote de un pirata... Hoy compórtate, que es una boda real.'],
    ['Guardia', '¡Lo sabía! ¡Ese príncipe olía a orco desde la entrada!'],
    ['Orc Hero', 'La princesa se viene conmigo. Si el rey la quiere de vuelta, que venga a buscarla a las tierras de los orcos... si sobrevive.'],
    ['Haru', 'Esos orcos van a pagar por esto. Lain, tú cubre la izquierda. ¡Que no lleguen al rey!'],
  ],
  castleBoss: [
    ['High Orc', 'Tres crías y ni un adulto que las proteja. ¡Acabad con ellos!'],
    ['Lain', '¡Es la élite de Prontera! ¡Y Selene va con ellos!'],
  ],
  castleEnd: [
    ['Selene', 'El rey está a salvo con los sanadores de la iglesia. Pero la princesa sigue en poder de Orc Hero.'],
    ['Selene', 'Los orcos no salieron de la nada. Sus tribus se esconden en los campos de Geffen: allí empezaremos a buscar su paradero.'],
    ['Haru', '¡Nosotros también vamos! Esta vez no pienso adelantarme... mucho.'],
  ],
} satisfies Record<string, readonly Line[]>;

export const storyPoint = ([x, y]: Cell): StoryPoint => ({ x: x * 32, y: y * 32 });
export const distance = (left: StoryPoint, right: StoryPoint): number => Math.hypot(left.x - right.x, left.y - right.y);
