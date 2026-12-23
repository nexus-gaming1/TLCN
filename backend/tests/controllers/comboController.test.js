const test = require('node:test');
const assert = require('node:assert/strict');
const comboController = require('../../src/controllers/comboController');
const comboTimeService = require('../../src/services/comboTimeService');
const computerSocketService = require('../../src/services/computerSocketService');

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

test('[COMBO-CONTROLLER-01] comboController.purchaseCombo synchronizes wallet and default payments, but not cash', async (t) => {
  const memberIds = [];
  t.mock.method(comboTimeService, 'purchaseCombo', async () => ({
    isExtension: false,
    comboTime: null
  }));
  t.mock.method(computerSocketService, 'syncMemberSessionTime', async (memberId) => {
    memberIds.push(memberId);
  });

  for (const paymentMethod of ['WALLET', 'CASH', undefined]) {
    const req = {
      params: {},
      body: { combo_id: 7, payment_method: paymentMethod },
      user: { role: 'CUSTOMER', member_id: 42 }
    };
    const res = createResponse();
    let forwardedError = null;

    await comboController.purchaseCombo(req, res, (error) => {
      forwardedError = error;
    });

    assert.equal(res.statusCode, 201);
    assert.equal(forwardedError, null);
  }

  assert.deepEqual(memberIds, [42, 42]);
});
