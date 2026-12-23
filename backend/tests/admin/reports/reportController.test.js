const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ReportController } = require('../../../src/controllers/reportController');

function createMockRes() {
  const headers = {};
  return {
    headers,
    headersSent: false,
    destroyed: false,
    jsonPayload: null,
    ended: false,
    destroyedError: null,
    setHeader(key, value) {
      headers[key] = value;
    },
    removeHeader(key) {
      delete headers[key];
    },
    json(payload) {
      this.jsonPayload = payload;
      return this;
    },
    end() {
      this.ended = true;
    },
    destroy(err) {
      this.destroyed = true;
      this.destroyedError = err;
    }
  };
}

describe('ReportController', () => {
  it('[REPORT-CONTROLLER-01] getRevenueReport trả JSON success và chuyển lỗi sang next khi thất bại', async () => {
    const controller = new ReportController({
      getRevenueReport: async (days, start, end) => ({ summary: { days, start, end } })
    });

    const res = createMockRes();
    let nextErr = null;
    await controller.getRevenueReport(
      { query: { days: '7', startDate: '2026-12-01', endDate: '2026-12-02' } },
      res,
      (err) => { nextErr = err; }
    );
    assert.equal(nextErr, null);
    assert.equal(res.jsonPayload.status, 'success');
    assert.equal(res.jsonPayload.data.summary.start, '2026-12-01');

    const failController = new ReportController({
      getRevenueReport: async () => { throw new Error('DB fail'); }
    });
    await failController.getRevenueReport({ query: {} }, createMockRes(), (err) => { nextErr = err; });
    assert.equal(nextErr.message, 'DB fail');
  });

  it('[REPORT-CONTROLLER-02] getDetailedReport truyền đầy đủ req.query và xử lý lỗi qua next', async () => {
    let receivedQuery = null;
    const controller = new ReportController({
      getDetailedReport: async (query) => {
        receivedQuery = query;
        return { tab: query.tab };
      }
    });

    const res = createMockRes();
    await controller.getDetailedReport(
      { query: { tab: 'wallets', realPage: '2', movementType: 'TOPUP', search: 'minhquan' } },
      res,
      () => {}
    );
    assert.equal(receivedQuery.realPage, '2');
    assert.equal(receivedQuery.movementType, 'TOPUP');
    assert.equal(receivedQuery.search, 'minhquan');

    let caughtErr = null;
    const failController = new ReportController({
      getDetailedReport: async () => { throw new Error('Invalid date'); }
    });
    await failController.getDetailedReport({ query: {} }, createMockRes(), (err) => { caughtErr = err; });
    assert.equal(caughtErr.message, 'Invalid date');
  });

  it('[REPORT-CONTROLLER-03] exportRevenueReport thiết lập đúng header Excel và ghi stream thành công', async () => {
    let writtenTo = null;
    const controller = new ReportController({
      exportRevenueExcel: async () => ({
        summary: { startDate: '2026-12-01', endDate: '2026-12-02' },
        workbook: {
          xlsx: {
            write: async (target) => {
              writtenTo = target;
            }
          }
        }
      })
    });

    const res = createMockRes();
    await controller.exportRevenueReport(
      { query: { startDate: '2026-12-01', endDate: '2026-12-02', sections: 'overview,items' } },
      res,
      () => {}
    );

    assert.equal(writtenTo, res);
    assert.equal(res.ended, true);
    assert.equal(
      res.headers['Content-Type'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    assert.ok(res.headers['Content-Disposition'].includes('2026-12-01_den_2026-12-02.xlsx'));
    assert.equal(res.headers['Access-Control-Expose-Headers'], 'Content-Disposition');
  });

  it('[REPORT-CONTROLLER-04] exportRevenueReport dọn header khi lỗi trước headersSent và destroy socket khi lỗi sau headersSent', async () => {
    const resPre = createMockRes();
    resPre.setHeader('Content-Type', 'application/octet-stream');
    let nextErr = null;

    const failPre = new ReportController({
      exportRevenueExcel: async () => { throw new Error('Validation failed'); }
    });
    await failPre.exportRevenueReport({ query: {} }, resPre, (err) => { nextErr = err; });
    assert.equal(nextErr.message, 'Validation failed');
    assert.equal(resPre.headers['Content-Type'], undefined);

    const resPost = createMockRes();
    let nextCalledPost = false;
    const failPost = new ReportController({
      exportRevenueExcel: async () => ({
        summary: { startDate: '2026-12-01', endDate: '2026-12-02' },
        workbook: {
          xlsx: {
            write: async (target) => {
              target.headersSent = true;
              throw new Error('Stream broken');
            }
          }
        }
      })
    });
    await failPost.exportRevenueReport({ query: {} }, resPost, () => { nextCalledPost = true; });
    assert.equal(nextCalledPost, false);
    assert.equal(resPost.destroyed, true);
    assert.equal(resPost.destroyedError.message, 'Stream broken');
  });
});