import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLeadLog, parseCsv } from '../../app/backend/leadlog.mjs';

test('lead log: add, list newest first, status, sent today, CSV safe', () => {
  const dir = mkdtempSync(join(tmpdir(), 'seomena-leads-'));
  const log = createLeadLog(() => dir);
  const day = new Date(2026, 11, 5, 10);
  log.add({ name: 'شركة النجمة، لنقل "الأثاث"', phone: '962798335584', query: 'شركات نقل عفش', rank: 2, rating: 4.8, reviews: 6, issue: { type: 'pluscode', code: 'XVP8+VMR' } }, day);
  log.add({ name: '=HYPERLINK("x")', phone: '', query: 'تنجيد كنب', rank: 2, rating: 4, reviews: 25, issue: null }, day);
  let l = log.list(20, day);
  assert.equal(l.rows.length, 2); assert.equal(l.rows[0].search, 'تنجيد كنب'); assert.equal(l.rows[0].rating, '4.0');
  assert.equal(l.rows[1].business, 'شركة النجمة، لنقل "الأثاث"'); assert.equal(l.rows[1].issue, 'plus code XVP8+VMR'); assert.equal(l.rows[1].status, 'drafted');
  assert.equal(l.rows[0].business, '\'=HYPERLINK("x")', 'formula cells are neutralised');
  l = log.setStatus(1, 'sent', day);
  assert.equal(l.sentToday, 1);
  assert.equal(log.list(20, new Date(2026, 11, 6)).sentToday, 0);
  assert.throws(() => log.setStatus(5, 'sent', day));
  assert.throws(() => log.setStatus(0, 'spam', day));
  const raw = readFileSync(join(dir, 'leads.csv'), 'utf8');
  assert.ok(raw.startsWith('﻿date,business,phone,search,rank,rating,reviews,issue,status,updated,note\r\n'));
  assert.equal(parseCsv(raw).length, 3);
  rmSync(dir, { recursive: true, force: true });
});
