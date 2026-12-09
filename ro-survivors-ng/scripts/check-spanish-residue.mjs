import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { flattenCatalog, localeFolders, readLocaleTree } from './i18n-locales.mjs';

const spanishLocale = localeFolders.es;
const portugueseLocale = localeFolders['pt-BR'];

// 這些欄位刻意顯示語言原名、原版技能名或固定語系的公告文字。
const preservedKeys = [
  /^settings\.languageNames\./u,
  /^skill\.[^.]+\.originalName$/u,
  /^title\.publication\.[^.]+\.es$/u,
];

// 共同拼字以語系及 key 限縮。相同的詞在其他欄位仍可被檢查。
const sharedSpellings = {
  'en-us': {
    'pet.intimacy.0': 'Neutral',
    'pet.intimacy.1': 'Cordial',
    'wiki.intimacy.0': 'Neutral',
    'wiki.intimacy.1': 'Cordial',
    'talent.weapon.rifle': 'Rifle',
    'talent.bard2S2af.name': 'Invulnerable',
  },
  'pt-br': {
    'achievement.chronicle.maximo': 'Máximo',
    'pet.bonus.maxHp': 'HP máx.',
    'pet.bonus.maxHpPct': 'HP máx.',
    'pet.intimacy.1': 'Cordial',
    'wiki.intimacy.1': 'Cordial',
    'wiki.guide.uso': 'uso',
    'wiki.guide.usos': 'usos',
    'tower.upgrade.hp.replayName': 'Vida máxima',
    'tower.upgrade.repeat.replayName': 'Pulsos',
  },
};

// 單用重音或「de」不足以判斷西班牙文。優先比對具辨識度的詞形及片語。
const spanishOnlyInPortuguese = new Set([
  'abajo', 'aguante', 'arriba', 'aturdir', 'barrido', 'bastón', 'bienvenido', 'calzado', 'cambiar', 'cargar', 'casteo',
  'celeridad', 'centinela', 'curación', 'daga', 'daño', 'daños', 'del', 'desbloquear', 'después', 'detrás', 'día', 'días',
  'dije', 'élites', 'empezar', 'empiezas', 'enemigo', 'enemigos', 'enhorabuena', 'español', 'fuego',
  'gracias', 'habilidad', 'hacha', 'haces', 'hundido', 'jefes', 'jugador', 'juego', 'lanzar',
  'látigo', 'llevas', 'lluvia', 'más', 'movimiento', 'niveles', 'nuevo', 'nuevos', 'nudillo', 'penetración',
  'pequeño', 'personaje', 'personajes', 'piedra', 'poción', 'pociones', 'probabilidad', 'proyectil', 'proyectiles', 'puedes',
  'pudo', 'ráfaga', 'ráfagas', 'reciben', 'recogida', 'regeneración', 'seguirá', 'siguiente', 'siempre', 'suerte', 'también',
  'tienes', 'tiempo', 'tus', 'velocidad', 'volver',
]);
const spanishWords = new Set([
  ...spanishOnlyInPortuguese,
  'accesorio', 'ahora', 'alcanzar', 'aparecen', 'armadura', 'ataque', 'ataques', 'debes', 'defensa',
  'disponible', 'ejecutar', 'escudo', 'espada', 'golpea', 'golpes', 'habilidades', 'historia', 'idioma',
  'invulnerable', 'máx', 'máxima', 'máximo', 'muertos', 'navegador', 'necesitas', 'nivel', 'objetivo',
  'objetivos', 'rapidez', 'recarga', 'recibido', 'riesgo', 'sangrado', 'sombra', 'tridente', 'uso', 'usos',
]);
const spanishPhrases = /\b(?:de casteo|cuerpo a cuerpo|los ataques|las habilidades|un juego|sin coste|al golpear|al acertar|no se pudo|en los que|la partida con)\b/iu;
const nonPortuguesePhrases = /\b(?:de casteo|cuerpo a cuerpo|los ataques|las habilidades|un juego|sin coste|al golpear|no se pudo|en los que|la partida con|vel\. de ataque)\b/iu;
const interfaceLabels = [
  /^talent\.weapon\./u,
  /^equipment\.(?:acc1|acc2|armor|garment|headLow|headMid|headTop|shield|shoes|weapon)\.name$/u,
  /^(?:pet|wiki)\.intimacy\.[01]$/u,
  /^tower\.upgrade\.[^.]+\.replayName$/u,
];

const commonPortugueseLabels = new Set(['Arma', 'Armadura', 'Arco', 'Capa', 'Escudo',
  'Habilidades', 'Idioma', 'Instrumento', 'Pistola', 'Rifle', 'Sombra']);

const sharedLabels = new Set(['Arma', 'Armadura', 'Arco', 'Capa', 'Calzado', 'Cordial', 'Defensa', 'Instrumento',
  'Lanza 2M', 'Libro', 'Maza', 'Neutral', 'Pistola', 'Pulsos', 'Rifle']);

/** 判斷與西語相同的字串是否為殘留，或為巴葡需要人工複核的共用詞形。 */
function classify(locale, key, value) {
  if (preservedKeys.some((pattern) => pattern.test(key))
    || sharedSpellings[locale]?.[key] === value) return null;

  const text = value.replace(/<[^>]*>|\{[^{}]+\}|https?:\/\/\S+/gu, ' ');
  const words = (text.toLowerCase().match(/\p{Script=Latin}+/gu) ?? []);
  const distinctive = /[ñ¿¡]/iu.test(text);
  const spanish = distinctive || words.some((word) => spanishWords.has(word))
    || spanishPhrases.test(text) || (sharedLabels.has(value) && interfaceLabels.some((pattern) => pattern.test(key)));
  if (locale !== portugueseLocale) return spanish ? 'spanish' : null;

  if (commonPortugueseLabels.has(value)) return null;
  if (distinctive || words.some((word) => spanishOnlyInPortuguese.has(word))
    || nonPortuguesePhrases.test(text)) return 'spanish';
  return spanish ? 'review' : null;
}

/** 掃描領域索引內全部字串，依語系、key 與分類回傳等同西語的候選值。 */
export function scanSpanishResidue(projectRoot) {
  const layout = JSON.parse(fs.readFileSync(path.join(projectRoot, 'public/locales/index.json'), 'utf8'));
  const catalogs = new Map(Object.values(localeFolders).map((locale) => [
    locale, flattenCatalog(readLocaleTree(projectRoot, locale, layout)),
  ]));
  const spanish = catalogs.get(spanishLocale);
  const matches = [];
  for (const [locale, values] of catalogs) {
    if (locale === spanishLocale) continue;
    for (const [key, value] of values) {
      if (value !== spanish.get(key)) continue;
      const kind = classify(locale, key, value);
      if (kind) matches.push({ locale, key, value, kind });
    }
  }
  return {
    keys: Object.fromEntries([...catalogs].map(([locale, values]) => [locale, values.size])),
    matches,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = scanSpanishResidue(path.resolve(import.meta.dirname, '..'));
  console.log(JSON.stringify(result, null, 2));
}
