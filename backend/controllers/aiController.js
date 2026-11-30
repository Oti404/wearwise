'use strict';

const aiService = require('../services/aiService');
const { detectImageExtension } = require('../services/storageService');
const AppError = require('../middlewares/AppError');

const analyzeImage = async (req, res) => {
  if (!req.file) throw new AppError('No image provided in the "image" field.', 400);

  // Trust the file's bytes, not the client's Content-Type: reject non-images before they reach the AI engine.
  const ext = detectImageExtension(req.file.buffer);
  if (!ext) throw new AppError('Only JPEG, PNG and WebP images are allowed.', 400);

  const result = await aiService.classifyImage(req.file.buffer, ext);
  res.json(result);
};

module.exports = { analyzeImage };
