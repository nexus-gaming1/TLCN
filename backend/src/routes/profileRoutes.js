const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profileController');
const { authenticateToken } = require('../middleware/authMiddleware');

/**
 * Customer Profile Routes
 * All profile endpoints require a valid authenticated JWT token.
 */
router.use(authenticateToken);

router.get('/me', (req, res, next) => profileController.getProfile(req, res, next));
router.get('/', (req, res, next) => profileController.getProfile(req, res, next));
router.get('/:id', (req, res, next) => profileController.getProfile(req, res, next));

router.put('/password', (req, res, next) => profileController.changePassword(req, res, next));
router.put('/:id/password', (req, res, next) => profileController.changePassword(req, res, next));
router.put('/', (req, res, next) => profileController.updateProfile(req, res, next));
router.put('/:id', (req, res, next) => profileController.updateProfile(req, res, next));

router.post('/:id/avatar', (req, res, next) => profileController.updateAvatar(req, res, next));
router.delete('/avatar', (req, res, next) => profileController.resetAvatar(req, res, next));
router.delete('/:id/avatar', (req, res, next) => profileController.resetAvatar(req, res, next));

module.exports = router;

