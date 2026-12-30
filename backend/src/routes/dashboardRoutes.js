const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { UserRole } = require('../constants/enums');

// Route Lấy Dữ Liệu Dashboard Tổng Quan (Chỉ Quản trị viên và Nhân viên)
router.get(
  '/overview',
  authenticateToken,
  authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE),
  (req, res) => dashboardController.getOverview(req, res)
);

module.exports = router;