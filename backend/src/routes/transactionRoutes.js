const express = require('express');
const router = express.Router();
const transactionController = require('../controllers/transactionController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { UserRole } = require('../constants/enums');

const webhookController = require('../controllers/webhookController');
const { verifySePayWebhook } = require('../middleware/webhookAuthMiddleware');

// Customer Wallet History Route (Đặt trước route động /:id, chống IDOR ở tầng Controller)
router.get('/my-transactions', authenticateToken, authorizeRoles(UserRole.MEMBER), transactionController.getMyTransactions);

// Internal Transaction Routes (Bảo vệ bằng JWT & Role-Based Access Control)
router.get('/', authenticateToken, authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE), transactionController.getTransactions);
router.post('/topup', authenticateToken, authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE), transactionController.createTopUp);
router.post('/withdraw', authenticateToken, authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE), transactionController.createWithdraw);
router.post('/bonus-topup', authenticateToken, authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE), transactionController.createBonusTopUp);
router.post('/bonus-withdraw', authenticateToken, authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE), transactionController.createBonusWithdraw);
router.post('/:id/refund', authenticateToken, authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE), transactionController.refundTransaction);

// Alias tương thích ngược cho Webhook SePay (Khuyến nghị dùng route chính /api/webhooks/sepay)
router.post('/webhook/sepay', verifySePayWebhook, webhookController.handleSePay.bind(webhookController));

module.exports = router;
