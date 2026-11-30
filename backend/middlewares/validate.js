'use strict';

/**
 * validate – Zod schema validation middleware factory.
 *
 * Usage: router.post('/path', validate(myZodSchema), controller)
 *        router.get('/path', validate(myQuerySchema, 'query'), controller)
 *
 * Validates req[source] (body by default) against the provided Zod schema.
 * On failure, returns 400 with structured error details.
 */
const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);

  if (!result.success) {
    const errors = result.error.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    return res.status(400).json({
      status: 'error',
      message: 'Invalid data.',
      errors,
    });
  }

  // Attach parsed (and potentially transformed) data back, so controllers only see validated values
  req[source] = result.data;
  next();
};

module.exports = validate;
