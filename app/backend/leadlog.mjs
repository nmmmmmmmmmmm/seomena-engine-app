// Lead log: leads.csv in the reports folder (UTF-8 with BOM so Excel shows Arabic).
// Columns from the spec plus "updated" (date of the last status change, used for the daily "sent" counter) and "note"
// (free text: the batch, what they replied). Files written before "note" existed still read: columns are found by header name.
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';

export const COLUMNS = ['date', 'business', 'phone', 'search', 'rank', 'rating', 'reviews', 'issue', 'status', 'updated', 'note'];
export const STATUSES = ['drafted', 'sent', 'skipped', 'replied', 'replied-yes', 'replied-no', 'client'];
// How far a lead got, so an import never moves a lead backwards.
const STAGE = { drafted: 0, skipped: 1, sent: 2, replied: 3, 'replied-no': 4, 'replied-yes': 4, client: 5 };
export const phoneKey = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('00') ? d.slice(2) : d.startsWith('07') && d.length === 10 ? '962' + d.slice(1) : d; };
export const DAILY_SOFT_LIMIT = 30; // new WhatsApp chats a day; 25 until the account was restricted on 20 Dec 2026, when 30 became the hard ceiling

const BOM = '﻿';
const q = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
// Spreadsheet apps run cells that start with = + - @ as formulas; prefix those with a quote.
const safe = (v) => { const s = String(v ?? ''); return /^[=+\-@\t\r]/.test(s) && !/^[+]?\d[\d\s]*$/.test(s) ? "'" + s : s; };

export function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let inQ = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0] !== '');
}

export const today = (d = new Date()) => {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

export function issueLabel(issue) {
  if (!issue) return 'none';
  if (issue.type === 'pluscode') return 'plus code ' + (issue.code || '');
  if (issue.type === 'category') return 'category ' + (issue.category || '');
  return { noaddr: 'no street address', coords: 'coordinates', unnamed: 'Unnamed Road' }[issue.type] || issue.type;
}

export function createLeadLog(dir) {
  const file = () => join(dir(), 'leads.csv');
  const readAll = () => {
    const f = file(); if (!existsSync(f)) return [];
    const rows = parseCsv(readFileSync(f, 'utf8'));
    const head = rows.shift() || COLUMNS;
    return rows.map((r) => Object.fromEntries(COLUMNS.map((c) => [c, r[head.indexOf(c)] ?? ''])));
  };
  const writeAll = (list) => {
    const f = file(); mkdirSync(dirname(f), { recursive: true });
    const body = [COLUMNS.join(','), ...list.map((r) => COLUMNS.map((c) => q(safe(r[c]))).join(','))].join('\r\n') + '\r\n';
    writeFileSync(f + '.tmp', BOM + body); renameSync(f + '.tmp', f);
  };
  return {
    file,
    add(lead, now = new Date()) {
      const list = readAll();
      const d = today(now);
      list.push({ date: d, business: lead.name, phone: lead.phone || '', search: lead.query, rank: lead.rank, rating: Number(lead.rating).toFixed(1), reviews: lead.reviews, issue: issueLabel(lead.issue), status: 'drafted', updated: d });
      writeAll(list);
      return list.length - 1;
    },
    // Newest first, with their row index so the status can be changed.
    list(limit = 20, now = new Date(), status = '') {
      const all = readAll();
      const want = status === 'answered' ? (r) => ['replied', 'replied-yes', 'replied-no'].includes(r.status) : status ? (r) => r.status === status : () => true;
      const rows = all.map((r, i) => ({ ...r, index: i })).filter(want).reverse().slice(0, status ? 200 : limit);
      const d = today(now);
      return { rows, status, sentToday: all.filter((r) => r.status === 'sent' && r.updated === d).length, limit: DAILY_SOFT_LIMIT, total: all.length };
    },
    // Counts for the Home screen: by status, sent in the last 7 days, replies, and the leads that answered (no phone numbers).
    summary(now = new Date()) {
      const all = readAll(); const d = today(now);
      const weekAgo = today(new Date(now.getTime() - 6 * 86400000));
      const by = Object.fromEntries(STATUSES.map((s) => [s, 0])); for (const r of all) if (by[r.status] != null) by[r.status]++;
      const answered = all.filter((r) => ['replied', 'replied-yes', 'client'].includes(r.status)).slice(-8).reverse().map((r) => ({ business: r.business, status: r.status, updated: r.updated, note: r.note }));
      return { total: all.length, by, sentToday: all.filter((r) => r.status === 'sent' && r.updated === d).length, sent7: all.filter((r) => r.status !== 'drafted' && r.status !== 'skipped' && r.date >= weekAgo && r.date <= d).length, answered, limit: DAILY_SOFT_LIMIT };
    },
    phones() { return new Set(readAll().map((r) => phoneKey(r.phone)).filter(Boolean)); },
    // Rows from a Claude project import. A phone already in the log is not added twice; its status only moves forward.
    importRows(rows) {
      const list = readAll(); const byPhone = new Map(list.map((r, i) => [phoneKey(r.phone), i]));
      let added = 0; let updated = 0; let same = 0;
      for (const x of rows) {
        const row = Object.fromEntries(COLUMNS.map((c) => [c, String(x[c] ?? '').slice(0, 400)]));
        if (!STATUSES.includes(row.status)) row.status = 'drafted';
        const k = phoneKey(row.phone);
        if (k && byPhone.has(k)) {
          const cur = list[byPhone.get(k)];
          if ((STAGE[row.status] ?? 0) > (STAGE[cur.status] ?? 0)) { cur.status = row.status; cur.updated = row.updated || cur.updated; if (row.note) cur.note = row.note; updated++; } else same++;
          continue;
        }
        list.push(row); if (k) byPhone.set(k, list.length - 1); added++;
      }
      if (added || updated) writeAll(list);
      return { added, updated, same, total: list.length };
    },
    setStatus(index, status, now = new Date(), filter = '') {
      if (!STATUSES.includes(status)) throw new Error('Unknown status.');
      const list = readAll();
      if (!Number.isInteger(index) || index < 0 || index >= list.length) throw new Error('Unknown lead.');
      list[index].status = status; list[index].updated = today(now);
      writeAll(list);
      return this.list(20, now, filter);
    },
  };
}
