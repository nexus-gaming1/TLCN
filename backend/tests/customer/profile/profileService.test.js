const test = require('node:test');
const assert = require('node:assert');
const ProfileService = require('../../../src/services/profileService');
const ProfileDto = require('../../../src/dtos/profileDto');

/**
 * Mock MemberRepository implementing IMemberRepository contract for unit testing
 */
class MockMemberRepository {
  constructor() {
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
          avatar_url: 'https://example.com/avatar.jpg',
          full_name: 'Nguyễn Hoàng Nam',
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
      }
    ];
  }

  async findById(id) {
    return this.members.find((m) => m.member_id === Number(id)) || null;
  }

  async saveUser(userInstance) {
    return userInstance;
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

test('Customer Profile - Fetch Profile DTO', async () => {
  const mockRepo = new MockMemberRepository();
  const profileService = new ProfileService(mockRepo);

  const profile = await profileService.getProfile(3);
  assert.strictEqual(profile.phone, '+84 912 849 201');
  assert.strictEqual(profile.rank.name, 'VIP Gold');
});

test('Customer Profile - Update Profile Info', async () => {
  const mockRepo = new MockMemberRepository();
  const profileService = new ProfileService(mockRepo);

  const updated = await profileService.updateProfileInfo(3, {
    phone: '+84 999 888 777'
  });
  assert.strictEqual(updated.phone, '+84 999 888 777');
});

test('Customer Profile - ProfileDto.generateUid Edge Cases', () => {
  assert.strictEqual(ProfileDto.generateUid(5), 'NX-0005');
  assert.strictEqual(ProfileDto.generateUid(null), 'NX-0000');
});

test('Customer Profile - Avatar validation rejects unsafe formats and oversized base64', async () => {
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
});

test('Customer Profile - Controller rejects unauthenticated and cross-user IDOR access', () => {
  const profileController = require('../../../src/controllers/profileController');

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

  const selfId = profileController.resolveMemberIdAndAuthorize({
    user: { member_id: 3, role: 'MEMBER' },
    params: { id: '3' }
  });
  assert.strictEqual(selfId, 3);
});
