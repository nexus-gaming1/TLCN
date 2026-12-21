const express = require('express');
const router = express.Router();
const serviceCatalogController = require('../controllers/serviceCatalogController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { optionalMenuItemImageUpload } = require('../middleware/uploadImageMiddleware');
const { UserRole } = require('../constants/enums');

const requireAdmin = [authenticateToken, authorizeRoles(UserRole.ADMIN)];

// ------------ Service Category Endpoints  -------------
// STAFF/EMPLOYEE được phép đọc (GET); chỉ ADMIN được tạo/sửa/xóa
router.get('/categories', serviceCatalogController.getCategories);
router.get('/categories/:id', serviceCatalogController.getCategoryById);
router.post('/categories', ...requireAdmin, serviceCatalogController.createCategory);
router.put('/categories/:id', ...requireAdmin, serviceCatalogController.updateCategory);
router.delete('/categories/:id', ...requireAdmin, serviceCatalogController.deleteCategory);

// ----------- Service Item Endpoints -----------
router.get('/items', serviceCatalogController.getItems);
router.get('/items/:id', serviceCatalogController.getItemById);
router.post('/items', ...requireAdmin, optionalMenuItemImageUpload, serviceCatalogController.createItem);
router.put('/items/:id', ...requireAdmin, optionalMenuItemImageUpload, serviceCatalogController.updateItem);
router.patch('/items/:id/stock', ...requireAdmin, serviceCatalogController.adjustStock);
router.delete('/items/:id', ...requireAdmin, serviceCatalogController.deleteItem);

module.exports = router;