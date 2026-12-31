const crypto = require('node:crypto');
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const sinon = require('sinon');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key_for_unit_tests';
process.env.REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || 'test_refresh_secret_key_for_unit_tests';

const db = require('../src/models');
const authService = require('../src/services/authService');
const authController = require('../src/controllers/authController');
const authRoutes = require('../src/routes/authRoutes');
const { createAuthRateLimiter } = require('../src/middleware/authRateLimiter');
const {
  sendPasswordResetEmail,
  buildResetPasswordHtml,
  sendEmailVerificationOtpEmail,
  buildEmailOtpHtml,
} = require('../src/utils/mailer');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    cookies: {},
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    cookie(name, val) { this.cookies[name] = val; return this; },
    clearCookie(name) { delete this.cookies[name]; return this; }
  };
}

afterEach(() => {
  sinon.restore();
  delete process.env.RESEND_API_KEY;
});

test('[AUTH-FLOW-01] authRateLimiter enforces sliding window and returns 429', () => {
  const limiter = createAuthRateLimiter({ maxRequests: 2, windowMs: 60000, scope: 'test' });
  let nextCalls = 0;
  const req = { ip: '127.0.0.1', headers: {} };
  const res = createMockRes();

  limiter(req, res, () => { nextCalls += 1; });
  limiter(req, res, () => { nextCalls += 1; });
  limiter(req, res, () => { nextCalls += 1; });

  assert.equal(nextCalls, 2);
  assert.equal(res.statusCode, 429);
  assert.equal(res.body.error.code, 'RATE_LIMIT_EXCEEDED');
  limiter.reset();
});

test('[AUTH-FLOW-02] mailer falls back without RESEND_API_KEY and calls Resend API when configured', async () => {
  const html = buildResetPasswordHtml({ fullName: 'A <B>', username: 'user1', resetUrl: 'https://app.test/reset?token=1' });
  assert.ok(html.includes('A &lt;B&gt;'));

  const devRes = await sendPasswordResetEmail({ to: 'u@test.com', fullName: 'U', username: 'u', resetUrl: 'https://app.test/r' });
  assert.equal(devRes.mode, 'dev_fallback');

  process.env.RESEND_API_KEY = 're_test_key';
  const fetchStub = sinon.stub(globalThis, 'fetch').resolves({ ok: true, status: 200, json: async () => ({ id: 'em_1' }) });
  const liveRes = await sendPasswordResetEmail({ to: 'u@test.com', fullName: 'U', username: 'u', resetUrl: 'https://app.test/r' });
  assert.equal(liveRes.delivered, true);
  assert.equal(fetchStub.callCount, 1);

  fetchStub.resolves({ ok: false, status: 500, json: async () => ({ message: 'Mail error' }) });
  await assert.rejects(() => sendPasswordResetEmail({ to: 'u@test.com', fullName: 'U', username: 'u', resetUrl: 'https://app.test/r' }), /Mail error/);

  const otpHtml = buildEmailOtpHtml({ fullName: 'A <B>', otp: '654321' });
  assert.ok(otpHtml.includes('A &lt;B&gt;') && otpHtml.includes('654321'));

  delete process.env.RESEND_API_KEY;
  const otpDevRes = await sendEmailVerificationOtpEmail({ to: 'u@test.com', fullName: 'U', otp: '654321' });
  assert.equal(otpDevRes.mode, 'dev_fallback');

  process.env.RESEND_API_KEY = 're_test_key';
  fetchStub.resolves({ ok: true, status: 200, json: async () => ({ id: 'em_2' }) });
  const otpLiveRes = await sendEmailVerificationOtpEmail({ to: 'u@test.com', fullName: 'U', otp: '654321' });
  assert.equal(otpLiveRes.delivered, true);

  fetchStub.resolves({ ok: false, status: 500, json: async () => ({ message: 'OTP mail error' }) });
  await assert.rejects(() => sendEmailVerificationOtpEmail({ to: 'u@test.com', fullName: 'U', otp: '654321' }), /OTP mail error/);
});

test('[AUTH-FLOW-03] authService.register validates inputs, prevents duplicate username, and creates User + Member', async () => {
  await assert.rejects(() => authService.register({ username: 'a', full_name: 'Ab', password: '123456' }), { statusCode: 400 });
  await assert.rejects(() => authService.register({ username: 'valid_user', full_name: 'A', password: '123456' }), { statusCode: 400 });
  await assert.rejects(() => authService.register({ username: 'valid_user', full_name: 'Nguyễn A', password: '123' }), { statusCode: 400 });
  await assert.rejects(() => authService.register({ username: 'valid_user', full_name: 'Nguyễn A', password: '123456', phone: '12345' }), { statusCode: 400 });

  const findOneStub = sinon.stub(db.User, 'findOne').resolves({ user_id: 1 });
  await assert.rejects(() => authService.register({ username: 'valid_user', full_name: 'Nguyễn A', password: '123456' }), { statusCode: 409 });

  findOneStub.resolves(null);
  sinon.stub(db.sequelize, 'transaction').callsFake(async (cb) => cb({}));
  sinon.stub(db.User, 'create').resolves({ user_id: 55 });
  sinon.stub(db.MembershipRank, 'findOne').resolves({ rank_id: 1 });
  sinon.stub(db.Member, 'create').resolves({ member_id: 55 });
  sinon.stub(db.User, 'findByPk').resolves({ user_id: 55, username: 'valid_user', role: 'MEMBER', status: 'ACTIVE', full_name: 'Nguyễn A' });
  sinon.stub(authService, 'issueSessionTokens').resolves({ accessToken: 'acc', refreshToken: 'ref', user: { user_id: 55 } });

  const res = await authService.register({ username: 'Valid_User', full_name: 'Nguyễn A', password: 'secret123', phone: '0912345678' });
  assert.equal(res.accessToken, 'acc');
  assert.equal(res.user.user_id, 55);
});

test('[AUTH-FLOW-04] forgotPassword & resetPassword issue single-use JWT bound to password_hash and revoke RefreshTokens', async () => {
  await assert.rejects(() => authService.forgotPassword({ identifier: '' }), { statusCode: 400 });

  const oldHash = bcrypt.hashSync('oldpass123', 10);
  const mockUser = {
    user_id: 77,
    username: 'member77',
    email: 'member77@example.com',
    full_name: 'Member 77',
    password_hash: oldHash,
    isActive: () => true,
    save: sinon.stub().resolves(),
  };

  sinon.stub(db.User, 'findOne').resolves(null);
  await assert.rejects(() => authService.forgotPassword({ identifier: 'unknown_user' }), { statusCode: 404 });

  db.User.findOne.resolves({ ...mockUser, isActive: () => false });
  await assert.rejects(() => authService.forgotPassword({ identifier: 'member77' }), { statusCode: 403 });

  db.User.findOne.resolves({ ...mockUser, email: null });
  await assert.rejects(() => authService.forgotPassword({ identifier: 'member77' }), { statusCode: 400 });

  db.User.findOne.resolves(mockUser);
  const foundRes = await authService.forgotPassword({ identifier: 'member77' });
  assert.equal(foundRes.sent, true);
  assert.equal(foundRes.maskedEmail, 'm***7@example.com');

  const validToken = jwt.sign(
    { user_id: 77, purpose: 'password_reset' },
    `${process.env.JWT_SECRET}:${oldHash}`,
    { expiresIn: '15m' }
  );

  sinon.stub(db.User, 'findByPk').resolves(mockUser);
  const revokeStub = sinon.stub(db.RefreshToken, 'update').resolves([1]);

  await assert.rejects(() => authService.resetPassword({ token: '', new_password: 'newpass123' }), { statusCode: 400 });
  await assert.rejects(() => authService.resetPassword({ token: validToken, new_password: '123' }), { statusCode: 400 });

  const resetRes = await authService.resetPassword({ token: validToken, new_password: 'newpass123' });
  assert.equal(resetRes.reset, true);
  assert.equal(mockUser.save.callCount, 1);
  assert.equal(revokeStub.callCount, 1);

  // Tái sử dụng cùng token sau khi password_hash đã đổi -> phải bị từ chối 401
  await assert.rejects(() => authService.resetPassword({ token: validToken, new_password: 'another123' }), { statusCode: 401 });
});

test('[AUTH-FLOW-05] authController, authRoutes & profileRoutes RBAC verification', async () => {
  const paths = authRoutes.stack.filter((l) => l.route).map((l) => l.route.path);
  assert.ok(paths.includes('/register'));
  assert.ok(paths.includes('/register/request-email-otp'));
  assert.ok(paths.includes('/forgot-password'));
  assert.ok(paths.includes('/reset-password'));
  assert.ok(paths.includes('/google/pending-signup'));
  assert.ok(paths.includes('/google/complete-registration'));

  const profileRoutes = require('../src/routes/profileRoutes');
  assert.ok(profileRoutes.stack.some((l) => l.name === 'authenticateToken'));
  assert.ok(profileRoutes.stack.some((l) => !l.route && l.name !== 'authenticateToken'));

  sinon.stub(authService, 'requestRegisterEmailOtp').resolves({ otpToken: 'tok', email: 'new@test.com', expiresInSeconds: 600 });
  const otpRes = createMockRes();
  await authController.requestRegisterEmailOtp({ body: { email: 'new@test.com' } }, otpRes, () => {});
  assert.equal(otpRes.statusCode, 200);

  sinon.stub(authService, 'register').resolves({ accessToken: 'a', refreshToken: 'r', user: { user_id: 1 } });
  const regRes = createMockRes();
  await authController.register({ body: { username: 'u1', full_name: 'U 1', password: 'password1' } }, regRes, () => {});
  assert.equal(regRes.statusCode, 201);

  sinon.stub(authService, 'forgotPassword').resolves({ sent: true, message: 'OK' });
  const fpRes = createMockRes();
  await authController.forgotPassword({ body: { identifier: 'u1' } }, fpRes, () => {});
  assert.equal(fpRes.statusCode, 200);

  sinon.stub(authService, 'resetPassword').resolves({ reset: true });
  const rpRes = createMockRes();
  await authController.resetPassword({ body: { token: 't', new_password: 'password2' } }, rpRes, () => {});
  assert.equal(rpRes.statusCode, 200);
});

test('[AUTH-FLOW-06] requestRegisterEmailOtp & register with optional verified email', async () => {
  delete process.env.RESEND_API_KEY;

  await assert.rejects(() => authService.requestRegisterEmailOtp({ email: '' }), { statusCode: 400 });
  await assert.rejects(() => authService.requestRegisterEmailOtp({ email: 'not-an-email' }), { statusCode: 400 });

  const findOneStub = sinon.stub(db.User, 'findOne').resolves({ user_id: 9 });
  await assert.rejects(() => authService.requestRegisterEmailOtp({ email: 'used@example.com' }), { statusCode: 409 });

  findOneStub.resolves(null);
  sinon.stub(crypto, 'randomInt').returns(654321);
  const otpReq = await authService.requestRegisterEmailOtp({ email: 'NewUser@Example.com' });
  assert.equal(otpReq.email, 'newuser@example.com');
  assert.equal(otpReq.expiresInSeconds, 600);
  assert.ok(otpReq.otpToken);

  // Đăng ký kèm email nhưng thiếu OTP hoặc OTP sai hoặc lệch email -> 400
  await assert.rejects(
    () => authService.register({ username: 'gamer_otp', full_name: 'Nguyễn B', password: 'secret123', email: 'newuser@example.com' }),
    { statusCode: 400 }
  );
  await assert.rejects(
    () => authService.register({
      username: 'gamer_otp',
      full_name: 'Nguyễn B',
      password: 'secret123',
      email: 'newuser@example.com',
      email_otp_token: otpReq.otpToken,
      email_otp: '000000'
    }),
    { statusCode: 400 }
  );
  await assert.rejects(
    () => authService.register({
      username: 'gamer_otp',
      full_name: 'Nguyễn B',
      password: 'secret123',
      email: 'other@example.com',
      email_otp_token: otpReq.otpToken,
      email_otp: '654321'
    }),
    { statusCode: 400 }
  );

  // Đăng ký kèm email đúng OTP nhưng email vừa bị trùng -> 409
  findOneStub.onCall(1).resolves(null); // check username
  findOneStub.onCall(2).resolves({ user_id: 10 }); // check email
  await assert.rejects(
    () => authService.register({
      username: 'gamer_otp',
      full_name: 'Nguyễn B',
      password: 'secret123',
      email: 'newuser@example.com',
      email_otp_token: otpReq.otpToken,
      email_otp: '654321'
    }),
    { statusCode: 409 }
  );

  // Đăng ký kèm email hợp lệ + đúng OTP 654321 -> 201 và lưu đúng email vào User
  findOneStub.resetBehavior();
  findOneStub.resolves(null);
  sinon.stub(db.sequelize, 'transaction').callsFake(async (cb) => cb({}));
  const createUserStub = sinon.stub(db.User, 'create').resolves({ user_id: 66 });
  sinon.stub(db.MembershipRank, 'findOne').resolves({ rank_id: 1 });
  sinon.stub(db.Member, 'create').resolves({ member_id: 66 });
  sinon.stub(db.User, 'findByPk').resolves({
    user_id: 66,
    username: 'gamer_otp',
    email: 'newuser@example.com',
    role: 'MEMBER',
    status: 'ACTIVE',
    full_name: 'Nguyễn B'
  });
  sinon.stub(authService, 'issueSessionTokens').resolves({
    accessToken: 'acc2',
    refreshToken: 'ref2',
    user: { user_id: 66, email: 'newuser@example.com' }
  });

  const regWithEmail = await authService.register({
    username: 'gamer_otp',
    full_name: 'Nguyễn B',
    password: 'secret123',
    email: 'NewUser@Example.com',
    email_otp_token: otpReq.otpToken,
    email_otp: '654321'
  });
  assert.equal(regWithEmail.user.email, 'newuser@example.com');
  assert.equal(createUserStub.firstCall.args[0].email, 'newuser@example.com');
});