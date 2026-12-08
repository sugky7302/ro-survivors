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
import {
  baseExperienceToNext,
  BASE_LEVEL_UP_HEAL_PCT,
  JOB_LEVEL_CAP,
  RUN_LEVEL_CARD_CHOICES,
  RUN_LEVEL_DAMAGE_PER_LEVEL,
  RUN_LEVEL_HP_PER_LEVEL,
  RUN_SKILL_SLOTS,
} from '@entities/character';
import { rarityProbabilities } from '@entities/item';
import {
  JEWEL_BREAK_DUST,
  JEWEL_CRAFT_DUST_COST,
  JEWEL_CRAFT_KAFRA_COST,
  JEWEL_CRAFT_QUALITY_ODDS,
  JEWEL_EASY_MODE_DROP_CHANCE,
  JEWEL_TWO_HANDED_MULTIPLIER,
  type JewelColor,
} from '@entities/jewel';
import { getMonster } from '@entities/monster';
import { getStageById, listStages, type StageDefinition } from '@entities/stage';
import { TALENT_POINTS_PER_ROW } from '@entities/talent';
import { PET_ACCESSORY_MULTIPLIER, PET_ACCESSORY_PRICE, PET_EGG_DROP_CHANCE, PET_EVOLUTION_KILLS, PET_INTIMACY_TIERS, type PetBonus } from '@entities/pet';
import { ExpandedContentSetting } from '@features/settings';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@shared/lib/assets';
import { formatLocale, monsterNameKey, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import {
  WIKI_DATA_SNAPSHOT,
  WIKI_SECTIONS,
  filterWikiSections,
  type WikiCalcInput,
  type WikiSectionId,
} from '../model/wiki.catalog';
import { WIKI_PRESENTATION } from '../model/wiki-presentation';
import { WikiChartComponent, type WikiChart } from './wiki-chart.component';
import { WikiSpriteComponent } from './wiki-sprite.component';
import { WikiCombatComponent } from './wiki-combat.component';
import { WikiJobsComponent } from './wiki-jobs.component';
import { WikiLootComponent } from './wiki-loot.component';
import { WikiReferenceComponent } from './wiki-reference.component';
import { WikiSkillsComponent } from './wiki-skills.component';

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
  imports: [
    RoWindowComponent,
    RoButtonDirective,
    RouterLink,
    TranslatePipe,
    WikiChartComponent,
    WikiSpriteComponent,
    WikiCombatComponent,
    WikiJobsComponent,
    WikiLootComponent,
    WikiSkillsComponent,
    WikiReferenceComponent,
  ],
  template: `
    <ro-window
      class="wk-window"
      [windowTitle]="'Bibliotecario de Prontera' | translate"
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
                    @case ('emoji') { <span class="wk-emoji">{{ face.value }}</span> }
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
              <h3><b>{{ banner.titleKey | translate }}</b></h3>
              <p>{{ banner.subtitleKey | translate }}</p>
            </div>
            @if (banner.sprite; as sprite) {
              <ro-wiki-sprite [sprite]="sprite" [width]="132" [height]="156" />
            }
          </header>
          @switch (activeSection()) {
            @case ('start') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'El ciclo del juego' | translate }}</h4>
                <ol class="wk-steps">
                  @for (card of startCards; track card.title; let step = $index) {
                    <li class="wk-step-card">
                      <span class="wk-step-number" aria-hidden="true">{{ step + 1 }}</span>
                      <span class="wk-step-icon" aria-hidden="true">{{ card.icon }}</span>
                      <b>{{ card.title | translate }}</b>
                      <small>{{ card.desc | translate: skillArgs }}</small>
                    </li>
                  }
                </ol>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'En cada nivel de partida' | translate }}</h4>
                <ul class="wk-chips wk-run-levels">
                  <li class="wk-chip"><small>{{ 'Daño' | translate }}</small><b>+{{ runLevelDamagePct }}</b></li>
                  <li class="wk-chip"><small>{{ 'Vida máxima' | translate }}</small><b>{{ 'global.gainPerLevels' | translate: runLevelHpGain }}</b></li>
                  <li class="wk-chip"><small>{{ 'Curación al subir' | translate }}</small><b>{{ runLevelHealPct }}</b></li>
                  <li class="wk-chip"><small>{{ 'Cartas a elegir' | translate }}</small><b>{{ runLevelCards }}</b></li>
                </ul>
                <p class="wk-p">{{ 'Estos bonus se multiplican sobre todo lo demás: a nivel 30 de partida pegas un 87% más que a nivel 1 con las mismas cartas.' | translate }}</p>
              </section>

              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Controles' | translate }}</h4>
                <div class="wk-table-wrap">
                  <table class="wk-table">
                    <thead><tr>
                      <th scope="col">{{ 'Acción' | translate }}</th>
                      <th scope="col">{{ 'Teclado y ratón' | translate }}</th>
                      <th scope="col">{{ 'Móvil / mando' | translate }}</th>
                    </tr></thead>
                    <tbody>
                      <tr><td>{{ 'Moverse' | translate }}</td><td>{{ 'WASD' | translate }} · {{ 'wiki-controls\u0004flechas' | translate }} · {{ 'clic' | translate }}</td><td>{{ 'joystick táctil · stick izquierdo' | translate }}</td></tr>
                      <tr><td>{{ 'Medidor de daño' | translate }}</td><td>K</td><td>{{ 'botón del minimapa' | translate }}</td></tr>
                      <tr><td>{{ 'Pausa / cerrar ventanas' | translate }}</td><td>Esc</td><td>{{ 'Start · B' | translate }}</td></tr>
                      <tr><td>{{ 'Elegir carta' | translate }}</td><td>{{ 'clic' | translate }}</td><td>{{ 'toque · A' | translate }}</td></tr>
                    </tbody>
                  </table>
                </div>
              </section>
              <p class="wk-p">{{ 'El mando se puede apagar en Opciones › Controles › Usar mando (solo en ese navegador). Con un mando genérico, si L2 y R2 mueven además un eje, el juego lo nota al pulsarlos y los trata como LT/RT.' | translate }}</p>
              <div class="wk-tip good">{{ 'Consejo: al principio de cada partida hay un arranque suave de 30 segundos en el que salen menos monstruos y más despacio. Aprovéchalo para coger tu primera skill.' | translate }}</div>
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
              <ro-wiki-combat section="stats" [(stats)]="calcInput" />
            }
            @case ('damage') {
              <ro-wiki-combat section="damage" [(stats)]="calcInput" />
            }
            @case ('curves') {
              <ro-wiki-combat section="curves" [(stats)]="calcInput" />
            }
            @case ('survival') {
              <ro-wiki-combat section="survival" [(stats)]="calcInput" />
            }

            @case ('quality') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Las cinco calidades' | translate }}</h4>
                <div class="wk-qrow" id="wk-quality-cards">
                  @for (card of qualityCards(); track card.index) {
                    <div class="wk-qcard {{ card.cls }}">
                      <b>{{ card.name | translate }}</b>
                      <span class="wk-qbar"><i [style.width.%]="card.barPct"></i></span>
                      <small>{{ 'Probabilidad' | translate }} <b>{{ percent(card.prob, 1) }}</b></small>
                      <small>{{ 'Mejora de skill' | translate }} <b>×{{ decimal(card.mult, 2) }}</b></small>
                      <small>{{ 'ATK/MATK del arma' | translate }} <b>×{{ decimal(card.baseMult, 2) }}</b></small>
                    </div>
                  }
                </div>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Dónde se usan' | translate }}</h4>
                <div class="wk-table-wrap">
                  <table class="wk-table" id="wk-quality-uses">
                    <thead>
                      <tr>
                        <th scope="col">{{ 'Qué' | translate }}</th>
                        <th scope="col">{{ 'Qué cambia la calidad' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{{ 'Mejoras de skill' | translate }}</td>
                        <td>{{ 'Multiplica lo que sube la mejora. Las legendarias son dos mejoras a la vez (una épica y otra rara). En lo que va por unidades (objetivos, proyectiles): +1, +2 en épica y +3 en legendaria, salvo los +proyectiles con tope, que siempre salen de uno en uno en carta blanca. La probabilidad de perforar va del 2% en común al 10% en legendaria.' | translate }}</td>
                      </tr>
                      <tr>
                        <td>{{ 'Objetos de cofre' | translate }}</td>
                        <td>{{ 'Dentro del rango de cada objeto, común da el mínimo y legendario el máximo.' | translate }}</td>
                      </tr>
                      <tr>
                        <td>{{ 'Equipo' | translate }}</td>
                        <td>{{ 'Más affixes (ver Equipo) y algo más de ATK/MATK en las armas.' | translate }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div class="wk-tip info">{{ 'Los jefes nunca sueltan piezas comunes.' | translate }}</div>
              </section>
            }

            @case ('skills') {
              <ro-wiki-skills />
            }

            @case ('run') {
              <ro-wiki-loot section="run" />
            }

            @case ('deity') {
              <ro-wiki-jobs section="deity" />
            }

            @case ('jobs') {
              <ro-wiki-jobs section="jobs" (leave)="closed.emit()" />
            }

            @case ('progress') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Dos niveles distintos' | translate }}</h4>
                <div class="wk-trio">
                  <div class="wk-trio-c melee">
                    <b>🧍 {{ 'Base Lv' | translate }}</b>
                    <small>{{ 'Hasta 99. Da puntos de estado para STR, AGI, VIT, INT, DEX y LUK. Su EXP crece de forma exponencial, como en RO.' | translate }}</small>
                  </div>
                  <div class="wk-trio-c ranged">
                    <b>🎓 {{ 'Job Lv' | translate }}</b>
                    <small [innerHTML]="'Hasta {0}. Cada nivel da un punto de talento. Sube a más del doble de ritmo que la base.' | translate: progressJobCapArgs"></small>
                  </div>
                  <div class="wk-trio-c magic">
                    <b>⚡ {{ 'Nivel de partida' | translate }}</b>
                    <small>{{ 'Empieza en 1 cada partida y se pierde al acabar. Da las cartas de skills y mejoras.' | translate }}</small>
                  </div>
                </div>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'EXP de Base Lv' | translate }}</h4>
                <div class="wk-two">
                  <ro-wiki-chart [plot]="baseExpChart()" />
                  <div class="wk-table-wrap">
                    <table class="wk-table wk-compact" id="wk-base-exp-table">
                      <thead>
                        <tr>
                          <th scope="col">Lv</th>
                          <th scope="col">EXP</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (row of baseExpRows(); track row.lv) {
                          <tr>
                            <td>{{ row.lv }}</td>
                            <td>{{ row.exp }}</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
                <div class="wk-tip info">{{ 'Los monstruos que estén por debajo de tu Base Lv dan cada vez menos EXP (la mitad por cada nivel de diferencia): para subir hay que ir a stages más altos.' | translate }}</div>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Hasta dónde sube el Job Lv en cada stage' | translate }}</h4>
                <div class="wk-table-wrap">
                  <table class="wk-table wk-compact" id="wk-job-cap-table">
                    <thead>
                      <tr>
                        <th scope="col">Stage</th>
                        <th scope="col">{{ 'Sube bien hasta' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (stage of stageJobCaps; track stage.id) {
                        <tr>
                          <td>{{ stage.name | translate }}</td>
                          <td>{{ 'Job Lv' | translate }} {{ stage.jobCap }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <p class="wk-p">{{ 'Pasado ese Job Lv, el stage apenas da EXP de job: hay que pasar al siguiente. El último tramo hasta 50 pide repetir la Cueva de Payon.' | translate }}</p>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Árboles de talentos' | translate }}</h4>
                <p class="wk-p" [innerHTML]="'Cada job tiene tres árboles de talentos permanentes. Cada fila pide <b>{0} puntos</b> gastados en ese árbol por cada fila anterior, y algunos talentos piden otro al máximo (la flecha del árbol). Los talentos mejoran skills concretas (más daño, más objetivos, conos, efectos nuevos) o tus estadísticas, y los de las últimas filas transforman cómo juega una skill.' | translate: progressRowArgs"></p>
                <p class="wk-p">{{ 'En 2nd job, de sus tres ramas solo se ponen puntos en una: tu especialización. Los puntos del 1st job se quedan con lo que gastaste al ascender. Se elige con el botón «Especializarse en…» de su rama y se puede reiniciar en el mismo panel por 200 Puntos Kafra.' | translate }}</p>
                <a class="ro-btn wk-link" routerLink="/talents" (click)="closed.emit()">🌳 {{ 'Ver todos los árboles de talentos' | translate }}</a>
                <div class="wk-tip info">{{ 'Puedes reiniciar los talentos desde el panel del personaje.' | translate }}</div>
              </section>
            }

            @case ('gear') {
              <ro-wiki-loot section="gear" />
            }

            @case ('equip') {
              <ro-wiki-reference section="equip" [searchQuery]="searchQuery()" />
            }

            @case ('cards') {
              <ro-wiki-reference section="cards" [searchQuery]="searchQuery()" />
            }

            @case ('jewels') {
              <section class="stg-sec wk-box" id="wk-jewels-sockets">
                <h4 class="box-title">{{ 'Los huecos' | translate }}</h4>
                <p class="wk-p" [innerHTML]="'Las piezas de los stages de tier 3 tienen un hueco de gema, aparte de los de cartas; las Relic, dos. El equipo de tier 1 y 2 no tiene. En un arma a dos manos las gemas rinden ×{0}, porque no deja llevar escudo. Las gemas también suben el GS.' | translate: jewelArgs"></p>
                <ul class="wk-jewel-list">
                  @for (c of data.jewelColors; track c) {
                    <li>
                      <img [src]="assetUrl('icons/' + data.jewelMeta[c].icon + '.png')" alt="" width="20" height="20" />
                      <b [style.color]="data.jewelMeta[c].css">{{ jewelNameKeys[c] | translate }}</b>: {{ jewelDescKeys[c] | translate }}
                    </li>
                  }
                </ul>
              </section>
              <section class="stg-sec wk-box" id="wk-jewels-drops">
                <h4 class="box-title">{{ 'De dónde salen' | translate }}</h4>
                <p class="wk-p">{{ 'Cada jefe y minijefe de un stage de tier 3 suelta una esmeralda (verde) al morir, con su haz en el suelo; en modo fácil, el {0} de las veces. En grupo cae una para cada jugador, fuera del Need/Greed; si no estabas al repartir, te llega por el Cartero. Su calidad sale como la del equipo, con el descubrimiento y la dificultad. Las demás gemas se craftean en el Joyero.' | translate: jewelEasyArgs }}</p>
              </section>
              <section class="stg-sec wk-box" id="wk-jewels-npc">
                <h4 class="box-title">{{ 'Joyero' | translate }}</h4>
                <p class="wk-p">{{ 'En la plaza de Prontera. Tiene tres pestañas. Romper: cada gema da gem dust según su calidad ({0}). Craftear: {1} de gem dust y {2} Puntos Kafra por una gema del color que elijas, con su stat o una skill de tu job; la calidad es fija ({3}). Engarzar: pones la gema en una pieza de tier 3.' | translate: jewelNpcArgs() }}</p>
                <p class="wk-p">{{ 'Las gemas son de la cuenta, en su propio saco, y no se comercian. Una pieza con gema queda ligada para siempre, aunque se la quites. Quitar una gema la rompe sin dar gem dust. Si el refine rompe la pieza, sus gemas se pierden con ella. La misma skill en dos piezas suma.' | translate }}</p>
              </section>
            }

            @case ('stages') {
              <section class="stg-sec wk-box wk-stage-intro">
                <h4 class="box-title">{{ 'Requisitos' | translate }}</h4>
                <p class="wk-p" [innerHTML]="'Para entrar en un stage hace falta haber vencido al MVP del anterior <b>con ese personaje</b> y llegar a su gearscore mínimo con lo que llevas puesto. El Castillo de Prontera pide además Job Lv 50: es la historia del ascenso a 2nd job y se juega una sola vez.' | translate"></p>
                <div class="wk-tip info">{{ 'Las partidas empiezan siempre a nivel 1 de partida, así que en los stages altos los monstruos salen rebajados al principio y alcanzan su fuerza completa en los primeros minutos. Los jefes salen siempre con toda su fuerza.' | translate }}</div>
                <div class="wk-tip info">{{ 'En los stages normales salen todos sus monstruos desde el primer minuto, mezclados, con la vida, el daño y la EXP que tocan a esa altura de la partida: no hace falta esperar al final para cazar a los últimos (ni sus cartas). Las historias y la Endless Tower van por oleadas.' | translate }}</div>
              </section>
              <div class="wk-stages">
                @for (stage of wikiStages(); track stage.id; let index = $index) {
                  <article class="wk-stage" [attr.data-stage]="stage.id" [class.soon]="!stage.map" [style.background-image]="bannerArt(stage.id)">
                    <div class="wk-stage-top">
                      <span class="wk-stage-level">Lv {{ stage.levels }}</span>
                      <span>Tier {{ stage.tier }}</span>
                      @if (stage.story || stage.storyOnly) {
                        <span>{{ 'Historia' | translate }}</span>
                      }
                      @if (stage.expanded) {
                        <span>{{ 'Ampliado' | translate }}</span>
                      }
                      @if (!stage.map) {
                        <span>{{ 'Próximamente' | translate }}</span>
                      }
                    </div>
                    <ro-wiki-sprite class="wk-stage-mvp" [sprite]="monsterSprite(stage.mvp.id)" [width]="90" [height]="78" />
                    <div class="wk-stage-body">
                      <h4><b>{{ stage.name | translate }}</b></h4>
                      <p>
                        {{ stage.place | translate }}
                        @if (stage.runLength && stage.map && !stage.storyOnly) {
                          · {{ decimal(stage.runLength / 60, 0) }} min
                        }
                      </p>
                      <div class="wk-stage-row">
                        <span class="wk-stage-boss">👑 {{ monsterName(stage.mvp.id) | translate }}</span>
                        @for (mini of stage.minis; track mini.id) {
                          <span class="wk-stage-mini">
                            <ro-wiki-sprite [sprite]="monsterSprite(mini.id)" [width]="28" [height]="28" [title]="monsterName(mini.id) | translate" />
                          </span>
                        }
                      </div>
                      <div class="wk-stage-row wk-stage-requirements">
                        @let previous = previousWikiStage(stage, index);
                        @if (previous) {
                          @if (stage.expanded) {
                            <span class="stg-req">{{ 'Vence a {mvp}' | translate: { mvp: (monsterName(previous.mvp.id) | translate) } }}</span>
                          } @else {
                            <span class="stg-req">{{ 'MVP de {0}' | translate: { '0': (previous.name | translate) } }}</span>
                          }
                        }
                        @if (stage.gsMin) {
                          <span class="stg-req">GS {{ stage.gsMin }}</span>
                        }
                        @if (stage.jobLvMin) {
                          <span class="stg-req">{{ 'Job Lv' | translate }} {{ stage.jobLvMin }}</span>
                        }
                        @if (!previous && !stage.gsMin && !stage.jobLvMin) {
                          <span class="stg-req ok">{{ 'Abierto desde el principio' | translate }}</span>
                        }
                      </div>
                    </div>
                  </article>
                }
              </div>
            }

            @case ('plaza') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'NPCs' | translate }}</h4>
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
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Tu personaje' | translate }}</h4>
                <p class="wk-p">{{ 'El botón de tu personaje abre su panel: equipo, cartas, stats, talentos, pet y récords. Desde ahí también se reinician stats y talentos. El inventario, las cartas sueltas, los minerales y los Puntos Kafra son de la cuenta: los comparten todos tus personajes.' | translate }}</p>
              </section>
            }

            @case ('pets') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Cómo se consiguen' | translate }}</h4>
                <p class="wk-p">{{ 'Su huevo cae de su monstruo, como las cartas: {0} en monstruos normales y {1} en los jefes y minijefes. Un pet que ya tienes no vuelve a soltar huevo. Los pets evolucionados no salen de huevo: se consiguen evolucionando el pet de antes.' | translate: petEggArgs() }}</p>
                <div class="wk-table-wrap">
                  <table class="wk-table">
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
                          <th scope="row" class="quality-name" [attr.data-quality]="tier.quality">{{ tier.name | translate }}</th>
                          <td>{{ tier.min }}</td>
                          <td>{{ percent(tier.multiplier, 0) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <p class="wk-p">{{ 'La intimidad sube jugando partidas con el pet (unas 3 partidas largas hasta Leal). En Cordial, la Cuidadora vende su accesorio por {0} Puntos Kafra: el bonus sube ×{1}. Para evolucionar hace falta el pet en Leal y haber vencido {2} veces a su jefe (con cualquier personaje de la cuenta).' | translate: petIntimacyArgs() }}</p>
                <p class="wk-p">{{ 'Jugando solo, tu pet comenta la partida: te saluda al empezar, se preocupa con la vida baja, te anima en las rachas y lo siente si caes (como mucho una frase cada medio minuto). En grupo no dice nada.' | translate }}</p>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Todos los pets (bonus en Leal, sin accesorio)' | translate }}</h4>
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
              </section>
            }

            @case ('more') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Logros' | translate }}</h4>
                <p class="wk-p">{{ 'Los logros son hitos de toda la cuenta: stages superados, 2nd jobs, MVPs vencidos, monstruos cazados… Cada uno da Puntos de hazaña la primera vez, y el Cronista los cambia por rangos de las mejoras del roll de cartas: cada rango es un uso más por partida.' | translate }}</p>
                <p class="wk-p">{{ 'Matar 200 veces a cada jefe de los stages da además su cosmético, para todos tus personajes (pestaña Cosméticos).' | translate }}</p>
                <div class="wk-table-wrap">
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
                </div>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Modo historia' | translate }}</h4>
                <p class="wk-p">{{ 'Algunos stages tienen una versión con historia, con diálogos y cinemáticas. En ellas no hay dificultad ni botín: la recompensa se elige en cartas al terminar. La historia se juega antes que la versión normal del stage, que no se abre hasta vencer a su MVP en la historia.' | translate }}</p>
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
              </section>
            }

            @case ('tower') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'La torre' | translate }}</h4>
                <p class="wk-p" [innerHTML]="'Solo para personajes con 2nd job. Pisos de un minuto, cada vez más duros, con monstruos que no paran de salir: para superar cada uno hay que llegar a sus puntos mínimos y, si tiene jefes, matarlos antes de que acabe el tiempo; si no, se acaba la partida. Los pisos 10, 20, 30... duran dos minutos y solo sale el MVP del bloque, que llama a 30 monstruos cada 15 segundos: hay que matarlo a tiempo. Al empezar eliges la Deity de una de tus skills (sube un rango cada 10 pisos) y antes de cada piso eliges una de las cartas de mejora común que salen, una para el ataque básico y otra por cada skill que llevas (+3% de daño y +0,5% de vida, como al subir de nivel); tras los pisos 5 y 10 de cada bloque, las cartas son épicas. Superar el piso 50 desbloquea el tinte Blood Savage para todos tus personajes (se pone en el Estilista). Una partida se puede guardar y retomar una sola vez, desde el principio del piso en el que ibas. Las mejoras y skills de la torre se compran con sus propios puntos en el Guardián.' | translate"></p>
                <p class="wk-p">{{ 'Los pisos 55, 60 y 65 dan el yelmo, el parche y la bufanda Blood Savage (cosméticos, en la pestaña Cosméticos del personaje).' | translate }}</p>
                <p class="wk-p">{{ 'En los pisos que ese personaje ya tiene superados puedes acelerar la partida a x2 o x4 con el botón de velocidad del marcador (o la tecla V); mientras va acelerada, los gráficos bajan al mínimo. Al llegar a un piso que aún no has superado vuelve sola a la velocidad normal y a tus gráficos. Cuenta igual que a velocidad normal.' | translate }}</p>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'Modo por pisos' | translate }}</h4>
                <p class="wk-p">{{ 'Para subir con calma: empiezas en el piso en el que te quedaste, con tu Deity y las cartas que ya llevabas (las de skills que ya no llevas no cuentan), y sigues piso a piso como en la otra partida. Antes de entrar puedes volver a elegirlo todo: la Deity y una carta por piso hasta ese, con su calidad. Si caes, no cumples un piso o sales, la próxima vez vuelves al piso en el que estabas, con las cartas hasta el último que superaste. No da puntuación, pero cada piso superado da sus puntos de la torre y cuenta para tu mejor piso: la velocidad x2/x4 de la partida por puntuación, los tintes y los cosméticos de la torre. «Empezar de nuevo» te devuelve al piso 1 sin cartas; el mejor piso, los puntos y lo desbloqueado se quedan.' | translate }}</p>
              </section>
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
  styleUrls: ['./wiki-dialog.component.css', './wiki-dialog-sections.css', './wiki-reference.css'],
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
    0: this.data.firstJobs.filter(({ tier }) => tier !== 'extended').reduce((count, job) =>
      count + 1 + this.data.secondJobsOf(job.id).reduce((sum, promotion) => sum + (promotion.nameF ? 2 : 1), 0), 0),
  };
  private readonly expandedContent = inject(ExpandedContentSetting);
  protected readonly wikiStages = computed(() => listStages(this.expandedContent.enabled()).filter(({ season }) => !season));

  protected previousWikiStage(stage: StageDefinition, index: number): StageDefinition | undefined {
    return stage.prerequisiteStageId
      ? getStageById(stage.prerequisiteStageId, this.expandedContent.enabled())
      : this.wikiStages()[index - 1];
  }

  /** 原作 start 章節（Cómo se juega）的步驟卡（icon + 標題 key + 說明 key）。 */
  readonly startCards = [    { icon: '🏰', title: 'La plaza', desc: 'Prontera es tu base. Aquí hablas con los NPCs, repartes stats y talentos, equipas lo que has conseguido.' },
    { icon: '🗺️', title: 'La expedición', desc: 'El Capitán de expediciones te lleva a un stage. Cada partida empieza a nivel 1 de partida, sin skills salvo el ataque básico.' },
    { icon: '⚔️', title: 'Sobrevivir', desc: 'Solo te mueves: el ataque básico y las skills se lanzan solos en cuanto están listos y tienen a alguien a su alcance.' },
    { icon: '💎', title: 'Subir de nivel', desc: 'Los monstruos sueltan gemas de EXP. Cada nivel de partida eliges una de 3 cartas: una skill nueva (hasta {0} huecos en 1st job, {1} en 2nd job) o una mejora de las que ya tienes.' },
    { icon: '🎁', title: 'Cofres', desc: 'Las élites sueltan cofres. Abrirlos cuesta zeny y te dan piezas de partida (pociones, elixires, bendiciones, platos y Artefactos).' },
    { icon: '👑', title: 'Jefes y MVP', desc: 'Los minijefes salen a su minuto y el MVP al final. Vencer al MVP abre el siguiente stage para ese personaje.' },
    { icon: '📈', title: 'Progreso', desc: 'Al acabar te llevas EXP de personaje (Base Lv y Job Lv), el equipo y las cartas que hayas cogido. Eso es lo que te hace más fuerte para el siguiente intento.' },
  ] as const;

  /** 每個本局等級（原作 main `En cada nivel de partida` 區塊，數值來自 entities/character 常數）。 */
  readonly runLevelDamagePct = `${Math.round(RUN_LEVEL_DAMAGE_PER_LEVEL * 100)}%`;
  /** 局內生命成長顯示每兩級的整數百分點。 */
  readonly runLevelHpGain = {
    h: Math.round(RUN_LEVEL_HP_PER_LEVEL * 200),
    levels: 2,
  };
  readonly runLevelHealPct = `${Math.round(BASE_LEVEL_UP_HEAL_PCT * 100)}%`;
  readonly runLevelCards = RUN_LEVEL_CARD_CHOICES;

  /** start 卡的動態數值（原作 ${fa}=4、${fa+1}=5）。 */
  readonly skillArgs = { 0: RUN_SKILL_SLOTS[1], 1: RUN_SKILL_SLOTS[2] };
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

  /** 取得百科使用的怪物譯名鍵。 */
  protected monsterName(id: string): string {
    return monsterNameKey(getMonster(id)?.name ?? getMonster(this.monsterSprite(id))?.name ?? id);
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

  /** 原作 `z9` 階段性 Base Lv 經驗值對照表級距。 */
  private readonly baseExpLevels = [1, 5, 10, 15, 20, 30, 40, 50, 70, 98] as const;

  /** 原作 `z9` 各關卡職業等級上限表（直接讀自 `@entities/stage` `STAGES`，排除 `storyOnly`）。 */
  protected readonly stageJobCaps = this.data.stages.filter((stage) => Boolean(stage.jobCap) && !stage.storyOnly);

  /** 原作 `N9` 五種主要品質卡片（機率由 `rarityProbabilities(0)` 計算）。 */
  protected readonly qualityCards = computed(() => {
    const probs = rarityProbabilities(0);
    const topWeight = this.data.rarities[0]?.weight || 1;
    return this.data.rarities.slice(0, 5).map((rarity, index) => ({
      ...rarity,
      prob: probs[index] ?? 0,
      barPct: (rarity.weight / topWeight) * 100,
    }));
  });

  /** 原作 `z9` Base EXP 對數曲線圖（直接呼叫 `@entities/character` `baseExperienceToNext`）。 */
  protected readonly baseExpChart = computed<WikiChart>(() => ({
    xMax: 100,
    yMax: 9,
    yTicks: 3,
    showMarker: false,
    xLabel: this.i18n.translate('Base Lv'),
    yFormat: (tick) => {
      if (tick >= 6) return `${this.decimal(10 ** tick / 1e6, 0)}M`;
      if (tick >= 3) return `${this.decimal(10 ** tick / 1e3, 0)}k`;
      return this.decimal(10 ** tick, 0);
    },
    series: [
      {
        label: 'EXP para el siguiente nivel (escala log)',
        color: '#2e6de0',
        value: (x) => Math.log10(baseExperienceToNext(Math.min(98, Math.max(1, Math.round(x))))),
      },
    ],
  }));

  /** 原作 `z9` 10 列 Base Lv 經驗表。 */
  protected readonly baseExpRows = computed(() => {
    const locale = formatLocale(this.i18n.locale(), 'interface');
    return this.baseExpLevels.map((lv) => ({
      lv,
      exp: baseExperienceToNext(lv).toLocaleString(locale),
    }));
  });

  /** 原作 `oK` 五色寶石西文名稱鍵與槽位說明鍵。 */
  protected readonly jewelNameKeys: Readonly<Record<JewelColor, string>> = {
    g: 'Esmeralda',
    r: 'Rubí',
    y: 'Citrino',
    o: 'Topacio',
    b: 'Aguamarina',
  };

  protected readonly jewelDescKeys: Readonly<Record<JewelColor, string>> = {
    g: 'Cualquier pieza: STR, AGI, VIT, INT, DEX o LUK.',
    r: 'Arma y escudo: daño de una skill de tu job o del ataque básico (este vale para cualquier job).',
    y: 'Accesorio: una utilidad de una skill de tu job, a elegir entre las que le sirven (celeridad, área, alcance o perforación).',
    o: 'Casco (las tres partes): crítico, celeridad, área o daño crítico.',
    b: 'Armadura, capa y zapatos: HP máximo, regeneración o reducción de daño.',
  };

  /** 原作 `oK` Joyero 動態參數（粉塵分解、打造費用與品質機率皆取自 `@entities/jewel`）。 */
  protected readonly jewelNpcArgs = computed(() => {
    const locale = formatLocale(this.i18n.locale(), 'interface');
    const rarityName = (index: number) => this.i18n.translate(this.data.rarities[index]?.name ?? '');
    const breakDust = JEWEL_BREAK_DUST.map((dust, index) => `${rarityName(index)} ${dust}`).join(' · ');
    const craftOdds = JEWEL_CRAFT_QUALITY_ODDS.map((pct, index) => `${rarityName(index)} ${this.decimal(pct, 1)}%`).join(' · ');
    return {
      0: breakDust,
      1: String(JEWEL_CRAFT_DUST_COST),
      2: JEWEL_CRAFT_KAFRA_COST.toLocaleString(locale),
      3: craftOdds,
    };
  });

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

  onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement | null)?.value ?? '');
  }
}
