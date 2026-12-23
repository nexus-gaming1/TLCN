const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { Op } = require('sequelize');

const {
  MAX_IMAGE_SIZE_BYTES,
  optionalMenuItemImageUpload
} = require('../../../src/middleware/uploadImageMiddleware');
const { authenticateToken } = require('../../../src/middleware/authMiddleware');
const { ValidationError } = require('../../../src/utils/errors');
const serviceCatalogController = require('../../../src/controllers/serviceCatalogController');
const serviceCatalogService = require('../../../src/services/serviceCatalogService');
const serviceCatalogRoutes = require('../../../src/routes/serviceCatalogRoutes');
const {
  toBoolean,
  parseOptionalRankId,
  parseValidPrice,
  parseNonNegativeStock,
  validateCreateItemPayload,
  validateUpdateCategoryId,
  shouldCleanupOldImage,
  safeDeleteImage
} = require('../../../src/services/catalog/catalogItemHelper');
const { OrderService } = require('../../../src/services/orderService');

const TEST_BOUNDARY = '----NexusCatalogUploadBoundary7MA4YWxkTrZu0gW';

function buildMultipartBody(boundary, parts) {
  const chunks = [];
  for (const part of parts) {
    chunks.push(Buffer.from(`--${boundary}\r\n`));
    if (part.filename !== undefined) {
      chunks.push(
        Buffer.from(
          `Content-Disposition: form-data; name="${part.name}"; filename="${part.filename}"\r\n` +
            `Content-Type: ${part.contentType}\r\n\r\n`
        )
      );
      chunks.push(part.content);
      chunks.push(Buffer.from('\r\n'));
    } else {
      chunks.push(
        Buffer.from(
          `Content-Disposition: form-data; name="${part.name}"\r\n\r\n${part.value}\r\n`
        )
      );
    }
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return Buffer.concat(chunks);
}

function createMultipartRequest(parts, customHeaders = null) {
  const body = buildMultipartBody(TEST_BOUNDARY, parts);
  const req = Readable.from([body]);
  req.headers = customHeaders || {
    'content-type': `multipart/form-data; boundary=${TEST_BOUNDARY}`,
    'content-length': String(body.length)
  };
  return req;
}

function runUploadMiddleware(req) {
  return new Promise((resolve) => {
    optionalMenuItemImageUpload(req, {}, (err) => {
      resolve(err || null);
    });
  });
}

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

function findRouteLayer(router, method, routePath) {
  return router.stack.find(
    (layer) => layer.route?.path === routePath && Boolean(layer.route.methods[method])
  );
}

describe('uploadImageMiddleware - optionalMenuItemImageUpload', () => {
  it('[CATALOG-UPLOAD-01] bỏ qua parse và gọi next() khi request là JSON hoặc không có content-type', async () => {
    const jsonReq = { headers: { 'content-type': 'application/json' } };
    const noHeaderReq = { headers: {} };

    assert.strictEqual(await runUploadMiddleware(jsonReq), null);
    assert.strictEqual(jsonReq.file, undefined);
    assert.strictEqual(await runUploadMiddleware(noHeaderReq), null);
  });

  it('[CATALOG-UPLOAD-02] nhận tệp JPEG/PNG/WebP hợp lệ, gắn req.file đúng buffer và mimetype', async () => {
    const samples = [
      { filename: 'pho.jpg', contentType: 'image/jpeg', content: Buffer.from([0xff, 0xd8, 0xff]) },
      { filename: 'tra.png', contentType: 'image/png', content: Buffer.from([0x89, 0x50, 0x4e]) },
      { filename: 'mi.webp', contentType: 'image/webp', content: Buffer.from('RIFFWEBP') }
    ];

    for (const sample of samples) {
      const req = createMultipartRequest([
        { name: 'name', value: 'Món thử nghiệm' },
        { name: 'image', ...sample }
      ]);

      const err = await runUploadMiddleware(req);
      assert.strictEqual(err, null);
      assert.strictEqual(req.file.originalname, sample.filename);
      assert.strictEqual(req.file.mimetype, sample.contentType);
      assert.deepStrictEqual(req.file.buffer, sample.content);
      assert.strictEqual(req.body.name, 'Món thử nghiệm');
    }
  });

  it('[CATALOG-UPLOAD-03] từ chối tệp sai MIME hoặc sai đuôi tệp với ValidationError (HTTP 400)', async () => {
    const badMimeReq = createMultipartRequest([
      { name: 'image', filename: 'note.txt', contentType: 'text/plain', content: Buffer.from('abc') }
    ]);
    const badExtReq = createMultipartRequest([
      { name: 'image', filename: 'script.gif', contentType: 'image/jpeg', content: Buffer.from('abc') }
    ]);

    const badMimeErr = await runUploadMiddleware(badMimeReq);
    assert.ok(badMimeErr instanceof ValidationError);
    assert.strictEqual(badMimeErr.statusCode, 400);
    assert.match(badMimeErr.message, /JPG, PNG hoặc WebP/);

    const badExtErr = await runUploadMiddleware(badExtReq);
    assert.ok(badExtErr instanceof ValidationError);
    assert.strictEqual(badExtErr.statusCode, 400);
  });

  it('[CATALOG-UPLOAD-04] bắt đúng LIMIT_FILE_SIZE khi tệp vượt 5MB', async () => {
    const oversizedReq = createMultipartRequest([
      {
        name: 'image',
        filename: 'huge.jpg',
        contentType: 'image/jpeg',
        content: Buffer.alloc(MAX_IMAGE_SIZE_BYTES + 1, 0xff)
      }
    ]);

    const err = await runUploadMiddleware(oversizedReq);
    assert.ok(err instanceof ValidationError);
    assert.strictEqual(err.statusCode, 400);
    assert.match(err.message, /5MB/);
  });

  it('[CATALOG-UPLOAD-05] bắt đúng LIMIT_UNEXPECTED_FILE và LIMIT_FILE_COUNT khi sai tên field hoặc quá 1 tệp', async () => {
    const wrongFieldReq = createMultipartRequest([
      { name: 'avatar', filename: 'a.jpg', contentType: 'image/jpeg', content: Buffer.from('123') }
    ]);
    const multiFileReq = createMultipartRequest([
      { name: 'image', filename: '1.jpg', contentType: 'image/jpeg', content: Buffer.from('111') },
      { name: 'image', filename: '2.jpg', contentType: 'image/jpeg', content: Buffer.from('222') }
    ]);

    const wrongFieldErr = await runUploadMiddleware(wrongFieldReq);
    assert.ok(wrongFieldErr instanceof ValidationError);
    assert.strictEqual(wrongFieldErr.statusCode, 400);
    assert.match(wrongFieldErr.message, /tối đa 1 tệp/);

    const multiFileErr = await runUploadMiddleware(multiFileReq);
    assert.ok(multiFileErr instanceof ValidationError);
    assert.strictEqual(multiFileErr.statusCode, 400);
    assert.match(multiFileErr.message, /tối đa 1 tệp/);
  });

  it('[CATALOG-UPLOAD-06] chuẩn hóa MulterError khác (LIMIT_FIELD_VALUE) về ValidationError mặc định', async () => {
    const oversizedFieldValueReq = createMultipartRequest([
      { name: 'note', value: 'a'.repeat(1024 * 1024 + 1) }
    ]);
    const multerOtherErr = await runUploadMiddleware(oversizedFieldValueReq);
    assert.ok(multerOtherErr instanceof ValidationError);
    assert.strictEqual(multerOtherErr.statusCode, 400);
    assert.match(multerOtherErr.message, /không hợp lệ/);
  });

  it('[CATALOG-UPLOAD-07] giữ nguyên lỗi không phải MulterError khi multipart thiếu boundary', async () => {
    const missingBoundaryReq = Readable.from([Buffer.from('broken-multipart')]);
    missingBoundaryReq.headers = {
      'content-type': 'multipart/form-data',
      'content-length': '16'
    };
    const nonMulterErr = await runUploadMiddleware(missingBoundaryReq);
    assert.ok(nonMulterErr instanceof Error);
    assert.strictEqual(nonMulterErr instanceof ValidationError, false);
  });
});

describe('serviceCatalogController - createItem & updateItem', () => {
  const originalCreateItem = serviceCatalogService.createItem;
  const originalUpdateItem = serviceCatalogService.updateItem;

  afterEach(() => {
    serviceCatalogService.createItem = originalCreateItem;
    serviceCatalogService.updateItem = originalUpdateItem;
  });

  it('[CATALOG-UPLOAD-08] createItem chuyển tiếp đúng (req.body, req.file || null), trả 201 và đẩy lỗi sang next()', async () => {
    const calls = [];
    serviceCatalogService.createItem = async (body, file) => {
      calls.push({ body, file });
      return { service_item_id: 10, name: body.name };
    };

    const fakeFile = { buffer: Buffer.from([1, 2, 3]), mimetype: 'image/png' };
    const resWithFile = createMockRes();
    await serviceCatalogController.createItem(
      { body: { name: 'Sting' }, file: fakeFile },
      resWithFile,
      () => {}
    );
    assert.strictEqual(resWithFile.statusCode, 201);
    assert.strictEqual(resWithFile.body.status, 'success');
    assert.strictEqual(calls[0].file, fakeFile);

    const resWithoutFile = createMockRes();
    await serviceCatalogController.createItem(
      { body: { name: 'Trà đá' } },
      resWithoutFile,
      () => {}
    );
    assert.strictEqual(resWithoutFile.statusCode, 201);
    assert.strictEqual(calls[1].file, null);

    const boom = new Error('CREATE_FAILED');
    let forwardedError = null;
    serviceCatalogService.createItem = async () => {
      throw boom;
    };
    await serviceCatalogController.createItem(
      { body: { name: 'Lỗi' } },
      createMockRes(),
      (err) => {
        forwardedError = err;
      }
    );
    assert.strictEqual(forwardedError, boom);
  });

  it('[CATALOG-UPLOAD-09] updateItem chuyển tiếp đúng (id, req.body, req.file || null), trả JSON và đẩy lỗi sang next()', async () => {
    const calls = [];
    serviceCatalogService.updateItem = async (id, body, file) => {
      calls.push({ id, body, file });
      return { service_item_id: Number.parseInt(id, 10), ...body };
    };

    const fakeFile = { buffer: Buffer.from([4, 5, 6]), mimetype: 'image/webp' };
    const resWithFile = createMockRes();
    await serviceCatalogController.updateItem(
      { params: { id: '15' }, body: { price: 25000 }, file: fakeFile },
      resWithFile,
      () => {}
    );
    assert.strictEqual(resWithFile.statusCode, 200);
    assert.strictEqual(resWithFile.body.status, 'success');
    assert.strictEqual(calls[0].id, '15');
    assert.strictEqual(calls[0].file, fakeFile);

    const resWithoutFile = createMockRes();
    await serviceCatalogController.updateItem(
      { params: { id: '15' }, body: { price: 20000 } },
      resWithoutFile,
      () => {}
    );
    assert.strictEqual(calls[1].file, null);

    const boom = new Error('UPDATE_FAILED');
    let forwardedError = null;
    serviceCatalogService.updateItem = async () => {
      throw boom;
    };
    await serviceCatalogController.updateItem(
      { params: { id: '15' }, body: {} },
      createMockRes(),
      (err) => {
        forwardedError = err;
      }
    );
    assert.strictEqual(forwardedError, boom);
  });
});

describe('serviceCatalogRoutes - Đăng ký endpoint & middleware bảo vệ', () => {
  it('[CATALOG-UPLOAD-10] đăng ký đủ các route GET/POST/PUT/PATCH/DELETE cho categories và items đúng middleware', () => {
    const readRoutes = [
      ['get', '/categories'],
      ['get', '/categories/:id'],
      ['get', '/items'],
      ['get', '/items/:id']
    ];
    for (const [method, routePath] of readRoutes) {
      const layer = findRouteLayer(serviceCatalogRoutes, method, routePath);
      assert.ok(layer, `Thiếu route ${method.toUpperCase()} ${routePath}`);
      assert.strictEqual(layer.route.stack.length, 1);
    }

    const adminWriteRoutes = [
      ['post', '/categories', 3],
      ['put', '/categories/:id', 3],
      ['delete', '/categories/:id', 3],
      ['patch', '/items/:id/stock', 3],
      ['delete', '/items/:id', 3]
    ];
    for (const [method, routePath, expectedCount] of adminWriteRoutes) {
      const layer = findRouteLayer(serviceCatalogRoutes, method, routePath);
      assert.ok(layer, `Thiếu route ${method.toUpperCase()} ${routePath}`);
      assert.strictEqual(layer.route.stack.length, expectedCount);
      assert.strictEqual(layer.route.stack[0].handle, authenticateToken);
    }

    for (const [method, routePath] of [
      ['post', '/items'],
      ['put', '/items/:id']
    ]) {
      const layer = findRouteLayer(serviceCatalogRoutes, method, routePath);
      assert.ok(layer, `Thiếu route ${method.toUpperCase()} ${routePath}`);
      const handles = layer.route.stack.map((item) => item.handle);
      assert.strictEqual(handles.length, 4);
      assert.strictEqual(handles[0], authenticateToken);
      assert.ok(handles.includes(optionalMenuItemImageUpload));
    }
  });
});

describe('catalogItemHelper & OrderService.getAvailableMenu - Phủ nốt các nhánh biên', () => {
  it('[CATALOG-UPLOAD-11] toBoolean, parseOptionalRankId, parseValidPrice và parseNonNegativeStock xử lý đủ mọi nhánh biên', () => {
    assert.strictEqual(toBoolean(undefined, false), false);
    assert.strictEqual(toBoolean(null, true), true);
    assert.strictEqual(toBoolean('', false), false);
    assert.strictEqual(toBoolean('false', true), false);
    assert.strictEqual(toBoolean('0', true), false);
    assert.strictEqual(toBoolean('true', false), true);
    assert.strictEqual(toBoolean(0, true), false);
    assert.strictEqual(toBoolean(1, false), true);

    assert.strictEqual(parseOptionalRankId(undefined), null);
    assert.strictEqual(parseOptionalRankId('   '), null);
    assert.strictEqual(parseOptionalRankId('null'), null);
    assert.strictEqual(parseOptionalRankId('not-a-rank'), null);
    assert.strictEqual(parseOptionalRankId('3'), 3);

    assert.throws(() => parseValidPrice(undefined), (err) => err.statusCode === 400);
    assert.throws(() => parseValidPrice('   '), (err) => err.statusCode === 400);
    assert.throws(() => parseValidPrice('abc'), (err) => err.statusCode === 400);
    assert.throws(() => parseValidPrice(-1), (err) => err.statusCode === 400);
    assert.strictEqual(parseValidPrice('0'), 0);

    assert.throws(
      () => parseNonNegativeStock('NaN', 'Tồn kho lỗi'),
      (err) => err.statusCode === 400 && err.message === 'Tồn kho lỗi'
    );
    assert.throws(() => parseNonNegativeStock(-2, 'Tồn kho âm'), (err) => err.statusCode === 400);
    assert.strictEqual(parseNonNegativeStock('7', 'err'), 7);
  });

  it('[CATALOG-UPLOAD-12] validateCreateItemPayload, validateUpdateCategoryId, shouldCleanupOldImage và safeDeleteImage phủ nhánh lỗi/an toàn', async () => {
    assert.throws(
      () => validateCreateItemPayload({ price: 10000, category_id: 1 }),
      (err) => err.statusCode === 400
    );
    assert.throws(
      () => validateCreateItemPayload({ name: 'Trà chanh', price: 10000, category_id: 'abc' }),
      (err) => err.statusCode === 400
    );

    const dummyRepo = { findCategoryById: async () => null };
    await assert.rejects(
      () => validateUpdateCategoryId(dummyRepo, 'not-an-id'),
      (err) => err.statusCode === 404
    );

    assert.strictEqual(shouldCleanupOldImage(null, { image_public_id: 'a' }, false), false);
    assert.strictEqual(shouldCleanupOldImage('old', null, false), false);
    assert.strictEqual(shouldCleanupOldImage('old', { image_public_id: 'new' }, false), true);
    assert.strictEqual(shouldCleanupOldImage('old', null, true), true);

    assert.strictEqual(await safeDeleteImage(null, 'old_id'), false);
    assert.strictEqual(await safeDeleteImage({ deleteMenuItemImage: async () => true }, ''), false);
    assert.strictEqual(
      await safeDeleteImage(
        {
          deleteMenuItemImage: async () => {
            throw new Error('CLOUDINARY_NETWORK_DOWN');
          }
        },
        'old_id'
      ),
      false
    );
  });

  it('[CATALOG-UPLOAD-13] OrderService.getAvailableMenu xử lý an toàn khi ServiceCategory=null, price=null và image_url rỗng', async () => {
    const orderSvc = new OrderService({
      models: {
        Sequelize: { Op },
        ServiceCategory: {},
        ServiceItem: {
          findAll: async () => [
            {
              service_item_id: 99,
              name: 'Nước lọc miễn phí',
              price: null,
              stock_quantity: 0,
              track_inventory: false,
              category_id: 1,
              ServiceCategory: null,
              image_url: ''
            }
          ]
        }
      }
    });

    const menu = await orderSvc.getAvailableMenu();
    assert.strictEqual(menu.length, 1);
    assert.strictEqual(menu[0].category_name, '');
    assert.strictEqual(menu[0].price, 0);
    assert.strictEqual(menu[0].image_url, null);
    assert.strictEqual(menu[0].track_inventory, false);
  });
});