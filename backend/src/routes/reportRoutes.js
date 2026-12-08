const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { UserRole } = require('../constants/enums');

// Prefix: /api/reports (Phân quyền chung cho Quản trị viên và Nhân viên)

// 1. Xuất file Excel báo cáo đa sheet
router.get(
  '/revenue/export',
  authenticateToken,
  authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE),
  reportController.exportRevenueReport.bind(reportController)
);

// 2. Lấy dữ liệu tổng quan (tương thích ngược)
router.get(
  '/revenue',
  authenticateToken,
  authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE),
  reportController.getRevenueReport.bind(reportController)
);

// 3. Lấy dữ liệu báo cáo tài chính chi tiết 4 Tab
router.get(
  '/details',
  authenticateToken,
  authorizeRoles(UserRole.ADMIN, UserRole.EMPLOYEE),
  reportController.getDetailedReport.bind(reportController)
);

module.exports = router;