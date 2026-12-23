const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { Readable, Writable } = require('node:stream');
const { v2: cloudinarySdk } = require('cloudinary');

const comboRoutes = require('../../../src/routes/comboRoutes');
const { authenticateToken } = require('../../../src/middleware/authMiddleware');
const { UserRole } = require('../../../src/constants/enums');
const cloudinaryConfig = require('../../../src/config/cloudinary');
const { optionalGameCoverUpload } = require('../../../src/middleware/uploadImageMiddleware');
const { AppError, ValidationError } = require('../../../src/utils/errors');
const gameCoverMigration = require('../../../src/migrations/20261220000001-add-cover-image-public-id-to-game');
const {
  parseBooleanField,
  parseComputerIdsField,
  normalizeOptionalString,
  safeDeleteGameCover
} = require('../../../src/services/gameMediaHelper');
const { GameService } = require('../../../src/services/gameService');
const { GameController } = require('../../../src/controllers/gameController');

const TEST_BOUNDARY = '----NexusGameCoverBoundary7MA4YWxkTrZu0gW';
const ENV_KEYS = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'CLOUDINARY_FOLDER',
  'CLOUDINARY_GAME_FOLDER'
];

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

function runRoleMiddleware(middleware, role) {
  const res = createMockRes();
  let nextCalled = false;
  middleware({ user: { role } }, res, () => {
    nextCalled = true;
  });
  return { nextCalled, statusCode: res.statusCode };
}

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

function runGameCoverMiddleware(req) {
  return new Promise((resolve) => {
    optionalGameCoverUpload(req, {}, (err) => {
      resolve(err || null);
    });
  });
}

function createFakeUploadStream(onFinish) {
  return new Writable({
    write(_chunk, _enc, done) {
      done();
    },
    final(done) {
      onFinish();
      done();
    }
  });
}

function createMockGameRepo(overrides = {}) {
  const state = { nextId: 10, games: new Map(), linkedComputers: new Map() };
  return {
    state,
    runInTransaction: async (cb) => cb({ id: 'mock-tx' }),
    findByName: async () => null,
    findById: async (id) => state.games.get(Number(id)) || null,
    create: async (payload) => {
      const id = state.nextId;
      state.nextId += 1;
      const created = { game_id: id, ...payload };
      state.games.set(id, created);
      return created;
    },
    update: async (game, payload) => {
      Object.assign(game, payload);
      state.games.set(game.game_id, game);
      return game;
    },
    setComputersForGame: async (gameId, ids) => {
      state.linkedComputers.set(gameId, ids);
    },
    delete: async (gameId) => {
      const g = state.games.get(Number(gameId));
      if (g) g.is_deleted = true;
      return g;
    },
    ...overrides
  };
}

function createMockGameMedia(overrides = {}) {
  const uploadedBuffers = [];
  const deletedPublicIds = [];
  return {
    uploadedBuffers,
    deletedPublicIds,
    uploadGameCoverImage: async (buf) => {
      uploadedBuffers.push(buf);
      return {
        image_url: 'https://res.cloudinary.com/demo/image/upload/v1/nexus-cyber/games/cover_new.webp',
        image_public_id: 'nexus-cyber/games/cover_new'
      };
    },
    deleteGameCoverImage: async (publicId) => {
      deletedPublicIds.push(publicId);
      return true;
    },
    ...overrides
  };
}

describe('comboRoutes - Siết RBAC 5 route ghi Combo chỉ cho ADMIN', () => {
  it('[GAME-COVER-01] chặn EMPLOYEE và MEMBER (403), chỉ cho ADMIN đi qua trên 5 route ghi Combo', () => {
    const adminOnlyWriteRoutes = [
      ['post', '/'],
      ['put', '/:id'],
      ['patch', '/:id/status'],
      ['delete', '/:id'],
      ['put', '/:id/items']
    ];

    for (const [method, routePath] of adminOnlyWriteRoutes) {
      const layer = findRouteLayer(comboRoutes, method, routePath);
      assert.ok(layer, `Thiếu route ${method.toUpperCase()} ${routePath}`);
      assert.strictEqual(layer.route.stack.length, 3);
      assert.strictEqual(layer.route.stack[0].handle, authenticateToken);

      const roleGuard = layer.route.stack[1].handle;
      const empResult = runRoleMiddleware(roleGuard, UserRole.EMPLOYEE);
      assert.strictEqual(empResult.nextCalled, false);
      assert.strictEqual(empResult.statusCode, 403);

      const memberResult = runRoleMiddleware(roleGuard, UserRole.MEMBER);
      assert.strictEqual(memberResult.nextCalled, false);
      assert.strictEqual(memberResult.statusCode, 403);

      const adminResult = runRoleMiddleware(roleGuard, UserRole.ADMIN);
      assert.strictEqual(adminResult.nextCalled, true);
    }
  });

  it('[GAME-COVER-02] POST /check-expired vẫn cho phép cả ADMIN và EMPLOYEE, chặn MEMBER', () => {
    const layer = findRouteLayer(comboRoutes, 'post', '/check-expired');
    assert.ok(layer);
    assert.strictEqual(layer.route.stack[0].handle, authenticateToken);

    const roleGuard = layer.route.stack[1].handle;
    assert.strictEqual(runRoleMiddleware(roleGuard, UserRole.ADMIN).nextCalled, true);
    assert.strictEqual(runRoleMiddleware(roleGuard, UserRole.EMPLOYEE).nextCalled, true);
    assert.strictEqual(runRoleMiddleware(roleGuard, UserRole.MEMBER).statusCode, 403);
  });
});

describe('cloudinary.js - uploadImage, uploadGameCoverImage & deleteImage', () => {
  const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  const originalConfig = cloudinarySdk.config;
  const originalUploadStream = cloudinarySdk.uploader.upload_stream;
  const originalDestroy = cloudinarySdk.uploader.destroy;

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
    cloudinarySdk.config = originalConfig;
    cloudinarySdk.uploader.upload_stream = originalUploadStream;
    cloudinarySdk.uploader.destroy = originalDestroy;
  });

  const setValidCloudinaryEnv = () => {
    process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
    process.env.CLOUDINARY_API_KEY = 'demo-key';
    process.env.CLOUDINARY_API_SECRET = 'demo-secret';
    delete process.env.CLOUDINARY_FOLDER;
    delete process.env.CLOUDINARY_GAME_FOLDER;
  };

  it('[GAME-COVER-03] trả 503 MEDIA_NOT_CONFIGURED khi thiếu env và 400 ValidationError khi magic bytes không hợp lệ', async () => {
    for (const key of ENV_KEYS) delete process.env[key];
    assert.strictEqual(cloudinaryConfig.isCloudinaryConfigured(), false);

    await assert.rejects(
      () => cloudinaryConfig.uploadGameCoverImage(Buffer.from([0xff, 0xd8, 0xff])),
      (err) => err instanceof AppError && err.statusCode === 503 && err.code === 'MEDIA_NOT_CONFIGURED'
    );

    setValidCloudinaryEnv();
    cloudinarySdk.config = () => {};
    assert.strictEqual(cloudinaryConfig.isCloudinaryConfigured(), true);
    assert.strictEqual(cloudinaryConfig.isValidImageMagicBytes('not-a-buffer'), false);
    assert.strictEqual(cloudinaryConfig.isValidImageMagicBytes(Buffer.from([0x01, 0x02])), false);

    await assert.rejects(
      () => cloudinaryConfig.uploadGameCoverImage(Buffer.from('plain-text-content')),
      (err) => err instanceof ValidationError && err.statusCode === 400
    );
  });

  it('[GAME-COVER-04] uploadGameCoverImage & uploadMenuItemImage nhận JPEG/PNG/WebP, đúng folder và xử lý lỗi 502', async () => {
    setValidCloudinaryEnv();
    cloudinarySdk.config = () => {};
    const capturedFolders = [];

    cloudinarySdk.uploader.upload_stream = (options, cb) => {
      capturedFolders.push(options.asset_folder);
      return createFakeUploadStream(() =>
        cb(null, {
          secure_url: `https://res.cloudinary.com/demo/${options.asset_folder}/img.webp`,
          public_id: `${options.asset_folder}/img`
        })
      );
    };

    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]);
    const webpBuf = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);

    const defaultGameRes = await cloudinaryConfig.uploadGameCoverImage(jpegBuf);
    assert.strictEqual(defaultGameRes.image_public_id, 'nexus-cyber/games/img');

    process.env.CLOUDINARY_GAME_FOLDER = 'custom/games-folder';
    const customGameRes = await cloudinaryConfig.uploadGameCoverImage(pngBuf);
    assert.strictEqual(customGameRes.image_public_id, 'custom/games-folder/img');

    const menuRes = await cloudinaryConfig.uploadMenuItemImage(webpBuf);
    assert.strictEqual(menuRes.image_public_id, 'nexus-cyber/menu-items/img');
    assert.deepStrictEqual(capturedFolders, [
      'nexus-cyber/games',
      'custom/games-folder',
      'nexus-cyber/menu-items'
    ]);

    cloudinarySdk.uploader.upload_stream = (_options, cb) =>
      createFakeUploadStream(() => cb(new Error('UPSTREAM_FAIL'), null));

    await assert.rejects(
      () => cloudinaryConfig.uploadGameCoverImage(jpegBuf),
      (err) => err instanceof AppError && err.statusCode === 502 && err.code === 'MEDIA_UPLOAD_FAILED'
    );
  });

  it('[GAME-COVER-05] deleteGameCoverImage / deleteMenuItemImage xử lý thiếu publicId, thành công và lỗi mạng', async () => {
    setValidCloudinaryEnv();
    cloudinarySdk.config = () => {};
    const destroyedIds = [];

    cloudinarySdk.uploader.destroy = async (id) => {
      destroyedIds.push(id);
      return { result: 'ok' };
    };

    assert.strictEqual(await cloudinaryConfig.deleteGameCoverImage(''), false);
    assert.strictEqual(await cloudinaryConfig.deleteGameCoverImage('nexus-cyber/games/a'), true);
    assert.strictEqual(await cloudinaryConfig.deleteMenuItemImage('nexus-cyber/menu-items/b'), true);
    assert.deepStrictEqual(destroyedIds, ['nexus-cyber/games/a', 'nexus-cyber/menu-items/b']);

    cloudinarySdk.uploader.destroy = async () => {
      throw new Error('NETWORK_TIMEOUT');
    };
    assert.strictEqual(await cloudinaryConfig.deleteImage('nexus-cyber/games/c'), false);
  });
});

describe('uploadImageMiddleware - optionalGameCoverUpload', () => {
  it('[GAME-COVER-06] bỏ qua JSON, nhận field cover_image hợp lệ và từ chối sai field image với nhãn game', async () => {
    const jsonReq = { headers: { 'content-type': 'application/json' } };
    assert.strictEqual(await runGameCoverMiddleware(jsonReq), null);

    const pngContent = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const validBody = buildMultipartBody(TEST_BOUNDARY, [
      { name: 'name', value: 'Valorant' },
      { name: 'cover_image', filename: 'val.png', contentType: 'image/png', content: pngContent }
    ]);
    const validReq = Readable.from([validBody]);
    validReq.headers = {
      'content-type': `multipart/form-data; boundary=${TEST_BOUNDARY}`,
      'content-length': String(validBody.length)
    };
    assert.strictEqual(await runGameCoverMiddleware(validReq), null);
    assert.strictEqual(validReq.file.fieldname, 'cover_image');
    assert.deepStrictEqual(validReq.file.buffer, pngContent);

    const wrongFieldBody = buildMultipartBody(TEST_BOUNDARY, [
      { name: 'image', filename: 'val.png', contentType: 'image/png', content: pngContent }
    ]);
    const wrongFieldReq = Readable.from([wrongFieldBody]);
    wrongFieldReq.headers = {
      'content-type': `multipart/form-data; boundary=${TEST_BOUNDARY}`,
      'content-length': String(wrongFieldBody.length)
    };
    const err = await runGameCoverMiddleware(wrongFieldReq);
    assert.ok(err instanceof ValidationError);
    assert.strictEqual(err.statusCode, 400);
    assert.match(err.message, /mỗi game/);
  });
});

describe('Migration 20261220000001-add-cover-image-public-id-to-game', () => {
  it('[GAME-COVER-07] up/down chạy idempotent khi thiếu cột, đã có cột và không throw khi describeTable lỗi', async () => {
    const added = [];
    const removed = [];
    const mockSequelize = { STRING: (n) => `VARCHAR(${n})` };

    await gameCoverMigration.up(
      {
        describeTable: async () => ({ game_id: {}, cover_image_url: {} }),
        addColumn: async (table, col, spec) => added.push({ table, col, spec })
      },
      mockSequelize
    );
    assert.strictEqual(added.length, 1);
    assert.strictEqual(added[0].col, 'cover_image_public_id');

    await gameCoverMigration.up(
      {
        describeTable: async () => ({ cover_image_public_id: {} }),
        addColumn: async () => added.push('should-not-run')
      },
      mockSequelize
    );
    assert.strictEqual(added.length, 1);

    await gameCoverMigration.up(
      {
        describeTable: async () => {
          throw new Error('NO_TABLE');
        }
      },
      mockSequelize
    );

    await gameCoverMigration.down({
      describeTable: async () => ({ cover_image_public_id: {} }),
      removeColumn: async (table, col) => removed.push({ table, col })
    });
    assert.strictEqual(removed.length, 1);

    await gameCoverMigration.down({
      describeTable: async () => ({}),
      removeColumn: async () => removed.push('should-not-run')
    });
    assert.strictEqual(removed.length, 1);

    await gameCoverMigration.down({
      describeTable: async () => {
        throw new Error('NO_TABLE');
      }
    });
  });
});

describe('gameMediaHelper, GameService & GameController - Upload ảnh bìa Cloudinary', () => {
  const mockCatService = { getCategoryById: async (id) => ({ category_id: id, name: 'FPS' }) };

  it('[GAME-COVER-08] helper parseBooleanField, parseComputerIdsField, normalizeOptionalString và safeDeleteGameCover xử lý đủ nhánh', async () => {
    assert.strictEqual(parseBooleanField(undefined, true), true);
    assert.strictEqual(parseBooleanField('false', true), false);
    assert.strictEqual(parseBooleanField('0', true), false);
    assert.strictEqual(parseBooleanField('true', false), true);
    assert.strictEqual(parseBooleanField(0, true), false);

    assert.strictEqual(parseComputerIdsField(undefined), undefined);
    assert.deepStrictEqual(parseComputerIdsField([1, 2]), [1, 2]);
    assert.deepStrictEqual(parseComputerIdsField('   '), []);
    assert.deepStrictEqual(parseComputerIdsField('[3, 4]'), [3, 4]);
    assert.strictEqual(parseComputerIdsField(123), undefined);
    assert.throws(() => parseComputerIdsField('{"not":"array"}'), ValidationError);
    assert.throws(() => parseComputerIdsField('{broken'), ValidationError);

    assert.strictEqual(normalizeOptionalString(undefined), undefined);
    assert.strictEqual(normalizeOptionalString(null), null);
    assert.strictEqual(normalizeOptionalString('   '), null);
    assert.strictEqual(normalizeOptionalString('  abc  '), 'abc');

    assert.strictEqual(await safeDeleteGameCover(null, 'pub'), false);
    assert.strictEqual(
      await safeDeleteGameCover(
        {
          deleteGameCoverImage: async () => {
            throw new Error('DEL_ERR');
          }
        },
        'pub'
      ),
      false
    );
  });

  it('[GAME-COVER-09] createGame upload Cloudinary, parse chuỗi FormData và rollback xóa ảnh khi DB lỗi', async () => {
    const repo = createMockGameRepo();
    const media = createMockGameMedia();
    const service = new GameService(repo, mockCatService, media);

    await assert.rejects(
      () => service.createGame({ name: 'Game X', category_id: 'abc' }, { buffer: Buffer.from([0xff, 0xd8, 0xff]) }),
      ValidationError
    );
    assert.strictEqual(media.uploadedBuffers.length, 0);

    const created = await service.createGame(
      {
        name: '  CS2  ',
        category_id: '2',
        is_remote_supported: 'false',
        is_available: '0',
        computer_ids: '[1, 2]'
      },
      { buffer: Buffer.from([0xff, 0xd8, 0xff]) }
    );
    assert.strictEqual(created.is_remote_supported, false);
    assert.strictEqual(created.is_available, false);
    assert.strictEqual(created.cover_image_public_id, 'nexus-cyber/games/cover_new');
    assert.deepStrictEqual(repo.state.linkedComputers.get(created.game_id), [1, 2]);

    const failMedia = createMockGameMedia();
    const failService = new GameService(
      createMockGameRepo({
        create: async () => {
          throw new Error('DB_CREATE_FAIL');
        }
      }),
      mockCatService,
      failMedia
    );
    await assert.rejects(
      () => failService.createGame({ name: 'Dota 2', category_id: 1 }, { buffer: Buffer.from([0xff, 0xd8, 0xff]) }),
      /DB_CREATE_FAIL/
    );
    assert.deepStrictEqual(failMedia.deletedPublicIds, ['nexus-cyber/games/cover_new']);
  });

  it('[GAME-COVER-10] updateGame dọn ảnh cũ sau commit, rollback ảnh mới khi DB lỗi, remove_cover_image và URL thay đổi; deleteGame giữ ảnh', async () => {
    const events = [];
    const repo = createMockGameRepo({
      update: async (game, payload) => {
        events.push('db:update');
        Object.assign(game, payload);
        return game;
      }
    });
    repo.state.games.set(5, {
      game_id: 5,
      name: 'Valorant',
      category_id: 1,
      cover_image_url: 'https://res.cloudinary.com/demo/old.webp',
      cover_image_public_id: 'nexus-cyber/games/old_pub',
      is_available: true
    });

    const media = createMockGameMedia({
      deleteGameCoverImage: async (pubId) => {
        events.push(`delete:${pubId}`);
        return true;
      }
    });
    const service = new GameService(repo, mockCatService, media);

    await assert.rejects(() => service.updateGame(5, { category_id: 'invalid' }), ValidationError);

    const updated = await service.updateGame(5, { name: 'Valorant 2' }, { buffer: Buffer.from([0xff, 0xd8, 0xff]) });
    assert.strictEqual(updated.cover_image_public_id, 'nexus-cyber/games/cover_new');
    assert.deepStrictEqual(events, ['db:update', 'delete:nexus-cyber/games/old_pub']);

    // Giữ nguyên URL cũ -> không xóa ảnh Cloudinary
    events.length = 0;
    await service.updateGame(5, { cover_image_url: updated.cover_image_url });
    assert.deepStrictEqual(events, ['db:update']);

    // Đổi sang URL ngoài khác -> reset public_id và dọn ảnh cũ
    events.length = 0;
    const urlChanged = await service.updateGame(5, { cover_image_url: 'https://steam.example/cover.jpg' });
    assert.strictEqual(urlChanged.cover_image_public_id, null);
    assert.deepStrictEqual(events, ['db:update', 'delete:nexus-cyber/games/cover_new']);

    // Gỡ ảnh bằng remove_cover_image='true'
    repo.state.games.get(5).cover_image_public_id = 'nexus-cyber/games/temp_pub';
    events.length = 0;
    const removed = await service.updateGame(5, { remove_cover_image: 'true' });
    assert.strictEqual(removed.cover_image_url, null);
    assert.strictEqual(removed.cover_image_public_id, null);
    assert.deepStrictEqual(events, ['db:update', 'delete:nexus-cyber/games/temp_pub']);

    // DB lỗi lúc đổi ảnh -> rollback xóa ảnh mới, giữ ảnh cũ
    const rollbackMedia = createMockGameMedia();
    const rollbackRepo = createMockGameRepo({
      update: async () => {
        throw new Error('DB_UPDATE_FAIL');
      }
    });
    rollbackRepo.state.games.set(6, {
      game_id: 6,
      name: 'LOL',
      category_id: 1,
      cover_image_url: 'https://res.cloudinary.com/demo/keep.webp',
      cover_image_public_id: 'nexus-cyber/games/keep_pub'
    });
    const rollbackService = new GameService(rollbackRepo, mockCatService, rollbackMedia);
    await assert.rejects(
      () => rollbackService.updateGame(6, { name: 'LOL 2' }, { buffer: Buffer.from([0xff, 0xd8, 0xff]) }),
      /DB_UPDATE_FAIL/
    );
    assert.deepStrictEqual(rollbackMedia.deletedPublicIds, ['nexus-cyber/games/cover_new']);

    // deleteGame (soft delete) TUYỆT ĐỐI KHÔNG xóa ảnh Cloudinary
    events.length = 0;
    repo.state.games.get(5).cover_image_public_id = 'nexus-cyber/games/preserve_for_restore';
    await service.deleteGame(5);
    assert.deepStrictEqual(events, []);
  });

  it('[GAME-COVER-11] GameController truyền req.file || null và strip cover_image_public_id trên mọi endpoint trả game', async () => {
    const calls = [];
    const sampleGame = {
      game_id: 1,
      name: 'Valorant',
      cover_image_url: 'https://res.cloudinary.com/demo/val.webp',
      cover_image_public_id: 'nexus-cyber/games/secret_pub',
      is_available: true,
      toJSON() {
        return {
          game_id: this.game_id,
          name: this.name,
          cover_image_url: this.cover_image_url,
          cover_image_public_id: this.cover_image_public_id,
          is_available: this.is_available
        };
      }
    };

    const controller = new GameController({
      getGames: async () => ({ games: [sampleGame], metrics: { total: 1 } }),
      getGameById: async () => sampleGame,
      createGame: async (body, file) => {
        calls.push({ op: 'create', body, file });
        return { ...sampleGame.toJSON() };
      },
      updateGame: async (id, body, file) => {
        calls.push({ op: 'update', id, body, file });
        return sampleGame;
      },
      toggleAvailability: async () => sampleGame
    });

    const listRes = createMockRes();
    await controller.getGames({ query: {} }, listRes, () => {});
    assert.strictEqual(Object.hasOwn(listRes.body.data[0], 'cover_image_public_id'), false);
    assert.strictEqual(listRes.body.data[0].cover_image_url, sampleGame.cover_image_url);

    const detailRes = createMockRes();
    await controller.getGameById({ params: { id: '1' } }, detailRes, () => {});
    assert.strictEqual(Object.hasOwn(detailRes.body.data, 'cover_image_public_id'), false);

    const fakeFile = { buffer: Buffer.from([1, 2, 3]) };
    const createRes = createMockRes();
    await controller.createGame({ body: { name: 'A' }, file: fakeFile }, createRes, () => {});
    assert.strictEqual(createRes.statusCode, 201);
    assert.strictEqual(calls[0].file, fakeFile);
    assert.strictEqual(Object.hasOwn(createRes.body.data, 'cover_image_public_id'), false);

    const updateRes = createMockRes();
    await controller.updateGame({ params: { id: '1' }, body: { name: 'B' } }, updateRes, () => {});
    assert.strictEqual(calls[1].file, null);
    assert.strictEqual(Object.hasOwn(updateRes.body.data, 'cover_image_public_id'), false);

    const toggleRes = createMockRes();
    await controller.toggleAvailability({ params: { id: '1' } }, toggleRes, () => {});
    assert.strictEqual(Object.hasOwn(toggleRes.body.data, 'cover_image_public_id'), false);
  });
});