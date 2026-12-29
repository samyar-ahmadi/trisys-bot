import { button, type Keyboard } from './types.js';

export const CB = {
  menu: 'menu',
  keyboard: 'kb',
  date: 'date',
  reminder: 'rem:add',
  reminders: 'rem:list',
  noteAdd: 'note:add',
  noteList: 'note:list',
  noteSearch: 'note:search',
  ratesCrypto: 'rates:crypto',
  ratesFiat: 'rates:fiat',
  help: 'help',
} as const;

export function mainMenu(): Keyboard {
  return [
    [button('اصلاح کیبورد', CB.keyboard), button('تبدیل تاریخ', CB.date)],
    [button('یادآور', CB.reminder), button('یادداشت‌ها', CB.noteAdd)],
    [button('قیمت ارز و کریپتو', CB.ratesCrypto), button('راهنما', CB.help)],
  ];
}

export function backMenu(): Keyboard {
  return [[button('بازگشت به منو', CB.menu)]];
}

export function ratesMenu(): Keyboard {
  return [
    [button('کریپتو', CB.ratesCrypto), button('نرخ ارز', CB.ratesFiat)],
    [button('بازگشت به منو', CB.menu)],
  ];
}

export function notesMenu(): Keyboard {
  return [
    [button('یادداشت جدید', CB.noteAdd), button('فهرست یادداشت‌ها', CB.noteList)],
    [button('جست‌وجو', CB.noteSearch), button('بازگشت به منو', CB.menu)],
  ];
}

export function remindersMenu(): Keyboard {
  return [
    [button('یادآور جدید', CB.reminder), button('یادآورهای من', CB.reminders)],
    [button('بازگشت به منو', CB.menu)],
  ];
}

export const MENU_TEXT = 'یکی از گزینه‌های زیر را انتخاب کن:';
