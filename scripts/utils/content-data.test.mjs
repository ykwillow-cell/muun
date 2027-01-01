import assert from 'node:assert/strict';
import test from 'node:test';
import { PRIORITY_DREAM_SLUGS, selectPriorityDreamRows } from './content-data.mjs';

test('기존 최신 목록을 유지하면서 과거 검색 유입 URL을 추가한다', () => {
  const rows = [
    { slug: 'newer', published: true, published_at: '2027-01-01' },
    { slug: 'older', published: true, published_at: '2026-12-01' },
    { slug: 'fighting-with-celebrity-dream', published: true, published_at: '2026-03-12' },
    { slug: 'money-falling-from-sky-dream', published: false, published_at: '2026-03-12' },
  ];
  const selected = selectPriorityDreamRows(rows, 2);
  assert.deepEqual(selected.map((row) => row.slug), ['newer', 'older', 'fighting-with-celebrity-dream']);
});

test('이미 포함된 URL은 중복하지 않는다', () => {
  const rows = [{ slug: PRIORITY_DREAM_SLUGS[0], published: true, published_at: '2027-01-01' }];
  assert.equal(selectPriorityDreamRows(rows, 1).length, 1);
});
