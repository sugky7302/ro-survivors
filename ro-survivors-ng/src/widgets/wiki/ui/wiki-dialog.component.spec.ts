import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@shared/lib/i18n';
import { expect, it } from 'vitest';
import { WikiDialogComponent } from './wiki-dialog.component';

it('E 寵物章依原作 it() 與 Re() 格式化掉落率與加成倍率', async () => {
  const fixture = TestBed.createComponent(WikiDialogComponent);
  const wiki = fixture.componentInstance;
  const i18n = TestBed.inject(TranslateService);

  await i18n.setLocale('es');
  expect(wiki.petEggArgs()).toEqual({ 0: '0,10%', 1: '1,0%' });
  expect(wiki.petIntimacyArgs()).toEqual({ 0: '200', 1: '1,5', 2: '5' });

  await i18n.setLocale('zh-TW');
  expect(wiki.petEggArgs()).toEqual({ 0: '0.10%', 1: '1.0%' });
  expect(wiki.petIntimacyArgs()).toEqual({ 0: '200', 1: '1.5', 2: '5' });
});
