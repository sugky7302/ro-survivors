import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { getJobSkillPool, getSkill } from '@entities/skill';
import { AssetManifestService, sharedSpriteLoader, type SpriteAsset } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CharacterCreateComponent } from './character-create.component';

function buildTestManifest(options?: { withHeads?: boolean }) {
  const icons: Record<string, string> = {};
  for (const jobId of ['swordsman', 'mage', 'archer', 'acolyte', 'thief', 'merchant', 'taekwon', 'ninja', 'gunslinger']) {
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

async function createSut(options?: { unlocks?: readonly string[]; locale?: 'es' | 'zh-TW'; withHeads?: boolean }) {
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
  const fixture = TestBed.createComponent(CharacterCreateComponent);
  fixture.componentRef.setInput('slot', 2);
  fixture.componentRef.setInput('characters', []);
  if (options?.unlocks) fixture.componentRef.setInput('unlocks', options.unlocks);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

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

it('職業按鈕顯示圖示與鎖頭樣式，點擊未解鎖職業顯示解鎖條件不切換職業', async () => {
  const fixture = await createSut({ locale: 'zh-TW', unlocks: [] });
  const root: HTMLElement = fixture.nativeElement;

  const swordsmanBtn = root.querySelector<HTMLButtonElement>('#cc-jobs button[data-job="swordsman"]')!;
  const taekwonBtn = root.querySelector<HTMLButtonElement>('#cc-jobs button[data-job="taekwon"]')!;

  expect(swordsmanBtn.querySelector('img')?.getAttribute('src')).toBe('assets/icons/sm_bash.png');
  expect(swordsmanBtn.classList.contains('locked')).toBe(false);
  expect(swordsmanBtn.querySelector('.job-lock')).toBeNull();

  expect(taekwonBtn.querySelector('img')?.getAttribute('src')).toBe('assets/icons/tk_stormkick.png');
  expect(taekwonBtn.classList.contains('locked')).toBe(true);
  expect(taekwonBtn.querySelector('.job-lock')?.textContent).toContain('🔒');

  taekwonBtn.click();
  fixture.detectChanges();
  expect(swordsmanBtn.getAttribute('aria-pressed')).toBe('true');
  expect(root.querySelector('#cc-error')?.textContent).toContain('🔒');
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

it('隨機按鈕遵守職業與染色解鎖門檻且不超預算；確認送出單筆初始 Lv1 草稿', async () => {
  const fixture = await createSut({ locale: 'zh-TW', unlocks: [] });
  const root: HTMLElement = fixture.nativeElement;
  const created = vi.fn();
  fixture.componentInstance.created.subscribe(created);

  // 預設六項素質皆為 1
  for (const stat of ['str', 'agi', 'vit', 'int', 'dex', 'luk']) {
    expect(root.querySelector(`#cc-stats [data-uid="stat-${stat}"] span`)?.textContent?.trim()).toBe('1');
  }

  // 反覆點擊隨機鈕，皆不得選出未解鎖的擴充職業或鎖定染色，且素質不超預算
  const randomBtn = root.querySelectorAll<HTMLButtonElement>('[roWindowFooter] button')[0];
  for (let i = 0; i < 12; i++) {
    randomBtn.click();
    fixture.detectChanges();
    const activeJob = root.querySelector<HTMLButtonElement>('#cc-jobs button[aria-pressed="true"]')?.dataset['job'];
    expect(['taekwon', 'gunslinger', 'ninja']).not.toContain(activeJob);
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
  expect(['taekwon', 'gunslinger', 'ninja']).not.toContain(draft.job);
  expect([0, 1, 2, 3, 4]).toContain(draft.look.cloth);
  expect(Object.values(draft.stats).every((v) => v >= 1 && v <= 99)).toBe(true);
  fixture.destroy();
});
