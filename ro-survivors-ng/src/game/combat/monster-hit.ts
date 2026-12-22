import type { DamageElement, HitModifiers } from './damage-factors';

/** 首領樹傳遞的是資料表中的招式鍵。未指定魔法的近身招式與衝撞保留物理判定。 */
const SPELLS: Readonly<Partial<Record<DamageElement, readonly string[]>>> = {
  fire: ['battle.glastT4.darkIllusion3', 'Fuego fatuo', 'Fuego de zorro', 'Abanico de llamas', 'Luna de fuego', 'Aliento de fuego', 'Lluvia de brasas'],
  water: ['Marejada', 'Remolino', 'Oleaje', 'Estallido glacial', 'Lanza de hielo', 'Nova gélida', 'Ventisca',
    'battle.announcement.lakeFlood', 'battle.announcement.lakeWhirlpool', 'battle.deepTide.rings',
    'battle.deepTide.lanes', 'battle.deepTide.doubleRing', 'battle.deepTide.pillars'],
  wind: ['Thunderstorm', 'Rayos en cadena', 'Foso electrificado', 'battle.bossAttack.abyssLightning'],
  holy: ['Luz sagrada', 'Juicio del cielo'],
  earth: ['Terremoto', 'Terremoto por cuadrantes', 'battle.maya.tremor'],
  poison: ['Marea venenosa', 'Trazos venenosos', 'Peste de cloaca'],
  dark: ['battle.glastT4.whisperBoss2', 'battle.glastT4.injusticeBoss1', 'battle.glastT4.injusticeBoss3',
    'Bola oscura', 'Tormenta oscura', 'Maldición de la momia', 'battle.bossAttack.darkMeteors',
    'battle.bossAttack.darkWave', 'battle.bossAttack.darkJudgment', 'battle.bossAttack.moonlessNight'],
};

const magic = new Map<string, HitModifiers>();
for (const [element, keys] of Object.entries(SPELLS)) {
  for (const key of keys) magic.set(key, { element: element as DamageElement, physicalShare: 0 });
}
const rangedFire: HitModifiers = { element: 'fire', physicalShare: 0 };

/** 用原始招式與遠攻來源區分魔法。普攻不因怪物防禦屬性而改成魔法。 */
export function monsterHitModifiers(skillKey?: string, rangedSource?: string): HitModifiers | undefined {
  if (skillKey) return magic.get(skillKey);
  return rangedSource === 'greatest_general' || rangedSource === 'stone_shooter' ? rangedFire : undefined;
}
