'use strict';

const crypto = require('crypto');
const axios = require('axios');
const FormData = require('form-data');
const AppError = require('../middlewares/AppError');

// Inference is CPU-bound and the production VM has 2 shared vCPUs and 1 GB RAM. Running more
// requests at once only makes every one of them slower (and risks memory pressure), so a few
// run at a time, a short queue absorbs bursts, and anything beyond that is told to retry.
const MAX_CONCURRENT = Number(process.env.AI_MAX_CONCURRENCY) || 2;
const MAX_QUEUED = Number(process.env.AI_MAX_QUEUE) || 4;

let active = 0;
const waiting = [];

function acquireSlot() {
  if (active < MAX_CONCURRENT) {
    active += 1;
    return Promise.resolve();
  }
  if (waiting.length >= MAX_QUEUED) {
    return Promise.reject(new AppError('The AI service is busy. Please try again in a few seconds.', 503));
  }
  return new Promise((resolve) => waiting.push(resolve));
}

function releaseSlot() {
  const next = waiting.shift();
  // Hand the slot straight to the next waiter; only free it when nobody is queued.
  if (next) next();
  else active -= 1;
}

/**
 * Proxy an image buffer to the Python AI engine.
 *
 * @param {Buffer} buffer   - Image bytes (type already checked by the caller)
 * @param {string} filename - File name sent to the engine
 * @param {string} mimetype - MIME type
 * @returns {object} AI engine response JSON
 */
async function analyzeImage(buffer, filename, mimetype) {
  const AI_ENGINE_URL = process.env.AI_ENGINE_URL;
  if (!AI_ENGINE_URL) {
    console.error('[aiService] AI_ENGINE_URL is not set.');
    throw new AppError('AI service is not configured.', 500);
  }

  await acquireSlot();
  try {
    const form = new FormData();
    form.append('file', buffer, { filename: filename || 'upload.jpg', contentType: mimetype });
    // The engine only listens on the internal Docker network, so no auth header is needed.
    const response = await axios.post(`${AI_ENGINE_URL}/classify/file`, form, {
      headers: form.getHeaders(),
      timeout: 30000,
    });
    return response.data;
  } catch (err) {
    console.error('[aiService] AI Engine error:', err.message);
    // Pass client errors (bad or oversized image) through instead of masking them as an outage.
    const status = err.response?.status;
    if (status === 400 || status === 413) {
      throw new AppError(err.response.data?.detail || 'Invalid image.', status);
    }
    throw new AppError('The AI service is unavailable right now.', 503);
  } finally {
    releaseSlot();
  }
}

// The add-item screen analyses each photo for prefill, then uploads the same bytes, and the upload
// is checked again server-side. Remembering recent results by content hash keeps that to one
// inference per photo. Bounded in size and age, so memory use stays small.
const CACHE_TTL_MS = 15 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const resultCache = new Map();

const hashOf = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

function cacheGet(key) {
  const hit = resultCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    resultCache.delete(key);
    return null;
  }
  return hit.result;
}

function cacheSet(key, result) {
  if (resultCache.size >= CACHE_MAX_ENTRIES) {
    // Maps iterate in insertion order, so the first key is the oldest entry.
    resultCache.delete(resultCache.keys().next().value);
  }
  resultCache.set(key, { result, expiresAt: Date.now() + CACHE_TTL_MS });
}

const MIME_BY_EXT = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/**
 * Classify an image, reusing the result if the same bytes were classified recently.
 *
 * @param {Buffer} buffer Image bytes as sent by the client (the cache key)
 * @param {'jpg'|'png'|'webp'} ext Type detected from the magic bytes
 * @param {Buffer} [engineBuffer] Bytes to send on a cache miss (e.g. without metadata); defaults to `buffer`
 */
async function classifyImage(buffer, ext, engineBuffer = buffer) {
  const key = hashOf(buffer);
  const cached = cacheGet(key);
  if (cached) return cached;

  const result = await analyzeImage(engineBuffer, `image.${ext}`, MIME_BY_EXT[ext]);
  cacheSet(key, result);
  return result;
}

module.exports = { analyzeImage, classifyImage };
