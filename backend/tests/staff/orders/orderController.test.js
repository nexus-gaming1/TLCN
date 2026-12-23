const test = require('node:test');
const assert = require('node:assert/strict');
const computerSocketService = require('../../../src/services/computerSocketService');
const { OrderController } = require('../../../src/controllers/orderController');

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

test('[STAFF-ORDER-CONTROLLER-01] orderController.createOrder synchronizes wallet payments but not cash payments', async (t) => {
  const memberIds = [];
  const service = {
    async createOrder(memberId, payload) {
      return { payment_method: payload.payment_method, used_by: memberId };
    }
  };
  const controller = new OrderController(service);
  t.mock.method(computerSocketService, 'syncMemberSessionTime', async (memberId) => {
    memberIds.push(memberId);
  });

  for (const paymentMethod of ['WALLET', 'CASH']) {
    const req = {
      body: { payment_method: paymentMethod },
      user: { role: 'CUSTOMER', user_id: 51 }
    };
    const res = createResponse();
    let forwardedError = null;

    await controller.createOrder(req, res, (error) => {
      forwardedError = error;
    });

    assert.equal(res.statusCode, 201);
    assert.equal(forwardedError, null);
  }

  assert.deepEqual(memberIds, [51]);
});

test('[STAFF-ORDER-CONTROLLER-02] orderController.customerCancelOrder synchronizes the member balance', async (t) => {
  const memberIds = [];
  const controller = new OrderController({
    async customerCancelOrder() {
      return { message: 'cancelled' };
    }
  });
  t.mock.method(computerSocketService, 'syncMemberSessionTime', async (memberId) => {
    memberIds.push(memberId);
  });

  const res = createResponse();
  await controller.customerCancelOrder({
    params: { id: '12' },
    user: { user_id: 63 }
  }, res, () => {});

  assert.equal(res.statusCode, 200);
  assert.deepEqual(memberIds, [63]);
});

test('[STAFF-ORDER-CONTROLLER-03] orderController synchronizes cancellation and refund only when a member is returned', async (t) => {
  const memberIds = [];
  const controller = new OrderController({
    async staffCancelOrder(orderId) {
      return { used_by: orderId === '1' ? 71 : null, message: 'cancelled' };
    },
    async refundCompletedOrder(orderId) {
      return { used_by: orderId === '3' ? 72 : null, message: 'refunded' };
    }
  });
  t.mock.method(computerSocketService, 'syncMemberSessionTime', async (memberId) => {
    memberIds.push(memberId);
  });

  for (const id of ['1', '2']) {
    await controller.staffCancelOrder({
      params: { id },
      body: { reason: 'test' },
      user: { user_id: 5 }
    }, createResponse(), () => {});
  }

  for (const id of ['3', '4']) {
    await controller.refundCompletedOrder({
      params: { id },
      body: { amount: 100, reason: 'test' },
      user: { user_id: 5 }
    }, createResponse(), () => {});
  }

  assert.deepEqual(memberIds, [71, 72]);
});
