'use strict';

/**
 * List endpoint bounds — page sizes are capped and cursors validated, so one request
 * can never pull a whole table. Skipped when DATABASE_URL is not set.
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const skip = !process.env.DATABASE_URL && 'DATABASE_URL not set';

describe('ListEndpoints (HTTP)', { skip }, () => {
  let server;
  let baseUrl;
  let client;
  let token;
  let uid;
  const email = `pagination-${Date.now()}@example.com`;

  const get = (path, authToken) => fetch(`${baseUrl}${path}`, {
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
  });

  before(async () => {
    const app = require('../../app');
    ({ client } = require('../../drizzle/db'));
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const res = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'pagination-pass', firstName: 'Page', lastName: 'Size', phone: `07${String(Date.now()).slice(-8)}${Math.floor(Math.random() * 10)}` }),
    });
    const body = await res.json();
    token = body.token;
    uid = body.user.uid ?? body.user.authUid;
  });

  after(async () => {
    await client`DELETE FROM users WHERE email = ${email}`;
    server.close();
    await client.end();
  });

  it('should return 400 when the feed limit is above the cap', async () => {
    assert.equal((await get('/clothes?limit=100000')).status, 400);
  });

  it('should return 400 when the feed limit is not a number', async () => {
    assert.equal((await get('/clothes?limit=abc')).status, 400);
  });

  it('should return 400 when the cursor is not a timestamp', async () => {
    assert.equal((await get('/clothes?cursor=not-a-date')).status, 400);
  });

  it('should return a page when limit and cursor are valid', async () => {
    const res = await get(`/clothes?limit=5&cursor=${encodeURIComponent(new Date().toISOString())}`);
    assert.equal(res.status, 200);
    const { items } = await res.json();
    assert.ok(items.length <= 5);
  });

  it('should cap notifications, following feed and suggestions', async () => {
    assert.equal((await get(`/notifications/${uid}?limit=51`, token)).status, 400);
    assert.equal((await get('/follows/following-feed?limit=51', token)).status, 400);
    assert.equal((await get('/follows/community/suggested?limit=51', token)).status, 400);
  });

  it('should treat LIKE wildcards in user search literally', async () => {
    const res = await get('/follows/community/search?q=%25');
    assert.equal(res.status, 200);
    const users = await res.json();
    assert.ok(users.every((u) => `${u.firstName} ${u.lastName}`.includes('%')));
  });

  it('should return 400 when the search query is too long', async () => {
    assert.equal((await get(`/follows/community/search?q=${'a'.repeat(101)}`)).status, 400);
  });
});
