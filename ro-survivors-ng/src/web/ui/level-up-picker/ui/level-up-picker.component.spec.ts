import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RUN_LEVEL_DAMAGE_PER_LEVEL, RUN_SKILL_SLOTS } from '@game/characters';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { OverlayService } from '@web/ui/controls';
import type { PickerView } from '../model/picker-view';
import { LevelUpPickerComponent } from './level-up-picker.component';

useLocaleFixtures();

/** 建立升級選單測試樣本。 */
function picker(): PickerView {
  return {
    source: 'level',
    level: 2,
    skillSlots: {
      jobRank: 1,
      basic: { id: 'atk_sword', nameKey: 'skill.picker.basicAttack', icon: 'basic_attack', level: 1 },
      learned: [],
    },
    choices: [
      { id: 'new:bash', titleKey: 'skill.bash.name', descriptionKey: 'skill.picker.newSkill', icon: 'sm_bash' },
      { id: 'up:magnum:damage', titleKey: 'skill.magnum.name', descriptionKey: 'skill.legacyN.nvN', badgeKey: 'skill.picker.upgrade', icon: 'sm_magnum', lines: ['+3% 傷害'] },
      { id: 'heal:potion', titleKey: 'skill.picker.meat', descriptionKey: 'battle.ui.restores50Hp', icon: '' },
    ],
    rerollsLeft: 0,
    banishesLeft: 0,
    focusesLeft: 0,
  };
}

/** 建立寶箱選項與道具格的測試樣本。 */
function chestPicker(): PickerView {
  return {
    ...picker(),
    source: 'chest',
    chestCost: 30,
    chestSlots: {
      capacity: 6,
      entries: [
        { slot: 'potion', state: 'empty', nameKey: 'battle.ui.potion' },
        { slot: 'elixir', state: 'empty', nameKey: 'battle.ui.elixir' },
        { slot: 'blessing', state: 'empty', nameKey: 'battle.ui.blessing' },
        { slot: 'dish', state: 'empty', nameKey: 'battle.ui.dish' },
        { slot: 'deity', state: 'empty', nameKey: 'battle.ui.artifact' },
        { slot: 'skill', state: 'locked', nameKey: 'battle.ui.deityChosenOnReachingLvN', nameArgs: { n: 20 } },
      ],
    },
    choices: [
      { id: 'run_item:p_dmg:0', titleKey: 'battle.dataLabel.damagePotionXf5a6e102', descriptionKey: 'potion', descriptionArgs: { value: 0.18 }, icon: '657', rarity: 0 },
      { id: 'run_item:b_reach:3', titleKey: 'battle.dataLabel.blessingOfReachX021001f9', descriptionKey: 'blessing', descriptionArgs: { value: 0.18 }, icon: '686', rarity: 3 },
      { id: 'run_item:d_vit:0', titleKey: 'battle.dataLabel.vitDishX026a8379', descriptionKey: 'dish', descriptionArgs: { value: 1 }, icon: '12207', rarity: 0 },
    ],
  };
}

/**
 * 建立選卡元件。
 * @param view 選卡資料
 * @param settle 是否先跑完出現動畫（false 時停在動畫期間，用來驗證誤觸防護）
 */
async function openPicker(view: PickerView = picker(), settle = true) {
  await TestBed.configureTestingModule({ imports: [LevelUpPickerComponent] }).compileComponents();
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  await i18n.preloadDomains(['skill', 'equipment', 'battle', 'hud']);
  // 出現動畫以 setTimeout 計時，用假計時器讓測試能精確停在動畫期間或直接跳過。
  vi.useFakeTimers();
  const fixture = TestBed.createComponent(LevelUpPickerComponent);
  fixture.componentRef.setInput('picker', view);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const textOf = (selector: string) => root.querySelector(selector)?.textContent?.trim();
  if (settle) finishReveal(fixture);
  return { fixture, root, textOf };
}

/** 讓出現動畫立刻播完，開放操作。 */
function finishReveal(fixture: { detectChanges: () => void }): void {
  vi.runAllTimers();
  fixture.detectChanges();
}

describe('LevelUpPickerComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each(['level', 'chest'] as const)('%s 選卡顯示品級名稱與標題色帶，優秀以上另有光暈', async (source) => {
    const view = source === 'chest' ? chestPicker() : picker();
    const ranks = [0, 1, 2, 3, 4, 5, 6];
    const choices = ranks.map((rarity) => ({
      ...view.choices[1]!, id: view.choices[1]!.id + ':' + rarity, rarity,
    }));
    const { root } = await openPicker({ ...view, choices });
    const slots = Array.from(root.querySelectorAll<HTMLElement>('.pk-slot'));
    expect(slots.map((slot) => Number(slot.dataset['quality']))).toEqual([0, 1, 2, 3, 4, 5, 5]);
    expect(slots.map((slot) => slot.querySelector('.pk-badge.quality-badge')?.textContent?.trim()))
      .toEqual(['普通', '優秀', '稀有', '史詩', '傳說', '遺物', '遺物']);
    expect(slots.every((slot) => slot.querySelector('.pk-title-band > .pk-name'))).toBe(true);
    expect(slots[0]?.querySelector('.pk-aura')).toBeNull();
    for (const slot of slots.slice(1)) {
      const aura = slot.querySelector<HTMLElement>('.pk-aura')!;
      expect(aura.getAttribute('aria-hidden')).toBe('true');
      expect(getComputedStyle(aura).pointerEvents).toBe('none');
    }
  });

  it('以全畫面深色對話框呈現升級標題、當前等級與每級成長', async () => {
    const { root, textOf } = await openPicker();
    const dialog = root.querySelector<HTMLElement>('#picker[role="dialog"][aria-modal="true"]')!;
    expect(dialog.getAttribute('aria-labelledby')).toBe('pk-title');
    expect(getComputedStyle(dialog).position).toBe('fixed');
    expect(getComputedStyle(dialog).inset).toBe('0px');
    expect(getComputedStyle(dialog, '::before').backgroundImage).toContain('radial-gradient');
    expect(textOf('#pk-title')).toBe('升級！');
    const damage = RUN_LEVEL_DAMAGE_PER_LEVEL * 100;
    expect(textOf('#pk-gain')).toBe(`▲ Lv 2：+${damage}% 傷害 · 每 2 級 +1% HP`);
    expect(textOf('#pk-sub')).toBe('選擇技能');
  });

  it('將普通攻擊與技能欄位分開計數，依職業階級顯示空格與強化副標', async () => {
    const view = picker();
    const { fixture, root, textOf } = await openPicker(view);
    const bar = root.querySelector('#lu-sockets')!;
    expect(bar.previousElementSibling).toBe(root.querySelector('.pk-head:has(#pk-sub)'));
    expect(bar.nextElementSibling).toBe(root.querySelector('#pk-cards'));
    expect(textOf('#lu-sockets > span')).toBe(`技能 0/${RUN_SKILL_SLOTS[1]}`);
    expect(root.querySelector('.skill-slot.basic img')?.getAttribute('src')).toBe('assets/icons/basic_attack.png');
    const emptySlots = () => Array.from(root.querySelectorAll('.skill-slot.empty'), (slot) => slot.textContent?.trim());
    expect(emptySlots()).toEqual(Array.from({ length: RUN_SKILL_SLOTS[1] }, () => '+'));

    const bash = { id: 'bash', nameKey: 'skill.bash.name', icon: 'sm_bash', level: 2 };
    fixture.componentRef.setInput('picker', {
      ...view, skillSlots: { jobRank: 1, basic: view.skillSlots?.basic, learned: [bash] },
    });
    fixture.detectChanges();
    expect(textOf('#lu-sockets > span')).toBe(`技能 1/${RUN_SKILL_SLOTS[1]}`);
    expect(root.querySelector('.skill-slot:not(.basic) img')?.getAttribute('alt')).toBe('狂擊');
    expect(emptySlots()).toHaveLength(RUN_SKILL_SLOTS[1] - 1);

    const learned = Array.from({ length: RUN_SKILL_SLOTS[2] }, (_, index) => ({
      id: `skill-${index}`, nameKey: 'skill.bash.name', icon: 'sm_bash', level: 2, isPassive: index === 0,
    }));
    fixture.componentRef.setInput('picker', { ...view, skillSlots: { jobRank: 2, learned } });
    fixture.detectChanges();
    expect(textOf('#lu-sockets > span')).toBe(`技能 ${RUN_SKILL_SLOTS[2]}/${RUN_SKILL_SLOTS[2]}`);
    expect(root.querySelectorAll('.skill-slot.empty')).toHaveLength(0);
    expect(root.querySelector('.skill-slot.passive img')?.getAttribute('src')).toBe('assets/icons/sm_bash.png');
    expect(textOf('.skill-slot .lvl')).toBe('2');
    expect(textOf('#pk-sub')).toBe('強化技能');
    expect(textOf('#lu-sockets > small')).toBe('欄位已滿：現在只能強化這些技能。');
  });

  it('開啟選卡後收到欄位資料時顯示技能 0/4 與五個格子', async () => {
    const view = picker();
    const { fixture, root, textOf } = await openPicker({ ...view, skillSlots: undefined });
    expect(root.querySelector('#lu-sockets')).toBeNull();
    expect(textOf('#pk-sub')).toBe('選擇技能');

    fixture.componentRef.setInput('picker', view);
    fixture.detectChanges();
    const row = root.querySelector<HTMLElement>('#lu-sockets')!;
    expect(row.textContent).toContain('技能 0/4');
    expect(getComputedStyle(row).display).toBe('flex');
    expect(row.querySelectorAll('.sockets > .skill-slot')).toHaveLength(5);
    expect(row.querySelectorAll('.skill-slot.basic img')).toHaveLength(1);
    expect(row.querySelectorAll('.skill-slot.empty')).toHaveLength(4);
  });

  it('以原作文字呈現技能標籤、英文名、類型、說明、按鍵與緞帶', async () => {
    const { root, textOf } = await openPicker();
    expect(root.querySelectorAll('#pk-cards > .pk-slot .pk-card')).toHaveLength(3);
    expect(Array.from(root.querySelectorAll('.pk-key'), (key) => key.textContent)).toEqual(['1', '2', '3']);
    expect(textOf('.pk-badge')).toBe('普通');
    expect(textOf('.pk-card-kind')).toBe('技能');
    expect(textOf('.pk-name')).toBe('狂擊');
    expect(textOf('.pk-sub')).toBe('(Bash) · 單體');
    expect(textOf('.pk-lines')).toBe('對最近的敵人施以強力一擊。傷害強化卡會讓它有機率暈眩敵人。');
    expect(textOf('.pk-ribbon')).toBe('新！');
    expect(root.querySelector('.pk-art img')?.getAttribute('src')).toBe('assets/icons/sm_bash.png');
    expect(textOf('.pk-slot:nth-child(2) .pk-lines')).toBe('+3% 傷害');
  });

  it('火焰箭、神聖重擊與撤退在五種語系共用英文原名', async () => {
    const names = [
      ['fire_arrow', 'fireArrow', 'Fire Arrow'],
      ['holy_smite', 'holySmite', 'Holy Smite'],
      ['retreat', 'retreat', 'Retreat'],
    ] as const;
    const choices = names.map(([id, key]) => ({
      id: 'new:' + id, titleKey: `skill.${key}.name`, descriptionKey: 'skill.picker.newSkill', icon: id,
    }));
    const { fixture, root } = await openPicker({ ...picker(), choices });
    const i18n = TestBed.inject(TranslateService);
    for (const locale of ['zh-TW', 'en', 'es', 'pt-BR', 'ja']) {
      await i18n.setLocale(locale);
      fixture.detectChanges();
      const cards = [...root.querySelectorAll('.pk-card')];
      for (const [index, [, key, english]] of names.entries()) {
        expect(i18n.translate(`skill.${key}.originalName`)).toBe(english);
        const title = cards[index].querySelector('.pk-name')!.textContent?.trim();
        const subtitle = cards[index].querySelector('.pk-sub')?.textContent;
        if (title !== english) expect(subtitle).toContain(`(${english})`);
      }
    }
  });

  it('五種語系的新學箭術卡使用更新後的共用技能說明', async () => {
    const bolts = [
      { id: 'firebolt', name: 'skill.firebolt.name' },
      { id: 'coldbolt', name: 'skill.coldbolt.name' },
      { id: 'lightning', name: 'skill.lightning.name' },
    ];
    const choices = bolts.map(({ id, name }) => ({
      id: 'new:' + id, titleKey: name, descriptionKey: 'skill.picker.newSkill', icon: id,
    }));
    const { fixture, root } = await openPicker({ ...picker(), choices });
    const i18n = TestBed.inject(TranslateService);
    for (const locale of ['zh-TW', 'en', 'es', 'pt-BR', 'ja']) {
      await i18n.setLocale(locale);
      fixture.detectChanges();
      const descriptions = Array.from(root.querySelectorAll('#pk-cards .pk-lines > span'),
        (node) => node.textContent?.trim());
      expect(descriptions).toHaveLength(bolts.length);
      for (const [index, { id }] of bolts.entries()) {
        const key = 'skill.' + id + '.tooltipDescription';
        expect(descriptions[index]).toBe(i18n.translate(key));
        expect(descriptions[index]).not.toBe(key);
        expect(descriptions[index]).not.toMatch(/4|４/);
      }
    }
  });

  it('顯示選卡提示，接線後才允許啟用自動技能', async () => {
    const view = picker();
    const { fixture, root, textOf } = await openPicker(view);
    const enableAuto = vi.fn();
    fixture.componentInstance.autoSelectSkills.subscribe(enableAuto);
    const auto = root.querySelector<HTMLButtonElement>('#pk-bar .pk-auto')!;
    expect(textOf('#pk-hint')).toBe('選一張卡片（1–3）');
    expect(auto.textContent?.trim()).toBe('自動技能');
    expect(auto.disabled).toBe(true);
    auto.click();
    expect(enableAuto).not.toHaveBeenCalled();
    fixture.componentRef.setInput('picker', { ...view, canAutoSelectSkills: true });
    fixture.detectChanges();
    auto.click();
    expect(enableAuto).toHaveBeenCalledOnce();
  });

  it('隱藏未購買的次數，停用用完的次數，將專注及放逐送給指定卡片', async () => {
    const view = picker();
    const { fixture, root } = await openPicker(view);
    expect(root.querySelectorAll('.pk-acts, #pk-bar .pk-act:not(.pk-auto)')).toHaveLength(0);

    fixture.componentRef.setInput('picker', {
      ...view, rerollsLeft: 1, banishesLeft: 1, focusesLeft: 1,
      choices: [{ ...view.choices[0], focused: true }, ...view.choices.slice(1)],
      perkLimits: { reroll: 1, banish: 1, focus: 1 },
    });
    fixture.detectChanges();
    const reroll = vi.fn();
    const banish = vi.fn();
    const focus = vi.fn();
    fixture.componentInstance.reroll.subscribe(reroll);
    fixture.componentInstance.banish.subscribe(banish);
    fixture.componentInstance.focus.subscribe(focus);
    const button = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!;
    expect(button('.pk-slot:first-child .pk-acts button').disabled).toBe(true);
    expect(root.querySelector('.pk-slot:last-child .pk-acts')).toBeNull();
    button('#pk-bar .pk-act:not(.pk-auto)').click();
    button('.pk-slot:nth-child(2) .pk-acts button:first-child').click();
    button('.pk-slot:nth-child(2) .pk-acts button:last-child').click();
    expect(reroll).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledWith(1);
    expect(banish).toHaveBeenCalledWith(1);

    fixture.componentRef.setInput('picker', { ...view, perkLimits: { reroll: 1, banish: 1, focus: 1 } });
    fixture.detectChanges();
    expect(root.querySelectorAll('.pk-acts button:disabled, #pk-bar .pk-act:not(.pk-auto):disabled')).toHaveLength(5);
  });

  it('只在購買強化且卡片符合資格時，依原作順序顯示卡片操作與次數', async () => {
    const view = picker();
    const eligible = { ...view.choices[1], canReroll: true, canBanishUpgrade: true };
    const eligibleView: PickerView = {
      ...view,
      choices: [{ ...view.choices[0], canReroll: false, canBanishUpgrade: false }, eligible, view.choices[2]],
      rerollCardsLeft: 2, banishUpsLeft: 1, focusesLeft: 1, banishesLeft: 1,
      perkLimits: { reroll_card: 2, banish_up: 1 },
    };
    const { fixture, root } = await openPicker(eligibleView);
    const actions = (slot: number) => Array.from(root.querySelectorAll<HTMLButtonElement>(`.pk-slot:nth-child(${slot}) .pk-acts button`));
    expect(actions(1).map((button) => button.textContent?.trim())).toEqual(['專注 1', '放逐 1']);
    expect(actions(2).map((button) => button.textContent?.trim()))
      .toEqual(['重抽 2', '放逐強化 1', '專注 1', '放逐 1']);
    expect(actions(3)).toHaveLength(0);
    expect(actions(2)[0].title).toBe('重抽卡片：同一技能的不同強化。');
    expect(actions(2)[1].title).toBe('放逐強化：此強化本局不會再出現在這個技能上。');

    fixture.componentRef.setInput('picker', { ...eligibleView, perkLimits: { reroll_card: 0, banish_up: 0 } });
    fixture.detectChanges();
    expect(actions(2).map((button) => button.textContent?.trim())).toEqual(['專注 1', '放逐 1']);
  });

  it('已購買的操作用完時保留按鈕，顯示 0 並停用', async () => {
    const view = picker();
    const { fixture, root } = await openPicker({
      ...view,
      choices: [view.choices[0], { ...view.choices[1], canReroll: true, canBanishUpgrade: true }],
      rerollCardsLeft: 0, banishUpsLeft: 0,
      perkLimits: { reroll_card: 1, banish_up: 1 },
    });
    const disabledAction = vi.fn();
    fixture.componentInstance.rerollCard.subscribe(disabledAction);
    fixture.componentInstance.banishUpgrade.subscribe(disabledAction);

    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.pk-acts .pk-act')];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button.disabled).toBe(true);
      expect(button.querySelector('small')?.textContent).toBe('0');
      // 停用鈕改用固定暗底與灰字（深色模式可辨識），不再只靠低透明度。
      expect(getComputedStyle(button).opacity).toBe('0.8');
      expect(getComputedStyle(button.querySelector('small')!).backgroundColor).toBe('rgb(154, 166, 196)');
      button.click();
    }
    expect(disabledAction).not.toHaveBeenCalled();
  });

  it('傳出操作所在的卡片索引，且保護技能唯一剩下的強化', async () => {
    const view = picker();
    const locked = { ...view.choices[1], canReroll: true, canBanishUpgrade: true, noBanUp: true };
    const unlocked = { ...view.choices[1], id: 'up:bash:damage', canBanishUpgrade: true };
    const { fixture, root } = await openPicker({
      ...view,
      choices: [view.choices[0], locked, unlocked],
      rerollCardsLeft: 2, banishUpsLeft: 3,
    });
    const choose = vi.fn();
    const reroll = vi.fn();
    const banish = vi.fn();
    fixture.componentInstance.choose.subscribe(choose);
    fixture.componentInstance.rerollCard.subscribe(reroll);
    fixture.componentInstance.banishUpgrade.subscribe(banish);
    const [rerollButton, lockedBanish] = root.querySelectorAll<HTMLButtonElement>('.pk-slot:nth-child(2) .pk-acts button');
    expect(lockedBanish.title).toBe('這是此技能僅剩的強化。');
    expect(lockedBanish.disabled).toBe(true);
    expect(lockedBanish.querySelector('small')?.textContent).toBe('3');
    lockedBanish.click();
    expect(banish).not.toHaveBeenCalled();

    rerollButton.click();
    root.querySelector<HTMLButtonElement>('.pk-slot:nth-child(3) .pk-acts button')!.click();
    expect(reroll.mock.calls).toEqual([[1]]);
    expect(banish.mock.calls).toEqual([[2]]);
    expect(choose).not.toHaveBeenCalled();
  });

  it('寶箱單卡重抽使用原作的同欄位提示', async () => {
    const view = chestPicker();
    const { root } = await openPicker({
      ...view,
      choices: [{ ...view.choices[0], canReroll: true }, ...view.choices.slice(1)],
      rerollCardsLeft: 1,
    });
    const buttons = root.querySelectorAll<HTMLButtonElement>('.pk-acts button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].title).toBe('重抽卡片：同一欄位，不同抽選結果。');
  });

  it('依 1–3 選卡，忽略重複、組合鍵、範圍外與缺少的卡片', async () => {
    const view = picker();
    const { fixture } = await openPicker(view);
    const choose = vi.fn();
    fixture.componentInstance.choose.subscribe(choose);
    const press = (key: string, options?: KeyboardEventInit) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key, ...options }));
    };
    for (const key of ['1', '2', '3', '0', '4', 'a']) press(key);
    press('1', { ctrlKey: true });
    press('2', { repeat: true });
    fixture.componentRef.setInput('picker', { ...view, choices: view.choices.slice(0, 1) });
    fixture.detectChanges();
    press('3');
    expect(choose.mock.calls).toEqual([[0], [1], [2]]);
  });

  it('寶箱共用全畫面遮罩，顯示實際費用並支援免費寶箱', async () => {
    const view = chestPicker();
    const { fixture, root, textOf } = await openPicker(view);
    const dialog = root.querySelector<HTMLElement>('#picker')!;
    const overlay = getComputedStyle(dialog);
    expect(overlay.position).toBe('fixed');
    expect(overlay.inset).toBe('0px');
    expect(getComputedStyle(dialog, '::before').backgroundImage).toContain('radial-gradient');
    expect(textOf('#pk-title')).toBe('寶箱');
    expect(textOf('#pk-sub')).toBe('選擇一件裝備 · −30 金幣');
    expect(root.querySelector('#pk-gain, #lu-sockets .skill-slot')).toBeNull();
    fixture.componentRef.setInput('picker', { ...view, chestCost: 0 });
    fixture.detectChanges();
    expect(textOf('#pk-sub')).toBe('選擇一件裝備 · −0 金幣');
  });

  it('寶箱欄位區分五個空格和鎖定格，更新後呈現持有圖示、精煉及塔的欄位數', async () => {
    const view = chestPicker();
    const { fixture, root, textOf } = await openPicker(view);
    const row = root.querySelector('#lu-sockets')!;
    expect(row.previousElementSibling).toBe(root.querySelector('.pk-head'));
    expect(row.nextElementSibling).toBe(root.querySelector('#pk-cards'));
    expect(textOf('#lu-sockets > span')).toBe('道具 0/6');
    expect(row.querySelectorAll('.run-slot')).toHaveLength(6);
    expect(row.querySelectorAll('.run-slot.empty:not(.locked)')).toHaveLength(5);
    expect(textOf('.run-slot.locked')).toBe('🔒');
    expect(row.querySelector('.locked')?.getAttribute('title')).toBe('神祇：達到 Lv 20 時選擇');

    const entries = view.chestSlots!.entries.map((slot) => {
      if (slot.slot === 'potion') {
        return { ...slot, state: 'filled' as const, itemId: 'p_dmg', nameKey: 'battle.dataLabel.damagePotionXf5a6e102', icon: '657', quality: 1, level: 0, values: [0.18] };
      }
      return slot.slot === 'skill' ? { ...slot, state: 'pending' as const, nameKey: 'skill.picker.chooseDeity' } : slot;
    });
    fixture.componentRef.setInput('picker', { ...view, chestSlots: { capacity: 6, entries } });
    fixture.detectChanges();
    expect(textOf('#lu-sockets > span')).toBe('道具 1/6');
    expect(row.querySelector('.run-slot img')?.getAttribute('src')).toBe('assets/runitems/p_dmg.png');
    expect(textOf('.run-refine')).toBe('+0');
    expect(textOf('.run-slot.pending')).toBe('!');
    expect(textOf('.pk-slot:first-child .pk-name')).toBe('傷害藥水 +1');
    expect(textOf('.pk-slot:first-child .delta-label')).toBe('傷害');
    expect(textOf('.pk-slot:first-child .delta-amount')).toBe('+18%');
    expect(textOf('.pk-slot:first-child .delta-after')).toBe('（18% → 36%）');
    expect(root.querySelector('.pk-slot:first-child .pk-ribbon')).toBeNull();

    fixture.componentRef.setInput('picker', {
      ...view, chestSlots: {
        capacity: 5,
        entries: entries.map((slot) => slot.slot === 'skill' ? { ...slot, state: 'hidden' } : slot),
      },
    });
    fixture.detectChanges();
    expect(textOf('#lu-sockets > span')).toBe('道具 1/5');
    expect(row.querySelectorAll('.run-slot')).toHaveLength(5);
  });

  it('繁中神祇卡顯示技能說明和置中效果列，舊選單標題不進入卡面', async () => {
    const { fixture, root } = await openPicker({
      ...picker(), source: 'deity', deityRankInterval: 10, choices: [],
    });
    const ids = ['coldbolt', 'fire_wall', 'thunderstorm', 'firebolt', 'atk_rod'];
    fixture.componentRef.setInput('picker', {
      ...picker(), source: 'deity', deityRankInterval: 10,
      choices: ids.map((id) => ({
        id: 'deity:' + id, titleKey: id, descriptionKey: 'skill.picker.chooseDeity',
        descriptionArgs: { n: 4 }, icon: '', rarity: 4, badgeKey: 'skill.picker.deity',
        effectRows: [{ label: '傷害', amount: '+15%', after: '+15%' }],
      })),
    });
    fixture.detectChanges();

    expect(root.querySelector('#pk-sub')?.textContent).toContain('每升 10 級');
    const cards = [...root.querySelectorAll('.pk-slot')];
    expect(cards).toHaveLength(5);
    expect(cards[0].querySelector('.pk-lines')?.textContent).toContain('50% 機率');
    expect(cards[2].querySelector('.pk-lines')?.textContent).toContain('18% 的傷害');
    for (const card of cards) {
      expect(card.getAttribute('data-quality')).toBe('3');
      expect(card.querySelector('.pk-badge')?.textContent).toBe('史詩');
      expect(card.querySelector('.pk-card-kind')?.textContent).toBe('神祇');
      const detail = card.querySelector('.pk-lines')?.textContent?.trim();
      expect(detail).toMatch(/\p{Script=Han}/u);
      expect(detail).not.toMatch(/選擇你的神祇|Elige|Brasas|Frío/);
      expect(card.querySelector('.delta-after')?.textContent).toBe('（→ +15%）');
    }
  });

  it('寶箱卡片顯示原作稀有度顏色、類別及本次抽選值', async () => {
    const { root, textOf } = await openPicker(chestPicker());
    const cards = [...root.querySelectorAll<HTMLElement>('.pk-slot')];
    expect(cards).toHaveLength(3);
    expect(cards.map((card) => card.dataset['quality'])).toEqual(['0', '3', '0']);
    expect(cards.map((card) => card.querySelector('.pk-badge')?.textContent)).toEqual(['普通', '史詩', '普通']);
    expect(cards.map((card) => card.querySelector('.pk-sub')?.textContent)).toEqual(['藥水', '祝福', '料理']);
    expect(cards.map((card) => card.querySelector('.pk-art img')?.getAttribute('src')))
      .toEqual(['assets/runitems/p_dmg.png', 'assets/runitems/b_reach.png', 'assets/items/12207.png']);
    expect(textOf('.pk-name')).toBe('傷害藥水');
    expect(cards.map((card) => card.querySelector('.delta-label')?.textContent)).toEqual(['傷害', '近戰攻擊範圍', 'VIT']);
    expect(cards.map((card) => card.querySelector('.delta-amount')?.textContent)).toEqual(['+18%', '+18%', '+1']);
    expect(root.querySelectorAll('.delta-after')).toHaveLength(0);
    expect(cards.map((card) => card.querySelector('.pk-ribbon')?.textContent)).toEqual(['新！', '新！', '新！']);
  });

  it('寶箱提示只在已持有道具時顯示選取後的層數', async () => {
    const view = chestPicker();
    const { fixture, root } = await openPicker(view);
    const overlay = TestBed.inject(OverlayService);
    const card = root.querySelector('.pk-card')!;
    card.dispatchEvent(new FocusEvent('focus'));
    expect(overlay.tooltip()?.body?.rows).toEqual([]);

    fixture.componentRef.setInput('picker', {
      ...view,
      chestSlots: {
        capacity: 6,
        entries: [{ slot: 'potion', state: 'filled', itemId: 'p_dmg', nameKey: 'battle.ui.potion', values: [.1] }],
      },
    } satisfies PickerView);
    fixture.detectChanges();
    card.dispatchEvent(new FocusEvent('focus'));
    expect(overlay.tooltip()?.body?.rows).toEqual([{ label: '層數', value: '2' }]);
  });

  it.each([[0, 10], [1, 15], [2, 20], [3, 25], [4, 30]])(
    '傷害藥水品質 %i 的寶箱卡面顯示 +%i%%',
    async (rarity, percent) => {
      const view = chestPicker();
      const { root } = await openPicker({
        ...view,
        choices: [{
          ...view.choices[0]!, id: `run_item:p_dmg:${rarity}`, rarity,
          descriptionArgs: { value: percent / 100 },
        }],
      });
      const card = root.querySelector('.pk-slot');
      expect(card?.getAttribute('data-quality')).toBe(String(rarity));
      expect(card?.querySelector('.delta-amount')?.textContent).toBe(`+${percent}%`);
    },
  );

  it('記憶神器分三列顯示增加量與選取後總值，料理與新道具沿用相同版面', async () => {
    const view = chestPicker();
    const choices = [
      { id: 'run_item:g_memory:4', targetId: 'g_memory', titleKey: 'battle.dataLabel.artifactOfMemoryXead3d535',
        descriptionKey: 'deity', descriptionArgs: { value: 12 }, icon: '6600', rarity: 4 },
      { id: 'run_item:d_dex:2', titleKey: 'battle.dataLabel.dexDishXf3bd4fab', descriptionKey: 'dish',
        descriptionArgs: { value: 1 }, icon: '12205', rarity: 2 },
      view.choices[0],
    ];
    const slots = view.chestSlots!;
    const entries = slots.entries.map((slot) => slot.slot === 'deity'
      ? { ...slot, state: 'filled' as const, itemId: 'g_memory', values: [16] }
      : slot.slot === 'dish' ? { ...slot, state: 'filled' as const, itemId: 'd_dex', values: [2] } : slot);
    const { root } = await openPicker({ ...view, choices, chestSlots: { ...slots, entries } });
    const rows = [...root.querySelectorAll('.pk-slot .delta-row')];
    expect(rows.every((row) =>
      row.querySelector('.delta-main > .delta-label + .delta-amount') !== null &&
      row.querySelector('.delta-main .delta-after') === null,
    )).toBe(true);
    const copy = rows.map((row) => ['.delta-label', '.delta-amount', '.delta-after'].map(
      (selector) => row.querySelector(selector)?.textContent?.trim(),
    ));
    expect(copy).toEqual([
      ['DEX', '+1', '（2 → 3）'],
      ['貫穿機率', '+1%', '（2% → 3%）'],
      ['穿透後下一目標傷害', '+3%', '（4% → 7%）'],
      ['DEX', '+1', '（2 → 3）'],
      ['傷害', '+18%', undefined],
    ]);
  });

  it('技能卡共用效果列，新技能保留說明並直接顯示計數', async () => {
    const view = picker();
    const choices = [
      { ...view.choices[0], effectRows: [{ label: '目標數', amount: '1' }] },
      { ...view.choices[1], lines: undefined, effectRows: [{ label: '目標數', amount: '+1', current: '1', after: '2' }] },
      { id: 'passive_up:pushcart:2', titleKey: 'skill.pushcart.name', descriptionKey: 'skill.legacyN.nvN', icon: 'mc_pushcart',
        effectRows: [
          { label: '傷害', amount: '+5%', current: '+5%' },
          { label: '最大 HP', amount: '+15', current: '+15' },
        ] },
    ];
    const { root, textOf } = await openPicker({ ...view, choices });
    expect(textOf('.pk-slot:first-child .delta-amount')).toBe('1');
    expect(root.querySelector('.pk-slot:first-child .delta-after')).toBeNull();
    expect(textOf('.pk-slot:first-child .pk-lines')).toContain('最近的敵人');
    expect(textOf('.pk-slot:nth-child(2) .delta-after')).toBe('（1 → 2）');
    expect(root.querySelectorAll('.pk-slot:nth-child(3) .delta-row')).toHaveLength(2);
  });

  it('寶箱只在控制器提供操作時顯示可點擊的自動寶箱', async () => {
    const view = chestPicker();
    const { fixture, root, textOf } = await openPicker(view);
    const autoChest = vi.fn();
    const autoSkills = vi.fn();
    fixture.componentInstance.autoSelectChests.subscribe(autoChest);
    fixture.componentInstance.autoSelectSkills.subscribe(autoSkills);
    expect(textOf('#pk-hint')).toBe('選一張卡片（1–3）');
    expect(root.querySelector('.pk-auto')).toBeNull();
    expect(autoChest).not.toHaveBeenCalled();
    fixture.componentRef.setInput('picker', { ...view, canAutoSelectChests: true });
    fixture.detectChanges();
    const button = root.querySelector<HTMLButtonElement>('.pk-auto')!;
    expect(button.textContent?.trim()).toBe('自動寶箱');
    expect(button.disabled).toBe(false);
    // 按鈕外觀改由主題權杖決定，jsdom 無法解析 var()，改驗證可互動狀態。
    expect(button.classList.contains('pk-act')).toBe(true);
    expect(getComputedStyle(button).cursor).toBe('pointer');
    button.click();
    expect(autoChest).toHaveBeenCalledOnce();
    expect(autoSkills).not.toHaveBeenCalled();
    fixture.componentRef.setInput('picker', { ...view, canAutoSelectChests: false });
    fixture.detectChanges();
    expect(root.querySelector('.pk-auto')).toBeNull();
  });
});

describe('deitySlot 輸出（待選神祇格）', () => {
  it('pending 格點擊送出 deitySlot', async () => {
    const base = chestPicker();
    const view: PickerView = {
      ...base,
      chestSlots: {
        capacity: 6,
        entries: [
          ...(base.chestSlots?.entries ?? []).filter((e) => e.slot !== 'skill'),
          { slot: 'skill', state: 'pending', nameKey: 'skill.picker.chooseDeity' },
        ],
      },
    };
    const { fixture, root } = await openPicker(view);
    const emitted: number[] = [];
    fixture.componentInstance.deitySlot.subscribe(() => emitted.push(1));
    fixture.detectChanges();
    const pending = root.querySelector('.run-slot.pending') as HTMLElement;
    expect(pending).toBeTruthy();
    pending.click();
    fixture.detectChanges();
    expect(emitted).toHaveLength(1);
  });

  it('locked 格點擊不送出 deitySlot', async () => {
    const { fixture, root } = await openPicker(chestPicker());
    const emitted: number[] = [];
    fixture.componentInstance.deitySlot.subscribe(() => emitted.push(1));
    fixture.detectChanges();
    const locked = root.querySelector('.run-slot.locked') as HTMLElement;
    expect(locked).toBeTruthy();
    locked.click();
    fixture.detectChanges();
    expect(emitted).toHaveLength(0);
  });
});

describe('選單出現動畫（使用者 2026-12-08）', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('出現動畫：卡片依序由小放大並轉正，動畫期間擋下點卡與 1–3', async () => {
    const view = picker();
    const { fixture, root } = await openPicker(view, false);
    const choose = vi.fn();
    fixture.componentInstance.choose.subscribe(choose);
    const dialog = root.querySelector<HTMLElement>('#picker')!;
    expect(dialog.getAttribute('aria-busy')).toBe('true');
    expect(dialog.classList.contains('pk-revealing')).toBe(true);

    // 三張卡：左 −8°、中 −4°、右 +8°，依序 0/70/140 ms 出現，動畫 320 ms。
    const slots = Array.from(root.querySelectorAll<HTMLElement>('.pk-slot'));
    expect(slots.map((slot) => slot.style.getPropertyValue('--pk-rot'))).toEqual(['-8deg', '-4deg', '8deg']);
    expect(slots.map((slot) => slot.style.getPropertyValue('--pk-i'))).toEqual(['0', '1', '2']);
    const first = getComputedStyle(slots[0]);
    expect(first.animationName).toBe('reveal-in');
    expect(first.animationDuration).toBe('0.32s');
    expect(first.animationDelay).toBe('0s');
    expect(getComputedStyle(slots[2]).animationDelay).toBe('0.14s');
    expect(first.animationTimingFunction).toContain('cubic-bezier');

    // 動畫期間：點卡片與按 1–3 都不會被選走。
    root.querySelector<HTMLButtonElement>('.pk-card[data-index="0"]')!.click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));
    expect(choose).not.toHaveBeenCalled();

    // 最後一張播完（320 + 2×70 = 460 ms）就開放。
    vi.advanceTimersByTime(459);
    fixture.detectChanges();
    expect(root.querySelector<HTMLElement>('#picker')!.classList.contains('pk-revealing')).toBe(true);
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(root.querySelector<HTMLElement>('#picker')!.getAttribute('aria-busy')).toBe('false');
    root.querySelector<HTMLButtonElement>('.pk-card[data-index="0"]')!.click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));
    expect(choose.mock.calls).toEqual([[0], [1]]);
  });

  it.each(['level', 'chest'] as const)('%s 進場時先隱藏雲霧光暈，播完才開始光暈動畫', async (source) => {
    const view = source === 'chest' ? chestPicker() : picker();
    const choices = view.choices.map((choice) => ({ ...choice, rarity: 3 }));
    const { fixture, root } = await openPicker({ ...view, choices }, false);
    const aura = root.querySelector<HTMLElement>('.pk-aura')!;
    expect(getComputedStyle(aura).visibility).toBe('hidden');
    finishReveal(fixture);
    expect(getComputedStyle(aura).visibility).toBe('visible');
  });

  it('減少動態效果時只做 150 ms 淡入，不縮放也不旋轉', async () => {
    // 測試環境預設沒有 matchMedia，這裡模擬系統開啟「減少動態效果」。
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }));

    const { fixture, root } = await openPicker(picker(), false);
    const dialog = root.querySelector<HTMLElement>('#picker')!;
    expect(dialog.classList.contains('motion-reduced')).toBe(true);
    const slot = root.querySelector<HTMLElement>('.pk-slot')!;
    const style = getComputedStyle(slot);
    expect(style.animationName).toBe('fade-in');
    expect(style.animationDuration).toBe('0.15s');
    expect(style.animationDelay).toBe('0s');
    // 只剩淡入：沒有 scale/rotate 的 transform（動畫不帶 transform，計算值維持 none 或單位矩陣）。
    expect(['none', '', 'matrix(1, 0, 0, 1, 0, 0)'].includes(style.transform)).toBe(true);

    vi.advanceTimersByTime(150);
    fixture.detectChanges();
    expect(dialog.classList.contains('pk-revealing')).toBe(false);
  });
});
