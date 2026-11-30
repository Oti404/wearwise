'use strict';

const rateLimit = require('express-rate-limit');

/**
 * General API rate limiter – 200 requests per 15 minutes per IP.
 */
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: 'error', message: 'Too many requests. Try again in 15 minutes.' },
});

/**
 * Strict limiter for auth/write endpoints – 30 requests per 15 minutes per IP.
 */
const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: 'error', message: 'Too many requests. Try again in 15 minutes.' },
});

/**
 * Upload limiter – 60 images per 15 minutes per IP (a listing can carry several photos).
 */
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: 'error', message: 'Too many uploads. Try again in 15 minutes.' },
});

/**
 * Per-account limiter for AI analysis – 40 analyses per 15 minutes per signed-in user.
 * Must run after verifyToken. The per-IP limiters alone can be sidestepped by rotating IPs
 * with one account; this caps what a single account can spend on the CPU-heavy engine.
 */
const aiUserLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.uid}`,
  message: { status: 'error', message: 'Too many image analyses. Try again in 15 minutes.' },
});

module.exports = { generalLimiter, writeLimiter, uploadLimiter, aiUserLimiter };
