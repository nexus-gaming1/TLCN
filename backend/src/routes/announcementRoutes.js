// src/routes/announcementRoutes.js
const express = require('express');
const router = express.Router();
const announcementController = require('../controllers/announcementController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { UserRole } = require('../constants/enums');

// 1. Route công khai: Mọi khách hàng đều có thể xem các thông báo đang bật
router.get('/active', announcementController.getActiveAnnouncements);

// 2. Nhóm Route Quản trị: Bắt buộc đăng nhập và CHỈ cho phép vai trò ADMIN
router.use(authenticateToken);

router.get(
  '/',
  authorizeRoles(UserRole.ADMIN),
  announcementController.getAllAnnouncements
);

router.post(
  '/',
  authorizeRoles(UserRole.ADMIN),
  announcementController.createAnnouncement
);

router.put(
  '/:id',
  authorizeRoles(UserRole.ADMIN),
  announcementController.updateAnnouncement
);

router.patch(
  '/:id/toggle',
  authorizeRoles(UserRole.ADMIN),
  announcementController.toggleActive
);

router.delete(
  '/:id',
  authorizeRoles(UserRole.ADMIN),
  announcementController.deleteAnnouncement
);

module.exports = router;