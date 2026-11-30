'use strict';

/**
 * Upload integration test — runs against a real Postgres (needs a user for the token) and a stub
 * AI engine whose verdict each test sets. Skipped when DATABASE_URL is not set.
 */

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const skip = !process.env.DATABASE_URL && 'DATABASE_URL not set';

// Smallest valid PNG (1x1 transparent pixel).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

describe('StorageService (HTTP)', { skip }, () => {
  let server;
  let engine;
  let baseUrl;
  let client;
  let token;
  let verdict;
  let engineCalls;
  const email = `upload-${Date.now()}@example.com`;

  const upload = (buffer, filename, { authToken = token, kind } = {}) => {
    const form = new FormData();
    if (kind) form.append('kind', kind);
    form.append('image', new Blob([buffer]), filename);
    return fetch(`${baseUrl}/uploads`, {
      method: 'POST',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      body: form,
    });
  };

  const storedFiles = () => fs.readdirSync(process.env.UPLOAD_DIR);

  // Each test uses distinct bytes, so the backend's result cache never answers for another test.
  let salt = 0;
  const uniquePng = () => {
    salt += 1;
    const text = Buffer.from(`Comment\0salt-${salt}`, 'latin1');
    const chunk = Buffer.alloc(12 + text.length);
    chunk.writeUInt32BE(text.length, 0);
    chunk.write('tEXt', 4, 'latin1');
    text.copy(chunk, 8);
    // Insert before IEND (last 12 bytes); CRC is not checked by the backend.
    return Buffer.concat([PNG.subarray(0, PNG.length - 12), chunk, PNG.subarray(PNG.length - 12)]);
  };

  before(async () => {
    engine = http.createServer((req, res) => {
      engineCalls += 1;
      req.resume();
      req.on('end', () => {
        if (verdict === 'down') {
          res.statusCode = 500;
          return res.end();
        }
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          is_clothing: verdict === 'clothing',
          ai_suggestions: { is_safe: verdict !== 'unsafe' },
        }));
      });
    });
    engine.listen(0);
    await new Promise((resolve) => engine.once('listening', resolve));
    process.env.AI_ENGINE_URL = `http://127.0.0.1:${engine.address().port}`;
    process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ww-uploads-'));

    const app = require('../../app');
    ({ client } = require('../../drizzle/db'));
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const res = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'upload-test-pass', firstName: 'Up', lastName: 'Load', phone: `07${String(Date.now()).slice(-8)}${Math.floor(Math.random() * 10)}` }),
    });
    ({ token } = await res.json());
  });

  beforeEach(() => {
    verdict = 'clothing';
    engineCalls = 0;
  });

  after(async () => {
    await client`DELETE FROM users WHERE email = ${email}`;
    server.close();
    engine.close();
    await client.end();
    fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true });
  });

  it('should store a PNG and serve it back when the user is authenticated', async () => {
    const res = await upload(PNG, 'pixel.png');
    assert.equal(res.status, 201);
    const { url } = await res.json();
    assert.match(url, /\/uploads\/[0-9a-f-]{36}\.png$/);

    const served = await fetch(`${baseUrl}${new URL(url).pathname}`);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('cross-origin-resource-policy'), 'cross-origin');
    assert.deepEqual(Buffer.from(await served.arrayBuffer()), PNG);
  });

  it('should strip text metadata from a PNG before storing it', async () => {
    const res = await upload(uniquePng(), 'meta.png');
    assert.equal(res.status, 201);
    const { url } = await res.json();
    const stored = fs.readFileSync(path.join(process.env.UPLOAD_DIR, path.basename(new URL(url).pathname)));
    assert.deepEqual(stored, PNG);
  });

  it('should reject a listing photo that does not show clothing with 422', async () => {
    verdict = 'not-clothing';
    const before = storedFiles().length;
    assert.equal((await upload(uniquePng(), 'cat.png')).status, 422);
    assert.equal(storedFiles().length, before);
  });

  it('should accept a safe avatar that is not clothing', async () => {
    verdict = 'not-clothing';
    assert.equal((await upload(uniquePng(), 'face.png', { kind: 'avatar' })).status, 201);
  });

  it('should reject an unsafe image even as an avatar', async () => {
    verdict = 'unsafe';
    assert.equal((await upload(uniquePng(), 'bad.png', { kind: 'avatar' })).status, 422);
    assert.equal((await upload(uniquePng(), 'bad.png')).status, 422);
  });

  it('should store nothing and return 503 when the AI engine fails', async () => {
    verdict = 'down';
    const before = storedFiles().length;
    assert.equal((await upload(uniquePng(), 'x.png')).status, 503);
    assert.equal(storedFiles().length, before);
  });

  it('should reuse the analysis of identical bytes instead of calling the engine again', async () => {
    const image = uniquePng();
    const form = new FormData();
    form.append('image', new Blob([image]), 'a.png');
    const analyzed = await fetch(`${baseUrl}/ai/analyze`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
    assert.equal(analyzed.status, 200);
    assert.equal((await upload(image, 'a.png')).status, 201);
    assert.equal(engineCalls, 1);
  });

  it('should reject uploads without a token', async () => {
    assert.equal((await upload(PNG, 'pixel.png', { authToken: null })).status, 401);
  });

  it('should reject a non-image even when it is named .png', async () => {
    assert.equal((await upload(Buffer.from('<script>alert(1)</script>'), 'evil.png')).status, 400);
  });

  it('should reject files over 5 MB with 413', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    assert.equal((await upload(big, 'big.png')).status, 413);
  });

  it('should return 404 for a missing file', async () => {
    assert.equal((await fetch(`${baseUrl}/uploads/does-not-exist.png`)).status, 404);
  });
});
