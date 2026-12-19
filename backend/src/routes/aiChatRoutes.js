const express = require('express');
const router = express.Router();
const aiChatController = require('../controllers/aiChatController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { aiChatRateLimiter } = require('../middleware/aiChatRateLimiter');

router.use(authenticateToken, authorizeRoles('MEMBER', 'CUSTOMER'));

router.post('/chat', aiChatRateLimiter, aiChatController.chat);
router.get('/quota', aiChatController.getQuota);
router.get('/sessions', aiChatController.listSessions);
router.get('/sessions/:sessionId/messages', aiChatController.getSessionMessages);
router.delete('/sessions/:sessionId', aiChatController.deleteSession);
router.delete('/sessions', aiChatController.clearAllSessions);

module.exports = router;
