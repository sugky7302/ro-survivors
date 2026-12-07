// 原作 main-B5fPZH1M.js 的 P9、q9、R9。
  /** 原作 stats 章節（Estadísticas）的六項素質卡（icon + 縮寫 + 說明）。 */
export const statCards = [
    { id: 'str', icon: '💪', name: 'STR', desc: 'Fuerza: +3 ATK por punto en jobs cuerpo a cuerpo, +1 ATK en jobs a distancia.' },
    { id: 'agi', icon: '💨', name: 'AGI', desc: 'Agilidad: +0,67 de Celeridad por punto (con 99, un 40% menos de enfriamiento en todas las skills), y +0,2% de Flee por punto (cuenta también la AGI del equipo).' },
    { id: 'vit', icon: '❤️', name: 'VIT', desc: 'Vitalidad: +2% de HP máximo, +0,1 HP/s de regeneración y +2% de curación de pociones por punto.' },
    { id: 'int', icon: '🔮', name: 'INT', desc: 'Inteligencia: +3 MATK por punto (daño y curación de los jobs mágicos). Cada punto repartido da +2 % al veneno de las skills físicas.' },
    { id: 'dex', icon: '🎯', name: 'DEX', desc: 'Destreza: casteos más cortos (instantáneos a 100 DEX a un objetivo, 150 DEX zonales). +0,1% de doble casteo por punto; en jobs a distancia, además +3 ATK por punto.' },
    { id: 'luk', icon: '🍀', name: 'LUK', desc: 'Suerte: +0,3% de crítico, +0,1% de Flee y +0,05% de doble casteo por punto.' },
  ] as const;

  /** 原作 damage 章節（Daño: ATK y MATK）的傷害鏈與來源。 */
export const damageChain = [
    { icon: '⚔️', label: 'Daño base', desc: 'el propio de la skill: no cambia en toda la partida' },
    { icon: '📈', label: '× (1 + mejoras)', desc: 'mejoras de daño de las cartas y talentos de la skill (se suman)' },
    { icon: '💪', label: '× Poder', desc: 'ATK cuerpo a cuerpo, ATK a distancia o MATK, según la skill' },
    { icon: '🔥', label: '× Daño', desc: 'bonus de daño del equipo, cofres y talentos, × nivel de partida, × buffs' },
    { icon: '🎲', label: '× 90–110%', desc: 'variación aleatoria de cada golpe' },
    { icon: '💥', label: '× Crítico', desc: 'si es crítico: ×1,6 de base, más el daño crítico que sumes' },
    { icon: '🎯', label: '× Objetivo', desc: 'jefes, élites, no-muertos, marcados, envenenados, petrificados…' },
    { icon: '✨', label: '× Elemento', desc: '×1,5 si el elemento de la skill le gana al del monstruo y ×0,75 si es el mismo (agua, fuego, tierra, viento o sagrado). Agua > Fuego > Tierra > Viento > Agua; Sagrado > Sombra y No muerto; Fantasma > Fantasma; lo neutro, siempre ×1. El número sale naranja si es eficaz y gris si lo resiste' },
  ] as const;

export const damageSources = [
    { kind: 'melee', icon: '⚔️', label: 'Cuerpo a cuerpo', formula: 'ATK equipo + 3 × STR', desc: 'Bash, Mammonite, Envenom, golpes con arma…' },
    { kind: 'ranged', icon: '🏹', label: 'A distancia', formula: 'ATK equipo + STR + 3 × DEX', desc: 'Double Strafe, flechas, shurikens, balas…' },
    { kind: 'magic', icon: '🔮', label: 'Mágico', formula: 'MATK equipo + 3 × INT', desc: 'Bolts, Soul Strike, Heal, Holy Light…' },
  ] as const;

  /** 原作 survival 章節（Defensa y estados）的九種異常狀態。 */
export const survivalStates = [
    { icon: '💫', name: 'Aturdir', desc: 'El monstruo se queda quieto sin atacar. Los jefes no se aturden.' },
    { icon: '❄️', name: 'Congelar', desc: 'Lo deja helado sin moverse. Los jefes no se congelan. Algunas skills pegan más a los congelados.' },
    { icon: '🐢', name: 'Ralentizar', desc: 'Anda más despacio. Funciona también con los jefes.' },
    { icon: '🌫️', name: 'Cegar', desc: 'Se desorienta y deja de perseguirte bien.' },
    { icon: '☠️', name: 'Veneno', desc: 'Daño en el tiempo. Los venenos de skills distintas no se suman: solo hace daño el más fuerte, salvo con talentos que digan lo contrario. El de las skills físicas sale de su daño y su ATK, y cada punto de INT repartido le suma un 2 % (la INT del equipo no cuenta): repartir STR e INT rinde más que ir solo a STR.' },
    { icon: '🔥', name: 'Quemadura', desc: 'Daño de fuego en el tiempo durante 10 s.' },
    { icon: '🩸', name: 'Sangrado', desc: 'Reparte parte del daño del golpe en 3 s.' },
    { icon: '🗿', name: 'Petrificar', desc: 'Lo convierte en piedra; con talentos, los petrificados reciben más daño.' },
    { icon: '↔️', name: 'Empujar', desc: 'Lo aparta de ti. Los jefes no se empujan.' },
  ] as const;

