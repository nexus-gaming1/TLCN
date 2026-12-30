const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const sinon = require('sinon');
const dashboardRoutes = require('../../src/routes/dashboardRoutes');
const dashboardController = require('../../src/controllers/dashboardController');
const { generateToken } = require('../../src/utils/jwt');
const { UserRole } = require('../../src/constants/enums');

async function requestJson(url, options = {}) {
  const res = await fetch(url, options);
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

test('dashboardRoutes - RBAC middleware stack verification', () => {
  const overviewRoute = dashboardRoutes.stack
    .filter((layer) => layer.route)
    .find((layer) => layer.route.path === '/overview' && layer.route.methods.get);

  assert.ok(overviewRoute, 'Route GET /overview must exist');
  assert.strictEqual(overviewRoute.route.stack.length, 3);
  assert.ok(overviewRoute.route.stack.some((s) => s.name === 'authenticateToken'));
});

test('dashboardRoutes - enforces ADMIN/EMPLOYEE RBAC and forwards to controller', async () => {
  const app = express();
  app.use('/api/dashboard', dashboardRoutes);

  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/dashboard/overview`;
  const overviewStub = sinon.stub(dashboardController, 'getOverview').callsFake((req, res) =>
    res.status(200).json({ status: 'success', data: { metrics: {}, zones: [] } })
  );

  try {
    // 1. Không có token -> 401
    const unauthRes = await requestJson(baseUrl);
    assert.strictEqual(unauthRes.status, 401);

    // 2. Hội viên (MEMBER) -> 403 Forbidden
    const memberToken = generateToken({ user_id: 9001, username: 'member_dash', role: UserRole.MEMBER });
    const memberRes = await requestJson(baseUrl, {
      headers: { Authorization: `Bearer ${memberToken}` }
    });
    assert.strictEqual(memberRes.status, 403);
    assert.strictEqual(overviewStub.callCount, 0);

    // 3. Nhân viên (EMPLOYEE) -> 200 OK
    const staffToken = generateToken({ user_id: 9002, username: 'staff_dash', role: UserRole.EMPLOYEE });
    const staffRes = await requestJson(baseUrl, {
      headers: { Authorization: `Bearer ${staffToken}` }
    });
    assert.strictEqual(staffRes.status, 200);
    assert.strictEqual(staffRes.json.status, 'success');

    // 4. Quản trị viên (ADMIN) -> 200 OK
    const adminToken = generateToken({ user_id: 9003, username: 'admin_dash', role: UserRole.ADMIN });
    const adminRes = await requestJson(baseUrl, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(adminRes.status, 200);
    assert.strictEqual(overviewStub.callCount, 2);
  } finally {
    overviewStub.restore();
    await new Promise((resolve) => server.close(resolve));
  }
});