'use strict';

// The web app is served from the same origin as the API (nginx proxies /api), so browsers need no
// CORS at all. Cross-origin access is only granted to origins listed explicitly in ALLOWED_ORIGINS;
// an unset variable means "no other origin", never "every origin".
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions = {
  origin: allowedOrigins.length > 0 ? allowedOrigins : false,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};

module.exports = corsOptions;
