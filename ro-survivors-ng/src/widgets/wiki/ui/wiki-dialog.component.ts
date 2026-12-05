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
import { defToDamageReduction, getRefineMultiplier } from '@entities/item';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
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

@Component({
  selector: 'ro-wiki-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, RouterLink, TranslatePipe],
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
                    <p>{{ card.desc | translate }}</p>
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

            @case ('curves') {
              <h3>{{ sectionTitle('curves') }} · DEF → DR</h3>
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

            @case ('quality') {
              <h3>{{ 'Calidad' | translate }}</h3>
              <table class="wk-table">
                <thead>
                  <tr>
                    <th>{{ 'Calidad' | translate }}</th>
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
            }

            @case ('jobs') {
              <h3>{{ sectionTitle('jobs') }} (23)</h3>
              <p>
                <a class="wk-link" routerLink="/talents" (click)="closed.emit()">
                  {{ 'Árboles de talentos' | translate }} →
                </a>
              </p>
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
            }

            @case ('gear') {
              <h3>{{ 'Refinar' | translate }} (+1 ~ +10)</h3>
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
            }

            @case ('equip') {
              <h3>{{ 'Equipo' | translate }} ({{ filteredEquipment().length }} / {{ data.equipmentList.length }})</h3>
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
              <h3>{{ 'Cartas' | translate }} ({{ filteredCards().length }} / {{ data.cardList.length }})</h3>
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
              <h3>{{ 'Joyero' | translate }}</h3>
              <p class="muted">
                Tier 3 裝備 1 孔、Tier 3 聖物 2 孔。打造消耗 {{ data.jewelCraftDust }} Gem dust + {{ data.jewelCraftKafra }} Kafra；品質機率 {{ data.jewelCraftOdds.join('% / ') }}%。
              </p>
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
            }

            @case ('stages') {
              <h3>{{ 'Expediciones' | translate }} ({{ data.stages.length }})</h3>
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

            @case ('pets') {
              <h3>{{ 'Pets' | translate }} ({{ data.pets.length }})</h3>
              <div class="wk-scroll">
                @for (pet of data.pets; track pet.id) {
                  <div class="wk-item-row">
                    <b>{{ pet.id }}</b>
                    <span class="muted">Egg #{{ pet.egg }}</span>
                  </div>
                }
              </div>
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
    .wk-step { display: flex; gap: 8px; align-items: flex-start; margin: 8px 0; }
    .wk-step-icon { flex: none; font-size: 18px; }
    .wk-step b { font-size: 14px; }
    .wk-step p { margin: 2px 0 0; color: var(--ro-text, #24304f); }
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
  readonly statKeys = ['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const;

  /** 原作 start 章節（Cómo se juega）的步驟卡（icon + 標題 key + 說明 key）。 */
  readonly startCards = [
    { icon: '🏰', title: 'La plaza', desc: 'Prontera es tu base. Aquí hablas con los NPCs, repartes stats y talentos, equipas lo que has conseguido y quedas con otros jugadores.' },
    { icon: '🗺️', title: 'La expedición', desc: 'El Capitán de expediciones te lleva a un stage. Cada partida empieza a nivel 1 de partida, sin skills salvo el ataque básico.' },
    { icon: '⚔️', title: 'Sobrevivir', desc: 'Solo te mueves: el ataque básico y las skills se lanzan solos en cuanto están listos y tienen a alguien a su alcance.' },
    { icon: '💎', title: 'Subir de nivel', desc: 'Los monstruos sueltan gemas de EXP. Cada nivel de partida eliges una de 3 cartas: una skill nueva o una mejora de las que ya tienes.' },
    { icon: '🎁', title: 'Cofres', desc: 'Las élites sueltan cofres. Abrirlos cuesta zeny y te dan piezas de partida (pociones, elixires, bendiciones, platos y Artefactos).' },
    { icon: '👑', title: 'Jefes y MVP', desc: 'Los minijefes salen a su minuto y el MVP al final. Vencer al MVP abre el siguiente stage para ese personaje.' },
    { icon: '📈', title: 'Progreso', desc: 'Al acabar te llevas EXP de personaje (Base Lv y Job Lv), el equipo y las cartas que hayas cogido. Eso es lo que te hace más fuerte para el siguiente intento.' },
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
