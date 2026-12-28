import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { rewriteTxControl } from './txControl.ts';
import { runSql } from './core.ts';

test('maps whole-transaction control onto a savepoint and leaves everything else alone', () => {
  const r = rewriteTxControl("BEGIN ISOLATION LEVEL SERIALIZABLE;\nUPDATE t SET v = 'commit;';\nCOMMIT;");
  assert.equal(r.changed, true);
  assert.match(r.sql, /^SAVEPOINT lp_user_tx;\nUPDATE t SET v = 'commit;';\nRELEASE SAVEPOINT lp_user_tx;$/);
  assert.match(rewriteTxControl('begin; delete from t; rollback;').sql, /ROLLBACK TO SAVEPOINT lp_user_tx; RELEASE SAVEPOINT lp_user_tx/);
  assert.equal(rewriteTxControl('SAVEPOINT a; ROLLBACK TO SAVEPOINT a; RELEASE a;').changed, false);
  assert.equal(rewriteTxControl('DO $$ BEGIN PERFORM 1; END $$;').changed, false);
  assert.equal(rewriteTxControl('CREATE FUNCTION f() RETURNS int LANGUAGE sql BEGIN ATOMIC SELECT 1; END;').changed, false);
  // COMMIT with nothing open is a no-op in Postgres: dropped.
  assert.equal(rewriteTxControl('COMMIT;').sql.trim(), ';');
});

test('a learner BEGIN…COMMIT in a rolled-back run no longer changes the data', async () => {
  const pg = new PGlite();
  await pg.exec('CREATE TABLE acct (id int primary key, bal int); INSERT INTO acct VALUES (1, 100);');
  const r = await runSql(pg, 'BEGIN; UPDATE acct SET bal = bal - 80 WHERE id = 1; COMMIT; SELECT bal FROM acct;');
  assert.deepEqual(r.rows, [[20]]);
  assert.equal(r.txMapped, true);
  assert.equal(r.leaked, undefined);
  const after = await pg.query<{ bal: number }>('SELECT bal FROM acct');
  assert.equal(after.rows[0].bal, 100);

  const rb = await runSql(pg, 'BEGIN; UPDATE acct SET bal = 0; ROLLBACK; SELECT bal FROM acct;');
  assert.deepEqual(rb.rows, [[100]]);

  // Keep-changes mode still runs the learner's transaction for real.
  await runSql(pg, 'BEGIN; UPDATE acct SET bal = 5; COMMIT;', { rollback: false });
  assert.equal((await pg.query<{ bal: number }>('SELECT bal FROM acct')).rows[0].bal, 5);
  await pg.close();
});
