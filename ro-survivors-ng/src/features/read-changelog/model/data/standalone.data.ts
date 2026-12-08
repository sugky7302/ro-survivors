/**
 * 單機版 1.2.0 發布公告（上游 commit 740811b、294704d，`release.json` 與 `standalone-news.js`）。
 * 原作 `release.json` 以中文撰寫；本專案以西班牙文為來源語言，因此 es 為改寫、en 為英文版、zh-TW 沿用原作文字。
 * 線上功能（南門多人城鎮與玩家聊天室）依 `docs/upstream-sync-1.2.0/PLAN.md` 不移植，故公告也不列入。
 */

export interface StandaloneRelease {
  readonly version: string;
  readonly date: string;
  /** 每一條變更以 `[標籤] 內容` 儲存，標籤對應原作的 news-tag。 */
  readonly changes: readonly string[];
}

export const standaloneReleases: Readonly<Record<'es' | 'en' | 'zh-TW', readonly StandaloneRelease[]>> = {
  es: [
    {
      version: '1.2.0',
      date: '7 de diciembre de 2026',
      changes: [
        '[Nuevo] Pirámide de Morroc: nuevo mapa y monstruos, con Osiris como MVP y ataques especiales para los jefes reforzados.',
        '[Nuevo] Accesos rápidos de combate: cambia al momento el botín reducido, el auto de cartas, el auto de cofres y la velocidad ×1/×2/×3.',
        '[Mejora] Combate y continuación en la pirámide: mejor persecución rodeando muros, colisiones y avisos de ataque; al continuar se conservan el personaje, el estado de los jefes y el tiempo de recogida que quedaba.',
        '[Cambio] Experiencia de job: sube el tope de experiencia de job en las etapas finales, como la pirámide, y mejora la subida tras el 2nd job.',
        '[Cambio] Equilibrio de skills: se refuerzan las patadas del Taekwon y el daño de algunas skills de 2nd job.',
        '[Arreglo] Botín con velocidad: ×2/×3 ya no reduce el botín de equipo, cartas y huevos de pet.',
        '[Mejora] Carga de recursos: la pirámide pesa menos y mantiene el mismo aspecto y sonido.',
      ],
    },
    {
      version: '1.1.0',
      date: '6 de diciembre de 2026',
      changes: [
        '[Nuevo] Jobs ampliados y Endless Tower: Taekwon, Ninja y Gunslinger, con sus skills de 2nd job, talentos y la torre de hasta 60 pisos.',
        '[Nuevo] Equipo y colección: tienda de colección, creación y rotura de gemas, tintes y la mascota Serpent Lord por desafíos.',
        '[Nuevo] Copia del save: se puede previsualizar el personaje y el equipo antes de exportar o importar, y el progreso de la torre se guarda con él.',
        '[Arreglo] Talentos de job: se corrigen los requisitos de desbloqueo de Knight y Crusader.',
      ],
    },
  ],
  en: [
    {
      version: '1.2.0',
      date: 'December 7, 2026',
      changes: [
        '[New] Morroc Pyramid: a new map and monsters, with Osiris as the MVP and special attacks for the reinforced bosses.',
        '[New] Combat shortcuts: switch reduced loot, card auto, chest auto and ×1/×2/×3 speed on the fly.',
        '[Improvement] Pyramid combat and resume: better wall-chasing, collisions and attack warnings; continuing keeps the character, boss state and leftover pickup time.',
        '[Change] Job experience: a higher job EXP cap in late stages such as the pyramid, and a faster climb after the 2nd job.',
        '[Change] Skill balance: Taekwon kicks are stronger and so is some 2nd job skill damage.',
        '[Fix] Speed loot: ×2/×3 no longer lowers gear, card and pet egg drops.',
        '[Improvement] Asset loading: the pyramid is smaller and keeps the same look and sound.',
      ],
    },
    {
      version: '1.1.0',
      date: 'December 6, 2026',
      changes: [
        '[New] Expanded jobs and Endless Tower: Taekwon, Ninja and Gunslinger, with their 2nd job skills, talents and the tower up to floor 60.',
        '[New] Gear and collecting: collection shop, gem crafting and breaking, dyes and the Serpent Lord pet from challenges.',
        '[New] Save backup: preview the character and gear before exporting or importing, and the tower progress is saved with it.',
        '[Fix] Job talents: Knight and Crusader unlock requirements fixed.',
      ],
    },
  ],
  'zh-TW': [
    {
      version: '1.2.0',
      date: '2026 年 12 月 7 日',
      changes: [
        '[新增] 夢羅克金字塔：開放新地圖與怪物，加入俄塞里斯頭目及強化首領的特殊招式。',
        '[新增] 戰鬥快捷操作：可快速切換精簡掉落、自動選卡、自動寶箱，以及 1／2／3 倍速。',
        '[改善] 金字塔戰鬥與續玩：改善繞牆追擊、碰撞與招式預警，續玩可保留角色、頭目狀態及剩餘拾取時間。',
        '[調整] 職業經驗：提高金字塔等後期關卡的職業經驗上限，改善二轉後的升級速度。',
        '[調整] 技能平衡：強化跆拳踢技，提升部分二轉傷害技能的威力。',
        '[修正] 倍速掉落：2／3 倍速不再額外降低裝備、卡片與寵物蛋的掉落率。',
        '[改善] 素材載入：縮減金字塔素材大小，保留原本畫面與音效。',
      ],
    },
    {
      version: '1.1.0',
      date: '2026 年 12 月 6 日',
      changes: [
        '[新增] 擴充職業與無盡之塔：開放跆拳、忍者、神槍手，以及二轉技能、天賦和最高 60 層的無盡之塔。',
        '[新增] 裝備與收集內容：開放收藏商店、寶石製作與粉碎，並可透過挑戰取得染色與蛇王寵物。',
        '[新增] 存檔備份：可先預覽角色與裝備，再匯出或匯入存檔，無盡之塔進度也會一併保存。',
        '[修正] 職業天賦：修正騎士、十字軍的天賦解鎖門檻。',
      ],
    },
  ],
};
