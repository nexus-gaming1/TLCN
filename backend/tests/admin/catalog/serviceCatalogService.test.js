const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const serviceCatalogService = require('../../../src/services/serviceCatalogService');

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
  it('[CATALOG-SERVICE-01] getAllCategoriesWithItems và getCategoryById trả dữ liệu hoặc báo 404 khi không tồn tại', async () => {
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

  it('[CATALOG-SERVICE-02] createCategory chặn tên rỗng (400), trùng tên (409) và tạo mới thành công khi hợp lệ', async () => {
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

  it('[CATALOG-SERVICE-03] updateCategory kiểm tra rỗng (400), không thấy (404), trùng danh mục khác (409) và cho phép giữ tên chính nó', async () => {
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

  it('[CATALOG-SERVICE-04] deleteCategory chặn không thấy (404), đang chứa món (400) và xóa sạch khi danh mục rỗng', async () => {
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
  it('[CATALOG-SERVICE-05] createItem kiểm tra đầy đủ validation tên, giá, tồn kho, danh mục, trùng tên và ép kiểu track_inventory', async () => {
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

  it('[CATALOG-SERVICE-06] updateItem kiểm tra các nhánh lỗi (404/400/409) và reset stock_quantity = 0 khi tắt track_inventory', async () => {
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
  it('[CATALOG-SERVICE-07] getAllItems, getItemById và deleteItem hoạt động đúng cả trường hợp tìm thấy và 404', async () => {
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

  it('[CATALOG-SERVICE-08] adjustStock chặn món không quản lý kho, số lượng NaN, xuất âm kho và cộng/trừ kho hợp lệ', async () => {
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

describe('ServiceCatalogService & OrderService - Quản lý hình ảnh Cloudinary (Mock MediaHelper)', () => {
  const createMockMediaHelper = (overrides = {}) => {
    const uploadedBuffers = [];
    const deletedPublicIds = [];
    return {
      uploadedBuffers,
      deletedPublicIds,
      uploadMenuItemImage: async (buf) => {
        uploadedBuffers.push(buf);
        return {
          image_url: 'https://res.cloudinary.com/demo/image/upload/v1/nexus-cyber/menu-items/new_img.webp',
          image_public_id: 'nexus-cyber/menu-items/new_img'
        };
      },
      deleteMenuItemImage: async (publicId) => {
        deletedPublicIds.push(publicId);
        return true;
      },
      ...overrides
    };
  };

  it('[CATALOG-SERVICE-09] createItem kèm imageFile: parse chuẩn chuỗi multipart, lưu image_url & image_public_id', async () => {
    const media = createMockMediaHelper();
    const service = new ServiceCatalogService(createMockRepo(), media);
    const fakeFile = { buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) };

    const created = await service.createItem(
      {
        name: '  Trà Sữa Trân Châu  ',
        price: '35000',
        stock_quantity: '12',
        track_inventory: 'true',
        is_available: 'true',
        min_discount_rank: '',
        category_id: '1'
      },
      fakeFile
    );

    assert.strictEqual(media.uploadedBuffers.length, 1);
    assert.strictEqual(created.name, 'Trà Sữa Trân Châu');
    assert.strictEqual(created.price, 35000);
    assert.strictEqual(created.stock_quantity, 12);
    assert.strictEqual(created.track_inventory, true);
    assert.strictEqual(created.min_discount_rank, null);
    assert.strictEqual(
      created.image_url,
      'https://res.cloudinary.com/demo/image/upload/v1/nexus-cyber/menu-items/new_img.webp'
    );
    assert.strictEqual(created.image_public_id, 'nexus-cyber/menu-items/new_img');
  });

  it('[CATALOG-SERVICE-10] createItem khi DB lỗi sẽ tự dọn ảnh vừa upload trên Cloudinary và ném lại lỗi gốc', async () => {
    const media = createMockMediaHelper();
    const service = new ServiceCatalogService(
      createMockRepo({
        createItem: async () => {
          throw new Error('DB_WRITE_FAILED');
        }
      }),
      media
    );

    await assert.rejects(
      () =>
        service.createItem(
          { name: 'Cơm Chiên', price: '45000', category_id: '1', track_inventory: 'false' },
          { buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]) }
        ),
      /DB_WRITE_FAILED/
    );

    assert.deepStrictEqual(media.deletedPublicIds, ['nexus-cyber/menu-items/new_img']);
  });

  it('[CATALOG-SERVICE-11] updateItem đổi ảnh mới chỉ xóa ảnh cũ sau khi DB lưu thành công; nếu DB lỗi thì dọn ảnh mới và giữ ảnh cũ', async () => {
    const makeExistingItem = () => ({
      service_item_id: 5,
      name: 'Sting Dâu',
      price: 15000,
      stock_quantity: 20,
      track_inventory: true,
      is_available: true,
      category_id: 1,
      min_discount_rank: null,
      image_url: 'https://res.cloudinary.com/demo/image/upload/v1/old.jpg',
      image_public_id: 'nexus-cyber/menu-items/old_img',
      get dataValues() {
        return {
          service_item_id: this.service_item_id,
          name: this.name,
          price: this.price,
          stock_quantity: this.stock_quantity,
          track_inventory: this.track_inventory,
          is_available: this.is_available,
          category_id: this.category_id,
          min_discount_rank: this.min_discount_rank,
          image_url: this.image_url,
          image_public_id: this.image_public_id
        };
      }
    });

    const events = [];
    const mediaOk = createMockMediaHelper({
      deleteMenuItemImage: async (publicId) => {
        events.push(`delete:${publicId}`);
        return true;
      }
    });
    const okService = new ServiceCatalogService(
      createMockRepo({
        findItemById: async () => makeExistingItem(),
        updateItem: async (_item, values) => {
          events.push('db:update');
          return { ...values };
        }
      }),
      mediaOk
    );

    const updated = await okService.updateItem(
      5,
      { price: '18000' },
      { buffer: Buffer.from([0xff, 0xd8, 0xff]) }
    );
    assert.strictEqual(updated.image_public_id, 'nexus-cyber/menu-items/new_img');
    assert.deepStrictEqual(events, ['db:update', 'delete:nexus-cyber/menu-items/old_img']);

    const mediaFail = createMockMediaHelper();
    const failService = new ServiceCatalogService(
      createMockRepo({
        findItemById: async () => makeExistingItem(),
        updateItem: async () => {
          throw new Error('DB_UPDATE_FAILED');
        }
      }),
      mediaFail
    );

    await assert.rejects(
      () => failService.updateItem(5, { price: '18000' }, { buffer: Buffer.from([0xff, 0xd8, 0xff]) }),
      /DB_UPDATE_FAILED/
    );
    assert.deepStrictEqual(mediaFail.deletedPublicIds, ['nexus-cyber/menu-items/new_img']);
  });

  it('[CATALOG-SERVICE-12] updateItem với remove_image="true" gỡ ảnh về null và dọn ảnh cũ; deleteItem dọn ảnh sau khi xóa DB', async () => {
    const itemWithImage = () => ({
      service_item_id: 8,
      name: 'Cà Phê Sữa',
      price: 25000,
      stock_quantity: 0,
      track_inventory: false,
      is_available: true,
      category_id: 1,
      min_discount_rank: null,
      image_url: 'https://res.cloudinary.com/demo/image/upload/v1/coffee.jpg',
      image_public_id: 'nexus-cyber/menu-items/coffee_img',
      get dataValues() {
        return {
          service_item_id: this.service_item_id,
          name: this.name,
          price: this.price,
          stock_quantity: this.stock_quantity,
          track_inventory: this.track_inventory,
          is_available: this.is_available,
          category_id: this.category_id,
          min_discount_rank: this.min_discount_rank,
          image_url: this.image_url,
          image_public_id: this.image_public_id
        };
      }
    });

    const media = createMockMediaHelper();
    const service = new ServiceCatalogService(
      createMockRepo({ findItemById: async () => itemWithImage() }),
      media
    );

    const removed = await service.updateItem(8, { remove_image: 'true' }, null);
    assert.strictEqual(removed.image_url, null);
    assert.strictEqual(removed.image_public_id, null);
    assert.deepStrictEqual(media.deletedPublicIds, ['nexus-cyber/menu-items/coffee_img']);

    const mediaDelete = createMockMediaHelper();
    const deleteEvents = [];
    const deleteService = new ServiceCatalogService(
      createMockRepo({
        findItemById: async () => itemWithImage(),
        deleteItem: async () => {
          deleteEvents.push('db:delete');
          return 1;
        }
      }),
      {
        ...mediaDelete,
        deleteMenuItemImage: async (publicId) => {
          deleteEvents.push(`delete:${publicId}`);
          return true;
        }
      }
    );

    assert.strictEqual(await deleteService.deleteItem(8), true);
    assert.deepStrictEqual(deleteEvents, ['db:delete', 'delete:nexus-cyber/menu-items/coffee_img']);
  });

  it('[CATALOG-SERVICE-13] OrderService.getAvailableMenu trả image_url và không làm lộ image_public_id', async () => {
    const { Op } = require('sequelize');
    const { OrderService } = require('../../../src/services/orderService');
    const orderSvc = new OrderService({
      models: {
        Sequelize: { Op },
        ServiceCategory: {},
        ServiceItem: {
          findAll: async () => [
            {
              service_item_id: 1,
              name: 'Mì Trứng',
              price: '35000',
              stock_quantity: 10,
              track_inventory: true,
              category_id: 2,
              ServiceCategory: { name: 'Đồ ăn' },
              image_url: 'https://res.cloudinary.com/demo/image/upload/v1/mi.webp',
              image_public_id: 'nexus-cyber/menu-items/mi_secret'
            },
            {
              service_item_id: 2,
              name: 'Trà Đá',
              price: '5000',
              stock_quantity: 0,
              track_inventory: false,
              category_id: 1,
              ServiceCategory: { name: 'Đồ uống' },
              image_url: null,
              image_public_id: null
            }
          ]
        }
      }
    });

    const menu = await orderSvc.getAvailableMenu();
    assert.strictEqual(menu[0].image_url, 'https://res.cloudinary.com/demo/image/upload/v1/mi.webp');
    assert.strictEqual(menu[0].image_public_id, undefined);
    assert.strictEqual(Object.hasOwn(menu[0], 'image_public_id'), false);
    assert.strictEqual(menu[1].image_url, null);
  });
});