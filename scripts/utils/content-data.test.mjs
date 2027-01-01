import assert from 'node:assert/strict';
import test from 'node:test';
import { PRIORITY_DREAM_SLUGS, selectPriorityDreamRows, splitDuplicateColumns } from './content-data.mjs';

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

test('보존 URL이 한도를 차지해 기존 글을 밀어내지 않고, 다시 선택해도 결과가 같다', () => {
  const regular = Array.from({ length: 5 }, (_, i) => ({ slug: `regular-${i}`, published: true, published_at: `2026-03-0${i + 1}` }));
  const priority = PRIORITY_DREAM_SLUGS.map((slug) => ({ slug, published: true, published_at: '2026-12-31' }));
  const first = selectPriorityDreamRows([...regular, ...priority], 5);
  assert.equal(first.length, 5 + PRIORITY_DREAM_SLUGS.length);
  for (const row of regular) assert.ok(first.some((item) => item.slug === row.slug));
  const second = selectPriorityDreamRows(first, 5);
  assert.deepEqual(second.map((row) => row.slug), first.map((row) => row.slug));
});

test('스냅샷에 중복 칼럼을 함께 저장하면 다시 읽을 때도 301 대상이 남는다', () => {
  const content = '같은 본문 '.repeat(60);
  const first = splitDuplicateColumns([
    { id: 'a', slug: 'original', content, published_at: '2026-01-01' },
    { id: 'b', slug: 'original-v2', content, published_at: '2026-02-01' },
  ]);
  const again = splitDuplicateColumns([...first.rows, ...first.duplicates.map(({ duplicate }) => duplicate)]);
  assert.deepEqual(again.rows.map((row) => row.slug), ['original']);
  assert.deepEqual(again.duplicates.map(({ duplicate, original }) => [duplicate.slug, original.slug]), [['original-v2', 'original']]);
});
