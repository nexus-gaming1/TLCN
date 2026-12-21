// src/routes/gameRoutes.js
const express = require('express');
const router = express.Router();
const gameController = require('../controllers/gameController');
const categoryController = require('../controllers/categoryController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { optionalGameCoverUpload } = require('../middleware/uploadImageMiddleware');
const { UserRole } = require('../constants/enums');

// Thống kê KPIs
router.get('/metrics', gameController.getMetrics);

// Danh mục trò chơi (Ủy quyền cho CategoryController chuyên trách)
router.get('/categories', categoryController.getCategories);
router.post('/categories', authenticateToken, authorizeRoles(UserRole.ADMIN), categoryController.createCategory);

// Customer: Danh sách game theo phiên thuê & Mở game (đặt trước /:id)
router.get('/customer/catalog', authenticateToken, gameController.getCustomerGames);
router.post('/customer/:id/launch', authenticateToken, gameController.launchCustomerGame);

// Admin: Quản lý liên kết Game - Computer (STAFF bị chặn 403)
router.get('/:id/computers', authenticateToken, authorizeRoles(UserRole.ADMIN), gameController.getGameAssignments);
router.post('/:id/computers', authenticateToken, authorizeRoles(UserRole.ADMIN), gameController.assignComputers);
router.delete('/:id/computers/:computerId', authenticateToken, authorizeRoles(UserRole.ADMIN), gameController.unassignComputer);
router.delete('/:id/computers', authenticateToken, authorizeRoles(UserRole.ADMIN), gameController.unassignComputers);

// CRUD Trò chơi (STAFF chỉ có quyền đọc GET / và GET /:id)
router.get('/', gameController.getGames);
router.get('/:id', gameController.getGameById);
router.post('/', authenticateToken, authorizeRoles(UserRole.ADMIN), optionalGameCoverUpload, gameController.createGame);
router.put('/:id', authenticateToken, authorizeRoles(UserRole.ADMIN), optionalGameCoverUpload, gameController.updateGame);
router.patch('/:id/toggle', authenticateToken, authorizeRoles(UserRole.ADMIN), gameController.toggleAvailability);
router.patch('/:id/restore', authenticateToken, authorizeRoles(UserRole.ADMIN), gameController.restoreGame);
router.delete('/:id', authenticateToken, authorizeRoles(UserRole.ADMIN), gameController.deleteGame);

module.exports = router;
