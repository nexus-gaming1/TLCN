const crypto = require('node:crypto');
const test = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const sinon = require('sinon');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_for_profile_tests';

const ProfileService = require('../../../src/services/profileService');
const ProfileDto = require('../../../src/dtos/profileDto');
const profileController = require('../../../src/controllers/profileController');

/**
 * Mock MemberRepository implementing IMemberRepository contract for unit testing
 */
class MockMemberRepository {
  constructor() {
    const initialHash = bcrypt.hashSync('oldPass123', 4);
    this.members = [
      {
        member_id: 3,
        phone: '+84 912 849 201',
        real_balance: 1250000.00,
        bonus_balance: 350000.00,
        point: 2850,
        rank_id: 3,
        userInfo: {
          user_id: 3,
          username: 'kaelen_nexus',
          email: 'kaelen@nexus.vn',
          google_id: null,
          avatar_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          full_name: 'Nguyễn Hoàng Nam',
          password_hash: initialHash,
          role: 'MEMBER',
          status: 'ACTIVE'
        },
        MembershipRank: {
          rank_id: 3,
          name: 'VIP Gold',
          discount_percent: 10.0
        },
        updateProfile: async function(fields) {
          Object.assign(this, fields);
          return this;
        }
      },
      {
        member_id: 4,
        phone: '+84 900 111 222',
        real_balance: 0,
        bonus_balance: 0,
        point: 0,
        rank_id: 1,
        userInfo: {
          user_id: 4,
          username: 'other_member',
          email: 'other@nexus.vn',
          google_id: 'google-123',
          avatar_url: null,
          full_name: 'Trần Văn B',
          password_hash: initialHash,
          role: 'MEMBER',
          status: 'ACTIVE'
        },
        MembershipRank: {
          rank_id: 1,
          name: 'Đồng',
          discount_percent: 0
        },
        updateProfile: async function(fields) {
          Object.assign(this, fields);
          return this;
        }
      }
    ];
  }

  async findById(id) {
    return this.members.find((m) => m.member_id === Number(id)) || null;
  }

  async findUserById(userId) {
    const found = this.members.find((m) => m.userInfo.user_id === Number(userId));
    return found ? found.userInfo : null;
  }

  async findUserByEmail(email) {
    const found = this.members.find(
      (m) => (m.userInfo.email || '').toLowerCase() === String(email).toLowerCase()
    );
    return found ? found.userInfo : null;
  }

  async saveUser(userInstance) {
    return userInstance;
  }

  async revokeUserRefreshTokens(userId) {
    this.revokedUserIds = this.revokedUserIds || [];
    this.revokedUserIds.push(Number(userId));
    return [1];
  }

  async saveMember(memberInstance) {
    return memberInstance;
  }

  async findAllRanks() {
    return [
      { rank_id: 1, name: 'Đồng', required_point: 0, rank_level: 1, discount_percent: 0.00 },
      { rank_id: 2, name: 'Bạc', required_point: 500, rank_level: 2, discount_percent: 5.00 },
      { rank_id: 3, name: 'Vàng', required_point: 1500, rank_level: 3, discount_percent: 10.00 },
      { rank_id: 4, name: 'Kim Cương', required_point: 3000, rank_level: 4, discount_percent: 15.00 }
    ];
  }
}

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

test('[CUSTOMER-PROFILE-01] Customer Profile - Fetch Profile DTO includes email and google link status', async () => {
  const mockRepo = new MockMemberRepository();
  const profileService = new ProfileService(mockRepo);

  const profile = await profileService.getProfile(3);
  assert.strictEqual(profile.phone, '+84 912 849 201');
  assert.strictEqual(profile.email, 'kaelen@nexus.vn');
  assert.strictEqual(profile.has_google_linked, false);
  assert.strictEqual(profile.rank.name, 'VIP Gold');

  const other = await profileService.getProfile(4);
  assert.strictEqual(other.has_google_linked, true);
  assert.strictEqual(other.avatar_url, null);
});

test('[CUSTOMER-PROFILE-02] Customer Profile - Update Profile Info & OTP email verification', async () => {
  const mockRepo = new MockMemberRepository();
  const profileService = new ProfileService(mockRepo);

  const updated = await profileService.updateProfileInfo(3, {
    full_name: '  Nguyễn Hoàng Nam Updated ',
    phone: '0999888777'
  });
  assert.strictEqual(updated.full_name, 'Nguyễn Hoàng Nam Updated');
  assert.strictEqual(updated.phone, '0999888777');

  // Tài khoản đã có email (kaelen@nexus.vn) -> bị khóa cố định (403)
  await assert.rejects(
    () => profileService.updateProfileInfo(3, { email: 'NEW@NEXUS.VN' }),
    (err) => err.statusCode === 403 && /liên kết cố định/.test(err.message)
  );
  await assert.rejects(
    () => profileService.requestEmailChangeOtp(3, 'NEW@NEXUS.VN'),
    (err) => err.statusCode === 403
  );

  // Giả lập hội viên chưa có email -> kiểm tra chặn sửa trực tiếp (400) & luồng OTP liên kết lần đầu
  mockRepo.members[0].userInfo.email = null;

  await assert.rejects(
    () => profileService.updateProfileInfo(3, { email: 'NEW@NEXUS.VN' }),
    (err) => err.statusCode === 400 && /OTP/.test(err.message)
  );
  await assert.rejects(
    () => profileService.requestEmailChangeOtp(3, 'not-an-email'),
    (err) => err.statusCode === 400
  );
  await assert.rejects(
    () => profileService.requestEmailChangeOtp(3, 'other@nexus.vn'),
    (err) => err.statusCode === 409
  );
  await assert.rejects(
    () => profileService.requestEmailChangeOtp(4, 'changed@gmail.com'),
    (err) => err.statusCode === 403
  );

  const prevResendKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  const randomStub = sinon.stub(crypto, 'randomInt').returns(654321);
  try {
    const otpReq = await profileService.requestEmailChangeOtp(3, 'NEW@NEXUS.VN');
    assert.strictEqual(otpReq.email, 'new@nexus.vn');
    assert.ok(otpReq.otpToken);

    await assert.rejects(
      () => profileService.verifyEmailChangeOtp(3, { otp_token: otpReq.otpToken, otp: '000000' }),
      (err) => err.statusCode === 400
    );

    const verified = await profileService.verifyEmailChangeOtp(3, {
      otp_token: otpReq.otpToken,
      otp: '654321'
    });
    assert.strictEqual(verified.email, 'new@nexus.vn');

    // Sau khi đã liên kết email thành công -> khóa cố định, dùng lại token OTP bị từ chối 403
    await assert.rejects(
      () => profileService.verifyEmailChangeOtp(3, { otp_token: otpReq.otpToken, otp: '654321' }),
      (err) => err.statusCode === 403
    );
  } finally {
    randomStub.restore();
    if (prevResendKey !== undefined) {
      process.env.RESEND_API_KEY = prevResendKey;
    }
  }

  await assert.rejects(
    () => profileService.updateProfileInfo(3, { phone: '0123456789' }),
    { message: /10 chữ số/ }
  );

  await assert.rejects(
    () => profileService.updateProfileInfo(3, { full_name: 'A' }),
    { message: /2 đến 100 ký tự/ }
  );

  await assert.rejects(
    () => profileService.updateProfileInfo(3, { email: 'not-an-email' }),
    { message: /email không đúng định dạng/ }
  );

  // Google-linked account (member_id: 4) cannot change email, but can update full_name/phone
  await assert.rejects(
    () => profileService.updateProfileInfo(4, { email: 'changed@gmail.com' }),
    (err) => err.statusCode === 403
  );
  const googleUpdated = await profileService.updateProfileInfo(4, {
    full_name: 'Trần Văn B Google',
    email: 'other@nexus.vn'
  });
  assert.strictEqual(googleUpdated.full_name, 'Trần Văn B Google');
  assert.strictEqual(googleUpdated.email, 'other@nexus.vn');
});

test('[CUSTOMER-PROFILE-03] Customer Profile - ProfileDto.generateUid Edge Cases', () => {
  assert.strictEqual(ProfileDto.generateUid(5), 'NX-0005');
  assert.strictEqual(ProfileDto.generateUid(null), 'NX-0000');
});

test('[CUSTOMER-PROFILE-04] Customer Profile - Avatar validation and resetAvatar', async () => {
  const mockRepo = new MockMemberRepository();
  const profileService = new ProfileService(mockRepo);

  await assert.rejects(
    () => profileService.updateAvatar(3, 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='),
    { message: /PNG, JPG, WEBP hoặc GIF/ }
  );

  await assert.rejects(
    () => profileService.updateAvatar(3, 'javascript:alert(1)'),
    { message: /HTTP hoặc HTTPS/ }
  );

  const oversized = `data:image/jpeg;base64,${'A'.repeat(65001)}`;
  await assert.rejects(
    () => profileService.updateAvatar(3, oversized),
    { message: /quá lớn/ }
  );

  const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const updated = await profileService.updateAvatar(3, validPng);
  assert.strictEqual(updated.avatar_url, validPng);

  const reset = await profileService.resetAvatar(3);
  assert.strictEqual(reset.avatar_url, null);
});

test('[CUSTOMER-PROFILE-05] Customer Profile - Change Password validates current, new, and confirm passwords', async () => {
  const mockRepo = new MockMemberRepository();
  const profileService = new ProfileService(mockRepo);

  await assert.rejects(
    () => profileService.changePassword(3, { current_password: 'wrong', new_password: 'newPass123', confirm_password: 'newPass123' }),
    { message: /Mật khẩu hiện tại không chính xác/ }
  );

  await assert.rejects(
    () => profileService.changePassword(3, { current_password: 'oldPass123', new_password: '123', confirm_password: '123' }),
    { message: /6 đến 100 ký tự/ }
  );

  await assert.rejects(
    () => profileService.changePassword(3, { current_password: 'oldPass123', new_password: 'newPass123', confirm_password: 'mismatch' }),
    { message: /không khớp/ }
  );

  const res = await profileService.changePassword(3, {
    current_password: 'oldPass123',
    new_password: 'newPass123',
    confirm_password: 'newPass123'
  });
  assert.strictEqual(res.updated, true);

  const user = await mockRepo.findUserById(3);
  assert.strictEqual(bcrypt.compareSync('newPass123', user.password_hash), true);
  assert.deepStrictEqual(mockRepo.revokedUserIds, [3]);
});

test('[CUSTOMER-PROFILE-06] Customer Profile - Controller enforces 401/403 IDOR and delegates CRUD actions', async () => {
  const originalService = profileController.profileService;
  const mockRepo = new MockMemberRepository();
  profileController.profileService = new ProfileService(mockRepo);

  try {
    assert.throws(
      () => profileController.resolveMemberIdAndAuthorize({ params: { id: '3' } }),
      (err) => err.statusCode === 401
    );

    assert.throws(
      () => profileController.resolveMemberIdAndAuthorize({
        user: { member_id: 3, role: 'MEMBER' },
        params: { id: '4' }
      }),
      (err) => err.statusCode === 403
    );

    const getRes = createMockRes();
    await profileController.getProfile({ user: { member_id: 3, role: 'MEMBER' }, params: { id: 'me' } }, getRes);
    assert.strictEqual(getRes.statusCode, 200);
    assert.strictEqual(getRes.body.data.member_id, 3);

    const putRes = createMockRes();
    await profileController.updateProfile({
      user: { member_id: 3, role: 'MEMBER' },
      params: { id: '3' },
      body: { full_name: 'Controller Updated' }
    }, putRes);
    assert.strictEqual(putRes.statusCode, 200);
    assert.strictEqual(putRes.body.data.full_name, 'Controller Updated');

    const delAvatarRes = createMockRes();
    await profileController.resetAvatar({
      user: { member_id: 3, role: 'MEMBER' },
      params: { id: '3' }
    }, delAvatarRes);
    assert.strictEqual(delAvatarRes.statusCode, 200);
    assert.strictEqual(delAvatarRes.body.data.avatar_url, null);

    const passRes = createMockRes();
    await profileController.changePassword({
      user: { member_id: 3, role: 'MEMBER' },
      params: { id: '3' },
      body: { current_password: 'oldPass123', new_password: 'newPass456', confirm_password: 'newPass456' }
    }, passRes);
    assert.strictEqual(passRes.statusCode, 200);

    mockRepo.members[0].userInfo.email = null;
    const prevResendKey = process.env.RESEND_API_KEY;
    delete process.env.RESEND_API_KEY;
    const otpStub = sinon.stub(crypto, 'randomInt').returns(123456);
    try {
      const reqOtpErrRes = createMockRes();
      await profileController.requestEmailOtp({
        user: { member_id: 3, role: 'MEMBER' },
        params: { id: '3' },
        body: { email: 'bad-email' }
      }, reqOtpErrRes);
      assert.strictEqual(reqOtpErrRes.statusCode, 400);

      const reqOtpRes = createMockRes();
      await profileController.requestEmailOtp({
        user: { member_id: 3, role: 'MEMBER' },
        params: { id: '3' },
        body: { email: 'ctrl.new@nexus.vn' }
      }, reqOtpRes);
      assert.strictEqual(reqOtpRes.statusCode, 200);

      const verifyErrRes = createMockRes();
      await profileController.verifyEmailOtp({
        user: { member_id: 3, role: 'MEMBER' },
        params: { id: '3' },
        body: { otp_token: reqOtpRes.body.data.otpToken, otp: '000000' }
      }, verifyErrRes);
      assert.strictEqual(verifyErrRes.statusCode, 400);

      const verifyOkRes = createMockRes();
      await profileController.verifyEmailOtp({
        user: { member_id: 3, role: 'MEMBER' },
        params: { id: '3' },
        body: { otp_token: reqOtpRes.body.data.otpToken, otp: '123456' }
      }, verifyOkRes);
      assert.strictEqual(verifyOkRes.statusCode, 200);
      assert.strictEqual(verifyOkRes.body.data.email, 'ctrl.new@nexus.vn');
    } finally {
      otpStub.restore();
      if (prevResendKey !== undefined) {
        process.env.RESEND_API_KEY = prevResendKey;
      }
    }
  } finally {
    profileController.profileService = originalService;
  }
});

test('[CUSTOMER-PROFILE-07] Customer Profile - Extended edge cases for high coverage (DTO, Service, Controller)', async () => {
  const mockRepo = new MockMemberRepository();
  const profileService = new ProfileService(mockRepo);

  // DTO edge cases
  assert.strictEqual(ProfileDto.toResponse(null), null);
  assert.strictEqual(ProfileDto.validateAvatarUrl('').isValid, false);
  assert.strictEqual(ProfileDto.validateAvatarUrl(123).isValid, false);
  assert.strictEqual(ProfileDto.validateAvatarUrl(`https://example.com/${'a'.repeat(2050)}`).isValid, false);
  assert.strictEqual(ProfileDto.validateAvatarUrl('not a valid url').isValid, false);
  assert.strictEqual(ProfileDto.validateAvatarUrl('https://cdn.example.com/pic.png').isValid, true);
  assert.strictEqual(ProfileDto.validateUpdate({ avatar_url: 'javascript:alert(1)' }).isValid, false);
  assert.strictEqual(ProfileDto.validatePasswordChange({}).isValid, false);
  assert.strictEqual(
    ProfileDto.validatePasswordChange({ current_password: 'same123', new_password: 'same123' }).isValid,
    false
  );

  // Service edge cases: missing member / missing userInfo / avatar_url in updateProfileInfo
  await assert.rejects(() => profileService.getProfile(999), { message: /Không tìm thấy/ });
  await assert.rejects(() => profileService.updateProfileInfo(999, { full_name: 'Test User' }), { message: /không tồn tại/ });
  await assert.rejects(() => profileService.updateAvatar(999, 'https://cdn.example.com/a.png'), { message: /không tồn tại/ });
  await assert.rejects(() => profileService.resetAvatar(999), { message: /không tồn tại/ });
  await assert.rejects(
    () => profileService.changePassword(999, { current_password: 'oldPass123', new_password: 'newPass123' }),
    (err) => err.statusCode === 404
  );

  const memberWithoutPassword = await mockRepo.findUserById(4);
  memberWithoutPassword.password_hash = null;
  await assert.rejects(
    () => profileService.changePassword(4, { current_password: 'oldPass123', new_password: 'newPass123' }),
    (err) => err.statusCode === 404
  );

  const updatedViaProfile = await profileService.updateProfileInfo(3, {
    avatar_url: 'https://cdn.example.com/new-avatar.png'
  });
  assert.strictEqual(updatedViaProfile.avatar_url, 'https://cdn.example.com/new-avatar.png');

  // Controller edge cases: invalid ID, staff cross-access, updateAvatar, 404 & error handling
  const originalService = profileController.profileService;
  profileController.profileService = profileService;
  try {
    assert.throws(
      () => profileController.resolveMemberIdAndAuthorize({ user: { member_id: 3, role: 'MEMBER' }, params: { id: '-5' } }),
      (err) => err.statusCode === 400
    );

    const adminAccessId = profileController.resolveMemberIdAndAuthorize({
      user: { user_id: 1, role: 'ADMIN' },
      params: { id: '3' }
    });
    assert.strictEqual(adminAccessId, 3);

    const avatarMissingRes = createMockRes();
    await profileController.updateAvatar({
      user: { member_id: 3, role: 'MEMBER' },
      params: { id: '3' },
      body: {}
    }, avatarMissingRes);
    assert.strictEqual(avatarMissingRes.statusCode, 400);

    const avatarSuccessRes = createMockRes();
    await profileController.updateAvatar({
      user: { member_id: 3, role: 'MEMBER' },
      params: { id: '3' },
      body: { avatar_url: 'https://cdn.example.com/avatar2.png' }
    }, avatarSuccessRes);
    assert.strictEqual(avatarSuccessRes.statusCode, 200);

    const avatarErrRes = createMockRes();
    await profileController.updateAvatar({
      user: { member_id: 3, role: 'MEMBER' },
      params: { id: '3' },
      body: { avatar_url: 'javascript:alert(1)' }
    }, avatarErrRes);
    assert.strictEqual(avatarErrRes.statusCode, 400);

    const getErrRes = createMockRes();
    await profileController.getProfile({ user: { user_id: 1, role: 'ADMIN' }, params: { id: '999' } }, getErrRes);
    assert.strictEqual(getErrRes.statusCode, 400);

    const putErrRes = createMockRes();
    await profileController.updateProfile({
      user: { member_id: 3, role: 'MEMBER' },
      params: { id: '3' },
      body: { email: 'bad-email' }
    }, putErrRes);
    assert.strictEqual(putErrRes.statusCode, 400);

    const delAvatarErrRes = createMockRes();
    await profileController.resetAvatar({ user: { user_id: 1, role: 'ADMIN' }, params: { id: '999' } }, delAvatarErrRes);
    assert.strictEqual(delAvatarErrRes.statusCode, 400);

    const passErrRes = createMockRes();
    await profileController.changePassword({
      user: { member_id: 3, role: 'MEMBER' },
      params: { id: '3' },
      body: { current_password: 'wrong', new_password: 'newPass123' }
    }, passErrRes);
    assert.strictEqual(passErrRes.statusCode, 400);
  } finally {
    profileController.profileService = originalService;
  }
});
