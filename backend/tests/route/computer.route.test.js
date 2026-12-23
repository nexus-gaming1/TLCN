
const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const sinon = require('sinon');

// Mock JWT verification before importing routes
const jwtUtils = require('../../src/utils/jwt');
const verifyTokenStub = sinon.stub(jwtUtils, 'verifyToken');

// Mock controller methods before importing testApp
const computerController = require('../../src/controllers/computerController');

let receivedRequest = null;

const getSessionStub = sinon.stub(computerController, 'getMyActiveSession');
const logoutSessionStub = sinon.stub(computerController, 'logoutMyActiveSession');

getSessionStub.callsFake((req, res) => {
    receivedRequest = req;
    return res.json({
        status: 'success',
        data: { hasActiveSession: false, session: null },
        message: 'Hiện không có phiên thuê máy nào đang hoạt động'
    });
});

logoutSessionStub.callsFake((req, res) => {
    receivedRequest = req;
    return res.json({
        status: 'success',
        data: { success: true },
        message: 'Đã kết thúc phiên thuê máy thành công.'
    });
});

// Import app after stubbing dependencies
const app = require('../helpers/testApp');

const validPayload = {
    user_id: 1,
    username: 'testmember',
    role: 'MEMBER',
    member_id: 1
};

describe('Computer - My Active Session API', () => {
    beforeEach(() => {
        receivedRequest = null;

        verifyTokenStub.resetBehavior();
        verifyTokenStub.resetHistory();

        getSessionStub.resetHistory();
        logoutSessionStub.resetHistory();
    });

    after(() => {
        sinon.restore();
    });

    describe('GET /api/computers/my-session', () => {
        it('[COMPUTER-ROUTE-01] ROUTE-01: Should return 401 when token is missing', async () => {
            const response = await request(app)
                .get('/api/computers/my-session');

            assert.equal(response.status, 401);
            assert.equal(response.body.status, 'error');
            assert.equal(getSessionStub.called, false);
        });

        it('[COMPUTER-ROUTE-02] ROUTE-02: Should call getMyActiveSession with authenticated user', async () => {
            verifyTokenStub.returns(validPayload);

            const response = await request(app)
                .get('/api/computers/my-session')
                .set('Authorization', 'Bearer valid-test-token');

            assert.equal(response.status, 200);
            assert.equal(response.body.status, 'success');
            assert.equal(getSessionStub.calledOnce, true);
            assert.equal(receivedRequest.user.member_id, 1);
        });
    });

    describe('POST /api/computers/my-session/logout', () => {
        it('[COMPUTER-ROUTE-03] ROUTE-03: Should return 401 when token is missing', async () => {
            const response = await request(app)
                .post('/api/computers/my-session/logout');

            assert.equal(response.status, 401);
            assert.equal(response.body.status, 'error');
            assert.equal(logoutSessionStub.called, false);
        });

        it('[COMPUTER-ROUTE-04] ROUTE-04: Should call logoutMyActiveSession with authenticated user', async () => {
            verifyTokenStub.returns(validPayload);

            const response = await request(app)
                .post('/api/computers/my-session/logout')
                .set('Authorization', 'Bearer valid-test-token')
                .send({ rental_session_id: 100 });

            assert.equal(response.status, 200);
            assert.equal(response.body.status, 'success');
            assert.equal(logoutSessionStub.calledOnce, true);
            assert.equal(receivedRequest.user.member_id, 1);
            assert.equal(receivedRequest.body.rental_session_id, 100);
        });
    });
});
