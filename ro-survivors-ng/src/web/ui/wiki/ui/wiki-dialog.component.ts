/**
 * 普隆德拉圖書館員百科視窗（#wiki / Bibliotecario de Prontera）。
 * 單機適用章節、資料圖鑑、跨章節檢索、互動素質計算機、SVG 減傷曲線圖與 /talents 導覽。
 */

import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  ACHIEVEMENT_CATALOG, ACHIEVEMENT_CATEGORIES, PET_ACCESSORY_MULTIPLIER, PET_ACCESSORY_PRICE,
  PET_EGG_DROP_CHANCE, PET_EVOLUTION_KILLS, PET_INTIMACY_TIERS, type PetBonus,
} from '@game/inventory';
import {
  baseExperienceToNext, BASE_LEVEL_UP_HEAL_PCT, JOB_LEVEL_CAP, RUN_LEVEL_CARD_CHOICES,
  RUN_LEVEL_DAMAGE_PER_LEVEL, RUN_LEVEL_HP_PER_LEVEL, RUN_SKILL_SLOTS,
} from '@game/characters';
import { rarityProbabilities } from '@game/equipment';
import { getMonster } from '@game/monsters';
import { JobId } from '@game/jobs';
import { getStageById, getWorldEntryForStage, listStages, stageJobRank, type StageDefinition } from '@game/stages';
import { stageTranslationKey } from '@web/ui/stage';
import { TALENT_POINTS_PER_ROW } from '@game/skills';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@web/adapters/assets';
import { formatLocale, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { NpcShortcutComponent, RoButtonDirective, RoWindowComponent, type NpcShortcutRequest } from '@web/ui/controls';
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
import { WikiAtlasComponent } from './wiki-atlas.component';
import { buildWikiSearchIndex, searchWikiEntries, type WikiSearchEntry, type WikiJobKey } from '../model/wiki-atlas';

/** 寵物加成沿用原作的數字翻譯範本。 */
const PET_BONUS_KEYS: Readonly<Record<PetBonus['stat'], string>> = {
  str: 'wiki.guide.label0Str',
  agi: 'wiki.guide.label0Agi',
  vit: 'wiki.guide.label0Vit',
  int: 'wiki.guide.label0Int',
  dex: 'wiki.guide.label0Dex',
  luk: 'wiki.guide.label0Luk',
  critChance: 'wiki.guide.label0DeCritico',
  critMult: 'wiki.guide.petCritDamage',
  damageMult: 'wiki.guide.label0DeDano',
  maxHp: 'wiki.guide.label0HpMaximo',
  haste: 'wiki.guide.label0DeCeleridad',
  regen: 'wiki.guide.label0HpS',
  flee: 'wiki.guide.label0DeFlee',
  damageReduction: 'wiki.guide.label0DeDanoRecibido',
  castHaste: 'wiki.guide.label0DeRapidezDeCasteo',
  maxHpPct: 'wiki.guide.label0DeHpMaximo',
  potionMult: 'wiki.guide.label0CuracionDeLaCarne',
  armor: 'wiki.guide.label0DeArmadura',
  regenMoving: 'wiki.guide.label0HpSAlMoverte',
  speedMult: 'wiki.guide.label0DeVelocidadDeMovimiento',
};

const percentPetBonuses = new Set<PetBonus['stat']>([
  'critChance', 'critMult', 'damageMult', 'flee', 'damageReduction', 'maxHpPct', 'potionMult', 'speedMult',
]);

/** 百科職業章、技能章與天賦章共用職業頁。 */
const jobChapters = new Set<WikiSectionId>(['jobs', 'skills', 'talents']);

const chapterGroups = [
  { label: 'wiki.flow.groupBasics', chapters: ['start', 'stats', 'damage', 'curves', 'survival', 'quality', 'run', 'progress'] },
  { label: 'wiki.flow.groupCombat', chapters: ['jobs', 'skills', 'talents', 'pets', 'monsters'] },
  { label: 'wiki.flow.groupWorld', chapters: ['gear', 'equip', 'collection', 'cards', 'stages', 'plaza', 'tower'] },
  { label: 'wiki.flow.groupOther', chapters: ['events', 'saves', 'more'] },
] as const;

/** 返回百科時恢復的查詢位置。 */
export interface WikiVisit {
  readonly section: WikiSectionId;
  readonly job: WikiJobKey;
  readonly query: string;
  readonly scrollTop: number;
  readonly hit?: WikiSearchEntry;
  readonly focusCalculator?: boolean;
}

/** 從試算返回的畫面與百科查詢。 */
export interface WikiReturn {
  readonly url: string;
  readonly visit: WikiVisit;
  readonly characterJob?: JobId;
}

/** 顯示百科索引及各章節的查詢內容。 */
@Component({
  selector: 'ro-wiki-dialog',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RoWindowComponent,
    RoButtonDirective,
    NpcShortcutComponent,
    TranslatePipe,
    WikiChartComponent,
    WikiSpriteComponent,
    WikiCombatComponent,
    WikiJobsComponent,
    WikiLootComponent,
    WikiReferenceComponent,
    WikiAtlasComponent,
  ],
  template: `
    <ro-window
      class="wk-window"
      [windowTitle]="'wiki.flow.title' | translate"
      [closable]="true" (closed)="closed.emit()"
    >
      <span roWindowHeaderExtra class="wk-header-meta">
        {{ 'wiki.guide.pronteraLibrarian' | translate }}
        <b>{{ 'wiki.flow.sectionCount' | translate: { n: allSections.length } }}</b>
      </span>
      <div class="wiki-body">
        <div class="wk-search-row">
          <label class="wk-search-field">
            <span>{{ 'wiki.flow.searchLabel' | translate }}</span>
            <input #search type="search" class="wk-search" autocomplete="off" spellcheck="false"
              [attr.aria-label]="'wiki.guide.searchTheWiki' | translate"
              [placeholder]="'wiki.flow.search' | translate" [value]="searchQuery()"
              (input)="onSearchInput($event)" (focus)="showResults.set(true)" />
          </label>
          <select class="wk-chapter-select" [attr.aria-label]="'wiki.atlas.chapter' | translate" #chapter
            (change)="openSelected(chapter.value)">
            @for (group of groups; track group.label) {
              <optgroup [label]="group.label | translate">
                @for (id of group.chapters; track id) {
                  <option [value]="id" [selected]="activeSection() === id">{{ sectionTitle(id) }}</option>
                }
              </optgroup>
            }
          </select>
        </div>
        <nav class="wk-nav" [attr.aria-label]="'wiki.guide.wiki' | translate">
          @for (group of groups; track group.label) {
            <section class="wk-nav-group">
              <h3>{{ group.label | translate }}</h3>
              <div>
                @for (id of group.chapters; track id) {
                  <button type="button" class="wk-nav-card" [class.active]="activeSection() === id"
                    [attr.aria-current]="activeSection() === id ? 'true' : null" [attr.data-section]="id"
                    (click)="openSelected(id)">
                    {{ sectionTitle(id) }}
                    <small>{{ presentation[id].subtitleKey | translate: navArgs(id) }}</small>
                  </button>
                }
              </div>
            </section>
          }
        </nav>

        <section #detail class="wk-detail" [class.wk-positioned-result]="selectedHit()?.entryId">
          @if (searchQuery().trim() && showResults()) {
            <div class="wk-search-output">
              <span role="status" data-wiki-result-count>
                {{ 'wiki.flow.resultCount' | translate: { n: searchResults().length } }}
              </span>
              <button type="button" roButton size="small" (click)="searchQuery.set(''); selectedHit.set(null); search.focus()">
                {{ 'wiki.flow.clearSearch' | translate }}
              </button>
              @if (searchResults().length) {
                <ul class="wk-results" [attr.aria-label]="'wiki.atlas.results' | translate">
                  @for (hit of searchResults().slice(0, resultLimit()); track $index) {
                    <li><button type="button" [attr.data-result]="hit.section" (click)="openResult(hit)">
                      <b>{{ hit.title }}</b><small>{{ sectionTitle(hit.section) }}</small>
                    </button></li>
                  }
                </ul>
                @if (searchResults().length > resultLimit()) {
                  <button type="button" roButton size="small" (click)="resultLimit.update(n => n + 40)">
                    {{ 'wiki.flow.moreResults' | translate }}
                  </button>
                }
              }
            </div>
          }
          @let displayed = displayedSection();
          @if (displayed && !isJobChapter(displayed)) {
            @let banner = presentation[displayed].banner;
            <header class="wk-banner" tabindex="-1" [attr.data-tone]="banner.tone"
              [style.background-image]="banner.art ? bannerArt(banner.art) : null">
              <small class="wk-banner-tag">{{ banner.tagKey | translate }}</small>
              <div class="wk-banner-copy">
                <h3><b>{{ banner.titleKey | translate }}</b></h3>
                <p>{{ banner.subtitleKey | translate }}</p>
              </div>
              @if (banner.sprite; as sprite) {
                <ro-wiki-sprite [sprite]="sprite" [width]="132" [height]="156" />
              }
            </header>
          }
          @if (displayed && isJobChapter(displayed)) {
            <ro-wiki-jobs [selectedJob]="selectedJob()" [chapter]="displayed"
              [canOpenCharacter]="canOpenCharacter()" (jobChange)="selectedJob.set($event)"
              (calculator)="openCalculator($event)" (characterJob)="characterJob.emit($event)" />
          } @else {
          @switch (displayed) {
            @case (null) {
              <div class="wk-tip info" role="status">{{ 'wiki.atlas.noResults' | translate }}</div>
            }
            @case ('start') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.theGameLoop' | translate }}</h4>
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
                <h4 class="box-title">{{ 'wiki.guide.everyRunLevel' | translate }}</h4>
                <ul class="wk-chips wk-run-levels">
                  <li class="wk-chip"><small>{{ 'wiki.guide.damage' | translate }}</small><b>+{{ runLevelDamagePct }}</b></li>
                  <li class="wk-chip"><small>{{ 'wiki.guide.maxHp' | translate }}</small><b>{{ 'global.gainPerLevels' | translate: runLevelHpGain }}</b></li>
                  <li class="wk-chip"><small>{{ 'wiki.guide.healOnLevelUp' | translate }}</small><b>{{ runLevelHealPct }}</b></li>
                  <li class="wk-chip"><small>{{ 'wiki.guide.cardsToChoose' | translate }}</small><b>{{ runLevelCards }}</b></li>
                </ul>
                <p class="wk-p">{{ 'wiki.guide.theseBonusesMultiplyOnTopOfEverythingElseAtRu' | translate }}</p>
              </section>

              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.controls' | translate }}</h4>
                <div class="wk-table-wrap">
                  <table class="wk-table">
                    <thead><tr>
                      <th scope="col">{{ 'wiki.guide.action' | translate }}</th>
                      <th scope="col">{{ 'wiki.guide.keyboardMouse' | translate }}</th>
                      <th scope="col">{{ 'wiki.guide.mobileGamepad' | translate }}</th>
                    </tr></thead>
                    <tbody>
                      <tr><td>{{ 'wiki.guide.move' | translate }}</td><td>{{ 'wiki.guide.wasd' | translate }} · {{ 'wiki.guide.arrows' | translate }} · {{ 'wiki.guide.click' | translate }}</td><td>{{ 'wiki.guide.touchJoystickLeftStick' | translate }}</td></tr>
                      <tr><td>{{ 'wiki.guide.damageMeter' | translate }}</td><td>K</td><td>{{ 'wiki.guide.minimapButton' | translate }}</td></tr>
                      <tr><td>{{ 'wiki.guide.pauseCloseWindows' | translate }}</td><td>Esc</td><td>{{ 'wiki.guide.startB' | translate }}</td></tr>
                      <tr><td>{{ 'wiki.guide.pickACard' | translate }}</td><td>{{ 'wiki.guide.click' | translate }}</td><td>{{ 'wiki.guide.tapA' | translate }}</td></tr>
                    </tbody>
                  </table>
                </div>
              </section>
              <p class="wk-p">{{ 'wiki.guide.theControllerCanBeTurnedOffInOptionsControlsU' | translate }}</p>
              <div class="wk-tip good">{{ 'wiki.guide.tipEveryRunStartsWithA30SecondSoftOpeningWith' | translate }}</div>
              <div class="wk-cards-row">
                <button type="button" class="wk-jump" (click)="openSelected('stats')">
                  {{ 'wiki.guide.stats' | translate }} →
                </button>
                <button type="button" class="wk-jump" (click)="openSelected('gear')">
                  {{ 'wiki.guide.refine' | translate }} →
                </button>
                <button type="button" class="wk-jump" (click)="openSelected('stages')">
                  {{ 'wiki.guide.expeditions' | translate }} →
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
                <h4 class="box-title">{{ 'wiki.guide.theFiveQualities' | translate }}</h4>
                <div class="wk-qrow" id="wk-quality-cards">
                  @for (card of qualityCards(); track card.index) {
                    <div class="wk-qcard {{ card.cls }}">
                      <b>{{ 'wiki.rarity.' + card.index | translate }}</b>
                      <span class="wk-qbar"><i [style.width.%]="card.barPct"></i></span>
                      <small>{{ 'wiki.guide.chance' | translate }} <b>{{ percent(card.prob, 1) }}</b></small>
                      <small>{{ 'wiki.guide.skillUpgrade' | translate }} <b>×{{ decimal(card.mult, 2) }}</b></small>
                      <small>{{ 'wiki.guide.weaponAtkMatk' | translate }} <b>×{{ decimal(card.baseMult, 2) }}</b></small>
                    </div>
                  }
                </div>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.whereTheyApply' | translate }}</h4>
                <div class="wk-table-wrap">
                  <table class="wk-table" id="wk-quality-uses">
                    <thead>
                      <tr>
                        <th scope="col">{{ 'wiki.guide.what' | translate }}</th>
                        <th scope="col">{{ 'wiki.guide.whatQualityChanges' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{{ 'wiki.guide.skillUpgrades' | translate }}</td>
                        <td>{{ 'wiki.guide.multipliesHowMuchTheUpgradeAddsLegendaryOnesA' | translate }}</td>
                      </tr>
                      <tr>
                        <td>{{ 'wiki.guide.chestItems' | translate }}</td>
                        <td>{{ 'wiki.guide.withinEachItemSRangeCommonGivesTheMinimumAndL' | translate }}</td>
                      </tr>
                      <tr>
                        <td>{{ 'wiki.guide.equipment' | translate }}</td>
                        <td>{{ 'wiki.guide.moreAffixesSeeGearAndSlightlyMoreAtkMatkOnWea' | translate }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div class="wk-tip info">{{ 'wiki.guide.bossesNeverDropCommonPieces' | translate }}</div>
              </section>
            }


            @case ('run') {
              <ro-wiki-loot section="run" />
            }


            @case ('progress') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.twoDifferentLevels' | translate }}</h4>
                <div class="wk-trio">
                  <div class="wk-trio-c melee">
                    <b>🧍 {{ 'wiki.guide.baseLv' | translate }}</b>
                    <small>{{ 'wiki.guide.upTo99GrantsStatusPointsForStrAgiVitIntDexAnd' | translate }}</small>
                  </div>
                  <div class="wk-trio-c ranged">
                    <b>🎓 {{ 'wiki.guide.jobLv' | translate }}</b>
                    <small [innerHTML]="'wiki.guide.upTo0EachLevelGrantsOneTalentPointItRisesMore' | translate: progressJobCapArgs"></small>
                  </div>
                  <div class="wk-trio-c magic">
                    <b>⚡ {{ 'wiki.guide.runLevel' | translate }}</b>
                    <small>{{ 'wiki.guide.startsAt1EveryRunAndIsLostAtTheEndGrantsSkill' | translate }}</small>
                  </div>
                </div>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.baseLvExp' | translate }}</h4>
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
                <div class="wk-tip info">{{ 'wiki.guide.monstersBelowYourBaseLvGiveLessAndLessExpHalf' | translate }}</div>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.howFarJobLvRisesInEachStage' | translate }}</h4>
                <div class="wk-table-wrap">
                  <table class="wk-table wk-compact" id="wk-job-cap-table">
                    <thead>
                      <tr>
                        <th scope="col">Stage</th>
                        <th scope="col">{{ 'wiki.guide.risesWellUntil' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (stage of stageJobCaps; track stage.id) {
                        <tr>
                          <td>{{ stageText(stage.id) | translate }}</td>
                          <td>
                            @if (stageJobRank(stage.tier) === 2) {
                              {{ 'wiki.guide.secondJobCap' | translate: { lv: stage.jobCap! } }}
                            } @else {
                              {{ 'wiki.guide.jobLv' | translate }} {{ stage.jobCap }}
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <p class="wk-p">{{ 'wiki.guide.pastThatJobLvTheStageBarelyGivesJobExpMoveOnT' | translate }}</p>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.talentTrees' | translate }}</h4>
                <p class="wk-p" [innerHTML]="'wiki.guide.eachJobHasThreePermanentTalentTreesEachRowNee' | translate: progressRowArgs"></p>
                <p class="wk-p">{{ 'wiki.guide.secondJobTalentPool' | translate }}</p>
                <button type="button" roButton data-wiki-calculator
                  (click)="openCalculator(currentJobId())">{{ 'wiki.flow.calculator' | translate }}</button>
                <div class="wk-tip info">{{ 'wiki.guide.youCanResetTalentsFromTheCharacterPanel' | translate }}</div>
              </section>
            }

            @case ('gear') {
              <ro-wiki-loot section="gear" />
            }

            @case ('equip') {
              <ro-wiki-reference section="equip" [searchQuery]="searchQuery()" [entryId]="selectedHit()?.entryId" />
            }

            @case ('collection') {
              <ro-wiki-reference section="collection" [searchQuery]="searchQuery()" [entryId]="selectedHit()?.entryId" />
            }

            @case ('cards') {
              <ro-wiki-reference section="cards" [searchQuery]="searchQuery()" [entryId]="selectedHit()?.entryId" />
            }

            @case ('stages') {
              <section class="stg-sec wk-box wk-stage-intro">
                <h4 class="box-title">{{ 'wiki.guide.requirements' | translate }}</h4>
                <p class="wk-p" [innerHTML]="'wiki.guide.toEnterAStageYouNeedToHaveBeatenThePreviousMv' | translate"></p>
                <div class="wk-tip info">{{ 'wiki.guide.runsAlwaysStartAtRunLevel1SoInHigherStagesMon' | translate }}</div>
                <div class="wk-tip info">{{ 'wiki.guide.inNormalStagesAllOfTheirMonstersShowUpFromThe' | translate }}</div>
              </section>
              <div class="wk-stages">
                @for (stage of wikiStages(); track stage.id) {
                  <article class="wk-stage" [attr.data-stage]="stage.id" [attr.data-wiki-entry]="stage.id" tabindex="-1" [class.soon]="!stage.map" [style.background-image]="bannerArt(stage.id)">
                    <div class="wk-stage-top">
                      <span class="wk-stage-level">Lv {{ stage.levels }}</span>
                      <span>{{ 'stage.tierLabel' | translate: { n: stage.tier } }}</span>
                      @if (stage.story || stage.storyOnly) {
                        <span>{{ 'wiki.guide.story' | translate }}</span>
                      }
                      @if (stage.expanded) {
                        <span>{{ 'wiki.guide.expanded' | translate }}</span>
                      }
                      @if (!stage.map) {
                        <span>{{ 'wiki.guide.comingSoon' | translate }}</span>
                      }
                    </div>
                    <ro-wiki-sprite class="wk-stage-mvp" [sprite]="monsterSprite(stage.mvp.id)" [width]="90" [height]="78" />
                    <div class="wk-stage-body">
                      <h4><b>{{ stageText(stage.id) | translate }}</b></h4>
                      <p>
                        {{ stageText(stage.id, 'place') | translate }}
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
                        @let previous = previousWikiStage(stage);
                        @if (previous) {
                          @if (stage.requirePrerequisiteClear) {
                            <span class="stg-req">{{ 'stage.selector.clearPrerequisite' | translate: { stage: (stageText(previous.id) | translate) } }}</span>
                          } @else if (stage.expanded) {
                            <span class="stg-req">{{ 'wiki.guide.defeatMvp' | translate: { mvp: (monsterName(previous.mvp.id) | translate) } }}</span>
                          } @else {
                            <span class="stg-req">{{ 'wiki.guide.labelmvpDe0' | translate: { '0': (stageText(previous.id) | translate) } }}</span>
                          }
                        }
                        @if (stage.gsMin) {
                          <span class="stg-req">GS {{ stage.gsMin }}</span>
                        }
                        @if (stage.requiresPromotion) {
                          <span class="stg-req">{{ 'stage.selector.requiresPromotion' | translate }}</span>
                        }
                        @if (stage.jobLvMin) {
                          <span class="stg-req">{{ 'wiki.guide.jobLv' | translate }} {{ stage.jobLvMin }}</span>
                        }
                        @if (!previous && !stage.gsMin && !stage.jobLvMin) {
                          <span class="stg-req ok">{{ 'wiki.guide.openFromTheStart' | translate }}</span>
                        }
                      </div>
                    </div>
                  </article>
                }
              </div>
            }

            @case ('plaza') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.npcs' | translate }}</h4>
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
                <h4 class="box-title">{{ 'wiki.guide.yourCharacter' | translate }}</h4>
                <p class="wk-p">{{ 'wiki.guide.yourCharacterButtonOpensTheirPanelGearCardsSt' | translate }}</p>
              </section>
            }

            @case ('pets') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.howToGetThem' | translate }}</h4>
                <p class="wk-p">{{ 'wiki.guide.theirEggDropsFromTheirMonsterLikeCards0FromNo' | translate: petEggArgs() }}</p>
                <div class="wk-table-wrap">
                  <table class="wk-table">
                    <thead>
                      <tr>
                        <th scope="col">{{ 'wiki.guide.intimacy' | translate }}</th>
                        <th scope="col">{{ 'wiki.guide.from' | translate }}</th>
                        <th scope="col">{{ 'wiki.guide.bonus' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (tier of petIntimacyTiers; track tier.name) {
                        <tr>
                          <th scope="row" class="quality-name" [attr.data-quality]="tier.quality">{{ 'wiki.intimacy.' + tier.quality | translate }}</th>
                          <td>{{ tier.min }}</td>
                          <td>{{ percent(tier.multiplier, 0) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <p class="wk-p">{{ 'wiki.guide.intimacyRisesByPlayingRunsWithThePetAbout3Lon' | translate: petIntimacyArgs() }}</p>
                <p class="wk-p">{{ 'wiki.guide.whenYouPlaySoloYourPetCommentsOnTheRunItGreet' | translate }}</p>
                <ro-npc-shortcut npcId="petkeeper" [availableNpcIds]="availableNpcIds()"
                  (serviceRequested)="npcServiceRequested.emit($event)" />
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.everyPetLoyalBonusNoAccessory' | translate }}</h4>
                <div class="wk-pets">
                  @for (pet of wikiPets; track pet.id) {
                    <div class="wk-pet" [class.evo]="pet.from" [attr.data-wiki-entry]="pet.id" tabindex="-1">
                      <ro-wiki-sprite class="wk-pet-face" [sprite]="pet.id + '_pet'" [width]="80" />
                      <b>{{ monsterName(pet.id) | translate }}</b>
                      <small class="wk-pet-how">
                        @if (pet.from; as parent) {
                          <span aria-hidden="true">✨</span>
                          {{ 'wiki.guide.evolvesFrom0' | translate: { '0': (monsterName(parent) | translate) } }}
                        } @else {
                          <img class="wk-egg" [src]="petEggIcon(pet.egg)" alt="" loading="lazy" />
                          {{ 'wiki.guide.egg' | translate }}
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
                <h4 class="box-title">{{ 'wiki.guide.achievements' | translate }}</h4>
                <p class="wk-p">{{ 'wiki.guide.achievementsAreAccountWideMilestonesStagesCle' | translate }}</p>
                <p class="wk-p">{{ 'wiki.guide.defeatingEachStageBoss200TimesAlsoGivesItsCos' | translate }}</p>
                <ro-npc-shortcut npcId="chronicle" [availableNpcIds]="availableNpcIds()"
                  (serviceRequested)="npcServiceRequested.emit($event)" />
                <div class="wk-table-wrap">
                  <table class="wk-table wk-compact">
                    <thead>
                      <tr>
                        <th scope="col">{{ 'wiki.guide.category' | translate }}</th>
                        <th scope="col">{{ 'wiki.guide.achievements' | translate }}</th>
                        <th scope="col">{{ 'wiki.guide.points' | translate }}</th>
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
                <h4 class="box-title">{{ 'wiki.guide.storyMode' | translate }}</h4>
                <p class="wk-p">{{ 'wiki.guide.someStagesHaveAStoryVersionWithDialogueAndCut' | translate }}</p>
                <div class="wk-grid3">
                  <div class="wk-mini">
                    <span aria-hidden="true">⚓</span>
                    <b>{{ 'wiki.guide.sunkenShip' | translate }}</b>
                    <small>{{ 'wiki.guide.yourFirstOfficialMissionWithSiblingsLainAndHa' | translate }}</small>
                  </div>
                  <div class="wk-mini">
                    <span aria-hidden="true">🏰</span>
                    <b>{{ 'wiki.guide.pronteraCastle' | translate }}</b>
                    <small>{{ 'wiki.guide.theRoyalWeddingTheOrcAssaultAndYour2ndJobAdva' | translate }}</small>
                  </div>
                </div>
              </section>
            }

            @case ('monsters') {
              <ro-wiki-atlas section="monsters" [searchQuery]="searchQuery()" [chapterMatches]="activeChapterMatches()" />
            }
            @case ('events') {
              <ro-wiki-atlas section="events" [searchQuery]="searchQuery()" [chapterMatches]="activeChapterMatches()" />
            }
            @case ('saves') {
              <ro-wiki-atlas section="saves" />
            }

            @case ('tower') {
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.theTower' | translate }}</h4>
                <p class="wk-p" [innerHTML]="'wiki.guide.labelsoloParaPersonajesCon2ndJobPisosDe' | translate"></p>
                <p class="wk-p">{{ 'wiki.guide.floors5560And65GiveTheBloodSavageHelmEyepatch' | translate }}</p>
                <p class="wk-p">{{ 'wiki.guide.onFloorsThatCharacterHasAlreadyClearedYouCanS' | translate }}</p>
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.floorByFloorMode' | translate }}</h4>
                <p class="wk-p">{{ 'wiki.guide.toClimbAtYourOwnPaceYouStartOnTheFloorWhereYo' | translate }}</p>
              </section>
            }

            @default {
              <h3>{{ sectionTitle(activeSection()) }}</h3>
              <p class="muted">
                此單機章節已收錄於普隆德拉圖書館員百科索引中，詳細數值公式與裝備／卡片／關卡對照表可於左側章節與搜尋欄交互查閱。
              </p>
            }
          }
          }
        </section>
      </div>
      @if (canReturn() || isJobChapter(activeSection())) {
        <div roWindowFooter class="wk-footer">
          @if (canReturn()) {
            <button type="button" roButton size="small" (click)="closed.emit()">{{ 'wiki.flow.returnSource' | translate }}</button>
          }
          <span>{{ 'wiki.flow.jobNavigation' | translate }}</span>
        </div>
      }
    </ro-window>
  `,
  styleUrls: ['./wiki-dialog.component.css', './wiki-dialog-sections.css', './wiki-reference.css'],
})
export class WikiDialogComponent {
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly i18n = inject(TranslateService);
  private readonly assets = inject(AssetManifestService);

  readonly initialSection = input<WikiSectionId>('start');
  readonly initialJob = input<WikiJobKey>(JobId.Swordsman);
  readonly initialVisit = input<WikiVisit>();
  readonly canOpenCharacter = input(false);
  readonly availableNpcIds = input<ReadonlySet<string>>();
  readonly npcServiceRequested = output<NpcShortcutRequest>();
  readonly canReturn = input(false);
  readonly returnCharacterJob = input<JobId>();
  readonly characterJob = output<JobId>();
  readonly selectedJob = signal<WikiJobKey>(JobId.Swordsman);
  protected readonly isJobChapter = jobChapters.has.bind(jobChapters);
  protected readonly groups = chapterGroups;
  protected readonly currentJobId = computed(() => {
    const job = this.selectedJob();
    return job === 'dancer' ? JobId.Bard : job;
  });
  protected readonly showResults = signal(true);
  protected readonly resultLimit = signal(40);
  protected readonly selectedHit = signal<WikiSearchEntry | null>(null);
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
  protected readonly stageText = stageTranslationKey;
  protected readonly presentation = WIKI_PRESENTATION;
  private readonly detail = viewChild<ElementRef<HTMLElement>>('detail');
  private readonly jobCountArgs = {
    0: this.data.firstJobs.filter(({ tier }) => tier !== 'extended').reduce((count, job) =>
      count + 1 + this.data.secondJobsOf(job.id).reduce((sum, promotion) => sum + (promotion.femaleNameKey ? 2 : 1), 0), 0),
  };
  private readonly expandedContent = inject(ExpandedContentSetting);
  protected readonly wikiStages = computed(() => {
    const expanded = this.expandedContent.enabled();
    return listStages(expanded).filter(({ season }) => !season)
      .map(stage => getWorldEntryForStage(stage.id, expanded)?.gate ?? stage);
  });

  /** 依關卡指定的前置 ID 顯示解鎖條件，與圖鑑排列無關。 */
  protected previousWikiStage(stage: StageDefinition): StageDefinition | undefined {
    return stage.prerequisiteStageId
      ? getStageById(stage.prerequisiteStageId, this.expandedContent.enabled())
      : undefined;
  }

  /** 原作 start 章節（Cómo se juega）的步驟卡（icon + 標題 key + 說明 key）。 */
  readonly startCards = [    { icon: '🏰', title: 'wiki.guide.thePlaza', desc: 'wiki.guide.pronteraIsYourBaseTalkToTheNpcsSpendStatsAndT' },
    { icon: '🗺️', title: 'wiki.guide.theExpedition', desc: 'wiki.guide.theExpeditionCaptainSendsYouToAStageEveryRunS' },
    { icon: '⚔️', title: 'wiki.guide.survive', desc: 'wiki.guide.youOnlyMoveYourBasicAttackAndSkillsFireOnThei' },
    { icon: '💎', title: 'wiki.guide.levelUp', desc: 'wiki.guide.monstersDropExpGemsEveryRunLevelYouPickOneOf3' },
    { icon: '🎁', title: 'wiki.guide.chests', desc: 'wiki.guide.elitesDropChestsOpeningThemCostsZenyAndGrants' },
    { icon: '👑', title: 'wiki.guide.bossesAndMvp', desc: 'wiki.guide.miniBossesArriveOnScheduleAndTheMvpAtTheEndBe' },
    { icon: '📈', title: 'wiki.guide.progress', desc: 'wiki.guide.whenTheRunEndsYouKeepCharacterExpBaseLvAndJob' },
  ] as const;

  /** 每個本局等級（原作 main `En cada nivel de partida` 區塊，數值來自 @game/characters 常數）。 */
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
    return getMonster(id)?.name ?? getMonster(this.monsterSprite(id))?.name ?? id;
  }

  protected monsterSprite(id: string): string {
    // 王座版哥布靈王與普通版共用精靈。
    return getMonster(id)?.sprite ?? (id === 'goblin_king_t' ? 'goblin_king' : id);
  }

  protected petEggIcon(egg: number): string {
    return resolveAssetUrl(`items/${egg}.png`, this.assets.base());
  }

  /** 依寵物加成的數值單位格式化說明。 */
  protected petBonusText({ stat, value }: PetBonus): string {
    const key = PET_BONUS_KEYS[stat];
    if (percentPetBonuses.has(stat)) {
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

  /** 原作 `z9` 各關卡職業等級上限表（直接讀自 `@game/stages` `STAGES`，排除 `storyOnly`）。 */
  protected readonly stageJobCaps = this.data.stages.filter((stage) => Boolean(stage.jobCap) && !stage.storyOnly);
  protected readonly stageJobRank = stageJobRank;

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

  /** 原作 `z9` Base EXP 對數曲線圖（直接呼叫 `@game/characters` `baseExperienceToNext`）。 */
  protected readonly baseExpChart = computed<WikiChart>(() => ({
    xMax: 100,
    yMax: 9,
    yTicks: 3,
    showMarker: false,
    xLabel: this.i18n.translate('wiki.guide.baseLv'),
    yFormat: (tick) => {
      if (tick >= 6) return `${this.decimal(10 ** tick / 1e6, 0)}M`;
      if (tick >= 3) return `${this.decimal(10 ** tick / 1e3, 0)}k`;
      return this.decimal(10 ** tick, 0);
    },
    series: [
      {
        label: 'wiki.guide.expToNextLevelLogScale',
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

  /** 原作 plaza 章節（La plaza de Prontera）的 NPC 列表（對齊 @game/stages 的 PLAZA_NPCS）。 */
  readonly plazaNpcs = [
    { sprite: 'npc_knight', name: 'wiki.guide.expeditionCaptain', desc: 'wiki.guide.pickAStageAndDifficultyAndHeadOutAMarksANewly' },
    { sprite: 'npc_vendor', name: 'wiki.guide.oreMerchant', desc: 'wiki.guide.buysYourGearAndCardsForKafraPointsAndSellsRef' },
    { sprite: 'npc_weapons', name: 'wiki.guide.weaponDealer', desc: 'wiki.guide.sellsTheStartingWeaponsFor60KafraPointsTheOne' },
    { sprite: 'npc_smith', name: 'wiki.guide.hollgrehennTheBlacksmith', desc: 'wiki.guide.smithServices' },
    { sprite: 'npc_minister', name: 'wiki.guide.chroniclerOfDeeds', desc: 'wiki.guide.recordsAccountAchievementsAndWithTheirPointsS' },
    { sprite: 'npc_petkeeper', name: 'wiki.guide.petKeeper', desc: 'wiki.guide.sellsYourPetsAccessoriesAndEvolvesThem' },
    { sprite: 'npc_kafra', name: 'wiki.guide.presetKafra', desc: 'wiki.guide.saves3PresetsPerCharacterWithTheirStatsTalent' },
    { sprite: 'npc_stylist', name: 'wiki.guide.stylist', desc: 'wiki.guide.changesHairstyleHairColourAndClothingDyeForFr' },
    { sprite: 'npc_librarian', name: 'wiki.guide.librarian', desc: 'wiki.guide.meThisWiki' },
    { sprite: 'npc_tower', name: 'wiki.guide.towerGuardian', desc: 'wiki.guide.theEndlessTowerGateEndlessWaves' },
    { sprite: 'npc_postman', name: 'npc.names.postman', desc: 'wiki.atlas.postmanDesc' },
    { sprite: 'poring', name: 'npc.names.trainingGround', desc: 'wiki.atlas.trainingDesc' },
  ] as const;

  /** 初始化百科視窗，返回時恢復原查詢與內容區位置。 */
  constructor() {
    effect(() => {
      const visit = this.initialVisit();
      this.activeSection.set(visit?.section ?? this.initialSection());
      this.selectedJob.set(visit?.job ?? this.initialJob());
      if (!visit) return;
      this.searchQuery.set(visit.query);
      this.selectedHit.set(visit.hit ?? null);
      this.showResults.set(!visit.hit);
      afterNextRender(() => {
        const detail = this.detail()?.nativeElement;
        if (!detail) return;
        if (visit.hit) this.focusEntry(visit.hit, 'start', visit.scrollTop);
        else detail.scrollTop = visit.scrollTop;
        if (visit.focusCalculator) detail.querySelector<HTMLElement>('[data-wiki-calculator]')?.focus({ preventScroll: true });
      }, { injector: this.injector });
    });
  }

  readonly visibleSections = computed(() =>
    filterWikiSections(this.searchQuery(), (k) => this.i18n.translate(k)),
  );

  protected readonly allSections = WIKI_SECTIONS;
  /** 只在輸入搜尋字後才建立跨章節索引。 */
  private searchIndex: { readonly expanded: boolean; readonly rows: readonly WikiSearchEntry[] } | undefined;
  protected readonly searchResults = computed(() => {
    const query = this.searchQuery();
    if (!query.trim()) return [];
    const expanded = this.expandedContent.enabled();
    if (this.searchIndex?.expanded !== expanded) {
      this.searchIndex = { expanded, rows: buildWikiSearchIndex(expanded) };
    }
    return [
      ...searchWikiEntries(this.searchIndex.rows, query, key => this.i18n.translate(key), Number.POSITIVE_INFINITY),
      ...this.visibleSections().map(({ id, titleKey }) => ({ section: id, nameKey: titleKey, title: this.sectionTitle(id) })),
    ];
  });

  protected readonly activeChapterMatches = computed(() =>
    this.visibleSections().some(section => section.id === this.activeSection()),
  );

  /** 章內搜尋可命中跨章索引未收錄的欄位，由章節自行判斷是否有結果。 */
  protected readonly displayedSection = computed(() => {
    const section = this.activeSection();
    if (!this.showResults() || !this.searchQuery().trim()) return section;
    switch (section) {
      case 'equip':
      case 'collection':
      case 'cards':
      case 'monsters':
      case 'events':
        return section;
      default:
        return this.visibleSections().length || this.searchResults().length ? section : null;
    }
  });

  /** 依章節定位職業頁的對應段落，其他章節回到開頭。 */
  protected openSelected(id: string): void {
    const section = WIKI_SECTIONS.find(entry => entry.id === id);
    if (!section) return;
    this.selectedHit.set(null);
    this.showResults.set(false);
    this.activeSection.set(section.id);
    afterNextRender(() => {
      const detail = this.detail()?.nativeElement;
      if (!detail) return;
      detail.scrollTop = 0;
      if (jobChapters.has(section.id) && section.id !== 'jobs') {
        this.focusEntry({ section: section.id, nameKey: section.titleKey });
      }
    }, { injector: this.injector });
  }

  /** 選取搜尋結果，保留查詢並定位可聚焦的條目。 */
  protected openResult(hit: WikiSearchEntry): void {
    this.selectedHit.set(hit);
    this.showResults.set(false);
    if (hit.jobKey) this.selectedJob.set(hit.jobKey);
    this.activeSection.set(hit.section);
    afterNextRender(() => this.focusEntry(hit, 'start'), { injector: this.injector });
  }

  /** 展開所有摺疊層並聚焦條目。搜尋定位整張卡片，讓展開的說明跟著進入可視區。 */
  private focusEntry(hit: WikiSearchEntry, block: ScrollLogicalPosition = 'nearest', restoredScrollTop?: number): void {
    const detail = this.detail()?.nativeElement;
    const entry = hit.entryId && [...detail?.querySelectorAll<HTMLElement>('[data-wiki-entry]') ?? []]
      .find(item => item.dataset['wikiEntry']?.split(' ').some(id => id === hit.entryId));
    const target = entry || detail?.querySelector<HTMLElement>(
      hit.section === 'skills' || hit.section === 'talents' ? `[data-wiki-jump="${hit.section}"]` :
        '[data-wiki-job-heading], .wk-banner',
    );
    if (!target) return;
    let parent = target as HTMLElement | null;
    while (parent && parent !== detail) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
      parent = parent.parentElement;
    }
    const focus = target instanceof HTMLDetailsElement ? target.querySelector('summary') ?? target : target;
    if (!focus.matches('summary, [tabindex]')) focus.tabIndex = -1;
    focus.focus({ preventScroll: true });
    if (block === 'start' && detail?.offsetHeight && entry) {
      detail.style.removeProperty('--wk-result-tail');
      const viewport = detail.getBoundingClientRect();
      const scale = viewport.height / detail.offsetHeight;
      const entryTop = detail.scrollTop + (entry.getBoundingClientRect().top - viewport.top) / scale;
      const scrollTop = Math.max(0, entryTop - 8);
      // 命中條目後方的內容可能短於可視區。只補足讓該條目對齊頂端的捲動空間。
      const tail = Math.max(0, Math.ceil(scrollTop + detail.clientHeight - detail.scrollHeight));
      detail.style.setProperty('--wk-result-tail', `${tail}px`);
      const destination = restoredScrollTop ?? scrollTop;
      detail.scrollTop = destination;
      // 若捲動被舊範圍夾限，等補白完成一次繪製後再定位。
      if (detail.scrollTop + 1 < destination) {
        const selection = this.selectedHit();
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (detail.isConnected && this.selectedHit() === selection) detail.scrollTop = destination;
          });
        });
      }
    } else if (detail && restoredScrollTop !== undefined) {
      detail.scrollTop = restoredScrollTop;
    } else {
      target.scrollIntoView?.({ block, inline: 'nearest', behavior: 'instant' });
    }
  }

  /** 擷取目前章節與可還原的捲動位置。 */
  readonly visit = (): WikiVisit => ({
    section: this.activeSection(), job: this.selectedJob(), query: this.searchQuery(),
    scrollTop: this.detail()?.nativeElement.scrollTop ?? 0, hit: this.selectedHit() ?? undefined,
  });

  /** 從百科以目前職業開啟獨立試算路由。 */
  protected openCalculator(job: JobId): void {
    const wikiReturn: WikiReturn = {
      url: this.router.url,
      visit: { ...this.visit(), focusCalculator: true },
      characterJob: this.returnCharacterJob(),
    };
    void this.router.navigate(['/talents'], { queryParams: { job }, state: { wikiReturn } });
  }

  /** 回傳目前語系使用的章節名稱。 */
  sectionTitle(id: WikiSectionId): string {
    const sec = WIKI_SECTIONS.find((s) => s.id === id);
    if (!sec) return id;
    const locale = this.i18n.locale();
    if (sec.localizedTitles?.[locale]) return sec.localizedTitles[locale];
    return this.i18n.translate(sec.titleKey);
  }

  /** 更新查詢並重設頁面上的結果清單。 */
  onSearchInput(event: Event): void {
    this.selectedHit.set(null);
    this.showResults.set(true);
    this.resultLimit.set(40);
    this.searchQuery.set((event.target as HTMLInputElement | null)?.value ?? '');
  }
}
