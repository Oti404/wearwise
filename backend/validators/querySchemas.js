'use strict';

const { z } = require('zod');

// Hard cap for every list endpoint: an uncapped ?limit= would let one request dump a whole table.
const MAX_PAGE_SIZE = 50;

const limit = (fallback) => z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(fallback);

// Cursors are the ISO `createdAt` of the last item; anything else would reach Postgres as an Invalid Date.
const cursor = z.string().datetime({ offset: true }).optional();

const pageQuerySchema = z.object({ cursor, limit: limit(10) });

const clothesFeedQuerySchema = pageQuerySchema.extend({
  excludeUser: z.string().max(64).optional(),
});

const suggestedUsersQuerySchema = z.object({ limit: limit(20) });

const userSearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  limit: limit(20),
});

module.exports = {
  MAX_PAGE_SIZE,
  pageQuerySchema,
  clothesFeedQuerySchema,
  suggestedUsersQuerySchema,
  userSearchQuerySchema,
};
