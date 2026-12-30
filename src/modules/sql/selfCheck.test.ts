import assert from 'node:assert/strict';
import { test } from 'node:test';
import { averageSeconds, drillMisses, explainReference } from './selfCheck.ts';

test('explain reference follows problem, mechanism, trap', () => {
  const ref = explainReference({
    tagline: 'Rank rows inside groups',
    intuition: ['You need the top row per group. Plain GROUP BY loses the row.'],
    internals: ['Postgres sorts by the partition key, then walks each group. It never re-reads rows.'],
    mistakes: [{ title: 'Filtering in WHERE', why: 'x', fix: 'Wrap the window in a subquery. Then filter.' }],
  });
  assert.deepEqual(ref.map((r) => r.label), ['The problem it solves', 'How the database does it', 'The trap to avoid']);
  assert.equal(ref[0].text, 'You need the top row per group.');
  assert.equal(ref[1].text, 'Postgres sorts by the partition key, then walks each group.');
  assert.equal(ref[2].text, 'Filtering in WHERE: Wrap the window in a subquery.');
  assert.deepEqual(explainReference({ tagline: 'T', intuition: [], internals: [], mistakes: [] }), [{ label: 'The problem it solves', text: 'T' }]);
});

test('drill misses group by confusion and count timeouts separately', () => {
  const m = drillMisses([
    { conceptId: 'win', pickedId: 'win', ms: 5000 },
    { conceptId: 'win', pickedId: 'grp', ms: 8000 },
    { conceptId: 'win', pickedId: 'grp', ms: 9000 },
    { conceptId: 'cte', pickedId: null, ms: 45000 },
  ]);
  assert.deepEqual(m, [{ conceptId: 'win', pickedId: 'grp', count: 2 }, { conceptId: 'cte', pickedId: null, count: 1 }]);
  assert.equal(averageSeconds([{ conceptId: 'a', pickedId: 'a', ms: 5000 }, { conceptId: 'a', pickedId: 'a', ms: 6000 }]), 5.5);
  assert.equal(averageSeconds([]), 0);
});
