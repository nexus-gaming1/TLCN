const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const http = require('node:http');

const serviceCatalogRoutes = require('../../../src/routes/serviceCatalogRoutes');
const comboRoutes = require('../../../src/routes/comboRoutes');
const serviceCatalogService = require('../../../src/services/serviceCatalogService');
const comboTimeService = require('../../../src/services/comboTimeService');
const errorHandler = require('../../../src/middleware/errorHandler');
const { generateToken } = require('../../../src/utils/jwt');
const { UserRole } = require('../../../src/constants/enums');

test('[CATALOG-RBAC] serviceCatalogRoutes and comboRoutes enforce ADMIN-only mutations and allow STAFF read-only', async (suite) => {
  const adminToken = generateToken({ user_id: 1, username: 'admin', role: UserRole.ADMIN });
  const staffToken = generateToken({ user_id: 2, username: 'staff', role: UserRole.EMPLOYEE });
  const memberToken = generateToken({ user_id: 3, username: 'member', role: UserRole.MEMBER });

  const origCatalog = {
    getAllCategoriesWithItems: serviceCatalogService.getAllCategoriesWithItems,
    getAllItems: serviceCatalogService.getAllItems,
    createCategory: serviceCatalogService.createCategory,
    updateCategory: serviceCatalogService.updateCategory,
    deleteCategory: serviceCatalogService.deleteCategory,
    createItem: serviceCatalogService.createItem,
    updateItem: serviceCatalogService.updateItem,
    adjustStock: serviceCatalogService.adjustStock,
    deleteItem: serviceCatalogService.deleteItem
  };
  const origCombo = {
    getAllPackages: comboTimeService.getAllPackages,
    createPackage: comboTimeService.createPackage,
    updatePackage: comboTimeService.updatePackage,
    togglePackageStatus: comboTimeService.togglePackageStatus,
    deletePackage: comboTimeService.deletePackage,
    setComboItems: comboTimeService.setComboItems
  };

  serviceCatalogService.getAllCategoriesWithItems = async () => [{ category_id: 1, name: 'Đồ uống', ServiceItems: [] }];
  serviceCatalogService.getAllItems = async () => [{ service_item_id: 1, name: 'Sting', price: 15000 }];
  serviceCatalogService.createCategory = async (d) => ({ category_id: 2, ...d });
  serviceCatalogService.updateCategory = async (id, d) => ({ category_id: Number(id), ...d });
  serviceCatalogService.deleteCategory = async () => ({ success: true });
  serviceCatalogService.createItem = async (d) => ({ service_item_id: 2, ...d });
  serviceCatalogService.updateItem = async (id, d) => ({ service_item_id: Number(id), ...d });
  serviceCatalogService.adjustStock = async (id, delta) => ({ service_item_id: Number(id), stock_quantity: 10 + delta });
  serviceCatalogService.deleteItem = async () => ({ success: true });

  comboTimeService.getAllPackages = async () => [{ combo_id: 1, name: 'Combo Đêm', price: 30000 }];
  comboTimeService.createPackage = async (d) => ({ combo_id: 2, ...d });
  comboTimeService.updatePackage = async (id, d) => ({ combo_id: Number(id), ...d });
  comboTimeService.togglePackageStatus = async (id, active) => ({ combo_id: Number(id), is_active: active });
  comboTimeService.deletePackage = async () => ({ success: true });
  comboTimeService.setComboItems = async () => ({ success: true });

  const app = express();
  app.use(express.json());
  app.use('/api/catalog', serviceCatalogRoutes);
  app.use('/api/catalog/combos', comboRoutes);
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/catalog`;

  suite.after(async () => {
    Object.assign(serviceCatalogService, origCatalog);
    Object.assign(comboTimeService, origCombo);
    await new Promise((resolve) => server.close(resolve));
  });

  await suite.test('[RBAC-01] STAFF (EMPLOYEE) can read F&B categories, items, and combos (200)', async () => {
    const resCat = await fetch(`${baseUrl}/categories`, { headers: { Authorization: `Bearer ${staffToken}` } });
    assert.equal(resCat.status, 200);
    const resItems = await fetch(`${baseUrl}/items`, { headers: { Authorization: `Bearer ${staffToken}` } });
    assert.equal(resItems.status, 200);
    const resCombos = await fetch(`${baseUrl}/combos?includeInactive=true`, { headers: { Authorization: `Bearer ${staffToken}` } });
    assert.equal(resCombos.status, 200);
  });

  await suite.test('[RBAC-02] Unauthenticated mutation endpoints return 401', async () => {
    const endpoints = [
      ['POST', '/categories'],
      ['PUT', '/categories/1'],
      ['DELETE', '/categories/1'],
      ['POST', '/items'],
      ['PUT', '/items/1'],
      ['PATCH', '/items/1/stock'],
      ['DELETE', '/items/1'],
      ['POST', '/combos'],
      ['PUT', '/combos/1'],
      ['PATCH', '/combos/1/status'],
      ['DELETE', '/combos/1'],
      ['PUT', '/combos/1/items']
    ];
    for (const [method, path] of endpoints) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'DELETE' ? undefined : JSON.stringify({})
      });
      assert.equal(res.status, 401, `${method} ${path} without token must return 401`);
    }
  });

  await suite.test('[RBAC-03] STAFF (EMPLOYEE) and MEMBER get 403 Forbidden on all F&B and Combo mutations', async () => {
    const endpoints = [
      ['POST', '/categories', { name: 'Snack' }],
      ['PUT', '/categories/1', { name: 'Snack 2' }],
      ['DELETE', '/categories/1'],
      ['POST', '/items', { name: 'Mì tôm', price: 15000, category_id: 1 }],
      ['PUT', '/items/1', { name: 'Mì trứng' }],
      ['PATCH', '/items/1/stock', { delta: 5 }],
      ['DELETE', '/items/1'],
      ['POST', '/combos', { name: 'Combo Mới', price: 25000, duration_minutes: 120 }],
      ['PUT', '/combos/1', { name: 'Combo Sửa' }],
      ['PATCH', '/combos/1/status', { is_active: false }],
      ['DELETE', '/combos/1'],
      ['PUT', '/combos/1/items', { items: [] }]
    ];
    for (const token of [staffToken, memberToken]) {
      for (const [method, path, body] of endpoints) {
        const res = await fetch(`${baseUrl}${path}`, {
          method,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: body ? JSON.stringify(body) : undefined
        });
        assert.equal(res.status, 403, `${method} ${path} must return 403 for non-ADMIN`);
      }
    }
  });

  await suite.test('[RBAC-04] ADMIN succeeds on F&B and Combo mutations', async () => {
    const resCreateCat = await fetch(`${baseUrl}/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ name: 'Đồ ăn nhanh' })
    });
    assert.equal(resCreateCat.status, 201);

    const resStock = await fetch(`${baseUrl}/items/1/stock`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ delta: 2 })
    });
    assert.equal(resStock.status, 200);

    const resCombo = await fetch(`${baseUrl}/combos/1/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ is_active: false })
    });
    assert.equal(resCombo.status, 200);
  });
});
