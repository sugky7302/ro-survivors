/**
 * 普隆德拉圖書館員百科視窗（#wiki / Bibliotecario de Prontera）。
 * 20 個單機適用章節（含寶石 jewels、移除線上 online）、即時多語系檢索、互動素質計算機、SVG 減傷曲線圖與 /talents 導覽。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ACHIEVEMENT_CATALOG, ACHIEVEMENT_CATEGORIES } from '@entities/achievement';
import { defToDamageReduction, getRefineMultiplier } from '@entities/item';
import { JOB_LEVEL_CAP } from '@entities/character';
import { JEWEL_EASY_MODE_DROP_CHANCE, JEWEL_TWO_HANDED_MULTIPLIER } from '@entities/jewel';
import { getMonster } from '@entities/monster';
import { TALENT_POINTS_PER_ROW } from '@entities/talent';
import { CARD_MELEE_BASIC_TARGET_CAP, CARD_PROJECTILE_CAP, CARD_PULSE_CAP, CARD_TARGET_CAP } from '@entities/skill';
import { PET_ACCESSORY_MULTIPLIER, PET_ACCESSORY_PRICE, PET_EGG_DROP_CHANCE, PET_EVOLUTION_KILLS, PET_INTIMACY_TIERS, type PetBonus } from '@entities/pet';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@shared/lib/assets';
import { formatLocale, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import {
  WIKI_DATA_SNAPSHOT,
  WIKI_SECTIONS,
  evaluateWikiCalculator,
  filterWikiSections,
  normalizeWikiQuery,
  type WikiCalcInput,
  type WikiSectionId,
} from '../model/wiki.catalog';
import { WikiSpriteComponent } from './wiki-sprite.component';

/** 寵物加成沿用原作的數字翻譯範本。 */
const PET_BONUS_KEYS: Readonly<Record<PetBonus['stat'], string>> = {
  str: '+{0} STR',
  agi: '+{0} AGI',
  vit: '+{0} VIT',
  int: '+{0} INT',
  dex: '+{0} DEX',
  luk: '+{0} LUK',
  critChance: '+{0}% de crítico',
  damageMult: '+{0}% de daño',
  maxHp: '+{0} HP máximo',
  haste: '+{0} de Celeridad',
  regen: '+{0} HP/s',
  flee: '+{0}% de Flee',
  damageReduction: '-{0}% de daño recibido',
  castHaste: '+{0} de rapidez de casteo',
  maxHpPct: '+{0}% de HP máximo',
  potionMult: '+{0}% curación de la carne',
  armor: '+{0} de armadura',
  regenMoving: '+{0} HP/s al moverte',
  speedMult: '+{0}% de velocidad de movimiento',
};

@Component({
  selector: 'ro-wiki-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, RouterLink, TranslatePipe, WikiSpriteComponent],
  template: `
    <ro-window
      class="wiki-window"
      [windowTitle]="'Bibliotecario de Prontera' | translate"
      [closable]="true"
      [closeLabel]="'Cerrar' | translate"
      (closed)="closed.emit()"
    >
      <div class="wiki-body">
        <aside class="wk-side">
          <input
            type="search"
            class="wk-search"
            autocomplete="off"
            spellcheck="false"
            [placeholder]="'Buscar en la wiki…' | translate"
            [value]="searchQuery()"
            (input)="onSearchInput($event)"
          />
          <nav class="wk-nav" [attr.aria-label]="'Wiki' | translate">
            @for (sec of visibleSections(); track sec.id) {
              <button
                type="button"
                class="wk-nav-btn"
                [class.active]="activeSection() === sec.id"
                [attr.data-section]="sec.id"
                (click)="activeSection.set(sec.id)"
              >
                {{ sectionTitle(sec.id) }}
                @if (sec.id === 'pets') {
                  <small>{{ '{0} compañeros con bonus' | translate: petCountArgs }}</small>
                } @else if (sec.subtitleKey; as subtitle) {
                  <small>{{ subtitle | translate }}</small>
                }
              </button>
            }
          </nav>
        </aside>

        <section class="wk-detail">
          @switch (activeSection()) {
            @case ('start') {
              <h3>RO Survivors · {{ 'Cómo se juega' | translate }}</h3>
              <p>{{ 'Bienvenido a la Biblioteca' | translate }} — {{ 'Todo lo que necesitas saber para sobrevivir a la horda' | translate }}</p>
              @for (card of startCards; track card.title) {
                <div class="wk-step">
                  <span class="wk-step-icon">{{ card.icon }}</span>
                  <div>
                    <b>{{ card.title | translate }}</b>
                    <p>{{ card.desc | translate: startCardArgs }}</p>
                  </div>
                </div>
              }
              <div class="wk-cards-row">
                <button type="button" class="wk-jump" (click)="activeSection.set('stats')">
                  {{ 'Estadísticas' | translate }} →
                </button>
                <button type="button" class="wk-jump" (click)="activeSection.set('gear')">
                  {{ 'Refinar' | translate }} →
                </button>
                <button type="button" class="wk-jump" (click)="activeSection.set('jewels')">
                  {{ 'Joyero' | translate }} →
                </button>
                <button type="button" class="wk-jump" (click)="activeSection.set('stages')">
                  {{ 'Expediciones' | translate }} →
                </button>
              </div>
            }

            @case ('stats') {
              <h3>{{ 'Estadísticas' | translate }}</h3>
              <p>{{ 'Estadísticas de RO' | translate }} — {{ 'Se reparten fuera de partida y cuentan en todas' | translate }}</p>
              <div class="wk-stats">
                @for (s of statCards; track s.id) {
                  <div class="wk-stat wk-stat-{{ s.id }}">
                    <span class="wk-stat-e">{{ s.icon }}</span><b>{{ s.name }}</b><small>{{ s.desc | translate }}</small>
                  </div>
                }
              </div>
              <p class="wk-note">{{ 'Puedes reiniciar las stats desde el panel del personaje cuando quieras.' | translate }}</p>
              <div class="wk-calc">
                <div class="calc-sliders">
                  @for (key of statKeys; track key) {
                    <label class="calc-row">
                      <span>{{ key.toUpperCase() }}</span>
                      <input
                        type="range"
                        min="1"
                        max="99"
                        [value]="calcInput()[key]"
                        (input)="setCalcField(key, $event)"
                      />
                      <b>{{ calcInput()[key] }}</b>
                    </label>
                  }
                  <label class="calc-row">
                    <span>{{ 'ATK del equipo' | translate }}</span>
                    <input
                      type="range"
                      min="0"
                      max="400"
                      [value]="calcInput().gearAtk"
                      (input)="setCalcField('gearAtk', $event)"
                    />
                    <b>{{ calcInput().gearAtk }}</b>
                  </label>
                  <label class="calc-row">
                    <span>{{ 'MATK del equipo' | translate }}</span>
                    <input
                      type="range"
                      min="0"
                      max="400"
                      [value]="calcInput().gearMatk"
                      (input)="setCalcField('gearMatk', $event)"
                    />
                    <b>{{ calcInput().gearMatk }}</b>
                  </label>
                  <label class="calc-row">
                    <span>{{ 'DEF del equipo' | translate }}</span>
                    <input
                      type="range"
                      min="0"
                      max="200"
                      [value]="calcInput().gearDef"
                      (input)="setCalcField('gearDef', $event)"
                    />
                    <b>{{ calcInput().gearDef }}</b>
                  </label>
                </div>

                <div class="calc-out">
                  <div class="rank-toggle">
                    <button
                      type="button"
                      class="pill"
                      [class.active]="calcInput().jobRank === 1"
                      (click)="setJobRank(1)"
                    >
                      {{ '1st job' | translate }}
                    </button>
                    <button
                      type="button"
                      class="pill"
                      [class.active]="calcInput().jobRank === 2"
                      (click)="setJobRank(2)"
                    >
                      {{ '2nd job' | translate }}
                    </button>
                  </div>
                  <div class="out-grid">
                    <div><span>{{ 'ATK cuerpo a cuerpo' | translate }}</span><b>{{ calcOutput().meleeAtk }} (×{{ calcOutput().powerMelee.toFixed(2) }})</b></div>
                    <div><span>{{ 'ATK a distancia' | translate }}</span><b>{{ calcOutput().rangedAtk }} (×{{ calcOutput().powerRanged.toFixed(2) }})</b></div>
                    <div><span>MATK</span><b>{{ calcOutput().matk }} (×{{ calcOutput().powerMagic.toFixed(2) }})</b></div>
                    <div><span>{{ 'Vida máxima' | translate }}</span><b>+{{ calcOutput().maxHpPct }}% ({{ calcOutput().maxHp }})</b></div>
                    <div><span>{{ 'Regeneración' | translate }}</span><b>{{ calcOutput().regen }} HP/s</b></div>
                    <div><span>{{ 'Crítico' | translate }}</span><b>{{ calcOutput().critPct }}%</b></div>
                    <div><span>{{ 'Flee' | translate }}</span><b>{{ calcOutput().fleePct }}%</b></div>
                    <div><span>{{ 'Daño recibido' | translate }}</span><b>-{{ calcOutput().drPct }}%</b></div>
                    <div><span>{{ 'Celeridad' | translate }}</span><b>{{ calcOutput().haste }} (-{{ calcOutput().cooldownReductionPct }}%)</b></div>
                    <div><span>{{ 'Doble casteo' | translate }}</span><b>{{ calcOutput().doubleCastPct }}% ({{ calcOutput().singleCastSec }}s / {{ calcOutput().areaCastSec }}s)</b></div>
                  </div>
                </div>
              </div>
            }

            @case ('damage') {
              <h3>{{ 'Daño: ATK y MATK' | translate }}</h3>
              <h4>{{ 'Cómo se calcula cada golpe' | translate }}</h4>
              @for (step of damageChain; track step.label) {
                <div class="wk-step">
                  <span class="wk-step-icon">{{ step.icon }}</span>
                  <div><b>{{ step.label | translate }}</b><p>{{ step.desc | translate }}</p></div>
                </div>
              }
              <h4>{{ 'De dónde sale el ATK y el MATK' | translate }}</h4>
              @for (src of damageSources; track src.label) {
                <div class="wk-step">
                  <span class="wk-step-icon">{{ src.icon }}</span>
                  <div><b>{{ src.label | translate }}</b><p>{{ src.formula }}</p><p>{{ src.desc | translate }}</p></div>
                </div>
              }
              <p>{{ 'Pasado 50, cada punto de STR, INT o DEX suma menos ATK/MATK que el anterior (con 99 cuenta como unos 79), aunque nunca deja de sumar. El ATK y el MATK del equipo cuentan enteros.' | translate }}</p>
              <h4>{{ 'El poder: una curva que acelera' | translate }}</h4>
              <p [innerHTML]="'El ATK no suma daño plano: se convierte en un <b>multiplicador de poder</b>. Los primeros puntos apenas se notan y los últimos muchísimo. El 2nd job usa la misma curva y rinde ×1,1 lo que daría el 1st job con las mismas stats; además, algunas skills del 1st job pegan menos con ciertos 2nd jobs.' | translate"></p>
              <h4>{{ 'El ataque básico' | translate }}</h4>
              <p [innerHTML]="'El básico pega muy a menudo, así que escala con la <b>raíz cuadrada</b> del poder para no eclipsar a las skills. El salto del 2nd job lo recibe entero, como las skills. Swordsman y Merchant (y sus 2nd jobs) hacen un <b>75% más</b> con el básico cuerpo a cuerpo con arma de una mano y un <b>125% más</b> con una a dos manos; el Thief, un <b>35%</b> y un <b>50% más</b>.' | translate"></p>
              <h4>{{ 'Crítico y doble casteo' | translate }}</h4>
              <p>{{ 'El doble casteo hace que una skill o un ataque salga dos veces seguidas sin gastar otro enfriamiento.' | translate }}</p>
            }
            @case ('curves') {
              <h3>{{ 'Valores decrecientes' | translate }}</h3>
              <p>{{ 'Apilar un solo bonus rinde cada vez menos' | translate }}</p>
              <p>{{ 'Muchas estadísticas no suman en línea recta: los primeros puntos rinden mucho y los siguientes cada vez menos. Así ninguna build puede romper el juego apilando una sola cosa, y repartir suele salir a cuenta.' | translate }}</p>
              <h4>{{ 'Topes' | translate }}</h4>
              <div class="wk-topes">
                @for (t of curveTops; track t.label) {
                  <div class="wk-tope">
                    <b>{{ t.label | translate }}</b>
                    <span class="wk-tope-v">{{ t.tope }}@if (t.topeExtra) { ({{ t.topeExtra.key | translate }} {{ t.topeExtra.value }})}</span>
                    @if (t.note) {
                      <small>{{ t.note | translate }}</small>
                    }
                  </div>
                }
              </div>
              <p [innerHTML]="'Los bonus de daño, de crítico, de vida o de área de distintas fuentes se <b>suman</b> entre sí antes de aplicarse. La Celeridad y la rapidez de casteo también se suman, pero luego pasan por su curva. Las piezas de cofre de enfriamiento se encadenan: dos de −16% y −12% dejan el enfriamiento en el 74%, no en el 72%.' | translate"></p>
              <h4>{{ 'DEF del equipo' | translate }}</h4>
              <p class="muted">{{ 'DR(def) = def / (def + 80), límite 60%.' | translate }}</p>
              <svg class="wk-chart" viewBox="0 0 360 150" [attr.aria-label]="'Reducción de daño' | translate">
                <line x1="30" y1="125" x2="345" y2="125" stroke="#c3cee8" />
                <line x1="30" y1="15" x2="30" y2="125" stroke="#c3cee8" />
                <polyline
                  [attr.points]="defCurvePoints()"
                  fill="none"
                  stroke="#3a5bb4"
                  stroke-width="3"
                />
                <text x="34" y="24" font-size="10" fill="#6c7896">60%</text>
                <text x="34" y="138" font-size="10" fill="#6c7896">{{ 'DEF 0 → 200' | translate }}</text>
              </svg>
            }

            @case ('survival') {
              <h3>{{ 'Defensa y estados' | translate }}</h3>
              <h4>{{ 'Estados alterados' | translate }}</h4>
              @for (s of survivalStates; track s.name) {
                <div class="wk-step">
                  <span class="wk-step-icon">{{ s.icon }}</span>
                  <div><b>{{ s.name | translate }}</b><p>{{ s.desc | translate }}</p></div>
                </div>
              }
              <h4>{{ 'Aguantar la horda' | translate }}</h4>
              <p [innerHTML]="'Antes de nada se tira el <b>Flee</b>: si esquivas, el golpe no hace nada (verás «Miss»). Después la <b>armadura</b> resta un número fijo a cada golpe (muy fuerte contra monstruos débiles), la <b>reducción</b> quita un porcentaje (tope 60%) y la <b>DEF</b> del equipo otro porcentaje aparte.' | translate"></p>
              <h4>{{ 'Curarse' | translate }}</h4>
              <p>{{ 'Regeneración' | translate }} — {{ '0,1 HP/s por punto de VIT, más la de equipo y cofres (algunas solo quieto o solo moviéndote)' | translate }}</p>
              <p>{{ 'Carne' | translate }} — {{ 'Cura un 15% de la vida máxima (mínimo 30). La sueltan un 1,5% de los monstruos, las élites siempre y los jefes una doble. Si llevas 45 s sin carne y vas mal de vida, la siguiente muerte la suelta seguro.' | translate }}</p>
              <p>{{ 'Subir de nivel' | translate }} — {{ 'Cada nivel de partida cura un 30% de la vida máxima.' | translate }}</p>
              <p>{{ 'Robo de vida' | translate }} — {{ 'Cura una parte del daño que haces, hasta un 3% de tu vida por segundo.' | translate }}</p>
              <p>{{ 'Revivir' | translate }} — {{ 'Algunos objetos y talentos te levantan con toda la vida una vez por partida.' | translate }}</p>
            }

            @case ('quality') {
              <h3>{{ 'Calidades' | translate }}</h3>
              <p>{{ 'De común a legendario' | translate }}</p>
              <p>{{ 'Los mismos cinco colores para todo lo que sale' | translate }}</p>
              <table class="wk-table">
                <thead>
                  <tr>
                    <th>{{ 'Calidades' | translate }}</th>
                    <th>Mult</th>
                    <th>Base</th>
                    <th>Weight</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of data.rarities; track r.index) {
                    <tr>
                      <td><b [class]="r.cls">{{ r.name | translate }}</b></td>
                      <td>×{{ r.mult }}</td>
                      <td>×{{ r.baseMult }}</td>
                      <td>{{ r.weight }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <h4>{{ 'Dónde se usan' | translate }}</h4>
              <p>{{ 'Mejoras de skill' | translate }} — {{ 'Multiplica lo que sube la mejora. Las legendarias son dos mejoras a la vez (una épica y otra rara). En lo que va por unidades (objetivos, proyectiles): +1, +2 en épica y +3 en legendaria, salvo los +proyectiles con tope, que siempre salen de uno en uno en carta blanca. La probabilidad de perforar va del 2% en común al 10% en legendaria.' | translate }}</p>
              <p>{{ 'Objetos de cofre' | translate }} — {{ 'Dentro del rango de cada objeto, común da el mínimo y legendario el máximo.' | translate }}</p>
              <p>{{ 'Equipo' | translate }} — {{ 'Más affixes (ver Equipo) y algo más de ATK/MATK en las armas.' | translate }}</p>
              <p>{{ 'Los jefes nunca sueltan piezas comunes.' | translate }}</p>
            }

            @case ('skills') {
              <h3>{{ 'Skills' | translate }}</h3>
              <p>{{ 'Se consiguen y se mejoran subiendo de nivel en la partida' | translate }}</p>
              <p [innerHTML]="'Cada partida empiezas solo con el ataque básico de tu arma. Al subir de nivel salen skills de tu job hasta llenar <b>{0} huecos</b> ({1} en 2nd job); a partir de ahí, las cartas mejoran las que tienes. Las skills no tienen nivel máximo: cada carta de mejora que coges sube un aspecto de la skill (daño, enfriamiento, área…) según la calidad de la carta, y como el daño no tiene tope, siempre hay algo que mejorar. La skill emblemática de tu job sale en la primera elección.' | translate: skillArgs"></p>
              <p>{{ 'Las skills se lanzan solas cuando se enfrían y tienen un objetivo. Las que tienen casteo marcan a su objetivo (o un círculo en el suelo si son zonales) mientras cargan. Las élites y los jefes tienen prioridad: las skills van a por ellos primero si están a su alcance.' | translate }}</p>
              <h4>{{ 'Mejoras según el tipo de skill' | translate }}</h4>
              <div class="wk-aspects">
                @for (a of skillAspects; track a) {
                  <span class="wk-aspect">{{ a | translate }}</span>
                }
              </div>
              <p>{{ 'Además, muchas skills mejoran sus efectos propios: la congelación de Frost Diver, el daño del veneno de Envenom, la fuerza de un buff…' | translate }}</p>
            }

            @case ('run') {
              <h3>{{ 'La partida' | translate }}</h3>
              <p>{{ 'Dentro de la partida' | translate }} — {{ 'Lo que pasa durante los minutos de cada stage' | translate }}</p>
              <h4>{{ 'El ritmo' | translate }}</h4>
              @for (r of runRhythm; track r.title) {
                <div class="wk-step">
                  <span class="wk-step-icon">{{ r.icon }}</span>
                  <div><b>{{ r.title | translate }}</b><p>{{ r.desc | translate }}</p></div>
                </div>
              }
              <h4>{{ 'Cofres' | translate }}</h4>
              <p>{{ 'Al abrir un cofre salen tres opciones de huecos distintos. Si el hueco está vacío puede salir cualquiera de sus objetos; si ya tiene uno, solo ese, para refinarlo (sin tope). Cada cofre cuesta más que el anterior:' | translate }}</p>
              <p><b>coste = 30 + 25·n + 1,5·n² zeny (n = cofres ya abiertos)</b></p>
              <p>{{ 'Las élites sueltan cofre siempre y los monstruos normales, muy de vez en cuando (0,25%).' | translate }}</p>
            }

            @case ('deity') {
              <h3>{{ 'Deity por job' | translate }}</h3>
              <p>{{ 'Deity' | translate }} — {{ 'Se elige a Nv 20: transforma una skill' | translate }}</p>
              <h4>{{ 'Cómo funcionan' | translate }}</h4>
              <p>{{ 'Al llegar a Nv 20 en un stage eliges la Deity de una de tus skills (todas las que llevas). Entra con rango 1 y sube un rango cada 10 niveles (Nv 30, 40, 50…), sin tope: los números de abajo crecen con él. Ya no sale en los cofres; su hueco es aparte del de los Artefactos. En la Endless Tower eliges una al empezar y sube un rango cada 10 pisos.' | translate }}</p>
              <h4>{{ 'Artefactos' | translate }}</h4>
              <p>{{ 'Salen en los cofres, en su propio hueco. Valen para cualquier job. Cada refinado suma otra tirada.' | translate }}</p>
            }

            @case ('jobs') {
              <h3>{{ 'Jobs' | translate }}</h3>
              <p [innerHTML]="'Con <b>Job Lv {0}</b> se abre la historia del Castillo de Prontera, donde se asciende a 2nd job. Cada 1st job puede elegir entre dos. Bard y Dancer son el mismo job: Bard con personaje chico y Dancer con chica. El 2nd job conserva el árbol y las skills de su 1st job, suma sus propios árboles con {1} puntos más, tiene entre ×2 y ×3 la vida y un hueco de skill más, y su ATK/MATK rinde un poco más (×1,1).' | translate: jobArgs"></p>
              <p>{{ 'Los 2nd jobs están en desarrollo: sus skills, talentos y valores pueden cambiar antes de publicarse.' | translate }}</p>
              <div class="wk-list">
                @for (first of data.firstJobs; track first.id) {
                  <div class="wk-job-row">
                    <b>{{ first.name | translate }}</b>
                    <span class="muted">({{ first.scaling }})</span>
                    @for (sec of data.secondJobsOf(first.id); track sec.id) {
                      <span class="sec-chip">{{ sec.name | translate }}</span>
                    }
                  </div>
                }
              </div>
              <p>
                <a class="wk-link" routerLink="/talents" (click)="closed.emit()">
                  {{ 'Ver todos los árboles de talentos' | translate }} →
                </a>
              </p>
            }

            @case ('progress') {
              <h3>{{ 'Niveles y talentos' | translate }}</h3>
              <p>{{ 'Base Lv, Job Lv y árboles' | translate }} — {{ 'Crecer con el personaje' | translate }} / {{ 'Lo que se queda entre partidas' | translate }}</p>
              <h4>{{ 'Dos niveles distintos' | translate }}</h4>
              <p>{{ 'Hasta 99. Da puntos de estado para STR, AGI, VIT, INT, DEX y LUK. Su EXP crece de forma exponencial, como en RO.' | translate }}</p>
              <p [innerHTML]="'Hasta {0}. Cada nivel da un punto de talento. Sube a más del doble de ritmo que la base.' | translate: progressJobCapArgs"></p>
              <h4>{{ 'Nivel de partida' | translate }}</h4>
              <p>{{ 'Empieza en 1 cada partida y se pierde al acabar. Da las cartas de skills y mejoras.' | translate }}</p>
              <h4>{{ 'EXP de Base Lv' | translate }}</h4>
              <p>{{ 'Los monstruos que estén por debajo de tu Base Lv dan cada vez menos EXP (la mitad por cada nivel de diferencia): para subir hay que ir a stages más altos.' | translate }}</p>
              <h4>{{ 'Árboles de talentos' | translate }}</h4>
              <p [innerHTML]="'Cada job tiene tres árboles de talentos permanentes. Cada fila pide <b>{0} puntos</b> gastados en ese árbol por cada fila anterior, y algunos talentos piden otro al máximo (la flecha del árbol). Los talentos mejoran skills concretas (más daño, más objetivos, conos, efectos nuevos) o tus estadísticas, y los de las últimas filas transforman cómo juega una skill.' | translate: progressRowArgs"></p>
              <p>{{ 'En 2nd job, de sus tres ramas solo se ponen puntos en una: tu especialización. Los puntos del 1st job se quedan con lo que gastaste al ascender. Se elige con el botón «Especializarse en…» de su rama y se puede reiniciar en el mismo panel por 200 Puntos Kafra.' | translate }}</p>
              <p>{{ 'Puedes reiniciar los talentos desde el panel del personaje.' | translate }}</p>
            }

            @case ('gear') {
              <h3>{{ 'Equipo y refine' | translate }}</h3>
              <p>{{ 'Tiers, affixes, cartas, herrero' | translate }}</p>
              <p>{{ 'Durante la partida, lo que suelta un monstruo cae al suelo: la pieza, con el haz de su calidad, o la carta. Se recoge sola al acercarte, desde bastante lejos y sin que la partida se pare, y te dice qué es. Aunque no la recojas, ya es tuya. Si la partida no se puede cobrar al terminar (se cierra el juego o se corta la conexión), lo suyo entra en tu cuenta cuando vuelves a entrar. En grupo, cada uno ve y recoge la suya, y al final se reparte todo.' | translate }}</p>
              <h4>{{ 'Affixes según la calidad' | translate }}</h4>
              <table class="wk-table">
                <thead><tr><th>{{ 'Calidad' | translate }}</th><th>{{ 'Affixes' | translate }}</th></tr></thead>
                <tbody>
                  @for (a of gearAffixes; track a.desc) {
                    <tr><td><b [class]="a.cls">{{ a.name | translate }}</b></td><td>{{ a.desc | translate }}</td></tr>
                  }
                </tbody>
              </table>
              <h4>{{ 'Refine (Herrero Hollgrehenn)' | translate }}</h4>
              <table class="wk-table">
                <thead>
                  <tr>
                    <th>Lv</th>
                    <th>%</th>
                    <th>Step</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  @for (rate of data.refineRates; track $index) {
                    <tr>
                      <td>+{{ $index + 1 }}</td>
                      <td>{{ rate }}%</td>
                      <td>+{{ Math.round((data.refineSteps[$index] ?? 0) * 100) }}%</td>
                      <td>×{{ refineMult($index + 1).toFixed(2) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <p>{{ 'Si un refine falla, la pieza se rompe y se pierde con sus cartas. Hasta +4 es seguro. Los minerales se compran al Vendedor de minerales con Puntos Kafra. Accesorios, cabeza media o baja y el equipo inicial no se refinan. Al venderla, cada nivel de refine suma la mitad de lo que costó su mineral.' | translate }}</p>
              <h4>{{ 'Cartas' | translate }}</h4>
              <p>{{ 'Cada monstruo puede soltar su carta de RO (muy rara; más probable en los jefes). Se encajan en los huecos de las piezas desde el panel del personaje y dan sus bonus mientras lleves la pieza puesta.' | translate }}</p>
              <h4>Gearscore</h4>
              <p [innerHTML]="'Un número para comparar de un vistazo lo que vale una pieza o una carta <b>para tu job</b>: +STR vale mucho para un Swordsman y poco para un Mage. Cada pieza suma además por su tier y su calidad. Un arma a dos manos cuenta ×1,6 (con sus cartas), porque no deja llevar escudo. Los stages piden un gearscore mínimo con lo que llevas puesto (tu pet también cuenta).' | translate"></p>
              <h4>{{ 'Puntos Kafra' | translate }}</h4>
              <p>{{ 'La moneda de la cuenta. Se consiguen vendiendo equipo y cartas al Vendedor de minerales y sirven para comprar minerales, accesorios de pet y más. Los que ganas desde que llegó el comercio equitativo son comerciables: se pueden dar en un comercio, también los que recibes. Los de antes no, y se gastan primero.' | translate }}</p>
            }

            @case ('equip') {
              <h3>{{ 'Equipo por pieza' | translate }}</h3>
              <p>{{ 'Su ★ y dónde cae' | translate }}</p>
              <p [innerHTML]="'Muchas piezas traen algo propio, sacado de lo que dan en RO: la <b>★</b> de la ficha. Sale en todas las calidades, aparte de los affixes, y su valor se multiplica por el tier del stage donde cae (tier 2 = ×2) y por el refine. 👑 = minijefe o MVP: sueltan su equipo mucho más a menudo que los monstruos normales.' | translate"></p>
              <div class="wk-scroll">
                @for (item of filteredEquipment().slice(0, 60); track item.id) {
                  <div class="wk-item-row">
                    <b>{{ item.name | translate }}</b>
                    <span class="muted">{{ item.slot }}{{ item.relic ? ' · Relic' : '' }}</span>
                  </div>
                }
              </div>
            }

            @case ('cards') {
              <h3>{{ 'Cartas por pieza' | translate }}</h3>
              <p>{{ 'Todas las que caen en los stages' | translate }}</p>
              <p>{{ 'Cada carta solo se encaja en un tipo de pieza (las de casco valen para las tres partes de la cabeza). Cada monstruo suelta la suya, muy de vez en cuando; los jefes (👑) bastante más. Su bonus crece con el tier de la carta (el del stage más bajo donde cae su monstruo) y con la clase del monstruo: las de minijefe dan un 25% más y las de MVP un 50% más; si una carta da dos cosas, cada una se queda en el 60%. El refine de la pieza no lo cambia.' | translate }}</p>
              <div class="wk-scroll">
                @for (card of filteredCards().slice(0, 60); track card.id) {
                  <div class="wk-item-row">
                    <b>{{ card.name | translate }}</b>
                    <span class="muted">{{ card.compound }} · {{ card.bonuses[0] ? (card.bonuses[0].text | translate) : 'Special' }}</span>
                  </div>
                }
              </div>
            }

            @case ('jewels') {
              <h3>{{ 'Gemas' | translate }}</h3>
              <p>{{ 'El Joyero y los huecos del tier 3' | translate }}</p>
              <p [innerHTML]="'Las piezas de los stages de tier 3 tienen un hueco de gema, aparte de los de cartas; las Relic, dos. El equipo de tier 1 y 2 no tiene. En un arma a dos manos las gemas rinden ×{0}, porque no deja llevar escudo. Las gemas también suben el GS.' | translate: jewelArgs"></p>
              <table class="wk-table">
                <thead>
                  <tr>
                    <th>Color</th>
                    <th>Slots</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of data.jewelColors; track c) {
                    <tr>
                      <td><b [style.color]="data.jewelMeta[c].css">{{ data.jewelMeta[c].name }}</b></td>
                      <td>{{ data.jewelMeta[c].description }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <p class="muted">分解粉塵（Q0~Q4）：{{ data.jewelBreakDust.join(' / ') }}</p>
              <p>{{ 'Cada jefe y minijefe de un stage de tier 3 suelta una esmeralda (verde) al morir, con su haz en el suelo; en modo fácil, el {0} de las veces. En grupo cae una para cada jugador, fuera del Need/Greed; si no estabas al repartir, te llega por el Cartero. Su calidad sale como la del equipo, con el descubrimiento y la dificultad. Las demás gemas se craftean en el Joyero.' | translate: jewelEasyArgs }}</p>
              <p>{{ 'Las gemas son de la cuenta, en su propio saco, y no se comercian. Una pieza con gema queda ligada para siempre, aunque se la quites. Quitar una gema la rompe sin dar gem dust. Si el refine rompe la pieza, sus gemas se pierden con ella. La misma skill en dos piezas suma.' | translate }}</p>
            }

            @case ('stages') {
              <h3>{{ 'Stages' | translate }}</h3>
              <p>{{ 'Cada uno se abre al vencer al MVP del anterior' | translate }}</p>
              <p [innerHTML]="'Para entrar en un stage hace falta haber vencido al MVP del anterior <b>con ese personaje</b> y llegar a su gearscore mínimo con lo que llevas puesto. El Castillo de Prontera pide además Job Lv 50: es la historia del ascenso a 2nd job y se juega una sola vez.' | translate"></p>
              <p>{{ 'Las partidas empiezan siempre a nivel 1 de partida, así que en los stages altos los monstruos salen rebajados al principio y alcanzan su fuerza completa en los primeros minutos. Los jefes salen siempre con toda su fuerza.' | translate }}</p>
              <table class="wk-table">
                <thead>
                  <tr>
                    <th>Stage</th>
                    <th>Lv</th>
                    <th>Tier</th>
                    <th>GS</th>
                    <th>MVP</th>
                  </tr>
                </thead>
                <tbody>
                  @for (st of data.stages; track st.id) {
                    <tr>
                      <td><b>{{ st.name | translate }}</b></td>
                      <td>{{ st.levels }}</td>
                      <td>T{{ st.tier }}</td>
                      <td>{{ st.gsMin }}</td>
                      <td>{{ st.mvp.id }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }

            @case ('plaza') {
              <header class="wk-banner" [style.background-image]="plazaArt()">
                <div>
                  <small>{{ 'Mundo' | translate }}</small>
                  <h3>{{ 'La plaza de la fuente' | translate }}</h3>
                  <p>{{ 'Tu punto de partida y de vuelta' | translate }}</p>
                </div>
                <ro-wiki-sprite sprite="npc_kafra" [width]="88" [height]="124" />
              </header>
              <h4>{{ 'NPCs' | translate }}</h4>
              <div class="wk-npcs">
                @for (npc of plazaNpcs; track npc.sprite) {
                  <div class="wk-npc">
                    <ro-wiki-sprite class="wk-npc-face" [sprite]="npc.sprite" [height]="64" />
                    <div>
                      <b>{{ npc.name | translate }}</b>
                      <small>{{ npc.desc | translate }}</small>
                    </div>
                  </div>
                }
              </div>
              <h4>{{ 'Tu personaje' | translate }}</h4>
              <p>{{ 'El botón de tu personaje abre su panel: equipo, cartas, stats, talentos, pet y récords. Desde ahí también se reinician stats y talentos. El inventario, las cartas sueltas, los minerales y los Puntos Kafra son de la cuenta: los comparten todos tus personajes.' | translate }}</p>
            }

            @case ('pets') {
              <header class="wk-banner wk-tone-green">
                <div>
                  <small>{{ 'Compañeros' | translate }}</small>
                  <h3>{{ 'Pets' | translate }}</h3>
                  <p>{{ 'Te siguen en partida y te dan su bonus' | translate }}</p>
                </div>
                <ro-wiki-sprite sprite="poring_pet" [width]="112" [height]="96" />
              </header>
              <h4>{{ 'Cómo se consiguen' | translate }}</h4>
              <p>{{ 'Su huevo cae de su monstruo, como las cartas: {0} en monstruos normales y {1} en los jefes y minijefes. Un pet que ya tienes no vuelve a soltar huevo. Los pets evolucionados no salen de huevo: se consiguen evolucionando el pet de antes.' | translate: petEggArgs() }}</p>
              <table class="wk-table wk-compact">
                <thead>
                  <tr>
                    <th scope="col">{{ 'Intimidad' | translate }}</th>
                    <th scope="col">{{ 'Desde' | translate }}</th>
                    <th scope="col">{{ 'Bonus' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (tier of petIntimacyTiers; track tier.name) {
                    <tr>
                      <th scope="row">{{ tier.name | translate }}</th>
                      <td>{{ tier.min }}</td>
                      <td>{{ percent(tier.multiplier, 0) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <p>{{ 'La intimidad sube jugando partidas con el pet (unas 3 partidas largas hasta Leal). En Cordial, la Cuidadora vende su accesorio por {0} Puntos Kafra: el bonus sube ×{1}. Para evolucionar hace falta el pet en Leal y haber vencido {2} veces a su jefe (con cualquier personaje de la cuenta).' | translate: petIntimacyArgs() }}</p>
              <h4>{{ 'Todos los pets (bonus en Leal, sin accesorio)' | translate }}</h4>
              <div class="wk-pets">
                @for (pet of wikiPets; track pet.id) {
                  <div class="wk-pet" [class.evo]="pet.from">
                    <ro-wiki-sprite class="wk-pet-face" [sprite]="pet.id + '_pet'" [width]="80" />
                    <b>{{ petName(pet.id) | translate }}</b>
                    <small class="wk-pet-how">
                      @if (pet.from; as parent) {
                        <span aria-hidden="true">✨</span>
                        {{ 'Evoluciona de {0}' | translate: { '0': (petName(parent) | translate) } }}
                      } @else {
                        <img class="wk-egg" [src]="petEggIcon(pet.egg)" alt="" loading="lazy" />
                        {{ 'Huevo' | translate }}
                      }
                    </small>
                    <small>
                      @for (bonus of pet.bonuses; track bonus.stat) {
                        @if (!$first) { · }
                        {{ petBonusText(bonus) }}
                      }
                    </small>
                  </div>
                }
              </div>
            }

            @case ('more') {
              <header class="wk-banner" [style.background-image]="storyArt()">
                <div>
                  <small>{{ 'Cuenta' | translate }}</small>
                  <h3>{{ 'Hazañas e historias' | translate }}</h3>
                  <p>{{ 'Lo que cuenta para toda la cuenta' | translate }}</p>
                </div>
              </header>
              <h4>{{ 'Logros' | translate }}</h4>
              <p>{{ 'Los logros son hitos de toda la cuenta: stages superados, 2nd jobs, MVPs vencidos, monstruos cazados… Cada uno da Puntos de hazaña la primera vez, y el Cronista los cambia por rangos de las mejoras del roll de cartas: cada rango es un uso más por partida.' | translate }}</p>
              <p>{{ 'Matar 200 veces a cada jefe de los stages da además su cosmético, para todos tus personajes (pestaña Cosméticos).' | translate }}</p>
              <table class="wk-table wk-compact">
                <thead>
                  <tr>
                    <th scope="col">{{ 'Categoría' | translate }}</th>
                    <th scope="col">{{ 'Logros' | translate }}</th>
                    <th scope="col">{{ 'Puntos' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (category of achievementCategories; track category.id) {
                    <tr>
                      <th scope="row">{{ category.name | translate }}</th>
                      <td>{{ category.count }}</td>
                      <td>{{ category.points }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <h4>{{ 'Modo historia' | translate }}</h4>
              <p>{{ 'Algunos stages tienen una versión con historia, con diálogos y cinemáticas. En ellas no hay dificultad ni botín: la recompensa se elige en cartas al terminar. La historia se juega antes que la versión normal del stage, que no se abre hasta vencer a su MVP en la historia.' | translate }}</p>
              <div class="wk-grid3">
                <div class="wk-mini">
                  <span aria-hidden="true">⚓</span>
                  <b>{{ 'Barco hundido' | translate }}</b>
                  <small>{{ 'Tu primera misión oficial junto a los hermanos Lain y Haru, a las órdenes de Selene.' | translate }}</small>
                </div>
                <div class="wk-mini">
                  <span aria-hidden="true">🏰</span>
                  <b>{{ 'Castillo de Prontera' | translate }}</b>
                  <small>{{ 'La boda real, el asalto orco y tu ascenso a 2nd job.' | translate }}</small>
                </div>
              </div>
            }

            @case ('tower') {
              <h3>{{ 'Endless Tower' | translate }}</h3>
              <p>{{ 'Mata sin parar' | translate }}</p>
              <p [innerHTML]="'Solo para personajes con 2nd job. Pisos de un minuto, cada vez más duros, con monstruos que no paran de salir: para superar cada uno hay que llegar a sus puntos mínimos y, si tiene jefes, matarlos antes de que acabe el tiempo; si no, se acaba la partida. Los pisos 10, 20, 30... duran dos minutos y solo sale el MVP del bloque, que llama a 30 monstruos cada 15 segundos: hay que matarlo a tiempo. Al empezar eliges la Deity de una de tus skills (sube un rango cada 10 pisos) y antes de cada piso eliges una de las cartas de mejora común que salen, una para el ataque básico y otra por cada skill que llevas (+3% de daño y +0,5% de vida, como al subir de nivel); tras los pisos 5 y 10 de cada bloque, las cartas son épicas. Superar el piso 50 desbloquea el tinte Blood Savage para todos tus personajes (se pone en el Estilista). Una partida se puede guardar y retomar una sola vez, desde el principio del piso en el que ibas. Las mejoras y skills de la torre se compran con sus propios puntos en el Guardián.' | translate"></p>
              <p>{{ 'Los pisos 55, 60 y 65 dan el yelmo, el parche y la bufanda Blood Savage (cosméticos, en la pestaña Cosméticos del personaje).' | translate }}</p>
              <p>{{ 'En los pisos que ese personaje ya tiene superados puedes acelerar la partida a x2 o x4 con el botón de velocidad del marcador (o la tecla V); mientras va acelerada, los gráficos bajan al mínimo. Al llegar a un piso que aún no has superado vuelve sola a la velocidad normal y a tus gráficos. Cuenta igual que a velocidad normal.' | translate }}</p>
              <h4>{{ 'Modo por pisos' | translate }}</h4>
              <p>{{ 'Para subir con calma: empiezas en el piso en el que te quedaste, con tu Deity y las cartas que ya llevabas (las de skills que ya no llevas no cuentan), y sigues piso a piso como en la otra partida. Antes de entrar puedes volver a elegirlo todo: la Deity y una carta por piso hasta ese, con su calidad. Si caes, no cumples un piso o sales, la próxima vez vuelves al piso en el que estabas, con las cartas hasta el último que superaste. No da puntuación, pero cada piso superado da sus puntos de la torre y cuenta para tu mejor piso: la velocidad x2/x4 de la partida por puntuación, los tintes y los cosméticos de la torre. «Empezar de nuevo» te devuelve al piso 1 sin cartas; el mejor piso, los puntos y lo desbloqueado se quedan.' | translate }}</p>
            }

            @default {
              <h3>{{ sectionTitle(activeSection()) }}</h3>
              <p class="muted">
                此單機章節已收錄於普隆德拉圖書館員百科索引中，詳細數值公式與裝備／卡片／寶石／關卡對照表可於左側章節與搜尋欄交互查閱。
              </p>
            }
          }
        </section>
      </div>

      <div roWindowFooter class="btn-row pad">
        <span class="spacer"></span>
        <button type="button" roButton (click)="closed.emit()">
          {{ 'Cerrar' | translate }}
        </button>
      </div>
    </ro-window>
  `,
  styles: `
    .wk-nav-btn small { display: block; font-weight: normal; }
    .wk-banner {
      display: flex;
      justify-content: space-between;
      align-items: end;
      gap: 8px;
      min-height: 150px;
      padding: 12px 16px;
      border-radius: 12px;
      background-color: var(--ro-panel-2);
      background-position: center;
      background-size: cover;
      color: #fff;
    }
    .wk-detail .wk-banner h3, .wk-banner p { margin: 3px 0 0; color: inherit; }
    .wk-banner small { font-weight: bold; }
    .wk-banner ro-wiki-sprite { align-self: end; }
    .wk-tone-green { background: linear-gradient(135deg, #2c694a, #ccebd4); }
    .wk-npcs, .wk-pets, .wk-grid3 { display: grid; gap: 8px; }
    .wk-npcs { grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr)); }
    .wk-npc {
      display: grid;
      grid-template-columns: 56px 1fr;
      gap: 10px;
      align-items: center;
      padding: 6px 10px 6px 6px;
      border: 1px solid var(--ro-line);
      border-radius: 12px;
      background: linear-gradient(160deg, #fff, #e9f0fb);
    }
    .wk-npc-face {
      overflow: hidden;
      border-radius: 10px;
      background: radial-gradient(circle at 50% 70%, #fff, #d2dff6);
    }
    .wk-npc b { display: block; }
    .wk-npc small, .wk-mini small, .wk-pet small { color: var(--ro-muted); line-height: 1.4; }
    .wk-pets { grid-template-columns: repeat(auto-fill, minmax(min(150px, 100%), 1fr)); }
    .wk-pet, .wk-mini {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 8px;
      border-radius: 12px;
      border: 1px solid var(--ro-line);
    }
    .wk-pet {
      align-items: center;
      text-align: center;
      background: linear-gradient(160deg, #fff, #e8f5ec);
      border-color: #cfe8d6;
    }
    .wk-pet.evo { background: linear-gradient(160deg, #fffdf6, #fbefd3); border-color: #f0d27a; }
    .wk-pet .wk-pet-how { display: flex; align-items: center; gap: 3px; color: #257540; font-weight: bold; }
    .wk-pet.evo .wk-pet-how { color: #815800; }
    .wk-egg { width: 16px; height: 16px; image-rendering: pixelated; }
    .wk-grid3 { grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr)); }
    .wk-mini { padding: 8px 10px; background: linear-gradient(160deg, #fff, #eaf0fb); }
    .wk-mini > span { font-size: 22px; line-height: 1.1; }
    .wk-table.wk-compact td, .wk-table.wk-compact th { padding: 3px 10px; font-variant-numeric: tabular-nums; }
    .wk-table.wk-compact tbody th { background: transparent; }
    .wk-step { display: flex; gap: 8px; align-items: flex-start; margin: 8px 0; }
    .wk-step-icon { flex: none; font-size: 18px; }
    .wk-step b { font-size: 14px; }
    .wk-step p { margin: 2px 0 0; color: var(--ro-text, #24304f); }
    .wk-stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 6px; margin: 8px 0; }
    .wk-stat { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border: 1px solid var(--ro-border, #6b7ba8); border-radius: 8px; }
    .wk-stat-e { font-size: 20px; }
    .wk-stat b { font-size: 13px; }
    .wk-stat small { color: var(--ro-text, #24304f); font-size: 11px; }
    .wk-note { font-size: 12px; color: var(--ro-text, #24304f); margin: 6px 0; }
    .wk-topes { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 6px; margin: 8px 0; }
    .wk-tope { display: flex; flex-direction: column; gap: 2px; padding: 6px 8px; border: 1px solid var(--ro-border, #6b7ba8); border-radius: 8px; }
    .wk-tope b { font-size: 13px; }
    .wk-tope-v { font-weight: 800; color: #3a5bb4; }
    .wk-tope small { color: var(--ro-text, #24304f); font-size: 11px; }
    .wk-aspects { display: flex; flex-wrap: wrap; gap: 4px; margin: 6px 0; }
    .wk-aspect { padding: 2px 8px; border: 1px solid var(--ro-border, #6b7ba8); border-radius: 999px; font-size: 11px; }
    .wiki-window {
      width: min(860px, calc(100vw - 24px));
      max-height: calc(100dvh - 32px);
    }

    .wiki-body {
      display: grid;
      grid-template-columns: 220px 1fr;
      gap: 12px;
      min-height: 400px;
    }

    .wk-side {
      display: flex;
      flex-direction: column;
      gap: 8px;
      border-right: 1px solid var(--ro-line);
      padding-right: 10px;
    }

    .wk-search {
      width: 100%;
      padding: 6px 10px;
      border-radius: 999px;
      border: 1px solid var(--ro-border);
      font: inherit;
      font-size: var(--fs-xs);
    }

    .wk-nav {
      display: flex;
      flex-direction: column;
      gap: 3px;
      max-height: 360px;
      overflow-y: auto;
    }

    .wk-nav-btn {
      padding: 5px 10px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      text-align: left;
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
      color: var(--ro-text);
      cursor: pointer;
    }

    .wk-nav-btn:hover {
      background: var(--ro-panel-2);
    }

    .wk-nav-btn.active {
      background: var(--ro-blue-2);
      color: #fff;
    }

    .wk-detail {
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 420px;
      overflow-y: auto;
    }

    .wk-detail h3 {
      margin: 0;
      color: var(--ro-blue-3);
      font-size: var(--fs-lg);
    }

    .wk-cards-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .wk-jump,
    .wk-link {
      display: inline-flex;
      align-items: center;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--ro-line);
      background: #eef3ff;
      color: var(--ro-blue-3);
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 900;
      text-decoration: none;
      cursor: pointer;
    }

    .wk-calc {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      padding: 10px;
      border-radius: 10px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
    }

    .calc-sliders {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .calc-row {
      display: grid;
      grid-template-columns: 74px 1fr 34px;
      align-items: center;
      gap: 6px;
      font-size: var(--fs-xs);
      font-weight: 800;
    }

    .calc-row input {
      width: 100%;
    }

    .calc-out {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .rank-toggle {
      display: flex;
      gap: 6px;
    }

    .pill {
      border: 1px solid var(--ro-line);
      background: #fff;
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
      padding: 3px 10px;
      border-radius: 999px;
      cursor: pointer;
    }

    .pill.active {
      background: var(--ro-blue-2);
      color: #fff;
    }

    .out-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
      font-size: var(--fs-xs);
    }

    .out-grid > div {
      display: flex;
      justify-content: space-between;
      padding: 5px 8px;
      border-radius: 8px;
      background: #fff;
      border: 1px solid var(--ro-line);
    }

    .wk-chart {
      width: 100%;
      max-width: 400px;
      background: #fff;
      border: 1px solid var(--ro-line);
      border-radius: 10px;
    }

    .wk-table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--fs-xs);
      background: #fff;
    }

    .wk-table th,
    .wk-table td {
      padding: 5px 8px;
      border: 1px solid var(--ro-line);
      text-align: left;
    }

    .wk-table th {
      background: var(--ro-panel-2);
      color: var(--ro-blue-3);
    }

    .wk-list,
    .wk-scroll {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .wk-job-row,
    .wk-item-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 5px 8px;
      border-radius: 8px;
      background: #fff;
      border: 1px solid var(--ro-line);
      font-size: var(--fs-xs);
    }

    .sec-chip {
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--ro-panel-2);
      color: var(--ro-blue-3);
      font-weight: 800;
    }

    .muted {
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    .r0 { color: #39445e; }
    .r1 { color: #1b8c62; }
    .r2 { color: #2464a3; }
    .r3 { color: #7c2fb3; }
    .r4 { color: #c96c0e; }
    .r5 { color: #c4232c; }

    @media (max-width: 720px) {
      .wiki-body,
      .wk-calc {
        grid-template-columns: 1fr;
      }

      .wk-side {
        border-right: 0;
        border-bottom: 1px solid var(--ro-line);
        padding-right: 0;
        padding-bottom: 8px;
      }
    }
  `,
})
export class WikiDialogComponent {
  private readonly i18n = inject(TranslateService);
  private readonly assets = inject(AssetManifestService);

  readonly initialSection = input<WikiSectionId>('start');
  readonly closed = output<void>();

  readonly activeSection = signal<WikiSectionId>('start');
  readonly searchQuery = signal<string>('');
  readonly calcInput = signal<WikiCalcInput>({
    str: 20,
    agi: 20,
    vit: 20,
    int: 20,
    dex: 20,
    luk: 20,
    gearAtk: 80,
    gearMatk: 80,
    gearDef: 40,
    jobRank: 1,
  });

  readonly Math = Math;
  readonly data = WIKI_DATA_SNAPSHOT;
  readonly wikiPets = this.data.pets.filter((pet) => !pet.secret);
  readonly petCountArgs = { 0: this.wikiPets.length };
  readonly petIntimacyTiers = PET_INTIMACY_TIERS;
  readonly achievementCategories = ACHIEVEMENT_CATEGORIES.map((category) => {
    const achievements = ACHIEVEMENT_CATALOG.filter(({ category: id }) => id === category.id);
    return {
      ...category,
      count: achievements.length,
      points: achievements.reduce((points, achievement) => points + achievement.points, 0),
    };
  });
  readonly plazaArt = computed(() => this.bannerArt('prontera'));
  readonly storyArt = computed(() => this.bannerArt('sunken'));
  readonly statKeys = ['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const;

  /** 原作 start 章節（Cómo se juega）的步驟卡（icon + 標題 key + 說明 key）。 */
  readonly startCards = [    { icon: '🏰', title: 'La plaza', desc: 'Prontera es tu base. Aquí hablas con los NPCs, repartes stats y talentos, equipas lo que has conseguido y quedas con otros jugadores.' },
    { icon: '🗺️', title: 'La expedición', desc: 'El Capitán de expediciones te lleva a un stage. Cada partida empieza a nivel 1 de partida, sin skills salvo el ataque básico.' },
    { icon: '⚔️', title: 'Sobrevivir', desc: 'Solo te mueves: el ataque básico y las skills se lanzan solos en cuanto están listos y tienen a alguien a su alcance.' },
    { icon: '💎', title: 'Subir de nivel', desc: 'Los monstruos sueltan gemas de EXP. Cada nivel de partida eliges una de 3 cartas: una skill nueva (hasta {0} huecos en 1st job, {1} en 2nd job) o una mejora de las que ya tienes.' },
    { icon: '🎁', title: 'Cofres', desc: 'Las élites sueltan cofres. Abrirlos cuesta zeny y te dan piezas de partida (pociones, elixires, bendiciones, platos y Artefactos).' },
    { icon: '👑', title: 'Jefes y MVP', desc: 'Los minijefes salen a su minuto y el MVP al final. Vencer al MVP abre el siguiente stage para ese personaje.' },
    { icon: '📈', title: 'Progreso', desc: 'Al acabar te llevas EXP de personaje (Base Lv y Job Lv), el equipo y las cartas que hayas cogido. Eso es lo que te hace más fuerte para el siguiente intento.' },
  ] as const;

  /** start 卡的動態數值（原作 ${fa}=4、${fa+1}=5）。 */
  readonly startCardArgs = { 0: '4', 1: '5' } as const;
  readonly skillArgs = { 0: '4', 1: '5' } as const;
  /** 原作 2nd job 另得的天賦點數（15），專案中沒有對應常數。 */
  readonly jobArgs = { 0: String(JOB_LEVEL_CAP[1]), 1: '15' } as const;
  readonly progressJobCapArgs = { 0: String(JOB_LEVEL_CAP[1]) } as const;
  readonly progressRowArgs = { 0: String(TALENT_POINTS_PER_ROW) } as const;
  /** 原作雙手武器寶石倍率（×2）。 */
  readonly jewelArgs = { 0: String(JEWEL_TWO_HANDED_MULTIPLIER) } as const;
  /** 原作以 it(Kl) 顯示百分比，Kl=.33。 */
  readonly jewelEasyArgs = { 0: `${Math.round(JEWEL_EASY_MODE_DROP_CHANCE * 100)}%` } as const;
  /** 原作 it(x, d)：百分比固定 d 位小數，es 與 pt-BR 用逗號（soul_linker jE）。 */
  protected percent(value: number, digits: number): string {
    const comma = ['es', 'pt-BR'].includes(this.i18n.locale());
    const text = (value * 100).toFixed(digits);
    return `${comma ? text.replace('.', ',') : text}%`;
  }
  /** 原作 Re(x, 1)：四捨五入到 1 位小數後用 qs() 的 locale 格式化。 */
  private decimal(value: number, digits = 1): string {
    return (Math.round(value * 10 ** digits) / 10 ** digits).toLocaleString(formatLocale(this.i18n.locale(), 'interface'));
  }
  /** 原作 it(un(!1),2) 與 it(un(!0),1)。 */
  readonly petEggArgs = computed(() => ({ 0: this.percent(PET_EGG_DROP_CHANCE.mob, 2), 1: this.percent(PET_EGG_DROP_CHANCE.boss, 1) }));
  /** 原作 Wn、Re(gn,1)、Si。 */
  readonly petIntimacyArgs = computed(() => ({ 0: String(PET_ACCESSORY_PRICE), 1: this.decimal(PET_ACCESSORY_MULTIPLIER), 2: String(PET_EVOLUTION_KILLS) }));

  protected petName(id: string): string {
    return getMonster(id)?.name ?? id;
  }

  protected petEggIcon(egg: number): string {
    return resolveAssetUrl(`items/${egg}.png`, this.assets.base());
  }

  protected petBonusText({ stat, value }: PetBonus): string {
    const key = PET_BONUS_KEYS[stat];
    if (key.includes('%')) {
      const digits = Math.round(value * 1000) % 10 === 0 ? 0 : 1;
      return this.i18n.translate(key, { 0: this.percent(value, digits).slice(0, -1) });
    }
    const points = stat === 'haste' || stat === 'castHaste' ? value * 100 : value;
    return this.i18n.translate(key, { 0: this.decimal(points) });
  }

  private bannerArt(stage: string): string {
    const art = resolveStageBannerUrl(stage, this.assets.base());
    return `linear-gradient(90deg, #162341e6, #16234142), url("${art}")`;
  }

  /** skills 章節的十種強化方向（原作 `a` 對照表）。 */
  readonly skillAspects = ['daño', 'enfriamiento', 'área', 'alcance', 'cantidad', 'objetivos', 'probabilidad de perforar', 'velocidad', 'duración', 'efecto'] as const;

  /** 原作 run 章節（La partida）的節奏卡。 */
  readonly runRhythm = [    { icon: '⭐', title: 'Élites cada 45 s', desc: 'Monstruos más grandes y duros. Siempre sueltan un cofre y carne.' },
    { icon: '🌀', title: 'Hordas cada 2 min', desc: 'Un círculo de monstruos te rodea y se cierra despacio: ábrete paso antes de que te atrape.' },
    { icon: '👑', title: 'Jefes', desc: 'Minijefes a su minuto y el MVP al final. Sueltan equipo, cartas y huevos de pet.' },
    { icon: '🧲', title: 'Imán', desc: 'Atrae todas las gemas y los cofres del mapa. Muy raro en monstruos normales; las élites, un 10%.' },
    { icon: '💰', title: 'Zeny', desc: 'Lo sueltan los monstruos y solo sirve dentro de la partida: para abrir cofres.' },
    { icon: '📈', title: 'Más vida con el tiempo', desc: 'Los monstruos normales doblan su vida cada pocos minutos: tu build tiene que crecer al mismo ritmo.' },
  ] as const;

  /** 原作 gear 章節（Equipo y refine）的品質與詞綴對照。 */
  readonly gearAffixes = [    { cls: 'r0', name: 'Común', desc: 'Nada' },
    { cls: 'r1', name: 'Poco común', desc: 'Una stat principal' },
    { cls: 'r2', name: 'Raro', desc: 'Una stat principal + crítico, Celeridad o área (o perforación en armaduras y armas a distancia)' },
    { cls: 'r3', name: 'Épico', desc: 'Dos stats principales + crítico/Celeridad/área + vida/armadura/velocidad/Flee' },
    { cls: 'r4', name: 'Legendario', desc: 'Todo lo de la épica y +10–20% de daño a una skill: hasta el tier 3, de un 1st job que puede usar la pieza; desde el tier 4, de un 2nd job que puede usarla. En su lugar puede traer +5% de daño de los ataques básicos por tier (+5% en el tier 1, +10% en el 2...): el básico cuenta como una skill más entre las que puede traer la pieza, todas igual de probables.' },
  ] as const;

  /** 原作 plaza 章節（La plaza de Prontera）的 NPC 列表（對齊 src/pages/plaza/model/npc-registry.ts）。 */
  readonly plazaNpcs = [
    { sprite: 'npc_knight', name: 'Capitán de expediciones', desc: 'Elige stage, dificultad y sal de expedición. Una «!» avisa de un stage recién abierto.' },
    { sprite: 'npc_vendor', name: 'Vendedor de minerales', desc: 'Compra tu equipo y cartas a cambio de Puntos Kafra y vende los minerales de refine.' },
    { sprite: 'npc_weapons', name: 'Armero', desc: 'Vende las armas de inicio por 60 Puntos Kafra: las que puede llevar tu personaje, y quedan suyas.' },
    { sprite: 'npc_smith', name: 'Herrero Hollgrehenn', desc: 'Refina el equipo hasta +10 con minerales. Cuidado: a partir de +5 puede romperse.' },
    { sprite: 'npc_minister', name: 'Cronista de hazañas', desc: 'Apunta los logros de la cuenta y, con sus puntos, vende mejoras del roll de cartas (Reroll, Banish, Focus…).' },
    { sprite: 'npc_petkeeper', name: 'Cuidadora de pets', desc: 'Vende los accesorios de tus pets y los hace evolucionar.' },
    { sprite: 'npc_stylist', name: 'Estilista', desc: 'Cambia peinado, color de pelo y tinte de ropa gratis.' },
    { sprite: 'npc_librarian', name: 'Bibliotecario', desc: 'Yo mismo: esta wiki.' },
    { sprite: 'npc_lantern_girl', name: 'Anfitriona del Festival', desc: 'Te lleva al Festival de los Faroles, el stage de temporada: sus monstruos sueltan su equipo y sus cartas y cada jefe, además, una bola del gacha (cosméticos y cartas de jefe). Desde su panel también abres las bolas y ves tu colección.' },
    { sprite: 'npc_jeweler', name: 'Joyero', desc: 'Rompe gemas por gem dust, craftea gemas nuevas y las engarza en el equipo de tier 3. Más en la sección Gemas.' },
    { sprite: 'npc_tower', name: 'Guardián de la Torre', desc: 'La puerta de la Endless Tower: oleadas sin fin.' },
  ] as const;

  /** 原作 stats 章節（Estadísticas）的六項素質卡（icon + 縮寫 + 說明）。 */
  readonly statCards = [
    { id: 'str', icon: '💪', name: 'STR', desc: 'Fuerza: +3 ATK por punto en jobs cuerpo a cuerpo, +1 ATK en jobs a distancia.' },
    { id: 'agi', icon: '💨', name: 'AGI', desc: 'Agilidad: +0,67 de Celeridad por punto (con 99, un 40% menos de enfriamiento en todas las skills), y +0,2% de Flee por punto (cuenta también la AGI del equipo).' },
    { id: 'vit', icon: '❤️', name: 'VIT', desc: 'Vitalidad: +2% de HP máximo, +0,1 HP/s de regeneración y +2% de curación de pociones por punto.' },
    { id: 'int', icon: '🔮', name: 'INT', desc: 'Inteligencia: +3 MATK por punto (daño y curación de los jobs mágicos). Cada punto repartido da +2 % al veneno de las skills físicas.' },
    { id: 'dex', icon: '🎯', name: 'DEX', desc: 'Destreza: casteos más cortos (instantáneos a 100 DEX a un objetivo, 150 DEX zonales). +0,1% de doble casteo por punto; en jobs a distancia, además +3 ATK por punto.' },
    { id: 'luk', icon: '🍀', name: 'LUK', desc: 'Suerte: +0,3% de crítico, +0,1% de Flee y +0,05% de doble casteo por punto.' },
  ] as const;

  /** 原作 damage 章節（Daño: ATK y MATK）的傷害鏈與來源。 */
  readonly damageChain = [
    { icon: '⚔️', label: 'Daño base', desc: 'el propio de la skill: no cambia en toda la partida' },
    { icon: '📈', label: '× (1 + mejoras)', desc: 'mejoras de daño de las cartas y talentos de la skill (se suman)' },
    { icon: '💪', label: '× Poder', desc: 'ATK cuerpo a cuerpo, ATK a distancia o MATK, según la skill' },
    { icon: '🔥', label: '× Daño', desc: 'bonus de daño del equipo, cofres y talentos, × nivel de partida, × buffs' },
    { icon: '🎲', label: '× 90–110%', desc: 'variación aleatoria de cada golpe' },
    { icon: '💥', label: '× Crítico', desc: 'si es crítico: ×1,6 de base, más el daño crítico que sumes' },
    { icon: '🎯', label: '× Objetivo', desc: 'jefes, élites, no-muertos, marcados, envenenados, petrificados…' },
    { icon: '✨', label: '× Elemento', desc: '×1,5 si el elemento de la skill le gana al del monstruo y ×0,75 si es el mismo (agua, fuego, tierra, viento o sagrado). Agua > Fuego > Tierra > Viento > Agua; Sagrado > Sombra y No muerto; Fantasma > Fantasma; lo neutro, siempre ×1. El número sale naranja si es eficaz y gris si lo resiste' },
  ] as const;

  readonly damageSources = [
    { icon: '⚔️', label: 'Cuerpo a cuerpo', formula: 'ATK equipo + 3 × STR', desc: 'Bash, Mammonite, Envenom, golpes con arma…' },
    { icon: '🏹', label: 'A distancia', formula: 'ATK equipo + STR + 3 × DEX', desc: 'Double Strafe, flechas, shurikens, balas…' },
    { icon: '🔮', label: 'Mágico', formula: 'MATK equipo + 3 × INT', desc: 'Bolts, Soul Strike, Heal, Holy Light…' },
  ] as const;

  /** 原作 curves 章節（Valores decrecientes）的頂蓋表。 */
  readonly curveTops: readonly {
    readonly label: string;
    readonly tope: string;
    readonly topeExtra?: { readonly key: string; readonly value: string };
    readonly note?: string;
  }[] = [
    { label: 'Reducción de daño', tope: '60%', note: '75% contando buffs temporales' },
    { label: 'Flee', tope: '50%', note: 'AGI 0,2% y LUK 0,1% por punto' },
    { label: 'Robo de vida', tope: '3% de la vida/s', note: 'lo que pase no cura' },
    { label: 'Descuento de cofres', tope: '60%', note: '' },
    { label: 'Área', tope: '+200%', note: 'lo de la partida, curva suave; el equipo y los talentos, enteros encima' },
    { label: 'Alcance y velocidad', tope: '+200%', note: 'lo de la partida, curva suave; el equipo y los talentos, enteros encima' },
    { label: '+Proyectiles por cartas', tope: `+${CARD_PROJECTILE_CAP}`, note: 'ataque básico a distancia y Arrow Repel; Deity, talentos y equipo aparte' },
    { label: '+Pulsos por cartas', tope: `+${CARD_PULSE_CAP}`, note: 'skills con pulsos o andanadas (Arrow Shower, Arrow Rain, Zeny Rain…); talentos, Deity y mejoras de la Endless Tower aparte' },
    { label: '+Objetivos por cartas', tope: `+${CARD_TARGET_CAP}`, topeExtra: { key: 'ataque básico cuerpo a cuerpo', value: `+${CARD_MELEE_BASIC_TARGET_CAP}` }, note: 'todas las skills; talentos, Deity y mejoras de la Endless Tower aparte' },
    { label: 'Perforación', tope: '75% (8 enemigos más)', note: 'es una probabilidad por enemigo: 2–10% por carta, 10% el Deity, 20% el Archer con arco' },
    { label: 'Enfriamiento', tope: 'nunca 0', note: 'cada punto rinde menos' },
  ];

  /** 原作 survival 章節（Defensa y estados）的九種異常狀態。 */
  readonly survivalStates = [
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

  constructor() {
    effect(() => {
      this.activeSection.set(this.initialSection());
    });
  }

  readonly visibleSections = computed(() =>
    filterWikiSections(this.searchQuery(), (k) => this.i18n.translate(k)),
  );

  sectionTitle(id: WikiSectionId): string {
    const sec = WIKI_SECTIONS.find((s) => s.id === id);
    if (!sec) return id;
    const locale = this.i18n.locale();
    if (sec.localizedTitles?.[locale]) return sec.localizedTitles[locale];
    return this.i18n.translate(sec.titleKey);
  }

  readonly calcOutput = computed(() => evaluateWikiCalculator(this.calcInput()));

  readonly filteredEquipment = computed(() => {
    const q = normalizeWikiQuery(this.searchQuery());
    if (!q) return this.data.equipmentList;
    return this.data.equipmentList.filter((item) =>
      normalizeWikiQuery(`${this.i18n.translate(item.name)} ${item.englishName ?? ''} ${item.slot}`).includes(q),
    );
  });

  readonly filteredCards = computed(() => {
    const q = normalizeWikiQuery(this.searchQuery());
    if (!q) return this.data.cardList;
    return this.data.cardList.filter((c) =>
      normalizeWikiQuery(`${this.i18n.translate(c.name)} ${c.englishName ?? ''} ${c.compound}`).includes(q),
    );
  });

  readonly defCurvePoints = computed(() => {
    const pts: string[] = [];
    for (let def = 0; def <= 200; def += 10) {
      const dr = Math.min(0.6, defToDamageReduction(def));
      const x = 30 + (def / 200) * 310;
      const y = 125 - (dr / 0.6) * 105;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  });

  onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement | null)?.value ?? '');
  }

  setCalcField(
    field: 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk' | 'gearAtk' | 'gearMatk' | 'gearDef',
    event: Event,
  ): void {
    const val = Number((event.target as HTMLInputElement | null)?.value ?? 1);
    this.calcInput.update((prev) => ({ ...prev, [field]: val }));
  }

  setJobRank(rank: 1 | 2): void {
    this.calcInput.update((prev) => ({ ...prev, jobRank: rank }));
  }

  refineMult(level: number): number {
    return getRefineMultiplier(level);
  }
}
