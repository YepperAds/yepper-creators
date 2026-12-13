'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { transferMockCreatorProfile } = require('./mockCreatorProfileTransfer');

test('mock profile transfer preserves real OAuth credentials and moves active profile data', async () => {
  const statements = [];
  const client = {
    async query(sql, params) {
      statements.push({ sql, params });
      return { rowCount: 1, rows: [] };
    },
  };

  await transferMockCreatorProfile(client, {
    id: 12,
    full_name: 'Mock Creator',
    username: 'mock-creator',
    avatar: 'https://example.com/avatar.jpg',
    public_page_bio: 'Creator bio',
    what_they_do: 'Creates videos',
    public_page_settings: { city: 'Kigali' },
  }, 34);

  assert.equal(statements.length, 6);
  assert.match(statements[0].sql, /UPDATE creators SET username = NULL/);
  assert.match(statements[1].sql, /avatar = COALESCE\(avatar, \$4\)/);
  assert.match(statements[2].sql, /CASE WHEN social_connections\.is_admin_profile THEN EXCLUDED\.username/);
  assert.doesNotMatch(statements[2].sql, /access_token\s*=\s*EXCLUDED|refresh_token\s*=\s*EXCLUDED/);
  assert.deepEqual(statements[2].params, [12, 34]);
  assert.match(statements[3].sql, /DELETE FROM social_connections WHERE creator_id = \$1/);
  assert.match(statements[4].sql, /public_profile_enabled = FALSE/);
  assert.match(statements[5].sql, /status = 'requested'/);
});
