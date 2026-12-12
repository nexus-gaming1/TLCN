const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../index'); // Import ứng dụng Express từ backend/index.js

test('GET /metrics trả về dữ liệu Prometheus', async (t) => {
  const server = app.listen(0);

  try {
    await new Promise(resolve => server.once('listening', resolve));

    const port = server.address().port;

    const response = await fetch(`http://localhost:${port}/metrics`);

    // Kiểm tra HTTP status
    assert.equal(response.status, 200);

    // Kiểm tra Content-Type
    assert.match(
      response.headers.get('content-type'),
      /text\/plain/
    );

    // Kiểm tra response body
    const body = await response.text();
    assert.equal(typeof body, 'string');

  } finally {
    await new Promise((resolve, reject) => {
      server.close(err => err ? reject(err) : resolve());
    });
  }
});