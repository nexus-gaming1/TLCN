const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profileController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { createAuthRateLimiter } = require('../middleware/authRateLimiter');
const { UserRole } = require('../constants/enums');

const emailOtpRateLimiter = createAuthRateLimiter({
  maxRequests: 5,
  windowMs: 15 * 60 * 1000,
  scope: 'profile_email_otp'
});

/**
 * Customer Profile Routes
 * Chỉ cho phép tài khoản Hội viên (MEMBER) truy cập hồ sơ cá nhân.
 */
router.use(authenticateToken, authorizeRoles(UserRole.MEMBER));

router.get('/me', (req, res, next) => profileController.getProfile(req, res, next));
router.get('/', (req, res, next) => profileController.getProfile(req, res, next));
router.get('/:id', (req, res, next) => profileController.getProfile(req, res, next));

router.post('/email/request-otp', emailOtpRateLimiter, (req, res, next) => profileController.requestEmailOtp(req, res, next));
router.post('/:id/email/request-otp', emailOtpRateLimiter, (req, res, next) => profileController.requestEmailOtp(req, res, next));
router.post('/email/verify-otp', emailOtpRateLimiter, (req, res, next) => profileController.verifyEmailOtp(req, res, next));
router.post('/:id/email/verify-otp', emailOtpRateLimiter, (req, res, next) => profileController.verifyEmailOtp(req, res, next));

router.put('/password', (req, res, next) => profileController.changePassword(req, res, next));
router.put('/:id/password', (req, res, next) => profileController.changePassword(req, res, next));
router.put('/', (req, res, next) => profileController.updateProfile(req, res, next));
router.put('/:id', (req, res, next) => profileController.updateProfile(req, res, next));

router.post('/:id/avatar', (req, res, next) => profileController.updateAvatar(req, res, next));
router.delete('/avatar', (req, res, next) => profileController.resetAvatar(req, res, next));
router.delete('/:id/avatar', (req, res, next) => profileController.resetAvatar(req, res, next));

module.exports = router;

