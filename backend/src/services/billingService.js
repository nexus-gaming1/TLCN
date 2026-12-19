const db = require('../models');
const { Op } = require('sequelize');
const { ComboTimeStatus, ComputerStatus, RemotePairingStatus, SessionType } = require('../constants/enums');
const computerSocketService = require('./computerSocketService');
const machineStore = require('../stores/machineStore');

const RentalSession = db.RentalSession;
const { Status, BillingMode } = RentalSession;

function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Only base zone pricing plans (Standard / VIP / Esports / Cloud) have no time-window
 * or date-specific promotion restrictions; special promos (e.g. Night / Golden Hour) do not stack.
 */
function isBaseZonePricingPlan(plan) {
  if (!plan) return false;
  return !plan.start_time && !plan.end_time && !plan.apply_date;
}

class BillingService {
  getEffectiveHourlyRate(plan, discountPercent = 0) {
    const baseHourly = Number(plan?.price_per_hour || 0);
    if (!isBaseZonePricingPlan(plan)) return baseHourly;
    const pct = Math.min(100, Math.max(0, Number(discountPercent || 0)));
    return money(baseHourly * (1 - pct / 100));
  }
  async findPricingPlan(computer, at = new Date(), sessionType = null) {
    const zone = computer.ComputerZone;
    let plans = [];

    if (zone && typeof zone.getPricingPlans === 'function') {
      plans = await zone.getPricingPlans({
        where: { is_active: true },
        order: [['priority', 'DESC'], ['pricing_plan_id', 'ASC']]
      });
    } else {
      const zoneInstance = await db.ComputerZone.findByPk(computer.zone_id || zone?.zone_id);
      if (!zoneInstance) throw new Error(`Không tìm thấy khu vực của máy ${computer.computer_id}`);
      plans = await zoneInstance.getPricingPlans({
        where: { is_active: true },
        order: [['priority', 'DESC'], ['pricing_plan_id', 'ASC']]
      });
    }

    const time = at.toTimeString().slice(0, 8);
    const date = at.toISOString().slice(0, 10);
    const targetType = sessionType || (computer.is_remote_enabled ? 'REMOTE' : 'LOCAL');
    const applicable = plans.filter((plan) => {
      if (!plan.isApplicable(targetType, time, zone?.zone_id)) {
        if (targetType === 'REMOTE' && plan.isApplicable('LOCAL', time, zone?.zone_id)) {
          return !plan.apply_date || String(plan.apply_date).slice(0, 10) === date;
        }
        return false;
      }
      return !plan.apply_date || String(plan.apply_date).slice(0, 10) === date;
    });
    return applicable[0] || null;
  }

  async getActiveCombo(memberId, computer, transaction = null, at = new Date()) {
    const combos = await db.ComboTime.findAll({
      include: [{
        model: db.ServiceOrder,
        as: 'serviceOrder',
        where: { used_by: memberId, payment_status: 'PAID' }
      }],
      where: {
        status: ComboTimeStatus.ACTIVE,
        end_time: { [Op.gt]: at }
      },
      order: [['combo_time_id', 'DESC']],
      transaction
    });
    const tier = computer.ComputerZone?.tier_level || 1;
    console.log('Active combos for member', memberId, 'at', at.toISOString(), 'on computer', computer.computer_id, 'tier', tier, ':', combos.map(c => c.combo_time_id));
    return combos.find((combo) => !combo.allowed_tier || tier <= Number(combo.allowed_tier)) || null;
  }

  async authorizeLogin({ username, computerId }, externalTransaction = null) {
    const transaction = externalTransaction || await db.sequelize.transaction();
    const shouldManageTransaction = !externalTransaction;
    try {
      const computer = await db.Computer.findByPk(computerId, {
        include: [{ model: db.ComputerZone }],
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!computer) {
        if (shouldManageTransaction) await transaction.rollback();
        return { allowed: false, code: 'MACHINE_NOT_FOUND', message: 'Không tìm thấy máy trạm.' };
      }
      if (computer.status === ComputerStatus.MAINTENANCE) {
        if (shouldManageTransaction) await transaction.rollback();
        return { allowed: false, code: 'MACHINE_UNAVAILABLE', message: 'Máy trạm hiện không khả dụng.' };
      }

      const user = await db.User.findOne({
        where: { username },
        include: [{
          model: db.Member,
          as: 'memberProfile',
          include: [{ model: db.MembershipRank }]
        }],
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      const member = user?.memberProfile;
      if (!member) {
        if (shouldManageTransaction) await transaction.rollback();
        return { allowed: false, code: 'MEMBER_REQUIRED', message: 'Tài khoản chưa có hồ sơ hội viên.' };
      }
      const existingSession = await RentalSession.findOne({
        where: { member_id: member.member_id, status: Status.ACTIVE },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (existingSession) {
        if (existingSession.computer_id === computerId) {
          if (shouldManageTransaction) await transaction.commit();
          return {
            allowed: true,
            memberId: member.member_id,
            combo: null,
            computer,
            resumedSession: existingSession
          };
        }
        if (shouldManageTransaction) await transaction.rollback();
        return { allowed: false, code: 'MEMBER_ALREADY_IN_USE', message: 'Hội viên đang có một phiên sử dụng máy khác.' };
      }

      const combo = await this.getActiveCombo(member.member_id, computer, transaction);
      console.log(combo)
      if (combo) {
        if (shouldManageTransaction) await transaction.commit();
        return { allowed: true, memberId: member.member_id, combo, computer };
      }

      const plan = await this.findPricingPlan(computer);
      if (!plan) {
        if (shouldManageTransaction) await transaction.rollback();
        return { allowed: false, code: 'PRICING_PLAN_NOT_FOUND', message: 'Không tìm thấy bảng giá áp dụng.' };
      }
      const effectiveHourly = this.getEffectiveHourlyRate(plan, member.MembershipRank?.discount_percent);
      const minutePrice = money(effectiveHourly / 60);
      const balance = Number(member.bonus_balance || 0) + Number(member.real_balance || 0);
      if (shouldManageTransaction) await transaction.commit();
      if (balance < minutePrice) {
        return {
          allowed: false,
          code: 'INSUFFICIENT_BALANCE',
          message: 'Số dư không đủ để sử dụng máy. Vui lòng nạp thêm tiền hoặc mua Combo.'
        };
      }
      return { allowed: true, memberId: member.member_id, combo: null, computer, plan };
    } catch (error) {
      if (shouldManageTransaction) await transaction.rollback();
      throw error;
    }
  }

  async startSession({ memberId, computerId, combo = null, startedAt = new Date() }, transaction = null) {
    const existing = await RentalSession.findOne({
      where: { computer_id: computerId, status: Status.ACTIVE },
      transaction
    });
    if (existing) return existing;
    return RentalSession.create({
      member_id: memberId,
      computer_id: computerId,
      combo_time_id: combo?.combo_time_id || null,
      billing_mode: combo ? BillingMode.COMBO : BillingMode.PAY_AS_YOU_GO,
      status: Status.ACTIVE,
      started_at: startedAt,
      last_billed_at: startedAt
    }, { transaction });
  }

  async endSession(session, status = Status.ENDED, endedAt = new Date(), transaction = null) {
    session.status = status;
    session.ended_at = endedAt;
    await session.save(transaction ? { transaction } : undefined);
    return session;
  }

  async billSession(sessionId, now = new Date()) {
    const transaction = await db.sequelize.transaction();
    let shouldLogout = false;
    let computer = null;
    try {
      const session = await RentalSession.findByPk(sessionId, {
        include: [{ model: db.Computer, as: 'computer', include: [{ model: db.ComputerZone }] }],
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!session || session.status !== Status.ACTIVE) {
        await transaction.rollback();
        return { charged: 0, ended: false };
      }

      const member = await db.Member.findByPk(session.member_id, {
        include: [{ model: db.MembershipRank }],
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      computer = session.computer;
      let cursor = new Date(session.last_billed_at);
      const initialCursorMs = cursor.getTime();
      let charged = 0;
      while (cursor.getTime() + 60000 <= now.getTime()) {
        const nextMinute = new Date(cursor.getTime() + 60000);
        const combo = await this.getActiveCombo(member.member_id, computer, transaction, nextMinute);
        if (combo) {
          session.combo_time_id = combo.combo_time_id;
          session.billing_mode = BillingMode.COMBO;
          cursor = new Date(cursor.getTime() + 60000);
          continue;
        }

        const plan = await this.findPricingPlan(computer, new Date(cursor.getTime() + 60000));
        if (!plan) throw new Error(`Không tìm thấy bảng giá cho máy ${computer.computer_id}`);
        const effectiveHourly = this.getEffectiveHourlyRate(plan, member.MembershipRank?.discount_percent);
        const minutePrice = money(effectiveHourly / 60);
        const bonus = Number(member.bonus_balance || 0);
        const real = Number(member.real_balance || 0);
        if (bonus + real < minutePrice) {
          session.billing_mode = BillingMode.PAY_AS_YOU_GO;
          session.last_billed_at = cursor;
          await this.endSession(session, Status.INSUFFICIENT_BALANCE, now, transaction);
          shouldLogout = true;
          break;
        }

        const fromBonus = Math.min(bonus, minutePrice);
        member.bonus_balance = money(bonus - fromBonus);
        member.real_balance = money(real - (minutePrice - fromBonus));
        session.billing_mode = BillingMode.PAY_AS_YOU_GO;
        session.combo_time_id = null;
        session.total_amount = money(Number(session.total_amount) + minutePrice);
        charged = money(charged + minutePrice);
        cursor = new Date(cursor.getTime() + 60000);
      }

      if (!shouldLogout) session.last_billed_at = cursor;
      await member.save({ transaction });
      await session.save({ transaction });
      await transaction.commit();

      if (shouldLogout && computer) {
        try {
          computerSocketService.logout(computer.computer_name);
          computer.status = ComputerStatus.ONLINE;
          await computer.save();
          computerSocketService.broadcastMachineStatus(computer.computer_id, ComputerStatus.ONLINE);
          computerSocketService.broadcastMachineUpdate({
            machineId: computer.computer_name,
            computerId: computer.computer_id,
            status: ComputerStatus.ONLINE,
            currentUser: null,
            memberId: null
          });
          computerSocketService.emitCustomerSessionEnded(session.member_id, {
            rentalSessionId: session.rental_session_id,
            computerId: computer.computer_id,
            computerName: computer.computer_name,
            status: Status.INSUFFICIENT_BALANCE,
            reason: 'INSUFFICIENT_BALANCE'
          });
        } catch (error) {
          console.warn(`[Billing] Không thể khóa máy ${computer.computer_name}:`, error.message);
        }
      }
      if (!shouldLogout && cursor.getTime() > initialCursorMs) {
        computerSocketService.syncMemberSessionTime(session.member_id).catch((syncErr) => {
          console.warn('[Billing] Không thể đồng bộ thời gian phiên qua Socket.IO:', syncErr.message);
        });
      }
      return { charged, ended: shouldLogout, session };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  async billActiveSessions() {
    const sessions = await RentalSession.findAll({ where: { status: Status.ACTIVE }, attributes: ['rental_session_id'] });
    for (const session of sessions) {
      await this.billSession(session.rental_session_id);
    }
    return sessions.length;
  }

  /**
   * Tìm máy đang kết nối trong machineStore tương ứng với bản ghi Computer
   */
  _findConnectedMachine(computer) {
    if (!computer) return null;
    const allMachines = Object.values(machineStore.getAll() || {});
    const normIp = (v) => String(v || '').trim().toLowerCase().replace('::ffff:', '');
    const normMac = (v) => String(v || '').replace(/[:-]/g, '').toUpperCase();
    const targetIp = normIp(computer.ip_address);
    const targetMac = normMac(computer.mac_address);

    return allMachines.find((m) => {
      if (!m) return false;
      if (targetIp && normIp(m.localIp) === targetIp) return true;
      if (targetMac && normMac(m.macAddress) === targetMac) return true;
      if (String(m.machineId) === String(computer.computer_id) || m.machineId === computer.computer_name) return true;
      return false;
    }) || null;
  }

  /**
   * Lấy thông tin phiên thuê ACTIVE hiện tại của khách hàng
   */
  async getMemberActiveSession(memberId) {
    const parsedMemberId = Number(memberId);
    if (!Number.isFinite(parsedMemberId) || parsedMemberId <= 0) {
      return { hasActiveSession: false, session: null };
    }

    const activeSession = await RentalSession.findOne({
      where: {
        member_id: parsedMemberId,
        status: Status.ACTIVE
      },
      include: [
        {
          model: db.Computer,
          as: 'computer',
          include: [{
            model: db.ComputerZone,
            include: [{
              model: db.PricingPlan,
              where: { is_active: true },
              required: false
            }]
          }]
        },
        {
          model: db.ComboTime,
          as: 'comboTime'
        },
        {
          model: db.Member,
          as: 'member'
        },
        {
          model: db.RemotePairing,
          as: 'remotePairings',
          where: {
            status: { [Op.in]: [RemotePairingStatus.PENDING, RemotePairingStatus.CONFIRMING, RemotePairingStatus.PAIRED] }
          },
          required: false
        }
      ],
      order: [['started_at', 'DESC']]
    });

    if (!activeSession) {
      return { hasActiveSession: false, session: null };
    }

    const computer = activeSession.computer;
    const member = activeSession.member;
    const now = new Date();
    const realBal = Number(member?.real_balance || 0);
    const bonusBal = Number(member?.bonus_balance || 0);
    const totalBal = money(realBal + bonusBal);

    const activePairings = activeSession.remotePairings || [];
    const isRemote = activePairings.length > 0 || computer?.status === ComputerStatus.REMOTE;
    const rentalType = isRemote ? 'REMOTE' : 'LOCAL';

    let hourlyRate = null;
    if (computer) {
      try {
        const plan = await this.findPricingPlan(computer, now, rentalType);
        hourlyRate = plan?.price_per_hour != null ? Number(plan.price_per_hour) : null;
      } catch {
        hourlyRate = null;
      }
    }

    const comboEndTime = activeSession.comboTime?.end_time
      ? new Date(activeSession.comboTime.end_time)
      : null;

    const remainingMinutes = comboEndTime
      ? Math.max(0, Math.ceil((comboEndTime.getTime() - now.getTime()) / 60000))
      : hourlyRate && hourlyRate > 0
        ? Math.max(0, Math.floor((totalBal / hourlyRate) * 60))
        : null;

    return {
      hasActiveSession: true,
      session: {
        rental_session_id: activeSession.rental_session_id,
        computer_id: activeSession.computer_id,
        computer_name: computer?.computer_name || `Máy #${activeSession.computer_id}`,
        computer_status: computer?.status || ComputerStatus.IN_USE,
        zone_name: computer?.ComputerZone?.zone_name || null,
        member_id: parsedMemberId,
        status: activeSession.status,
        billing_mode: activeSession.billing_mode,
        rental_type: rentalType,
        started_at: activeSession.started_at,
        remaining_minutes: remainingMinutes,
        has_active_combo: Boolean(activeSession.comboTime),
        hourly_rate: hourlyRate,
        real_balance: realBal,
        bonus_balance: bonusBal,
        total_balance: totalBal
      }
    };
  }

  /**
   * Khách hàng chủ động kết thúc (logout) phiên thuê đang ACTIVE của chính mình
   */
  async logoutMemberActiveSession(memberId, rentalSessionId = null) {
    const parsedMemberId = Number(memberId);
    if (!Number.isFinite(parsedMemberId) || parsedMemberId <= 0) {
      const err = new Error('Không xác định được thông tin hội viên.');
      err.statusCode = 401;
      throw err;
    }

    const transaction = await db.sequelize.transaction();
    let computer = null;
    let activePairings = [];
    let sessionRecord = null;

    try {
      const whereClause = rentalSessionId
        ? { rental_session_id: rentalSessionId }
        : { member_id: parsedMemberId, status: Status.ACTIVE };

      sessionRecord = await RentalSession.findOne({
        where: whereClause,
        include: [{ model: db.Computer, as: 'computer' }],
        transaction,
        lock: transaction.LOCK.UPDATE
      });

      if (!sessionRecord) {
        const err = new Error('Không tìm thấy phiên thuê máy đang hoạt động.');
        err.statusCode = 404;
        throw err;
      }

      if (Number(sessionRecord.member_id) !== parsedMemberId) {
        const err = new Error('Bạn không có quyền kết thúc phiên thuê của tài khoản khác.');
        err.statusCode = 403;
        throw err;
      }

      if (sessionRecord.status !== Status.ACTIVE) {
        const err = new Error('Phiên thuê này đã kết thúc trước đó.');
        err.statusCode = 409;
        throw err;
      }

      computer = sessionRecord.computer;
      const endedAt = new Date();

      await this.endSession(sessionRecord, Status.LOGGED_OUT, endedAt, transaction);

      // Hủy các RemotePairing đang hoạt động nếu có (cả phiên thuê từ xa)
      activePairings = await db.RemotePairing.findAll({
        where: {
          [Op.or]: [
            { rental_session_id: sessionRecord.rental_session_id },
            { computer_id: sessionRecord.computer_id }
          ],
          status: { [Op.in]: [RemotePairingStatus.PENDING, RemotePairingStatus.CONFIRMING, RemotePairingStatus.PAIRED] }
        },
        transaction
      });

      if (activePairings.length > 0) {
        await db.RemotePairing.update(
          {
            status: RemotePairingStatus.CANCELLED,
            completed_at: endedAt,
            failure_reason: 'Khách hàng chủ động đăng xuất phiên thuê'
          },
          {
            where: {
              id: { [Op.in]: activePairings.map((p) => p.id) }
            },
            transaction
          }
        );
      }

      if (computer && computer.status !== ComputerStatus.MAINTENANCE && computer.status !== ComputerStatus.OFFLINE) {
        computer.status = ComputerStatus.ONLINE;
        await computer.save({ transaction });

        await db.ComputerStatusLog.create({
          computer_id: computer.computer_id,
          member_id: parsedMemberId,
          status: ComputerStatus.ONLINE,
          session_type: SessionType.SYSTEM,
          start_time: endedAt,
          notes: 'Khách hàng chủ động kết thúc phiên thuê từ Website'
        }, { transaction });
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    // Đồng bộ ngoài transaction: machineStore, NetClient logout, Sunshine stop, Socket.IO broadcast
    const connMachine = this._findConnectedMachine(computer);
    const targetMachineId = connMachine?.machineId || computer?.computer_name;

    if (connMachine) {
      connMachine.status = ComputerStatus.ONLINE;
      connMachine.currentUser = null;
      connMachine.memberId = null;
      connMachine.sessionStartedAt = null;
      connMachine.remainingMinutes = null;
      connMachine.lastStatusChange = new Date().toISOString();
    }

    if (targetMachineId) {
      try {
        computerSocketService.logout(targetMachineId);
      } catch (err) {
        console.warn(`[BillingService] Không thể gửi session:logout tới ${targetMachineId}:`, err.message);
      }

      for (const pairing of activePairings) {
        if (pairing.status === RemotePairingStatus.PENDING) {
          try {
            computerSocketService.stopPairingDetection(targetMachineId, { intentId: pairing.id });
          } catch {
            // ignore
          }
        }
      }
    }

    for (const pairing of activePairings) {
      computerSocketService.broadcastPairingEvent('remote:pairing:cancelled', {
        intentId: pairing.id,
        computerId: sessionRecord.computer_id,
        rentalSessionId: sessionRecord.rental_session_id,
        status: RemotePairingStatus.CANCELLED,
        reason: 'Khách hàng chủ động kết thúc phiên thuê'
      });
    }

    if (computer) {
      computerSocketService.broadcastMachineStatus(computer.computer_id, ComputerStatus.ONLINE);
      computerSocketService.broadcastMachineUpdate({
        machineId: targetMachineId,
        computerId: computer.computer_id,
        computerName: computer.computer_name,
        status: ComputerStatus.ONLINE,
        currentUser: null,
        memberId: null,
        sessionStartedAt: null,
        remainingMinutes: null
      });
    }

    computerSocketService.emitCustomerSessionEnded(parsedMemberId, {
      rentalSessionId: sessionRecord.rental_session_id,
      computerId: sessionRecord.computer_id,
      computerName: computer?.computer_name || null,
      status: Status.LOGGED_OUT,
      reason: 'USER_LOGOUT'
    });

    return {
      success: true,
      rental_session_id: sessionRecord.rental_session_id,
      status: Status.LOGGED_OUT,
      computer_id: sessionRecord.computer_id,
      computer_name: computer?.computer_name || null,
      message: 'Đã kết thúc phiên thuê máy thành công.'
    };
  }
}

module.exports = new BillingService();
