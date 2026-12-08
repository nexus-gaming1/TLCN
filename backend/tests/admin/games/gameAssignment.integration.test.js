const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const gameRoutes = require('../../../src/routes/gameRoutes');
const gameService = require('../../../src/services/gameService');
const gameAssignmentService = require('../../../src/services/gameAssignmentService');
const errorHandler = require('../../../src/middleware/errorHandler');
const { generateAccessToken } = require('../../../src/utils/jwt');
const { UserRole } = require('../../../src/constants/enums');
const { AppError, NotFoundError, BusinessLogicError } = require('../../../src/utils/errors');

test('[GAME-INT-SUITE] RBAC (ADMIN vs STAFF vs CUSTOMER), Assignment API & Customer Launch E2E', async (suite) => {
  let app;
  let server;
  let baseUrl;

  const adminToken = generateAccessToken({ user_id: 1, username: 'admin1', role: UserRole.ADMIN });
  const staffToken = generateAccessToken({ user_id: 2, username: 'staff1', role: UserRole.EMPLOYEE });
  const customerToken = generateAccessToken({ user_id: 3, username: 'member1', role: UserRole.MEMBER });

  suite.before(async () => {
    app = express();
    app.use(express.json());
    app.use('/api/games', gameRoutes);
    app.use(errorHandler);

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}/api/games`;
        resolve();
      });
    });
  });

  suite.after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  // =========================================================================
  // LUỒNG STAFF: Read-only OK, mọi thao tác ghi & quản lý liên kết -> 403
  // =========================================================================
  await suite.test('[STAFF-01] STAFF can read games list and game details (200)', async (t) => {
    t.mock.method(gameService, 'getGames', async () => ({
      games: [{ game_id: 1, name: 'Valorant' }],
      metrics: { totalGames: 1 }
    }));
    t.mock.method(gameService, 'getGameById', async (id) => ({ game_id: Number(id), name: 'Valorant' }));

    const listRes = await fetch(`${baseUrl}`, {
      headers: { Authorization: `Bearer ${staffToken}` }
    });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.data.length, 1);

    const detailRes = await fetch(`${baseUrl}/1`, {
      headers: { Authorization: `Bearer ${staffToken}` }
    });
    assert.equal(detailRes.status, 200);
    const detailBody = await detailRes.json();
    assert.equal(detailBody.data.name, 'Valorant');
  });

  await suite.test('[STAFF-02] STAFF gets 403 Forbidden on create/update/delete game & all assignment endpoints', async () => {
    const authHeaders = {
      Authorization: `Bearer ${staffToken}`,
      'Content-Type': 'application/json'
    };

    const requests = [
      fetch(`${baseUrl}`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ name: 'X' }) }),
      fetch(`${baseUrl}/1`, { method: 'PUT', headers: authHeaders, body: JSON.stringify({ name: 'X' }) }),
      fetch(`${baseUrl}/1`, { method: 'DELETE', headers: authHeaders }),
      fetch(`${baseUrl}/1/computers`, { method: 'GET', headers: authHeaders }),
      fetch(`${baseUrl}/1/computers`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ mode: 'single', computer_id: 1 }) }),
      fetch(`${baseUrl}/1/computers/1`, { method: 'DELETE', headers: authHeaders }),
      fetch(`${baseUrl}/1/computers`, { method: 'DELETE', headers: authHeaders, body: JSON.stringify({ computer_ids: [1] }) })
    ];

    const responses = await Promise.all(requests);
    for (const res of responses) {
      assert.equal(res.status, 403);
    }
  });

  // =========================================================================
  // LUỒNG ADMIN: Đầy đủ 4 phương thức liên kết & gỡ liên kết
  // =========================================================================
  await suite.test('[ADMIN-01] ADMIN manages Game-Computer assignments (get, single, batch, zone, all, unassign)', async (t) => {
    t.mock.method(gameAssignmentService, 'getGameAssignments', async () => ({
      game: { game_id: 1, name: 'Valorant' },
      assignedComputers: [{ computer_id: 1, computer_name: 'PC-01' }],
      availableComputers: [{ computer_id: 2, computer_name: 'PC-02' }],
      zones: [{ zone_id: 1, zone_name: 'VIP' }]
    }));
    t.mock.method(gameAssignmentService, 'assignComputers', async (_id, body) => {
      if (body.preview) return { preview: true, totalInZones: 2, toAssignCount: 1 };
      return { assignedCount: 2, skippedCount: 0, assignedIds: [2, 3], skippedIds: [], failedItems: [], totalAssigned: 3 };
    });
    t.mock.method(gameAssignmentService, 'unassignComputer', async () => ({
      removedCount: 1,
      removedIds: [1],
      totalAssigned: 2
    }));
    t.mock.method(gameAssignmentService, 'unassignComputers', async () => ({
      removedCount: 2,
      removedIds: [2, 3],
      totalAssigned: 0
    }));

    const headers = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };

    const getRes = await fetch(`${baseUrl}/1/computers`, { headers });
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.data.assignedComputers.length, 1);

    for (const payload of [
      { mode: 'single', computer_id: 2 },
      { mode: 'batch', computer_ids: [2, 3] },
      { mode: 'zone', zone_ids: [1], preview: true },
      { mode: 'zone', zone_ids: [1] },
      { mode: 'all' }
    ]) {
      const postRes = await fetch(`${baseUrl}/1/computers`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      assert.equal(postRes.status, 200);
    }

    const delSingle = await fetch(`${baseUrl}/1/computers/1`, { method: 'DELETE', headers });
    assert.equal(delSingle.status, 200);

    const delBatch = await fetch(`${baseUrl}/1/computers`, {
      method: 'DELETE',
      headers,
      body: JSON.stringify({ computer_ids: [2, 3] })
    });
    assert.equal(delBatch.status, 200);
  });

  // =========================================================================
  // LUỒNG CUSTOMER: Xem danh sách theo trạng thái thuê & mở game
  // =========================================================================
  await suite.test('[CUSTOMER-01] Unauthenticated access to customer catalog/launch returns 401', async () => {
    const res1 = await fetch(`${baseUrl}/customer/catalog`);
    const res2 = await fetch(`${baseUrl}/customer/1/launch`, { method: 'POST' });
    assert.equal(res1.status, 401);
    assert.equal(res2.status, 401);
  });

  await suite.test('[CUSTOMER-02] CUSTOMER catalog and launch handle NO_SESSION, LOCAL, REMOTE & error cases', async (t) => {
    t.mock.method(gameAssignmentService, 'getCustomerGames', async (_memberId, filter) => ({
      games: [{ game_id: 1, name: 'Valorant', category_id: 1 }],
      categories: [{ category_id: 1, name: 'FPS' }],
      sessionContext: {
        hasActiveSession: true,
        sessionMode: filter.search === 'remote' ? 'REMOTE' : 'LOCAL',
        isRemote: filter.search === 'remote',
        computerId: 5,
        computerName: 'PC-05'
      }
    }));

    const headers = { Authorization: `Bearer ${customerToken}`, 'Content-Type': 'application/json' };
    const catRes = await fetch(`${baseUrl}/customer/catalog?search=Val&category_id=1`, { headers });
    assert.equal(catRes.status, 200);
    const catBody = await catRes.json();
    assert.equal(catBody.data.games.length, 1);

    // Launch success
    t.mock.method(gameAssignmentService, 'launchCustomerGame', async () => ({
      success: true,
      requestId: 'req-123',
      gameId: 1,
      computerName: 'PC-05',
      message: 'Đã khởi chạy Valorant'
    }));
    const okLaunch = await fetch(`${baseUrl}/customer/1/launch`, { method: 'POST', headers });
    assert.equal(okLaunch.status, 200);
    const okBody = await okLaunch.json();
    assert.equal(okBody.data.success, true);

    // Error scenarios: 403 (no session / invalid pairing / unassigned), 409 (offline), 400 (no path), 504 (timeout)
    const errorCases = [
      new AppError('Chưa thuê máy', 403, 'NO_ACTIVE_SESSION'),
      new AppError('Remote pairing invalid', 403, 'INVALID_REMOTE_PAIRING'),
      new AppError('Computer offline', 409, 'COMPUTER_UNAVAILABLE'),
      new AppError('Game not assigned', 403, 'GAME_NOT_ASSIGNED'),
      new BusinessLogicError('Missing executable path'),
      new AppError('Agent timeout', 504, 'TIMEOUT'),
      new NotFoundError('Game not found')
    ];

    for (const errObj of errorCases) {
      t.mock.method(gameAssignmentService, 'launchCustomerGame', async () => {
        throw errObj;
      });
      const errRes = await fetch(`${baseUrl}/customer/1/launch`, { method: 'POST', headers });
      assert.equal(errRes.status, errObj.statusCode);
      const errBody = await errRes.json();
      assert.equal(errBody.status, 'error');
    }
  });
});
