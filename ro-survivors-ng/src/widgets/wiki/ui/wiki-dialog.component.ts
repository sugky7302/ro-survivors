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
import { getStageById, listStages, stageJobRank, stageTranslationKey, type StageDefinition } from '@entities/stage';
import { TALENT_POINTS_PER_ROW } from '@entities/talent';
import { PET_ACCESSORY_MULTIPLIER, PET_ACCESSORY_PRICE, PET_EGG_DROP_CHANCE, PET_EVOLUTION_KILLS, PET_INTIMACY_TIERS, type PetBonus } from '@entities/pet';
import { ExpandedContentSetting } from '@features/settings';
import { AssetManifestService, resolveAssetUrl, resolveStageBannerUrl } from '@shared/lib/assets';
import { formatLocale, TranslatePipe, TranslateService } from '@shared/lib/i18n';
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
  str: 'wiki.guide.label0Str',
  agi: 'wiki.guide.label0Agi',
  vit: 'wiki.guide.label0Vit',
  int: 'wiki.guide.label0Int',
  dex: 'wiki.guide.label0Dex',
  luk: 'wiki.guide.label0Luk',
  critChance: 'wiki.guide.label0DeCritico',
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
  'critChance', 'damageMult', 'flee', 'damageReduction', 'maxHpPct', 'potionMult', 'speedMult',
]);

/** 顯示百科索引及各章節的查詢內容。 */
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
      [windowTitle]="'wiki.guide.pronteraLibrarian' | translate"
    >
      <div class="wiki-body">
        <aside class="wk-side">
          <input
            type="search"
            class="wk-search"
            autocomplete="off"
            spellcheck="false"
            [placeholder]="'wiki.guide.searchTheWiki' | translate"
            [value]="searchQuery()"
            (input)="onSearchInput($event)"
          />
          <nav class="wk-nav" [attr.aria-label]="'wiki.guide.wiki' | translate">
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
                          <i class="quality-swatch" [attr.data-quality]="rarity.index"></i>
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
                <button type="button" class="wk-jump" (click)="activeSection.set('stats')">
                  {{ 'wiki.guide.stats' | translate }} →
                </button>
                <button type="button" class="wk-jump" (click)="activeSection.set('gear')">
                  {{ 'wiki.guide.refine' | translate }} →
                </button>
                <button type="button" class="wk-jump" (click)="activeSection.set('jewels')">
                  {{ 'wiki.guide.jeweler' | translate }} →
                </button>
                <button type="button" class="wk-jump" (click)="activeSection.set('stages')">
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
                <p class="wk-p">{{ 'wiki.guide.asA2ndJobOnlyOneOfItsThreeBranchesCanReceiveP' | translate }}</p>
                <a class="ro-btn wk-link" routerLink="/talents" (click)="closed.emit()">🌳 {{ 'wiki.guide.browseEveryTalentTree' | translate }}</a>
                <div class="wk-tip info">{{ 'wiki.guide.youCanResetTalentsFromTheCharacterPanel' | translate }}</div>
              </section>
            }

            @case ('gear') {
              <ro-wiki-loot section="gear" />
            }

            @case ('equip') {
              <ro-wiki-reference section="equip" [searchQuery]="searchQuery()" />
            }

            @case ('collection') {
              <ro-wiki-reference section="collection" [searchQuery]="searchQuery()" />
            }

            @case ('cards') {
              <ro-wiki-reference section="cards" [searchQuery]="searchQuery()" />
            }

            @case ('jewels') {
              <section class="stg-sec wk-box" id="wk-jewels-sockets">
                <h4 class="box-title">{{ 'wiki.guide.sockets' | translate }}</h4>
                <p class="wk-p" [innerHTML]="'wiki.guide.gearFromTier3StagesHasOneJewelSocketBesidesIt' | translate: jewelArgs"></p>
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
                <h4 class="box-title">{{ 'wiki.guide.whereTheyComeFrom' | translate }}</h4>
                <p class="wk-p">{{ 'wiki.guide.everyBossAndMiniBossInATier3StageDropsAnEmera' | translate: jewelEasyArgs }}</p>
              </section>
              <section class="stg-sec wk-box" id="wk-jewels-npc">
                <h4 class="box-title">{{ 'wiki.guide.jeweler' | translate }}</h4>
                <p class="wk-p">{{ 'wiki.guide.inThePronteraPlazaThreeTabsBreakEachJewelGive' | translate: jewelNpcArgs() }}</p>
                <p class="wk-p">{{ 'wiki.guide.jewelsBelongToTheAccountInTheirOwnBagAndCanTB' | translate }}</p>
              </section>
            }

            @case ('stages') {
              <section class="stg-sec wk-box wk-stage-intro">
                <h4 class="box-title">{{ 'wiki.guide.requirements' | translate }}</h4>
                <p class="wk-p" [innerHTML]="'wiki.guide.toEnterAStageYouNeedToHaveBeatenThePreviousMv' | translate"></p>
                <div class="wk-tip info">{{ 'wiki.guide.runsAlwaysStartAtRunLevel1SoInHigherStagesMon' | translate }}</div>
                <div class="wk-tip info">{{ 'wiki.guide.inNormalStagesAllOfTheirMonstersShowUpFromThe' | translate }}</div>
              </section>
              <div class="wk-stages">
                @for (stage of wikiStages(); track stage.id; let index = $index) {
                  <article class="wk-stage" [attr.data-stage]="stage.id" [class.soon]="!stage.map" [style.background-image]="bannerArt(stage.id)">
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
                        @let previous = previousWikiStage(stage, index);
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
              </section>
              <section class="stg-sec wk-box">
                <h4 class="box-title">{{ 'wiki.guide.everyPetLoyalBonusNoAccessory' | translate }}</h4>
                <div class="wk-pets">
                  @for (pet of wikiPets; track pet.id) {
                    <div class="wk-pet" [class.evo]="pet.from">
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
                此單機章節已收錄於普隆德拉圖書館員百科索引中，詳細數值公式與裝備／卡片／寶石／關卡對照表可於左側章節與搜尋欄交互查閱。
              </p>
            }
          }
        </section>
      </div>

      <div roWindowFooter class="btn-row pad">
        <span class="spacer"></span>
        <button type="button" roButton (click)="closed.emit()">
          {{ 'wiki.guide.close' | translate }}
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
  protected readonly stageText = stageTranslationKey;
  protected readonly presentation = WIKI_PRESENTATION;
  private readonly detail = viewChild<ElementRef<HTMLElement>>('detail');
  private readonly jobCountArgs = {
    0: this.data.firstJobs.filter(({ tier }) => tier !== 'extended').reduce((count, job) =>
      count + 1 + this.data.secondJobsOf(job.id).reduce((sum, promotion) => sum + (promotion.femaleNameKey ? 2 : 1), 0), 0),
  };
  private readonly expandedContent = inject(ExpandedContentSetting);
  protected readonly wikiStages = computed(() => listStages(this.expandedContent.enabled()).filter(({ season }) => !season));

  protected previousWikiStage(stage: StageDefinition, index: number): StageDefinition | undefined {
    return stage.prerequisiteStageId
      ? getStageById(stage.prerequisiteStageId, this.expandedContent.enabled())
      : this.wikiStages()[index - 1];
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

  /** 原作 `z9` 各關卡職業等級上限表（直接讀自 `@entities/stage` `STAGES`，排除 `storyOnly`）。 */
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

  /** 原作 `z9` Base EXP 對數曲線圖（直接呼叫 `@entities/character` `baseExperienceToNext`）。 */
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

  /** 原作 `oK` 五色寶石的名稱 key。 */
  protected readonly jewelNameKeys: Readonly<Record<JewelColor, string>> = {
    g: 'wiki.guide.emerald',
    r: 'wiki.guide.ruby',
    y: 'wiki.guide.citrine',
    o: 'wiki.guide.topaz',
    b: 'wiki.guide.aquamarine',
  };

  protected readonly jewelDescKeys: Readonly<Record<JewelColor, string>> = {
    g: 'wiki.guide.anyPieceStrAgiVitIntDexOrLuk',
    r: 'wiki.guide.weaponAndShieldDamageOfOneSkillOfYourJobOrOfT',
    y: 'wiki.guide.accessoryOneUtilityForASkillOfYourJobChosenAm',
    o: 'wiki.guide.headgearAllThreePartsCritHasteAreaOrCritDamag',
    b: 'wiki.guide.armourGarmentAndShoesMaxHpRegenerationOrDamag',
  };

  /** 原作 `oK` Joyero 動態參數（粉塵分解、打造費用與品質機率皆取自 `@entities/jewel`）。 */
  protected readonly jewelNpcArgs = computed(() => {
    const locale = formatLocale(this.i18n.locale(), 'interface');
    const rarityName = (index: number) => this.i18n.translate(`wiki.rarity.${index}`);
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
    { sprite: 'npc_knight', name: 'wiki.guide.expeditionCaptain', desc: 'wiki.guide.pickAStageAndDifficultyAndHeadOutAMarksANewly' },
    { sprite: 'npc_vendor', name: 'wiki.guide.oreMerchant', desc: 'wiki.guide.buysYourGearAndCardsForKafraPointsAndSellsRef' },
    { sprite: 'npc_weapons', name: 'wiki.guide.weaponDealer', desc: 'wiki.guide.sellsTheStartingWeaponsFor60KafraPointsTheOne' },
    { sprite: 'npc_smith', name: 'wiki.guide.hollgrehennTheBlacksmith', desc: 'wiki.guide.refinesGearUpTo10WithOresCarefulFrom5ItCanBre' },
    { sprite: 'npc_minister', name: 'wiki.guide.chroniclerOfDeeds', desc: 'wiki.guide.recordsAccountAchievementsAndWithTheirPointsS' },
    { sprite: 'npc_petkeeper', name: 'wiki.guide.petKeeper', desc: 'wiki.guide.sellsYourPetsAccessoriesAndEvolvesThem' },
    { sprite: 'npc_kafra', name: 'wiki.guide.presetKafra', desc: 'wiki.guide.saves3PresetsPerCharacterWithTheirStatsTalent' },
    { sprite: 'npc_stylist', name: 'wiki.guide.stylist', desc: 'wiki.guide.changesHairstyleHairColourAndClothingDyeForFr' },
    { sprite: 'npc_librarian', name: 'wiki.guide.librarian', desc: 'wiki.guide.meThisWiki' },
    { sprite: 'npc_lantern_girl', name: 'wiki.guide.festivalHost', desc: 'wiki.guide.takesYouToTheLanternFestivalTheSeasonalStageI' },
    { sprite: 'npc_jeweler', name: 'wiki.guide.jeweler', desc: 'wiki.guide.breaksJewelsIntoGemDustCraftsNewOnesAndSocket' },
    { sprite: 'npc_tower', name: 'wiki.guide.towerGuardian', desc: 'wiki.guide.theEndlessTowerGateEndlessWaves' },
  ] as const;

  /** 同步初始章節和細節區捲動位置。 */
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
