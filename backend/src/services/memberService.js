const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const db = require('../models');
const { UserRole, UserStatus, TransactionType, TransactionCategory, PaymentMethodEnum, TransactionStatusEnum } = require('../constants/enums');
const { ValidationError, NotFoundError, ForbiddenError } = require('../utils/errors');

const TEMP_PASSWORD_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const TEMP_PASSWORD_LOWER = 'abcdefghijkmnopqrstuvwxyz';
const TEMP_PASSWORD_DIGITS = '23456789';
const TEMP_PASSWORD_ALL = `${TEMP_PASSWORD_UPPER}${TEMP_PASSWORD_LOWER}${TEMP_PASSWORD_DIGITS}`;

/**
 * Sinh mật khẩu tạm ngẫu nhiên 10 ký tự an toàn bằng CSPRNG (đủ chữ hoa, chữ thường, số; loại bỏ 0/O, 1/l/I).
 */
function generateTemporaryPassword(length = 10) {
  const safeLength = Math.max(8, length);
  const chars = [
    TEMP_PASSWORD_UPPER[crypto.randomInt(0, TEMP_PASSWORD_UPPER.length)],
    TEMP_PASSWORD_LOWER[crypto.randomInt(0, TEMP_PASSWORD_LOWER.length)],
    TEMP_PASSWORD_DIGITS[crypto.randomInt(0, TEMP_PASSWORD_DIGITS.length)]
  ];

  while (chars.length < safeLength) {
    chars.push(TEMP_PASSWORD_ALL[crypto.randomInt(0, TEMP_PASSWORD_ALL.length)]);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}

function sanitizeUserJson(user) {
  if (!user) return null;
  const json = typeof user.toJSON === 'function' ? user.toJSON() : { ...user };
  delete json.password_hash;
  return json;
}

async function revokeMemberRefreshTokens(userId) {
  if (db.RefreshToken && typeof db.RefreshToken.update === 'function') {
    await db.RefreshToken.update(
      { is_revoked: true },
      { where: { user_id: userId } }
    );
  }
}

class MemberService {
  /**
   * Lấy danh sách hội viên kèm thông tin User, MembershipRank & Trạng thái máy
   */
  async getAllMembers() {
    try {
      const members = await db.Member.findAll({
        include: [
          {
            model: db.User,
            as: 'userInfo',
            where: { is_deleted: false },
            attributes: ['user_id', 'username', 'email', 'full_name', 'role', 'status', 'last_login']
          },
          {
            model: db.MembershipRank,
            attributes: ['rank_id', 'name', 'discount_percent', 'rank_level', 'required_point']
          },
          {
            model: db.ComputerStatusLog,
            required: false,
            order: [['recorded_at', 'DESC']],
            limit: 1,
            include: [
              {
                model: db.Computer,
                attributes: ['computer_id', 'computer_name', 'status']
              }
            ]
          }
        ],
        order: [['member_id', 'ASC']]
      });

      return members.map((m) => {
        const latestLog = m.ComputerStatusLogs && m.ComputerStatusLogs[0];
        const comp = latestLog ? latestLog.Computer : null;

        // Trích xuất thời điểm đăng nhập gần nhất:
        // 1. Từ userInfo.last_login (nếu có bản ghi đăng nhập thực tế)
        // 2. Hoặc từ latestLog.recorded_at / latestLog.start_time khi máy đang được sử dụng
        // 3. Nếu đang ngồi máy (comp) mà chưa có timestamp, fallback thời điểm hiện tại
        const resolvedLastLogin = (m.userInfo && m.userInfo.last_login)
          ? m.userInfo.last_login
          : (latestLog && (latestLog.recorded_at || latestLog.start_time || latestLog.createdAt))
          ? (latestLog.recorded_at || latestLog.start_time || latestLog.createdAt)
          : (comp ? new Date().toISOString() : null);

        return {
          id: m.member_id,
          uid: `#MB-${String(m.member_id).padStart(3, '0')}`,
          name: (m.userInfo && m.userInfo.full_name) ? m.userInfo.full_name : 'Hội Viên',
          username: m.userInfo ? (m.userInfo.username || '') : '',
          full_name: m.userInfo ? (m.userInfo.full_name || '') : '',
          email: (m.userInfo && m.userInfo.email) ? m.userInfo.email : null,
          phone: m.phone || 'Chưa cập nhật',
          role: (m.userInfo && m.userInfo.role) ? m.userInfo.role : UserRole.MEMBER,
          status: (m.userInfo && m.userInfo.status) ? m.userInfo.status : 'ACTIVE',
          rank_id: m.rank_id,
          rank_name: m.MembershipRank ? m.MembershipRank.name : 'Đồng',
          rank_level: m.MembershipRank ? m.MembershipRank.rank_level : 1,
          discount_percent: m.MembershipRank ? Number.parseFloat(m.MembershipRank.discount_percent || 0) : 0,
          real_balance: Number.parseFloat(m.real_balance || 0),
          bonus_balance: Number.parseFloat(m.bonus_balance || 0),
          points: m.point || 0,
          station_name: comp ? comp.computer_name : null,
          station_status: comp ? comp.status : null,
          created_at: m.created_at || new Date().toISOString(),
          last_login: resolvedLastLogin
        };
      });
    } catch (error) {
      console.error('Lỗi khi lấy danh sách hội viên:', error);
      throw error;
    }
  }


  /**
   * Tìm kiếm gợi ý hội viên phục vụ ô nhập tự động hoàn thành (MemberSearchCombobox)
   * - Tìm theo username, họ tên, số điện thoại hoặc khớp đúng member_id nếu q là số nguyên dương.
   * - Kèm LEFT JOIN RentalSession (status = ACTIVE) + Computer để biết chính xác khách đang ngồi máy hay thuê REMOTE.
   */
  async searchMembers({ q = '', limit = 10 } = {}) {
    // Chuẩn hóa giới hạn số dòng trả về: mặc định 10, tối đa 20 để truy vấn nhẹ và nhanh
    const parsedLimit = Number.parseInt(limit, 10);
    const safeLimit = Number.isSafeInteger(parsedLimit) && parsedLimit > 0
      ? Math.min(20, parsedLimit)
      : 10;

    const keyword = String(q || '').trim();
    const whereClause = {};

    if (keyword) {
      const likePattern = `%${keyword}%`;
      const orConditions = [
        { phone: { [Op.like]: likePattern } },
        { '$userInfo.username$': { [Op.like]: likePattern } },
        { '$userInfo.full_name$': { [Op.like]: likePattern } }
      ];

      // Nếu người dùng gõ số nguyên dương (VD: "5"), tìm thêm theo đúng mã member_id = 5
      if (/^\d+$/.test(keyword)) {
        const parsedId = Number.parseInt(keyword, 10);
        if (Number.isSafeInteger(parsedId) && parsedId > 0) {
          orConditions.push({ member_id: parsedId });
        }
      }
      whereClause[Op.or] = orConditions;
    }

    const activeSessionStatus = db.RentalSession?.Status?.ACTIVE || 'ACTIVE';

    const members = await db.Member.findAll({
      where: whereClause,
      subQuery: false,
      limit: safeLimit,
      order: [['member_id', 'ASC']],
      include: [
        {
          // INNER JOIN bảng User để loại bỏ mọi tài khoản đã xóa mềm
          model: db.User,
          as: 'userInfo',
          required: true,
          where: { is_deleted: false },
          attributes: ['user_id', 'username', 'full_name', 'status', 'is_deleted']
        },
        {
          // LEFT JOIN phiên chơi đang hoạt động (ACTIVE) để lấy vị trí máy thực tế hiện tại
          model: db.RentalSession,
          as: 'rentalSessions',
          required: false,
          where: { status: activeSessionStatus },
          attributes: ['rental_session_id', 'computer_id', 'status'],
          include: [
            {
              model: db.Computer,
              as: 'computer',
              required: false,
              attributes: ['computer_id', 'computer_name', 'status']
            }
          ]
        }
      ]
    });

    // Chuẩn hóa dữ liệu gọn gàng theo đúng hợp đồng API gửi cho Frontend
    return members.map((m) => {
      const activeSession = Array.isArray(m.rentalSessions) ? m.rentalSessions[0] : null;
      const activeComputer = activeSession?.computer || null;

      return {
        member_id: m.member_id,
        username: m.userInfo?.username || '',
        full_name: m.userInfo?.full_name || '',
        phone: m.phone || null,
        status: m.userInfo?.status || UserStatus.ACTIVE,
        real_balance: Number.parseFloat(m.real_balance || 0),
        bonus_balance: Number.parseFloat(m.bonus_balance || 0),
        active_session: activeComputer
          ? {
              computer_id: activeComputer.computer_id,
              computer_name: activeComputer.computer_name,
              computer_status: activeComputer.status
            }
          : null
      };
    });
  }

  /**
   * Lấy thông tin chi tiết hội viên theo ID
   */
  async getMemberById(memberId) {
    try {
      const member = await db.Member.findByPk(memberId, {
        include: [
          {
            model: db.User,
            as: 'userInfo',
            where: { is_deleted: false },
            attributes: ['user_id', 'username', 'email', 'full_name', 'role', 'status', 'last_login']
          },
          {
            model: db.MembershipRank
          }
        ]
      });
      return member;
    } catch (error) {
      console.error('Lỗi khi lấy chi tiết hội viên:', error);
      throw error;
    }
  }

  /**
   * Chỉnh sửa thông tin hồ sơ cơ bản (Họ tên, Số điện thoại)
   */
  async updateMemberInfo(memberId, { full_name, fullName, phone_number, phone }) {
    try {
      const member = await db.Member.findByPk(memberId);
      if (!member) return null;

      const user = await db.User.findByPk(memberId);
      if (user) {
        let userDirty = false;
        const newName = full_name !== undefined ? full_name : fullName;
        if (newName !== undefined) {
          user.full_name = newName;
          userDirty = true;
        }
        if (userDirty) {
          await user.save();
        }
      }

      const newPhone = phone !== undefined ? phone : phone_number;
      if (newPhone !== undefined) {
        member.phone = newPhone && newPhone.trim() ? newPhone.trim() : null;
        await member.save();
      }

      return {
        ...member.toJSON(),
        full_name: user ? user.full_name : null,
        userInfo: sanitizeUserJson(user)
      };
    } catch (error) {
      console.error('Lỗi khi cập nhật thông tin hội viên:', error);
      throw error;
    }
  }

  /**
   * Cập nhật trạng thái tài khoản (ACTIVE, INACTIVE, LOCKED, BANNED)
   */
  async updateAccountStatus(memberId, status) {
    try {
      const allowedStatuses = ['ACTIVE', 'INACTIVE', 'LOCKED', 'BANNED'];
      if (!allowedStatuses.includes(status)) {
        throw new ValidationError('Trạng thái tài khoản không hợp lệ');
      }

      const member = await db.Member.findByPk(memberId);
      if (!member) return null;

      const user = await db.User.findByPk(memberId);
      if (!user) return null;

      user.status = status;
      await user.save();

      if (status !== UserStatus.ACTIVE) {
        await revokeMemberRefreshTokens(user.user_id);
      }

      return {
        ...member.toJSON(),
        status: user.status,
        userInfo: sanitizeUserJson(user)
      };
    } catch (error) {
      console.error('Lỗi khi cập nhật trạng thái tài khoản:', error);
      throw error;
    }
  }

  /**
   * Lấy danh sách tất cả các hạng thành viên từ database (membership_rank)
   */
  async getAllRanks() {
    try {
      return await db.MembershipRank.findAll({
        order: [['rank_level', 'ASC']]
      });
    } catch (error) {
      console.error('Lỗi khi lấy danh sách hạng hội viên:', error);
      throw error;
    }
  }

  /**
   * Tạo tài khoản hội viên mới và lưu trực tiếp vào CSDL MySQL
   */
  async createMember({username, fullName, password, phone, tier, deposit, rank_id, rankId, processed_by = null }) {
    try {
      if (!username || !username.trim()) {
        throw new Error('Tên đăng nhập không được để trống');
      }
      if (!fullName || !fullName.trim()) {
        throw new Error('Họ và tên hội viên không được để trống');
      }

      const cleanUsername = username.trim();
      const existingUser = await db.User.findOne({
        where: { username: cleanUsername }
      });
      if (existingUser) {
        throw new Error('Tên đăng nhập đã tồn tại trong hệ thống');
      }

      const hasDeposit = deposit !== undefined && deposit !== null && String(deposit).trim() !== '';
      const depositAmount = hasDeposit ? Number(deposit) : 0;
      if (!Number.isFinite(depositAmount) || depositAmount < 0) {
        throw new ValidationError('Số tiền nạp ban đầu không hợp lệ (không được âm)');
      }

      const rawPassword = password && password.trim() ? password.trim() : '123456';
      const hashedPassword = bcrypt.hashSync(rawPassword, 10);

      // Tìm thông tin hạng trực tiếp từ database (hỗ trợ rank_id hoặc tên hạng)
      let rank = null;
      const targetRankId = rank_id || rankId;
      if (targetRankId) {
        rank = await db.MembershipRank.findByPk(targetRankId);
      }
      if (!rank && tier) {
        const tierNameMap = {
          diamond: 'Kim Cương',
          gold: 'Vàng',
          silver: 'Bạc',
          normal: 'Đồng'
        };
        const searchName = tierNameMap[tier] || tier;
        rank = await db.MembershipRank.findOne({
          where: db.Sequelize.where(
            db.Sequelize.fn('LOWER', db.Sequelize.col('name')),
            searchName.toLowerCase()
          )
        });
      }
      if (!rank) {
        rank = await db.MembershipRank.findOne({ order: [['rank_level', 'ASC']] }) || {
          rank_id: 1,
          name: 'Đồng',
          discount_percent: 0.00
        };
      }

      const points = Math.floor(depositAmount / 1000);
      const { newUser, newMember } = await db.sequelize.transaction(async (transaction) => {
        const txOpt = transaction ? { transaction } : undefined;
        const createdUser = await db.User.create({
          username: cleanUsername,
          email: null,
          password_hash: hashedPassword,
          full_name: fullName.trim(),
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE
        }, txOpt);

        const createdMember = await db.Member.create({
          member_id: createdUser.user_id,
          phone: phone && phone.trim() ? phone.trim() : null,
          real_balance: depositAmount,
          bonus_balance: 0,
          point: points,
          rank_id: rank.rank_id
        }, txOpt);

        if (depositAmount > 0) {
          await db.FinancialTransaction.create({
            type: TransactionType.INCOME,
            category: TransactionCategory.MEMBER_TOPUP,
            amount: depositAmount,
            payment_method: PaymentMethodEnum.CASH,
            status: TransactionStatusEnum.COMPLETED,
            description: `Nạp tiền khởi tạo tài khoản cho ${createdUser.full_name}`,
            notes: 'Tiền nạp ban đầu khi mở tài khoản hội viên',
            used_by: createdMember.member_id,
            processed_by: processed_by || null,
            created_at: new Date()
          }, txOpt);
        }

        return { newUser: createdUser, newMember: createdMember };
      });

      return {
        id: newMember.member_id,
        uid: `#MB-${String(newMember.member_id).padStart(3, '0')}`,
        name: newUser.full_name,
        username: newUser.username,
        full_name: newUser.full_name,
        email: null,
        phone: newMember.phone || 'Chưa cập nhật',
        role: UserRole.MEMBER,
        status: newUser.status,
        rank_id: newMember.rank_id,
        rank_name: rank.name,
        real_balance: Number.parseFloat(newMember.real_balance || 0),
        bonus_balance: Number.parseFloat(newMember.bonus_balance || 0),
        points: newMember.point || 0,
        station_name: null,
        station_status: null,
        created_at: new Date().toISOString(),
        last_login: null
      };
    } catch (error) {
      console.error('Lỗi khi tạo tài khoản hội viên:', error);
      throw error;
    }
  }

  /**
   * Cấp lại mật khẩu tạm ngẫu nhiên (10 ký tự) cho tài khoản Hội viên (MEMBER) tại quầy.
   * Băm bcrypt (10 rounds), giữ nguyên username/google_id và thu hồi toàn bộ RefreshToken cũ.
   */
  async resetMemberPassword(memberId) {
    const parsedId = Number(memberId);
    if (!Number.isSafeInteger(parsedId) || parsedId <= 0) {
      throw new ValidationError('Mã hội viên không hợp lệ.');
    }

    const user = await db.User.findByPk(parsedId);
    if (!user || user.is_deleted) {
      throw new NotFoundError('Không tìm thấy tài khoản hội viên.');
    }

    if (user.role !== UserRole.MEMBER) {
      throw new ForbiddenError('Chỉ được phép cấp lại mật khẩu tạm cho tài khoản Hội viên (MEMBER).');
    }

    const tempPassword = generateTemporaryPassword(10);
    user.password_hash = await bcrypt.hash(tempPassword, 10);
    await user.save();
    await revokeMemberRefreshTokens(user.user_id);

    return {
      member_id: user.user_id,
      username: user.username,
      full_name: user.full_name,
      tempPassword
    };
  }

  /**
   * Xóa mềm tài khoản hội viên (Soft Delete — chỉ áp dụng cho MEMBER và thu hồi RefreshToken)
   */
  async deleteMember(memberId) {
    try {
      const user = await db.User.findByPk(memberId);
      if (!user || user.is_deleted) return false;
      if (user.role !== UserRole.MEMBER) {
        throw new ForbiddenError('Chỉ được phép xóa tài khoản Hội viên (MEMBER).');
      }
      await user.softDelete();
      await revokeMemberRefreshTokens(user.user_id);
      return true;
    } catch (error) {
      console.error('Lỗi khi xóa hội viên:', error);
      throw error;
    }
  }
}

const memberServiceInstance = new MemberService();
memberServiceInstance.generateTemporaryPassword = generateTemporaryPassword;
module.exports = memberServiceInstance;
