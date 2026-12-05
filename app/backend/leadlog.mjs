// Lead log: leads.csv in the reports folder (UTF-8 with BOM so Excel shows Arabic).
// Columns from the spec plus "updated" (date of the last status change, used for the daily "sent" counter).
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';

export const COLUMNS = ['date', 'business', 'phone', 'search', 'rank', 'rating', 'reviews', 'issue', 'status', 'updated'];
export const STATUSES = ['drafted', 'sent', 'replied-yes', 'replied-no', 'client'];
export const DAILY_SOFT_LIMIT = 25;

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
    list(limit = 20, now = new Date()) {
      const all = readAll();
      const rows = all.map((r, i) => ({ ...r, index: i })).reverse().slice(0, limit);
      const d = today(now);
      return { rows, sentToday: all.filter((r) => r.status === 'sent' && r.updated === d).length, limit: DAILY_SOFT_LIMIT, total: all.length };
    },
    setStatus(index, status, now = new Date()) {
      if (!STATUSES.includes(status)) throw new Error('Unknown status.');
      const list = readAll();
      if (!Number.isInteger(index) || index < 0 || index >= list.length) throw new Error('Unknown lead.');
      list[index].status = status; list[index].updated = today(now);
      writeAll(list);
      return this.list(20, now);
    },
  };
}
