'use strict';

const router = require('express').Router();
const verifyToken = require('../middlewares/verifyToken');
const notificationController = require('../controllers/notificationController');
const validate = require('../middlewares/validate');
const { pageQuerySchema } = require('../validators/querySchemas');

// GET /notifications/:userId?cursor=&limit=10 – protected: users can only read their own notifications.
router.get('/notifications/:userId', verifyToken, validate(pageQuerySchema, 'query'), notificationController.getNotifications);

module.exports = router;
