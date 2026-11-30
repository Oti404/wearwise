'use strict';

/**
 * AI concurrency gate — a slow stub engine stands in for the Python service, so the test
 * can observe how many analyses reach it at once. Skipped when DATABASE_URL is not set.
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');

const skip = !process.env.DATABASE_URL && 'DATABASE_URL not set';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

describe('AiService concurrency gate (HTTP)', { skip }, () => {
  let server;
  let engine;
  let baseUrl;
  let client;
  let token;
  let inFlight = 0;
  let peak = 0;
  const email = `ai-gate-${Date.now()}@example.com`;

  const analyze = () => {
    const form = new FormData();
    form.append('image', new Blob([PNG]), 'image.png');
    return fetch(`${baseUrl}/ai/analyze`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  };

  before(async () => {
    // Stub engine: answers after 300 ms and records the highest number of parallel requests.
    engine = http.createServer((req, res) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      req.resume();
      req.on('end', () => setTimeout(() => {
        inFlight -= 1;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ is_clothing: true, ai_suggestions: { is_safe: true } }));
      }, 300));
    });
    engine.listen(0);
    await new Promise((resolve) => engine.once('listening', resolve));
    process.env.AI_ENGINE_URL = `http://127.0.0.1:${engine.address().port}`;

    const app = require('../../app');
    ({ client } = require('../../drizzle/db'));
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const res = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'ai-gate-password', firstName: 'Ai', lastName: 'Gate', phone: `07${String(Date.now()).slice(-8)}${Math.floor(Math.random() * 10)}` }),
    });
    ({ token } = await res.json());
  });

  after(async () => {
    await client`DELETE FROM users WHERE email = ${email}`;
    server.close();
    engine.close();
    await client.end();
  });

  it('should run at most 2 analyses at once and reject the overflow with 503', async () => {
    const statuses = (await Promise.all(Array.from({ length: 10 }, analyze))).map((r) => r.status);

    assert.ok(peak <= 2, `engine saw ${peak} parallel requests`);
    // 2 running + 4 queued succeed; the remaining 4 are told the service is busy.
    assert.equal(statuses.filter((s) => s === 200).length, 6);
    assert.equal(statuses.filter((s) => s === 503).length, 4);
  });

  it('should accept new analyses once the queue has drained', async () => {
    assert.equal((await analyze()).status, 200);
  });
});
