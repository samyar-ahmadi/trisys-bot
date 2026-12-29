import type { Deps } from '../deps.js';
import type { Button, Ctx, Keyboard } from '../core/types.js';
import { button } from '../core/types.js';
import type { Mode } from '../core/sessions.js';
import { CB, backMenu, notesMenu } from '../core/menu.js';
import { formatFa, toPersianDigits } from '../lib/digits.js';
import { gregorianToJalali } from '../lib/jalali.js';
import { zonedDate, formatJalaliDate } from '../lib/time.js';
import { MAX_NOTES_PER_USER, type NoteRow } from '../db/store.js';

const PROMPT_ADD = `متن یادداشت را بفرست تا ذخیره شود.
هر یادداشت حداکثر ۱۰۰۰ کاراکتر است و فقط خودت آن را می‌بینی.`;
const PROMPT_SEARCH = 'بخشی از متن یادداشت را بفرست تا پیدایش کنم.';

const MAX_NOTE_LENGTH = 1000;

function noteDate(createdAt: number, offsetMinutes: number): string {
  const g = zonedDate(createdAt, offsetMinutes);
  const jal = gregorianToJalali(g.gy, g.gm, g.gd);
  return formatJalaliDate(jal.jy, jal.jm, jal.jd);
}

function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 100 ? `${flat.slice(0, 100)}…` : flat;
}

function renderNotes(notes: NoteRow[], offsetMinutes: number, title: string): string {
  const lines = notes.map(
    (n, i) => `${toPersianDigits(i + 1)}. ${preview(n.text)} — ${noteDate(n.created_at, offsetMinutes)}`,
  );
  return `${title}\n\n${lines.join('\n')}`;
}

function notesKeyboard(notes: NoteRow[]): Keyboard {
  const rows: Keyboard = [];
  let row: Button[] = [];
  notes.forEach((n, i) => {
    row.push(button(`حذف ${toPersianDigits(i + 1)}`, `note:del:${n.id}`));
    if (i % 2 === 1) {
      rows.push(row);
      row = [];
    }
  });
  if (row.length > 0) rows.push(row);
  rows.push([button('یادداشت جدید', CB.noteAdd), button('جست‌وجو', CB.noteSearch)]);
  rows.push([button('بازگشت به منو', CB.menu)]);
  return rows;
}

async function addNote(ctx: Ctx, deps: Deps, text: string): Promise<boolean> {
  const clean = text.trim();
  if (clean === '') {
    await ctx.reply('یادداشت خالی است. متن یادداشت را بنویس.', backMenu());
    return false;
  }
  if (clean.length > MAX_NOTE_LENGTH) {
    await ctx.reply(`یادداشت حداکثر ${toPersianDigits(MAX_NOTE_LENGTH)} کاراکتر است. کوتاه‌ترش کن.`, backMenu());
    return false;
  }
  const note = deps.store.addNote(ctx.userKey, clean);
  if (!note) {
    await ctx.reply(
      `به سقف ${formatFa(MAX_NOTES_PER_USER)} یادداشت رسیدی. چند یادداشت قدیمی را حذف کن.`,
      backMenu(),
    );
    return false;
  }
  deps.sessions.clear(ctx.userKey);
  await ctx.reply(`یادداشت ذخیره شد (شماره ${toPersianDigits(note.id)}).`, notesMenu());
  return true;
}

async function runSearch(ctx: Ctx, deps: Deps, query: string): Promise<void> {
  const q = query.trim();
  if (q === '') {
    await ctx.reply('عبارت جست‌وجو را بنویس.', backMenu());
    return;
  }
  const notes = deps.store.searchNotes(ctx.userKey, q, 10);
  if (notes.length === 0) {
    await ctx.reply(`یادداشتی با «${preview(q)}» پیدا نشد.`, notesMenu());
    return;
  }
  deps.sessions.clear(ctx.userKey);
  await ctx.reply(
    renderNotes(notes, deps.config.tzOffsetMinutes, `نتیجه‌ی جست‌وجوی «${preview(q)}»:`),
    notesKeyboard(notes),
  );
}

async function showList(ctx: Ctx, deps: Deps, offset: number): Promise<void> {
  const notes = deps.store.listNotes(ctx.userKey, 10, offset);
  if (notes.length === 0) {
    await ctx.show(
      offset === 0
        ? 'هنوز یادداشتی نداری. با دکمه‌ی «یادداشت جدید» یا دستور /note اولین یادداشت را بنویس.'
        : 'یادداشت بیشتری نیست.',
      notesMenu(),
    );
    return;
  }
  const rows = notesKeyboard(notes);
  if (offset + notes.length < deps.store.countNotes(ctx.userKey)) {
    // The «older notes» button goes above the fixed menu buttons.
    rows.splice(rows.length - 2, 0, [button('یادداشت‌های قدیمی‌تر', `note:page:${offset + 10}`)]);
  }
  await ctx.show(
    renderNotes(notes, deps.config.tzOffsetMinutes, 'یادداشت‌های تو (از جدید به قدیم):'),
    rows,
  );
}

export async function tapNoteAdd(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.set(ctx.userKey, 'note:add');
  await ctx.answer();
  await ctx.show(PROMPT_ADD, backMenu());
}

export async function tapNoteSearch(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.set(ctx.userKey, 'note:search');
  await ctx.answer();
  await ctx.show(PROMPT_SEARCH, backMenu());
}

export async function tapNoteList(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.clear(ctx.userKey);
  await ctx.answer();
  await showList(ctx, deps, 0);
}

export async function tapNotePage(ctx: Ctx, deps: Deps, offset: number): Promise<void> {
  await ctx.answer();
  await showList(ctx, deps, offset);
}

export async function tapNoteDelete(ctx: Ctx, deps: Deps, noteId: number): Promise<void> {
  await ctx.answer();
  const removed = deps.store.deleteNote(ctx.userKey, noteId);
  await ctx.show(
    removed ? 'یادداشت حذف شد.' : 'این یادداشت پیدا نشد؛ شاید قبلاً حذف شده است.',
    notesMenu(),
  );
}

export async function cmdNote(ctx: Ctx, deps: Deps): Promise<void> {
  if (ctx.args) {
    await addNote(ctx, deps, ctx.args);
    return;
  }
  deps.sessions.set(ctx.userKey, 'note:add');
  await ctx.reply(PROMPT_ADD, backMenu());
}

export async function cmdNotes(ctx: Ctx, deps: Deps): Promise<void> {
  await showList(ctx, deps, 0);
}

export async function cmdFind(ctx: Ctx, deps: Deps): Promise<void> {
  if (!ctx.args) {
    deps.sessions.set(ctx.userKey, 'note:search');
    await ctx.reply(PROMPT_SEARCH, backMenu());
    return;
  }
  await runSearch(ctx, deps, ctx.args);
}

export async function noteText(ctx: Ctx, deps: Deps, mode: Mode, text: string): Promise<void> {
  if (mode === 'note:add') {
    await addNote(ctx, deps, text);
    return;
  }
  const query = text.trim();
  if (query === '') {
    await ctx.reply('عبارت جست‌وجو را بنویس.', backMenu());
    return;
  }
  deps.sessions.clear(ctx.userKey);
  await runSearch(ctx, deps, query);
}
