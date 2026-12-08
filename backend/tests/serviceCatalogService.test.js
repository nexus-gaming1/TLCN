const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const serviceCatalogService = require('../src/services/serviceCatalogService');

const ServiceCatalogService = serviceCatalogService.constructor;

function createMockRepo(overrides = {}) {
  return {
    findAllCategoriesWithItems: async () => [{ category_id: 1, name: 'Đồ uống', items: [] }],
    findCategoryById: async (id) => (Number(id) === 1 ? { category_id: 1, name: 'Đồ uống' } : null),
    findCategoryByName: async () => null,
    createCategory: async (payload) => ({ category_id: 10, ...payload }),
    updateCategory: async (cat, payload) => ({ ...cat, ...payload }),
    countItemsByCategoryId: async () => 0,
    deleteCategory: async () => 1,
    findAllItems: async () => [{ service_item_id: 1, name: 'Sting' }],
    findItemById: async () => null,
    findItemByName: async () => null,
    createItem: async (payload) => ({ service_item_id: 100, ...payload }),
    updateItem: async (_item, values) => ({ ...values }),
    deleteItem: async () => 1,
    ...overrides
  };
}

describe('ServiceCatalogService - Quản lý Danh mục (Category)', () => {
  it('getAllCategoriesWithItems và getCategoryById trả dữ liệu hoặc báo 404 khi không tồn tại', async () => {
    const service = new ServiceCatalogService(createMockRepo());

    const list = await service.getAllCategoriesWithItems();
    assert.strictEqual(list.length, 1);

    const found = await service.getCategoryById(1);
    assert.strictEqual(found.name, 'Đồ uống');

    await assert.rejects(
      () => service.getCategoryById(999),
      (err) => err.statusCode === 404
    );
  });

  it('createCategory chặn tên rỗng (400), trùng tên (409) và tạo mới thành công khi hợp lệ', async () => {
    const service = new ServiceCatalogService(
      createMockRepo({
        findCategoryByName: async (name) => (name === 'Đồ uống' ? { category_id: 1, name } : null)
      })
    );

    await assert.rejects(
      () => service.createCategory({ name: '   ' }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.createCategory({ name: 'Đồ uống' }),
      (err) => err.statusCode === 409
    );

    const created = await service.createCategory({ name: '  Đồ ăn nhanh  ' });
    assert.strictEqual(created.name, 'Đồ ăn nhanh');
  });

  it('updateCategory kiểm tra rỗng (400), không thấy (404), trùng danh mục khác (409) và cho phép giữ tên chính nó', async () => {
    const service = new ServiceCatalogService(
      createMockRepo({
        findCategoryByName: async (name) => {
          if (name === 'Trùng Khác') return { category_id: 2, name };
          if (name === 'Đồ uống') return { category_id: 1, name };
          return null;
        }
      })
    );

    await assert.rejects(
      () => service.updateCategory('1', { name: '' }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.updateCategory('99', { name: 'Mới' }),
      (err) => err.statusCode === 404
    );
    await assert.rejects(
      () => service.updateCategory('1', { name: 'Trùng Khác' }),
      (err) => err.statusCode === 409
    );

    const updatedSame = await service.updateCategory('1', { name: 'Đồ uống' });
    assert.strictEqual(updatedSame.name, 'Đồ uống');
  });

  it('deleteCategory chặn không thấy (404), đang chứa món (400) và xóa sạch khi danh mục rỗng', async () => {
    const busyService = new ServiceCatalogService(
      createMockRepo({ countItemsByCategoryId: async () => 3 })
    );
    await assert.rejects(
      () => busyService.deleteCategory(99),
      (err) => err.statusCode === 404
    );
    await assert.rejects(
      () => busyService.deleteCategory(1),
      (err) => err.statusCode === 400 && err.message.includes('3 món')
    );

    const emptyService = new ServiceCatalogService(createMockRepo());
    assert.strictEqual(await emptyService.deleteCategory(1), true);
  });
});

describe('ServiceCatalogService - Tạo & Cập nhật Món dịch vụ (createItem / updateItem)', () => {
  it('createItem kiểm tra đầy đủ validation tên, giá, tồn kho, danh mục, trùng tên và ép kiểu track_inventory', async () => {
    const service = new ServiceCatalogService(
      createMockRepo({
        findItemByName: async (name) => (name === 'Sting Dâu' ? { service_item_id: 1, name } : null)
      })
    );

    await assert.rejects(
      () => service.createItem({ name: ' ', price: 15000, category_id: 1 }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.createItem({ name: 'Nước suối', price: -5000, category_id: 1 }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.createItem({ name: 'Nước suối', price: 10000, stock_quantity: 'abc', track_inventory: true, category_id: 1 }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.createItem({ name: 'Nước suối', price: 10000, stock_quantity: -1, track_inventory: true, category_id: 1 }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.createItem({ name: 'Nước suối', price: 10000, stock_quantity: 5 }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.createItem({ name: 'Nước suối', price: 10000, stock_quantity: 5, category_id: 999 }),
      (err) => err.statusCode === 404
    );
    await assert.rejects(
      () => service.createItem({ name: 'Sting Dâu', price: 15000, stock_quantity: 5, category_id: 1 }),
      (err) => err.statusCode === 409
    );

    // Món đóng gói có quản lý tồn kho
    const packaged = await service.createItem({
      name: '  Pepsi Lon  ',
      price: '15000',
      stock_quantity: '24',
      track_inventory: 'true',
      is_available: 1,
      category_id: '1'
    });
    assert.strictEqual(packaged.name, 'Pepsi Lon');
    assert.strictEqual(packaged.price, 15000);
    assert.strictEqual(packaged.stock_quantity, 24);
    assert.strictEqual(packaged.track_inventory, true);
    assert.strictEqual(packaged.is_available, true);
    assert.strictEqual(packaged.category_id, 1);

    // Món bếp chế biến (track_inventory = 'false') luôn ép stock_quantity = 0
    const cooked = await service.createItem({
      name: 'Mì Xào Trứng',
      price: 35000,
      stock_quantity: 'abc',
      track_inventory: 'false',
      is_available: '0',
      category_id: 1
    });
    assert.strictEqual(cooked.track_inventory, false);
    assert.strictEqual(cooked.stock_quantity, 0);
    assert.strictEqual(cooked.is_available, false);
  });

  it('updateItem kiểm tra các nhánh lỗi (404/400/409) và reset stock_quantity = 0 khi tắt track_inventory', async () => {
    const baseItem = () => ({
      service_item_id: 5,
      name: 'Mì Ly',
      price: 18000,
      stock_quantity: 12,
      track_inventory: true,
      is_available: true,
      category_id: 1,
      min_discount_rank: null,
      get dataValues() {
        return {
          service_item_id: this.service_item_id,
          name: this.name,
          price: this.price,
          stock_quantity: this.stock_quantity,
          track_inventory: this.track_inventory,
          is_available: this.is_available,
          category_id: this.category_id,
          min_discount_rank: this.min_discount_rank
        };
      }
    });

    const service = new ServiceCatalogService(
      createMockRepo({
        findItemById: async (id) => (Number(id) === 5 ? baseItem() : null),
        findItemByName: async (name) => (name === 'Trùng Món Khác' ? { service_item_id: 99, name } : null)
      })
    );

    await assert.rejects(
      () => service.updateItem(999, { name: 'A' }),
      (err) => err.statusCode === 404
    );
    await assert.rejects(
      () => service.updateItem(5, { name: '   ' }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.updateItem(5, { name: 'Trùng Món Khác' }),
      (err) => err.statusCode === 409
    );
    await assert.rejects(
      () => service.updateItem(5, { price: -100 }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.updateItem(5, { stock_quantity: 'bad' }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.updateItem(5, { category_id: 999 }),
      (err) => err.statusCode === 404
    );

    const updated = await service.updateItem('5', {
      name: 'Mì Trộn Đặc Biệt',
      price: '28000',
      stock_quantity: '15',
      category_id: '1',
      min_discount_rank: 2,
      track_inventory: false,
      is_available: 'false'
    });
    assert.strictEqual(updated.name, 'Mì Trộn Đặc Biệt');
    assert.strictEqual(updated.price, 28000);
    assert.strictEqual(updated.track_inventory, false);
    assert.strictEqual(updated.stock_quantity, 0);
    assert.strictEqual(updated.is_available, false);
    assert.strictEqual(updated.min_discount_rank, 2);
  });
});

describe('ServiceCatalogService - Tải danh sách, Điều chỉnh kho (adjustStock) & Xóa món', () => {
  it('getAllItems, getItemById và deleteItem hoạt động đúng cả trường hợp tìm thấy và 404', async () => {
    const service = new ServiceCatalogService(
      createMockRepo({
        findItemById: async (id) => (Number(id) === 7 ? { service_item_id: 7, name: 'Trà Đào' } : null)
      })
    );

    const all = await service.getAllItems({ category_id: 1 });
    assert.strictEqual(all.length, 1);

    const item = await service.getItemById(7);
    assert.strictEqual(item.name, 'Trà Đào');

    await assert.rejects(
      () => service.getItemById(404),
      (err) => err.statusCode === 404
    );
    await assert.rejects(
      () => service.deleteItem(404),
      (err) => err.statusCode === 404
    );
    assert.strictEqual(await service.deleteItem(7), true);
  });

  it('adjustStock chặn món không quản lý kho, số lượng NaN, xuất âm kho và cộng/trừ kho hợp lệ', async () => {
    let adjustedDelta = 0;
    const itemsMap = {
      1: {
        service_item_id: 1,
        track_inventory: false,
        stock_quantity: 0
      },
      2: {
        service_item_id: 2,
        track_inventory: true,
        stock_quantity: 5,
        adjustStock: async function (delta) {
          adjustedDelta = delta;
          this.stock_quantity += delta;
        }
      }
    };

    const service = new ServiceCatalogService(
      createMockRepo({
        findItemById: async (id) => itemsMap[Number(id)] || null
      })
    );

    await assert.rejects(
      () => service.adjustStock(999, { quantity: 5 }),
      (err) => err.statusCode === 404
    );
    await assert.rejects(
      () => service.adjustStock(1, { quantity: 5 }),
      (err) => err.statusCode === 400 && err.message.includes('không quản lý số lượng tồn kho')
    );
    await assert.rejects(
      () => service.adjustStock(2, { quantity: 'not-a-number' }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => service.adjustStock(2, { quantity: -10 }),
      (err) => err.statusCode === 400 && err.message.includes('Tồn kho không đủ')
    );

    const updatedItem = await service.adjustStock(2, { quantity: '-3' });
    assert.strictEqual(adjustedDelta, -3);
    assert.strictEqual(updatedItem.stock_quantity, 2);
  });
});