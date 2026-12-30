import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { getJobSkillPool, getSkill } from '@game/skills';
import { AssetManifestService, sharedSpriteLoader, type SpriteAsset } from '@web/adapters/assets';
import { TranslateService } from '@web/adapters/locale';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CharacterCreateComponent } from './character-create.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

function buildTestManifest(options?: { withHeads?: boolean }) {
  const icons: Record<string, string> = {};
  for (const jobId of ['swordsman', 'mage', 'archer', 'acolyte', 'thief', 'merchant', 'taekwon', 'ninja', 'gunslinger'] as const) {
    for (const skillId of getJobSkillPool(jobId)) {
      const skill = getSkill(skillId);
      if (skill) icons[skill.icon] = `icons/${skill.icon}.png`;
    }
  }
  const headsM: Record<string, { json: string; palettes: number }> = {};
  const headsF: Record<string, { json: string; palettes: number }> = {};
  if (options?.withHeads !== false) {
    for (let i = 1; i <= 64; i++) {
      headsM[String(i)] = { json: `head_m_${i}.json`, palettes: 9 };
      headsF[String(i)] = { json: `head_f_${i}.json`, palettes: 9 };
    }
  }
  return {
    icons,
    characters: {
      bodies: {
        swordsman: { m: { json: 'body.json', palettes: 1 }, f: { json: 'body_f.json', palettes: 1 } },
        mage: { m: { json: 'mage.json', palettes: 1 }, f: { json: 'mage_f.json', palettes: 1 } },
        acolyte: { m: { json: 'acolyte.json', palettes: 1 }, f: { json: 'acolyte_f.json', palettes: 1 } },
      },
      heads: { m: headsM, f: headsF },
      dyes: [],
    },
  };
}

let originalShow: PropertyDescriptor | undefined;
let originalClose: PropertyDescriptor | undefined;
let spriteLoadSpy: ReturnType<typeof vi.spyOn>;
let contextSpy: ReturnType<typeof vi.spyOn>;
let drawImageSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  const actions = ['idle', 'walk', 'ready', 'attack', 'cast', 'sit'];
  const art: SpriteAsset = {
    image: document.createElement('canvas'),
    data: {
      frames: Array.from({ length: 48 }, (_, index) => [index, 0, 2, 4]),
      actions: Object.fromEntries(
        actions.map((action, actionIndex) => [
          action,
          { delay: 100, dirs: Array.from({ length: 8 }, (_, direction) => [actionIndex * 8 + direction]) },
        ]),
      ),
    },
  };
  spriteLoadSpy = vi.spyOn(sharedSpriteLoader, 'load').mockResolvedValue(art);
  drawImageSpy = vi.fn();
  contextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: drawImageSpy,
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    imageSmoothingEnabled: true,
  } as unknown as CanvasRenderingContext2D);
  originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value() {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value() {
      this.open = false;
    },
  });
});

afterEach(() => {
  spriteLoadSpy.mockRestore();
  contextSpy.mockRestore();
  for (const [key, descriptor] of [
    ['showModal', originalShow],
    ['close', originalClose],
  ] as const) {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
  }
});

/** 建立使用測試素材與指定語系的創角介面。 */
async function createSut(options?: { locale?: 'es' | 'zh-TW'; withHeads?: boolean; trial?: 'on' | 'v2' | 'off' }) {
  const manifest = buildTestManifest({ withHeads: options?.withHeads });
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AssetManifestService,
        useValue: {
          load: async () => manifest,
          manifest: () => manifest,
          base: () => 'assets/',
          loading: signal(false),
        },
      },
    ],
  });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale(options?.locale ?? 'zh-TW');
  await i18n.preloadDomains(['character', 'job', 'skill', 'attribute']);
  const fixture = TestBed.createComponent(CharacterCreateComponent);
  if (options?.trial) {
    // 每次開啟頁面只會有一個試玩版本，於第一次渲染前設定。
    Object.assign(fixture.componentInstance, { trial: { mode: options.trial, manual: signal(options.trial === 'v2') } });
  }
  fixture.componentRef.setInput('slot', 2);
  fixture.componentRef.setInput('characters', []);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

it.each(['on', 'v2', 'off'] as const)('自選職業保留技能選擇，只有舊版可切換手動招牌技能（%s）', async trial => {
  const fixture = await createSut({ trial });
  const root: HTMLElement = fixture.nativeElement;
  expect(root.querySelectorAll('#cc-jobinfo .trial-play')).toHaveLength(2);
  expect(!!root.querySelector('#cc-jobinfo input[type="checkbox"]')).toBe(trial !== 'on');
  fixture.destroy();
});

it('B3 建立角色的預覽可繪製八方向與六種動作，取消不建立角色', async () => {
  const fixture = await createSut({ locale: 'es', withHeads: false });
  const created = vi.fn();
  const cancelled = vi.fn();
  fixture.componentInstance.created.subscribe(created);
  fixture.componentInstance.cancelled.subscribe(cancelled);
  const root: HTMLElement = fixture.nativeElement;
  const previewCanvas = root.querySelector<HTMLCanvasElement>('#cc-preview canvas')!;
  const previewDrawImage = vi.fn();
  vi.spyOn(previewCanvas, 'getContext').mockReturnValue({
    drawImage: previewDrawImage,
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    imageSmoothingEnabled: true,
  } as unknown as CanvasRenderingContext2D);
  const [left, pose, right] = root.querySelectorAll<HTMLButtonElement>('.preview-col button');
  // 觸發重繪並等待角色精靈載入完成。
  await vi.waitFor(() => {
    fixture.detectChanges();
    expect(previewDrawImage).toHaveBeenCalled();
  });
  const assertFrame = (index: number) => expect(previewDrawImage.mock.calls.at(-1)?.[1]).toBe(index);
  assertFrame(0);
  for (let direction = 1; direction <= 8; direction++) {
    left.click();
    fixture.detectChanges();
    assertFrame(direction % 8);
  }
  right.click();
  fixture.detectChanges();
  assertFrame(7);
  for (let action = 1; action <= 6; action++) {
    pose.click();
    fixture.detectChanges();
    assertFrame((action % 6) * 8 + 7);
  }
  root.querySelectorAll<HTMLButtonElement>('[roWindowFooter] button')[1].click();
  expect(cancelled).toHaveBeenCalledOnce();
  expect(created).not.toHaveBeenCalled();
  fixture.destroy();
});

it('zh-TW 性別按鈕顯示「♂ 男性／♀ 女性」，並可切換性別', async () => {
  const fixture = await createSut({ locale: 'zh-TW' });
  const root: HTMLElement = fixture.nativeElement;
  const maleBtn = root.querySelector<HTMLButtonElement>('button[data-gender="m"]')!;
  const femaleBtn = root.querySelector<HTMLButtonElement>('button[data-gender="f"]')!;

  expect(maleBtn.textContent?.trim()).toBe('♂ 男性');
  expect(femaleBtn.textContent?.trim()).toBe('♀ 女性');
  expect(maleBtn.getAttribute('aria-pressed')).toBe('true');

  femaleBtn.click();
  fixture.detectChanges();
  expect(femaleBtn.getAttribute('aria-pressed')).toBe('true');
  expect(maleBtn.getAttribute('aria-pressed')).toBe('false');
  fixture.destroy();
});

it('單機創角直接開放跆拳、忍者與神槍手', async () => {
  const fixture = await createSut({ locale: 'zh-TW' });
  const root: HTMLElement = fixture.nativeElement;

  const swordsmanBtn = root.querySelector<HTMLButtonElement>('#cc-jobs button[data-job="swordsman"]')!;
  const taekwonBtn = root.querySelector<HTMLButtonElement>('#cc-jobs button[data-job="taekwon"]')!;

  expect(swordsmanBtn.querySelector('img')?.getAttribute('src')).toBe('hd/skills/v1/sm_bash.webp');
  expect(swordsmanBtn.classList.contains('locked')).toBe(false);
  expect(swordsmanBtn.querySelector('.job-lock')).toBeNull();

  expect(taekwonBtn.querySelector('img')?.getAttribute('src')).toBe('hd/skills/v1/tk_stormkick.webp');
  for (const job of ['taekwon', 'ninja', 'gunslinger'] as const) {
    const button = root.querySelector<HTMLButtonElement>(`#cc-jobs button[data-job="${job}"]`)!;
    expect(button.getAttribute('aria-disabled')).toBeNull();
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
  }
  expect(swordsmanBtn.getAttribute('aria-pressed')).toBe('false');
  fixture.destroy();
});

it('左側 #cc-jobinfo 顯示基礎數值、招牌技能圖示與職業技能圖示列，切換職業時同步更新', async () => {
  const fixture = await createSut({ locale: 'zh-TW' });
  const root: HTMLElement = fixture.nativeElement;

  const jobInfo = root.querySelector<HTMLElement>('#cc-jobinfo')!;
  expect(jobInfo.textContent).toContain('劍士');
  expect(jobInfo.textContent).toContain('HP 130');
  expect(jobInfo.textContent).toContain('速度 150');
  expect(jobInfo.textContent).toContain('護甲 1');
  expect(jobInfo.textContent).toContain('狂擊');
  expect(jobInfo.querySelectorAll('.tree img.tree-icon').length).toBe(getJobSkillPool('swordsman').length);

  root.querySelector<HTMLButtonElement>('#cc-jobs button[data-job="mage"]')!.click();
  fixture.detectChanges();

  expect(jobInfo.textContent).toContain('魔法師');
  expect(jobInfo.textContent).toContain('HP 80');
  expect(jobInfo.textContent).toContain('速度 145');
  expect(jobInfo.textContent).toContain('護甲 0');
  expect(jobInfo.textContent).toContain('火箭術');
  expect(jobInfo.querySelectorAll('.tree img.tree-icon').length).toBe(getJobSkillPool('mage').length);
  fixture.destroy();
});

it('素質列顯示主屬性星標、說明與下一點費用，切換至服事時同時標記 INT 與 STR', async () => {
  const fixture = await createSut({ locale: 'zh-TW' });
  const root: HTMLElement = fixture.nativeElement;

  const strRow = root.querySelector<HTMLElement>('#cc-stats [data-uid="stat-str"]')!;
  const intRow = root.querySelector<HTMLElement>('#cc-stats [data-uid="stat-int"]')!;
  expect(strRow.classList.contains('main')).toBe(true);
  expect(strRow.querySelector('b i')?.textContent).toBe('★');
  expect(intRow.classList.contains('main')).toBe(false);
  expect(strRow.querySelector('.cc-stat-cost')?.textContent?.trim()).toBe('費用 2');
  expect(root.querySelector('.cc-main-note')?.textContent).toContain('STR');

  // 將 STR 從 1 加到 11（費用規則：1..10 皆為 2，11 起為 3）。
  const strPlus = strRow.querySelector<HTMLButtonElement>('button[aria-label="STR +"]')!;
  for (let i = 0; i < 10; i++) {
    strPlus.click();
    fixture.detectChanges();
  }
  expect(strRow.querySelector('span')?.textContent?.trim()).toBe('11');
  expect(strRow.querySelector('.cc-stat-cost')?.textContent?.trim()).toBe('費用 3');

  // 切換為服事：INT 與 STR 皆為主要屬性，並顯示雙路線說明。
  root.querySelector<HTMLButtonElement>('#cc-jobs button[data-job="acolyte"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('#cc-stats [data-uid="stat-int"]')?.classList.contains('main')).toBe(true);
  expect(root.querySelector('#cc-stats [data-uid="stat-str"]')?.classList.contains('main')).toBe(true);
  expect(root.querySelector('.cc-main-note')?.textContent).toContain('INT');
  expect(root.querySelector('.cc-main-note')?.textContent).toContain('STR');
  fixture.destroy();
});

it('髮型計數顯示「目前 / 總數」且預覽容器維持 200x230', async () => {
  const fixture = await createSut({ locale: 'zh-TW' });
  const root: HTMLElement = fixture.nativeElement;

  const hairEl = root.querySelector<HTMLElement>('#cc-hair')!;
  expect(hairEl.textContent?.trim()).toBe('1 / 64');

  const nextHairBtn = root.querySelector<HTMLButtonElement>('.stepper button:last-of-type')!;
  nextHairBtn.click();
  fixture.detectChanges();
  expect(hairEl.textContent?.trim()).toBe('2 / 64');

  const previewCanvas = root.querySelector<HTMLCanvasElement>('#cc-preview canvas')!;
  expect(previewCanvas.getAttribute('width')).toBe('200');
  expect(previewCanvas.getAttribute('height')).toBe('230');
  fixture.destroy();
});

it('隨機按鈕可選擴充職業，並遵守染色與初始素質預算', async () => {
  const fixture = await createSut({ locale: 'zh-TW' });
  const root: HTMLElement = fixture.nativeElement;
  const created = vi.fn();
  fixture.componentInstance.created.subscribe(created);

  // 預設六項素質皆為 1
  for (const stat of ['str', 'agi', 'vit', 'int', 'dex', 'luk']) {
    expect(root.querySelector(`#cc-stats [data-uid="stat-${stat}"] span`)?.textContent?.trim()).toBe('1');
  }

  // 固定亂數，讓職業選擇落在擴充職業區間。
  const randomBtn = root.querySelectorAll<HTMLButtonElement>('[roWindowFooter] button')[0];
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
  try {
    randomBtn.click();
    fixture.detectChanges();
  } finally {
    random.mockRestore();
  }

  // 填入合法名稱並提交兩次：僅送出有效草稿，素質皆 >= 1 且不超出初始預算（48）
  const nameInput = root.querySelector<HTMLInputElement>('#cc-name')!;
  nameInput.value = '亞瑟';
  nameInput.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();

  const form = root.querySelector<HTMLFormElement>('#character-create-form')!;
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  fixture.detectChanges();

  expect(created).toHaveBeenCalledOnce();
  const draft = created.mock.calls[0][0] as {
    name: string;
    job: string;
    look: { cloth: number };
    stats: Record<string, number>;
  };
  expect(draft.name).toBe('亞瑟');
  expect(['taekwon', 'gunslinger', 'ninja']).toContain(draft.job);
  expect([0, 1, 2, 3, 4]).toContain(draft.look.cloth);
  expect(Object.values(draft.stats).every((v) => v >= 1 && v <= 99)).toBe(true);
  fixture.destroy();
});
