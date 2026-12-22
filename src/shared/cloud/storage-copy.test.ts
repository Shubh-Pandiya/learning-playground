import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_ONLY_FIELDS, isSyncKey } from './policy.ts';
import { DEVICE_ONLY_LABELS, deviceOnlyItems, deviceOnlyWarning, storageMode, storageNotice, storageRows, storageSummary } from './storage-copy.ts';

test('every stripped field is named in the device-only list shown to signed-in users', () => {
  for (const field of DEVICE_ONLY_FIELDS) {
    assert.ok(DEVICE_ONLY_LABELS[field], `missing label for ${field}`);
    assert.ok(deviceOnlyItems.includes(DEVICE_ONLY_LABELS[field]));
  }
});

test('signed out keeps local-only wording; signed in says progress survives clearing data', () => {
  assert.equal(storageMode(null), 'local');
  const local = storageRows('local');
  assert.match(storageSummary('local', true).title, /only in this browser/);
  assert.match(storageSummary('local', false).description, /no account and no server/);
  assert.equal(local.find((r) => /Cookies/.test(r.action))?.outcome, 'erased');
  assert.match(storageNotice('local'), /only in this browser/);

  const mode = storageMode({ uid: 'u1' });
  assert.equal(mode, 'synced');
  const synced = storageRows(mode);
  const { title, description } = storageSummary(mode, true);
  assert.equal(title, 'Synced to your account');
  assert.doesNotMatch(description, /Nothing leaves your machine/);
  for (const action of ['Cookies', 'incognito', 'Uninstall', 'Another browser']) {
    const row = synced.find((r) => r.action.includes(action));
    assert.equal(row?.outcome, 'partial', action);
    assert.match(row?.note ?? '', /notes/);
  }
  assert.ok(synced.every((r) => r.outcome !== 'erased'));
  assert.match(storageNotice(mode), /synced to your account/);
  for (const item of [/notes/, /written answers/, /code/, /SQL lab text/, /canvases/, /loses them/]) {
    assert.match(deviceOnlyWarning, item);
    assert.match(storageNotice(mode), item);
  }
});

test('study plan selection follows the account', () => {
  assert.equal(isSyncKey('lp:app:study-courses'), true);
});
