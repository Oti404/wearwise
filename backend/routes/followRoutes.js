'use strict';

const router = require('express').Router();
const ctrl = require('../controllers/followController');
const verifyToken = require('../middlewares/verifyToken');
const validate = require('../middlewares/validate');
const {
    pageQuerySchema,
    suggestedUsersQuerySchema,
    userSearchQuerySchema,
} = require('../validators/querySchemas');

// Protected routes (require auth)
router.post('/follow', verifyToken, ctrl.follow);
router.delete('/follow', verifyToken, ctrl.unfollow);
router.get('/follow-status/:targetUserId', verifyToken, ctrl.followStatus);
router.get('/following-feed', verifyToken, validate(pageQuerySchema, 'query'), ctrl.getFollowingFeed);

// Semi-public (auth optional for suggested users)
router.get('/community/suggested', verifyToken, validate(suggestedUsersQuerySchema, 'query'), ctrl.getSuggestedUsers);

// Public routes
router.get('/followers/:userId', ctrl.getFollowers);
router.get('/following/:userId', ctrl.getFollowing);
router.get('/public-profile/:userId', ctrl.getPublicProfile);
router.get('/community/search', validate(userSearchQuerySchema, 'query'), ctrl.searchUsers);

module.exports = router;
