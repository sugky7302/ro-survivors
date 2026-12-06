// 原作 main-B5fPZH1M.js 的 O9 與 H9。
export const runRhythm = [    { icon: '⭐', title: 'Élites cada 45 s', desc: 'Monstruos más grandes y duros. Siempre sueltan un cofre y carne.' },
    { icon: '🌀', title: 'Hordas cada 2 min', desc: 'Un círculo de monstruos te rodea y se cierra despacio: ábrete paso antes de que te atrape.' },
    { icon: '👑', title: 'Jefes', desc: 'Minijefes a su minuto y el MVP al final. Sueltan equipo, cartas y huevos de pet.' },
    { icon: '🧲', title: 'Imán', desc: 'Atrae todas las gemas y los cofres del mapa. Muy raro en monstruos normales; las élites, un 10%.' },
    { icon: '💰', title: 'Zeny', desc: 'Lo sueltan los monstruos y solo sirve dentro de la partida: para abrir cofres.' },
    { icon: '📈', title: 'Más vida con el tiempo', desc: 'Los monstruos normales doblan su vida cada pocos minutos: tu build tiene que crecer al mismo ritmo.' },
  ] as const;

export const gearSlots = [
    { icon: '🪖', name: 'Cabeza (arriba, medio, abajo)' },
    { icon: '👕', name: 'Armadura' },
    { icon: '🗡️', name: 'Arma' },
    { icon: '🛡️', name: 'Escudo' },
    { icon: '🧣', name: 'Capa' },
    { icon: '👢', name: 'Calzado' },
    { icon: '💍', name: 'Accesorios' },
  ];

export const gearAffixes = [
  "Nada",
  "Una stat principal",
  "Una stat principal + crítico, Celeridad o área (o perforación en armaduras y armas a distancia)",
  "Dos stats principales + crítico/Celeridad/área + vida/armadura/velocidad/Flee",
  "Todo lo de la épica y +10–20% de daño a una skill: hasta el tier 3, de un 1st job que puede usar la pieza; desde el tier 4, de un 2nd job que puede usarla. En su lugar puede traer +5% de daño de los ataques básicos por tier (+5% en el tier 1, +10% en el 2...): el básico cuenta como una skill más entre las que puede traer la pieza, todas igual de probables.",
  "Todo lo de la legendaria, pero la mejora es de una de las skills activas que llevabas en la partida o de los ataques básicos, todas igual de probables (solo las skills que una legendaria podría traer en esa pieza).",
] as const;
