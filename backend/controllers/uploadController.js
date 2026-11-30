'use strict';

const storageService = require('../services/storageService');
const aiService = require('../services/aiService');
const AppError = require('../middlewares/AppError');

// Avatars only need the safety check; everything else is a listing photo and must show clothing.
const KINDS = new Set(['listing', 'avatar']);

const uploadImage = async (req, res) => {
  if (!req.file) throw new AppError('No image provided in the "image" field.', 400);
  const kind = KINDS.has(req.body?.kind) ? req.body.kind : 'listing';

  const image = storageService.prepareImage(req.file.buffer);

  // Enforced here, not only in the app: a client calling the API directly must not be able to
  // publish unsafe or non-clothing images. Fails closed — if the AI engine is down, nothing is stored.
  const result = await aiService.classifyImage(req.file.buffer, image.ext, image.buffer);
  if (result?.ai_suggestions?.is_safe !== true) {
    throw new AppError('This image is not allowed.', 422);
  }
  if (kind === 'listing' && result?.is_clothing !== true) {
    throw new AppError('The photo must show a clothing item.', 422);
  }

  const url = await storageService.writeImage(image);
  res.status(201).json({ url });
};

module.exports = { uploadImage };
