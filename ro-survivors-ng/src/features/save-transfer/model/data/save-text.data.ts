// 來源：原作 save-transfer.js 的五語 translate() 呼叫。

import type { Locale } from '@shared/lib/i18n';

export const SAVE_TEXT: Readonly<Record<string, Readonly<Record<Exclude<Locale, 'es'>, string>>>> = {
  "Exportar partida": {"en":"Export save","zh-TW":"匯出存檔","pt-BR":"Exportar save","ja":"セーブを書き出す"},
  "Importar partida": {"en":"Import save","zh-TW":"匯入存檔","pt-BR":"Importar save","ja":"セーブを読み込む"},
  "Vale": {"en":"OK","zh-TW":"確定","pt-BR":"OK","ja":"OK"},
  "Descargar respaldo": {"en":"Download backup","zh-TW":"下載原有存檔備份","pt-BR":"Baixar backup","ja":"バックアップをダウンロード"},
  "No se pudo importar la partida.": {"en":"The save could not be imported.","zh-TW":"無法匯入存檔。","pt-BR":"Não foi possível importar o save.","ja":"セーブを読み込めませんでした。"},
  "Partida importada.": {"en":"Save imported.","zh-TW":"存檔已匯入。","pt-BR":"Save importado.","ja":"セーブを読み込みました。"},
  "No se pudo exportar la partida.": {"en":"The save could not be exported.","zh-TW":"無法匯出存檔。","pt-BR":"Não foi possível exportar o save.","ja":"セーブを書き出せませんでした。"},
  "Descargar JSON": {"en":"Download JSON","zh-TW":"下載 JSON","pt-BR":"Baixar JSON","ja":"JSON をダウンロード"},
  "Respaldar e importar": {"en":"Back up and import","zh-TW":"備份並匯入","pt-BR":"Fazer backup e importar","ja":"バックアップして読み込む"},
  "Cancelar": {"en":"Cancel","zh-TW":"取消","pt-BR":"Cancelar","ja":"キャンセル"},
  "Fecha del respaldo": {"en":"Save date","zh-TW":"存檔時間","pt-BR":"Data do save","ja":"保存日時"},
  "Personajes": {"en":"Characters","zh-TW":"角色","pt-BR":"Personagens","ja":"キャラクター"},
  "Partidas en curso": {"en":"Suspended runs","zh-TW":"未完成的關卡","pt-BR":"Partidas em andamento","ja":"中断中のプレイ"},
  "Piezas de equipo": {"en":"Gear pieces","zh-TW":"裝備","pt-BR":"Peças de equipamento","ja":"装備"},
  "Cartas": {"en":"Cards","zh-TW":"卡片","pt-BR":"Cartas","ja":"カード"},
  "Mascotas": {"en":"Pets","zh-TW":"寵物","pt-BR":"Pets","ja":"ペット"},
  "Cosméticos": {"en":"Cosmetics","zh-TW":"外觀","pt-BR":"Cosméticos","ja":"外見"},
  "Sin equipo puesto": {"en":"No equipment worn","zh-TW":"未穿戴裝備","pt-BR":"Sem equipamento equipado","ja":"装備なし"},
  "Se descargará una copia y después se reemplazará la partida de este navegador.": {"en":"A backup will download before the save in this browser is replaced.","zh-TW":"確認後會先下載備份，再取代這個瀏覽器的存檔。","pt-BR":"Um backup será baixado antes de substituir o save neste navegador.","ja":"このブラウザーのセーブを置き換える前に、バックアップをダウンロードします。"},
  "Elige un archivo JSON de RO Survivors compatible.": {"en":"Choose a compatible RO Survivors JSON save.","zh-TW":"請選擇相容的 RO Survivors JSON 存檔。","pt-BR":"Escolha um save JSON compatível de RO Survivors.","ja":"対応する RO Survivors の JSON セーブを選んでください。"},
};
