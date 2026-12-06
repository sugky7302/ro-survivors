import type { WikiSectionId } from './wiki.catalog';

type WikiFace =
  | { readonly kind: 'emoji' | 'sprite' | 'image'; readonly value: string }
  | { readonly kind: 'quality' };

interface WikiPresentation {
  readonly face: WikiFace;
  readonly subtitleKey: string;
  readonly banner: {
    readonly titleKey: string;
    readonly subtitleKey: string;
    readonly tagKey: string;
    readonly art?: string;
    readonly sprite?: string;
    readonly tone?: 'blue' | 'green' | 'orange' | 'violet';
  };
}

/** 原作 D0 各章的導覽圖示、副標與橫幅。 */
export const WIKI_PRESENTATION: Readonly<Record<WikiSectionId, WikiPresentation>> = {
  start: {
    face: { kind: 'emoji', value: '📖' },
    subtitleKey: 'El ciclo de una partida',
    banner: {
      titleKey: 'Bienvenido a la Biblioteca',
      subtitleKey: 'Todo lo que necesitas saber para sobrevivir a la horda',
      tagKey: 'Wiki',
      art: 'prontera',
      sprite: 'npc_librarian',
    },
  },
  stats: {
    face: { kind: 'emoji', value: '📊' },
    subtitleKey: 'STR · AGI · VIT · INT · DEX · LUK',
    banner: { titleKey: 'Estadísticas de RO', subtitleKey: 'Se reparten fuera de partida y cuentan en todas', tagKey: 'Personaje', tone: 'blue' },
  },
  damage: {
    face: { kind: 'emoji', value: '💥' },
    subtitleKey: 'Cómo se calcula cada golpe',
    banner: { titleKey: 'ATK, MATK y poder', subtitleKey: 'El mismo número decide el daño de cada skill', tagKey: 'Combate', tone: 'orange' },
  },
  curves: {
    face: { kind: 'emoji', value: '📉' },
    subtitleKey: 'Topes y curvas de cada bonus',
    banner: { titleKey: 'Valores decrecientes', subtitleKey: 'Apilar un solo bonus rinde cada vez menos', tagKey: 'Mecánicas', tone: 'violet' },
  },
  survival: {
    face: { kind: 'emoji', value: '🛡️' },
    subtitleKey: 'Daño recibido, curación, estados',
    banner: { titleKey: 'Aguantar la horda', subtitleKey: 'Cómo se reduce el daño que recibes', tagKey: 'Mecánicas', tone: 'green' },
  },
  skills: {
    face: { kind: 'image', value: 'icons/sm_bash.png' },
    subtitleKey: 'Tipos, mejoras y todas las skills',
    banner: { titleKey: 'Skills', subtitleKey: 'Se consiguen y se mejoran subiendo de nivel en la partida', tagKey: 'Combate', tone: 'blue' },
  },
  quality: {
    face: { kind: 'quality' },
    subtitleKey: 'De común a legendario',
    banner: { titleKey: 'Calidades', subtitleKey: 'Los mismos cinco colores para todo lo que sale', tagKey: 'Botín', tone: 'violet' },
  },
  run: {
    face: { kind: 'emoji', value: '🎁' },
    subtitleKey: 'Élites, hordas, cofres y dificultad',
    banner: { titleKey: 'Dentro de la partida', subtitleKey: 'Lo que pasa durante los minutos de cada stage', tagKey: 'Partida', art: 'payon' },
  },
  deity: {
    face: { kind: 'image', value: 'items/1530.png' },
    subtitleKey: 'Lo que hace la Deity de cada skill',
    banner: { titleKey: 'Deity', subtitleKey: 'Se elige a Nv 20: transforma una skill', tagKey: 'Partida', art: 'prt_castle', tone: 'violet' },
  },
  jobs: {
    face: { kind: 'image', value: 'icons/job_knight.png' },
    subtitleKey: '{0} jobs: 1st y 2nd job',
    banner: { titleKey: 'Jobs', subtitleKey: 'Del 1st job al 2nd job en el Castillo de Prontera', tagKey: 'Personaje', art: 'prt_castle' },
  },
  progress: {
    face: { kind: 'emoji', value: '🌳' },
    subtitleKey: 'Base Lv, Job Lv y árboles',
    banner: { titleKey: 'Crecer con el personaje', subtitleKey: 'Lo que se queda entre partidas', tagKey: 'Progreso', tone: 'green' },
  },
  gear: {
    face: { kind: 'image', value: 'items/1201.png' },
    subtitleKey: 'Tiers, affixes, cartas, herrero',
    banner: { titleKey: 'Equipo', subtitleKey: 'Lo que sueltan los jefes y lo que hace el herrero', tagKey: 'Botín', art: 'sewer', sprite: 'npc_smith' },
  },
  equip: {
    face: { kind: 'image', value: 'items/2302.png' },
    subtitleKey: 'Su ★ y dónde cae',
    banner: { titleKey: 'Equipo por pieza', subtitleKey: 'Todo lo que cae en los stages', tagKey: 'Botín', art: 'sewer', tone: 'green' },
  },
  cards: {
    face: { kind: 'image', value: 'cards/4001.png' },
    subtitleKey: 'Sus bonus y quién las suelta',
    banner: { titleKey: 'Cartas por pieza', subtitleKey: 'Todas las que caen en los stages', tagKey: 'Botín', art: 'payon_cave', tone: 'violet' },
  },
  jewels: {
    face: { kind: 'image', value: 'icons/jewel_g.png' },
    subtitleKey: 'El Joyero y los huecos del tier 3',
    banner: { titleKey: 'Gemas', subtitleKey: 'Un hueco más en el equipo de tier 3', tagKey: 'Botín', art: 'geffen', sprite: 'npc_jeweler' },
  },
  stages: {
    face: { kind: 'sprite', value: 'mastering' },
    subtitleKey: 'Los mapas, sus jefes y requisitos',
    banner: { titleKey: 'Stages', subtitleKey: 'Cada uno se abre al vencer al MVP del anterior', tagKey: 'Mundo', art: 'payon_cave' },
  },
  plaza: {
    face: { kind: 'sprite', value: 'npc_knight' },
    subtitleKey: 'Quién es quién',
    banner: { titleKey: 'La plaza de la fuente', subtitleKey: 'Tu punto de partida y de vuelta', tagKey: 'Mundo', art: 'prontera', sprite: 'npc_kafra' },
  },
  pets: {
    face: { kind: 'sprite', value: 'poring_pet' },
    subtitleKey: '{0} compañeros con bonus',
    banner: { titleKey: 'Pets', subtitleKey: 'Te siguen en partida y te dan su bonus', tagKey: 'Compañeros', tone: 'green', sprite: 'poring_pet' },
  },
  more: {
    face: { kind: 'sprite', value: 'npc_minister' },
    subtitleKey: 'Cronista y modo historia',
    banner: { titleKey: 'Hazañas e historias', subtitleKey: 'Lo que cuenta para toda la cuenta', tagKey: 'Cuenta', art: 'sunken' },
  },
  tower: {
    face: { kind: 'sprite', value: 'npc_tower' },
    subtitleKey: 'Oleadas sin fin',
    banner: { titleKey: 'Endless Tower', subtitleKey: 'Mata sin parar', tagKey: 'Endgame', tone: 'blue', sprite: 'npc_tower' },
  },
};
