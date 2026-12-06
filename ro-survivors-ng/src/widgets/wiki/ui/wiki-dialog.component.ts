/**
 * 普隆德拉圖書館員百科視窗（#wiki / Bibliotecario de Prontera）。
 * 20 個單機適用章節（含寶石 jewels、移除線上 online）、即時多語系檢索、互動素質計算機、SVG 減傷曲線圖與 /talents 導覽。
 */

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ACHIEVEMENT_CATALOG, ACHIEVEMENT_CATEGORIES } from '@entities/achievement';
import { defToDamageReduction, getRefineMultiplier } from '@entities/item';
import { JOB_LEVEL_CAP, BASE_LEVEL_UP_HEAL_PCT, RUN_LEVEL_CARD_CHOICES, RUN_LEVEL_DAMAGE_PER_LEVEL, RUN_LEVEL_HP_PER_LEVEL } from '@entities/character';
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
import { WIKI_PRESENTATION } from '../model/wiki-presentation';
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
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, RouterLink, TranslatePipe, WikiSpriteComponent],
  template: `
    <ro-window
      class="wk-window"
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
              @let face = presentation[sec.id].face;
              <button
                type="button"
                class="wk-nav-card"
                [class.active]="activeSection() === sec.id"
                [attr.aria-current]="activeSection() === sec.id ? 'true' : null"
                [attr.data-section]="sec.id"
                (click)="activeSection.set(sec.id)"
              >
                <span class="wk-nav-icon" aria-hidden="true">
                  @switch (face.kind) {
                    @case ('sprite') {
                      <ro-wiki-sprite [sprite]="face.value" [width]="36" [height]="38" />
                    }
                    @case ('image') {
                      <img [src]="assetUrl(face.value)" alt="" width="30" height="30" />
                    }
                    @case ('emoji') { {{ face.value }} }
                    @case ('quality') {
                      <span class="wk-qdots">
                        @for (rarity of data.rarities; track rarity.index) {
                          <i [style.background-color]="rarity.hex"></i>
                        }
                      </span>
                    }
                  }
                </span>
                <span class="wk-nav-label">
                  <b>{{ sectionTitle(sec.id) }}</b>
                  <small>{{ presentation[sec.id].subtitleKey | translate: navArgs(sec.id) }}</small>
                </span>
              </button>
            }
          </nav>
        </aside>

        <section #detail class="wk-detail">
          @let banner = presentation[activeSection()].banner;
          <header
            class="wk-banner"
            [attr.data-tone]="banner.tone"
            [style.background-image]="banner.art ? bannerArt(banner.art) : null"
          >
            <small class="wk-banner-tag">{{ banner.tagKey | translate }}</small>
            <div class="wk-banner-copy">
              <h3>{{ banner.titleKey | translate }}</h3>
              <p>{{ banner.subtitleKey | translate }}</p>
            </div>
            @if (banner.sprite; as sprite) {
              <ro-wiki-sprite [sprite]="sprite" [width]="132" [height]="156" />
            }
          </header>
          @switch (activeSection()) {
            @case ('start') {
              <section class="wk-panel">
                <h4>{{ 'El ciclo del juego' | translate }}</h4>
                <ol class="wk-steps">
                  @for (card of startCards; track card.title; let step = $index) {
                    <li class="wk-step-card">
                      <span class="wk-step-number" aria-hidden="true">{{ step + 1 }}</span>
                      <span class="wk-step-icon" aria-hidden="true">{{ card.icon }}</span>
                      <b>{{ card.title | translate }}</b>
                      <p>{{ card.desc | translate: startCardArgs }}</p>
                    </li>
                  }
                </ol>
              </section>
              <section class="wk-panel">
                <h4>{{ 'En cada nivel de partida' | translate }}</h4>
                <ul class="wk-run-levels">
                  <li><span>{{ 'Daño' | translate }}</span><b>+{{ runLevelDamagePct }}</b></li>
                  <li><span>{{ 'Vida máxima' | translate }}</span><b>+{{ runLevelHpPct }}</b></li>
                  <li><span>{{ 'Curación al subir' | translate }}</span><b>{{ runLevelHealPct }}</b></li>
                  <li><span>{{ 'Cartas a elegir' | translate }}</span><b>{{ runLevelCards }}</b></li>
                </ul>
              </section>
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
              <section class="wk-panel">
                <h4>{{ 'Qué hace cada una' | translate }}</h4>
                <div class="wk-stats">
                  @for (s of statCards; track s.id) {
                    <div class="wk-stat wk-stat-{{ s.id }}">
                      <span class="wk-stat-e" aria-hidden="true">{{ s.icon }}</span>
                      <div><b>{{ s.name }}</b><small>{{ s.desc | translate }}</small></div>
                    </div>
                  }
                </div>
              </section>
              <section class="wk-panel">
                <h4>{{ 'Calculadora de stats' | translate }}</h4>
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
                <p class="wk-note">{{ 'Puedes reiniciar las stats desde el panel del personaje cuando quieras.' | translate }}</p>
              </section>
            }

            @case ('damage') {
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
              <h4>{{ 'Cómo funcionan' | translate }}</h4>
              <p>{{ 'Al llegar a Nv 20 en un stage eliges la Deity de una de tus skills (todas las que llevas). Entra con rango 1 y sube un rango cada 10 niveles (Nv 30, 40, 50…), sin tope: los números de abajo crecen con él. Ya no sale en los cofres; su hueco es aparte del de los Artefactos. En la Endless Tower eliges una al empezar y sube un rango cada 10 pisos.' | translate }}</p>
              <h4>{{ 'Artefactos' | translate }}</h4>
              <p>{{ 'Salen en los cofres, en su propio hueco. Valen para cualquier job. Cada refinado suma otra tirada.' | translate }}</p>
            }

            @case ('jobs') {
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
              <section class="wk-panel">
                <h4>{{ 'Huecos de equipo' | translate }}</h4>
                <ul class="wk-slots">
                  @for (slot of gearSlots; track slot.name) {
                    <li><span aria-hidden="true">{{ slot.icon }}</span><b>{{ slot.name | translate }}</b></li>
                  }
                </ul>
                <p>{{ 'Durante la partida, lo que suelta un monstruo cae al suelo: la pieza, con el haz de su calidad, o la carta. Se recoge sola al acercarte, desde bastante lejos y sin que la partida se pare, y te dice qué es. Aunque no la recojas, ya es tuya. Si la partida no se puede cobrar al terminar (se cierra el juego o se corta la conexión), lo suyo entra en tu cuenta cuando vuelves a entrar. En grupo, cada uno ve y recoge la suya, y al final se reparte todo.' | translate }}</p>
              </section>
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
              <section class="wk-panel">
                <h4>{{ 'Requisitos' | translate }}</h4>
                <p [innerHTML]="'Para entrar en un stage hace falta haber vencido al MVP del anterior <b>con ese personaje</b> y llegar a su gearscore mínimo con lo que llevas puesto. El Castillo de Prontera pide además Job Lv 50: es la historia del ascenso a 2nd job y se juega una sola vez.' | translate"></p>
                <p>{{ 'Las partidas empiezan siempre a nivel 1 de partida, así que en los stages altos los monstruos salen rebajados al principio y alcanzan su fuerza completa en los primeros minutos. Los jefes salen siempre con toda su fuerza.' | translate }}</p>
              </section>
              <div class="wk-stages">
                @for (stage of wikiStages; track stage.id; let index = $index) {
                  <article class="wk-stage" [class.soon]="!stage.map" [style.background-image]="bannerArt(stage.id)">
                    <div class="wk-stage-top">
                      <span>Lv {{ stage.levels }}</span>
                      <span>Tier {{ stage.tier }}</span>
                      @if (stage.story || stage.storyOnly) {
                        <span>{{ 'Historia' | translate }}</span>
                      }
                      @if (!stage.map) {
                        <span>{{ 'Próximamente' | translate }}</span>
                      }
                    </div>
                    <ro-wiki-sprite class="wk-stage-mvp" [sprite]="monsterSprite(stage.mvp.id)" [width]="116" [height]="105" />
                    <div class="wk-stage-body">
                      <h4>{{ stage.name | translate }}</h4>
                      <p>
                        {{ stage.place | translate }}
                        @if (stage.runLength && stage.map && !stage.storyOnly) {
                          · {{ decimal(stage.runLength / 60, 0) }} min
                        }
                      </p>
                      <div class="wk-stage-row">
                        <span class="wk-stage-boss">👑 {{ monsterName(stage.mvp.id) | translate }}</span>
                        @for (mini of stage.minis; track mini.id) {
                          <ro-wiki-sprite [sprite]="monsterSprite(mini.id)" [width]="30" [height]="29" [title]="monsterName(mini.id) | translate" />
                        }
                      </div>
                      <div class="wk-stage-row">
                        @if (wikiStages[index - 1]; as previous) {
                          <span>{{ 'MVP de {0}' | translate: { '0': (previous.name | translate) } }}</span>
                        }
                        @if (stage.gsMin) {
                          <span>GS {{ stage.gsMin }}</span>
                        }
                        @if (stage.jobLvMin) {
                          <span>{{ 'Job Lv' | translate }} {{ stage.jobLvMin }}</span>
                        }
                        @if (index === 0) {
                          <span>{{ 'Abierto desde el principio' | translate }}</span>
                        }
                      </div>
                    </div>
                  </article>
                }
              </div>
            }

            @case ('plaza') {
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
                    <b>{{ monsterName(pet.id) | translate }}</b>
                    <small class="wk-pet-how">
                      @if (pet.from; as parent) {
                        <span aria-hidden="true">✨</span>
                        {{ 'Evoluciona de {0}' | translate: { '0': (monsterName(parent) | translate) } }}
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
  styleUrl: './wiki-dialog.component.css',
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
  protected readonly presentation = WIKI_PRESENTATION;
  private readonly detail = viewChild<ElementRef<HTMLElement>>('detail');
  private readonly jobCountArgs = {
    0: this.data.firstJobs.reduce((count, job) => count + 1 + this.data.secondJobsOf(job.id).length, 0),
  };
  protected readonly wikiStages = this.data.stages.filter((stage) => !stage.season);
  protected readonly gearSlots = [
    { icon: '🪖', name: 'Cabeza (arriba, medio, abajo)' },
    { icon: '👕', name: 'Armadura' },
    { icon: '🗡️', name: 'Arma' },
    { icon: '🛡️', name: 'Escudo' },
    { icon: '🧣', name: 'Capa' },
    { icon: '👢', name: 'Calzado' },
    { icon: '💍', name: 'Accesorios' },
  ];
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

  /** 每個本局等級（原作 main `En cada nivel de partida` 區塊，數值來自 entities/character 常數）。 */
  readonly runLevelDamagePct = `${Math.round(RUN_LEVEL_DAMAGE_PER_LEVEL * 100)}%`;
  readonly runLevelHpPct = `${Math.round(RUN_LEVEL_HP_PER_LEVEL * 1000) / 10}%`;
  readonly runLevelHealPct = `${Math.round(BASE_LEVEL_UP_HEAL_PCT * 100)}%`;
  readonly runLevelCards = RUN_LEVEL_CARD_CHOICES;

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
  protected decimal(value: number, digits = 1): string {
    return (Math.round(value * 10 ** digits) / 10 ** digits).toLocaleString(formatLocale(this.i18n.locale(), 'interface'));
  }
  /** 原作 it(un(!1),2) 與 it(un(!0),1)。 */
  readonly petEggArgs = computed(() => ({ 0: this.percent(PET_EGG_DROP_CHANCE.mob, 2), 1: this.percent(PET_EGG_DROP_CHANCE.boss, 1) }));
  /** 原作 Wn、Re(gn,1)、Si。 */
  readonly petIntimacyArgs = computed(() => ({ 0: String(PET_ACCESSORY_PRICE), 1: this.decimal(PET_ACCESSORY_MULTIPLIER), 2: String(PET_EVOLUTION_KILLS) }));

  protected monsterName(id: string): string {
    return getMonster(id)?.name ?? getMonster(this.monsterSprite(id))?.name ?? id;
  }

  protected monsterSprite(id: string): string {
    // 王座版哥布靈王與普通版共用精靈。
    return getMonster(id)?.sprite ?? (id === 'goblin_king_t' ? 'goblin_king' : id);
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

  protected assetUrl(path: string): string {
    return resolveAssetUrl(path, this.assets.base());
  }

  protected navArgs(id: WikiSectionId) {
    if (id === 'pets') return this.petCountArgs;
    if (id === 'jobs') return this.jobCountArgs;
    return undefined;
  }

  protected bannerArt(stage: string): string {
    const art = resolveStageBannerUrl(stage, this.assets.base());
    return `linear-gradient(180deg, #16234110 10%, #162341cb 100%), url("${art}")`;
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
    { sprite: 'npc_kafra', name: 'Kafra de presets', desc: 'Guarda en 3 presets por personaje sus stats, talentos, equipo con sus cartas, cosméticos, tinte y pet, y te los vuelve a poner con un clic.' },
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
    effect(() => {
      this.activeSection();
      const detail = this.detail()?.nativeElement;
      if (detail) detail.scrollTop = 0;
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
