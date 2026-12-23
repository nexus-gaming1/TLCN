const test = require('node:test');
const assert = require('node:assert/strict');

const metricsAuth = require('../src/middleware/metricsAuth');

test('metricsAuth', async (t) => {
    const originalToken = process.env.PROMETHEUS_TOKEN;

    t.after(() => {
        if (originalToken === undefined) {
            delete process.env.PROMETHEUS_TOKEN;
        } else {
            process.env.PROMETHEUS_TOKEN = originalToken;
        }
    });

    await t.test('should return 503 when token is not configured', () => {
        delete process.env.PROMETHEUS_TOKEN;

        const res = {
            statusCode: null,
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

        const next = t.mock.fn();

        metricsAuth({ headers: {} }, res, next);

        assert.equal(res.statusCode, 503);
        assert.deepEqual(res.body, {
            message: 'Metrics authentication is not configured'
        });
        assert.equal(next.mock.callCount(), 0);
    });

    await t.test('should return 401 when authorization header is missing', () => {
        process.env.PROMETHEUS_TOKEN = 'test-token';

        const res = {
            statusCode: null,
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

        const next = t.mock.fn();

        metricsAuth({ headers: {} }, res, next);

        assert.equal(res.statusCode, 401);
        assert.deepEqual(res.body, {
            message: 'Unauthorized'
        });
        assert.equal(next.mock.callCount(), 0);
    });

    await t.test('should return 401 when token is incorrect', () => {
        process.env.PROMETHEUS_TOKEN = 'test-token';

        const res = {
            statusCode: null,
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

        const next = t.mock.fn();

        metricsAuth({
            headers: {
                authorization: 'Bearer wrong-token'
            }
        }, res, next);

        assert.equal(res.statusCode, 401);
        assert.deepEqual(res.body, {
            message: 'Unauthorized'
        });
        assert.equal(next.mock.callCount(), 0);
    });

    await t.test('should return 401 when authorization scheme is incorrect', () => {
        process.env.PROMETHEUS_TOKEN = 'test-token';

        const res = {
            statusCode: null,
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

        const next = t.mock.fn();

        metricsAuth({
            headers: {
                authorization: 'Basic test-token'
            }
        }, res, next);

        assert.equal(res.statusCode, 401);
        assert.deepEqual(res.body, {
            message: 'Unauthorized'
        });
        assert.equal(next.mock.callCount(), 0);
    });

    await t.test('should call next when token is valid', () => {
        process.env.PROMETHEUS_TOKEN = 'test-token';

        const res = {
            status() {
                throw new Error('Response should not be called');
            },
            json() {
                throw new Error('Response should not be called');
            }
        };

        const next = t.mock.fn();

        metricsAuth({
            headers: {
                authorization: 'Bearer test-token'
            }
        }, res, next);

        assert.equal(next.mock.callCount(), 1);
    });
});