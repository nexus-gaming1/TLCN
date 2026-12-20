const express = require('express');
const router = express.Router();
const serviceCatalogController = require('../controllers/serviceCatalogController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { UserRole } = require('../constants/enums');

// ------------ Service Category Endpoints  -------------
// STAFF/EMPLOYEE được phép đọc (GET); chỉ ADMIN được tạo/sửa/xóa
router.get('/categories', serviceCatalogController.getCategories);
router.get('/categories/:id', serviceCatalogController.getCategoryById);
router.post('/categories', authenticateToken, authorizeRoles(UserRole.ADMIN), serviceCatalogController.createCategory);
router.put('/categories/:id', authenticateToken, authorizeRoles(UserRole.ADMIN), serviceCatalogController.updateCategory);
router.delete('/categories/:id', authenticateToken, authorizeRoles(UserRole.ADMIN), serviceCatalogController.deleteCategory);

// ----------- Service Item Endpoints -----------
router.get('/items', serviceCatalogController.getItems);
router.get('/items/:id', serviceCatalogController.getItemById);
router.post('/items', authenticateToken, authorizeRoles(UserRole.ADMIN), serviceCatalogController.createItem);
router.put('/items/:id', authenticateToken, authorizeRoles(UserRole.ADMIN), serviceCatalogController.updateItem);
router.patch('/items/:id/stock', authenticateToken, authorizeRoles(UserRole.ADMIN), serviceCatalogController.adjustStock);
router.delete('/items/:id', authenticateToken, authorizeRoles(UserRole.ADMIN), serviceCatalogController.deleteItem);

module.exports = router;