const crypto = require('node:crypto');
const { Op } = require('sequelize');
const db = require('../models');
const machineStore = require('../stores/machineStore');
const computerSocketService = require('./computerSocketService');
const { getSupportedComputersByGame } = require('./gameSupportedComputersHelper');
const { escapeLikePattern } = require('../repositories/gameRepository');
const { ComputerStatus, RemotePairingStatus } = require('../constants/enums');
const {
  AppError,
  ValidationError,
  NotFoundError,
  BusinessLogicError,
  UnauthorizedError
} = require('../utils/errors');

class GameAssignmentService {
  constructor(models = db, socketService = computerSocketService, store = machineStore) {
    this.models = models;
    this.socketService = socketService;
    this.store = store;
    this.launchingLocks = new Set();
  }

  _validatePositiveInt(value, fieldName = 'ID') {
    const num = Number(value);
    if (!Number.isInteger(num) || num <= 0) {
      throw new ValidationError(`${fieldName} không hợp lệ`);
    }
    return num;
  }

  async _runInTransaction(callback) {
    if (this.models?.sequelize && typeof this.models.sequelize.transaction === 'function') {
      return await this.models.sequelize.transaction(callback);
    }
    return await callback(null);
  }

  async _ensureActiveGame(gameId, options = {}) {
    const parsedGameId = this._validatePositiveInt(gameId, 'game');
    const game = await this.models.Game.findOne({
      where: { game_id: parsedGameId, is_deleted: false },
      ...options
    });
    if (!game) {
      throw new NotFoundError(`Không tìm thấy game với ID: ${parsedGameId}`);
    }
    return game;
  }

  // ===========================================================================
  // 1. ADMIN: QUẢN LÝ LIÊN KẾT GAME - COMPUTER
  // ===========================================================================

  async getGameAssignments(gameId) {
    const game = await this._ensureActiveGame(gameId, {
      include: [
        {
          model: this.models.GameCategory,
          attributes: ['category_id', 'name']
        }
      ]
    });

    const [computers, zones, links] = await Promise.all([
      this.models.Computer.findAll({
        where: { is_deleted: false },
        attributes: ['computer_id', 'computer_name', 'ip_address', 'status', 'zone_id', 'is_remote_enabled'],
        include: [
          {
            model: this.models.ComputerZone,
            attributes: ['zone_id', 'zone_name'],
            required: false
          }
        ],
        order: [['computer_id', 'ASC']]
      }),
      this.models.ComputerZone
        ? this.models.ComputerZone.findAll({
            attributes: ['zone_id', 'zone_name'],
            order: [['zone_id', 'ASC']]
          })
        : Promise.resolve([]),
      this.models.ComputerGame.findAll({
        where: { game_id: game.game_id },
        attributes: ['computer_id']
      })
    ]);

    const assignedSet = new Set(links.map((l) => Number(l.computer_id)));
    const assignedComputers = [];
    const availableComputers = [];

    for (const comp of computers) {
      const plain = comp.toJSON ? comp.toJSON() : { ...comp };
      const item = {
        ...plain,
        is_assigned: assignedSet.has(Number(plain.computer_id))
      };
      if (item.is_assigned) {
        assignedComputers.push(item);
      } else {
        availableComputers.push(item);
      }
    }

    return {
      game,
      assignedComputers,
      availableComputers,
      zones
    };
  }

  async assignComputers(gameId, payload = {}) {
    const parsedGameId = this._validatePositiveInt(gameId, 'game');
    await this._ensureActiveGame(parsedGameId);

    const { mode = 'batch', computer_id, computer_ids, zone_ids, preview = false } = payload || {};
    const normalizedMode = String(mode).toLowerCase();

    let requestedIds = [];
    const failedItems = [];

    if (normalizedMode === 'single') {
      const cid = this._validatePositiveInt(computer_id, 'computer');
      requestedIds = [cid];
    } else if (normalizedMode === 'batch') {
      if (!Array.isArray(computer_ids) || computer_ids.length === 0) {
        throw new ValidationError('Vui lòng chọn ít nhất một máy tính để liên kết');
      }
      const uniqueIds = new Set();
      for (const raw of computer_ids) {
        const cid = Number(raw);
        if (Number.isInteger(cid) && cid > 0) {
          uniqueIds.add(cid);
        } else {
          failedItems.push({ computer_id: raw, reason: 'Mã máy tính không hợp lệ' });
        }
      }
      if (uniqueIds.size === 0) {
        throw new ValidationError('Không có mã máy tính hợp lệ trong danh sách');
      }
      requestedIds = Array.from(uniqueIds);
    } else if (normalizedMode === 'zone') {
      if (!Array.isArray(zone_ids) || zone_ids.length === 0) {
        throw new ValidationError('Vui lòng chọn ít nhất một khu vực (Zone)');
      }
      const validZoneIds = [...new Set(zone_ids.map(Number).filter((z) => Number.isInteger(z) && z > 0))];
      if (validZoneIds.length === 0) {
        throw new ValidationError('Danh sách Zone không hợp lệ');
      }
      const zoneComputers = await this.models.Computer.findAll({
        where: {
          zone_id: { [Op.in]: validZoneIds },
          is_deleted: false
        },
        attributes: ['computer_id', 'computer_name', 'zone_id']
      });
      requestedIds = zoneComputers.map((c) => Number(c.computer_id));

      if (preview) {
        const existingLinks = requestedIds.length > 0
          ? await this.models.ComputerGame.findAll({
              where: {
                game_id: parsedGameId,
                computer_id: { [Op.in]: requestedIds }
              },
              attributes: ['computer_id']
            })
          : [];
        const existingSet = new Set(existingLinks.map((l) => Number(l.computer_id)));
        return {
          preview: true,
          zoneIds: validZoneIds,
          totalInZones: requestedIds.length,
          alreadyAssignedCount: existingSet.size,
          toAssignCount: requestedIds.length - existingSet.size,
          computers: zoneComputers
        };
      }
    } else if (normalizedMode === 'all') {
      const allComputers = await this.models.Computer.findAll({
        where: { is_deleted: false },
        attributes: ['computer_id']
      });
      requestedIds = allComputers.map((c) => Number(c.computer_id));
    } else {
      throw new ValidationError(`Phương thức liên kết không hợp lệ: ${mode}`);
    }

    if (requestedIds.length === 0) {
      return {
        assignedCount: 0,
        skippedCount: 0,
        assignedIds: [],
        skippedIds: [],
        failedItems,
        totalAssigned: await this.models.ComputerGame.count({ where: { game_id: parsedGameId } })
      };
    }

    return await this._runInTransaction(async (transaction) => {
      const validComputers = await this.models.Computer.findAll({
        where: {
          computer_id: { [Op.in]: requestedIds },
          is_deleted: false
        },
        attributes: ['computer_id'],
        transaction
      });

      const validIdSet = new Set(validComputers.map((c) => Number(c.computer_id)));
      for (const id of requestedIds) {
        if (!validIdSet.has(id)) {
          failedItems.push({ computer_id: id, reason: 'Máy tính không tồn tại hoặc đã bị xóa' });
        }
      }

      const validIds = Array.from(validIdSet);
      if (validIds.length === 0) {
        const totalAssigned = await this.models.ComputerGame.count({
          where: { game_id: parsedGameId },
          transaction
        });
        return {
          assignedCount: 0,
          skippedCount: 0,
          assignedIds: [],
          skippedIds: [],
          failedItems,
          totalAssigned
        };
      }

      const existingLinks = await this.models.ComputerGame.findAll({
        where: {
          game_id: parsedGameId,
          computer_id: { [Op.in]: validIds }
        },
        attributes: ['computer_id'],
        transaction
      });
      const existingSet = new Set(existingLinks.map((l) => Number(l.computer_id)));

      const assignedIds = validIds.filter((id) => !existingSet.has(id));
      const skippedIds = validIds.filter((id) => existingSet.has(id));

      if (assignedIds.length > 0) {
        await this.models.ComputerGame.bulkCreate(
          assignedIds.map((cid) => ({
            game_id: parsedGameId,
            computer_id: cid
          })),
          { ignoreDuplicates: true, transaction }
        );
      }

      const totalAssigned = await this.models.ComputerGame.count({
        where: { game_id: parsedGameId },
        transaction
      });

      return {
        assignedCount: assignedIds.length,
        skippedCount: skippedIds.length,
        assignedIds,
        skippedIds,
        failedItems,
        totalAssigned
      };
    });
  }

  async unassignComputer(gameId, computerId) {
    const parsedGameId = this._validatePositiveInt(gameId, 'game');
    const parsedComputerId = this._validatePositiveInt(computerId, 'computer');
    await this._ensureActiveGame(parsedGameId);

    const deletedCount = await this.models.ComputerGame.destroy({
      where: {
        game_id: parsedGameId,
        computer_id: parsedComputerId
      }
    });

    if (deletedCount === 0) {
      throw new NotFoundError('Không tìm thấy liên kết giữa game và máy tính này');
    }

    const totalAssigned = await this.models.ComputerGame.count({
      where: { game_id: parsedGameId }
    });

    return {
      removedCount: deletedCount,
      removedIds: [parsedComputerId],
      totalAssigned
    };
  }

  async unassignComputers(gameId, computerIds = []) {
    const parsedGameId = this._validatePositiveInt(gameId, 'game');
    await this._ensureActiveGame(parsedGameId);

    if (!Array.isArray(computerIds) || computerIds.length === 0) {
      throw new ValidationError('Vui lòng chọn ít nhất một máy tính để gỡ liên kết');
    }

    const validIds = [...new Set(computerIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))];
    if (validIds.length === 0) {
      throw new ValidationError('Danh sách mã máy tính không hợp lệ');
    }

    const removedCount = await this.models.ComputerGame.destroy({
      where: {
        game_id: parsedGameId,
        computer_id: { [Op.in]: validIds }
      }
    });

    const totalAssigned = await this.models.ComputerGame.count({
      where: { game_id: parsedGameId }
    });

    return {
      removedCount,
      removedIds: validIds,
      totalAssigned
    };
  }

  // ===========================================================================
  // 2. CUSTOMER: DANH SÁCH GAME THEO PHIÊN THUÊ & YÊU CẦU MỞ GAME
  // ===========================================================================

  async _resolveCustomerSessionContext(memberId) {
    const parsedMemberId = Number(memberId);
    if (!Number.isInteger(parsedMemberId) || parsedMemberId <= 0) {
      return {
        hasActiveSession: false,
        sessionMode: 'NO_SESSION',
        session: null,
        computer: null,
        activePairing: null,
        isRemote: false
      };
    }

    const activeSession = await this.models.RentalSession.findOne({
      where: {
        member_id: parsedMemberId,
        status: this.models.RentalSession.Status.ACTIVE
      },
      include: [
        {
          model: this.models.Computer,
          as: 'computer'
        },
        {
          model: this.models.RemotePairing,
          as: 'remotePairings',
          required: false
        }
      ],
      order: [['started_at', 'DESC']]
    });

    if (!activeSession) {
      return {
        hasActiveSession: false,
        sessionMode: 'NO_SESSION',
        session: null,
        computer: null,
        activePairing: null,
        isRemote: false
      };
    }

    const pairings = activeSession.remotePairings || [];
    const validPaired = pairings.find((p) => p.status === RemotePairingStatus.PAIRED) || null;
    const anyRemoteIndicator = pairings.length > 0 || activeSession.computer?.status === ComputerStatus.REMOTE;
    const isRemote = Boolean(validPaired);

    return {
      hasActiveSession: true,
      sessionMode: isRemote ? 'REMOTE' : 'LOCAL',
      session: activeSession,
      computer: activeSession.computer || null,
      activePairing: validPaired,
      hasInvalidRemotePairing: anyRemoteIndicator && !validPaired,
      isRemote
    };
  }

  async getCustomerGames(memberId, filter = {}) {
    const ctx = await this._resolveCustomerSessionContext(memberId);
    const where = {
      is_deleted: false,
      is_available: true
    };

    if (filter.search && typeof filter.search === 'string' && filter.search.trim()) {
      const sanitized = escapeLikePattern(filter.search.trim());
      where.name = { [Op.like]: `%${sanitized}%` };
    }

    if (filter.category_id && filter.category_id !== 'all') {
      const parsedCatId = Number(filter.category_id);
      if (Number.isInteger(parsedCatId) && parsedCatId > 0) {
        where.category_id = parsedCatId;
      }
    }

    let assignedGameIdsForComputer = null;
    if (ctx.hasActiveSession && ctx.computer) {
      const computerLinks = await this.models.ComputerGame.findAll({
        where: { computer_id: ctx.computer.computer_id },
        attributes: ['game_id']
      });
      assignedGameIdsForComputer = new Set(computerLinks.map((l) => Number(l.game_id)));
    }

    const shouldFilterByComputer = ctx.hasActiveSession
      ? (filter.scope === 'all'
          ? false
          : filter.scope === 'assigned'
            ? true
            : ctx.sessionMode === 'REMOTE')
      : false;

    if (shouldFilterByComputer) {
      const linkedIds = assignedGameIdsForComputer ? Array.from(assignedGameIdsForComputer) : [];
      if (linkedIds.length === 0) {
        const categories = this.models.GameCategory
          ? await this.models.GameCategory.findAll({
              attributes: ['category_id', 'name'],
              order: [['category_id', 'ASC']]
            })
          : [];
        return {
          games: [],
          categories,
          sessionContext: {
            hasActiveSession: true,
            sessionMode: ctx.sessionMode,
            isRemote: ctx.isRemote,
            computerId: ctx.computer?.computer_id || null,
            computerName: ctx.computer?.computer_name || null
          }
        };
      }
      where.game_id = { [Op.in]: linkedIds };
    }

    const [rawGames, categories] = await Promise.all([
      this.models.Game.findAll({
        where,
        attributes: ['game_id', 'name', 'cover_image_url', 'category_id', 'is_remote_supported', 'is_available'],
        include: [
          {
            model: this.models.GameCategory,
            attributes: ['category_id', 'name']
          }
        ],
        order: [['game_id', 'ASC']]
      }),
      this.models.GameCategory
        ? this.models.GameCategory.findAll({
            attributes: ['category_id', 'name'],
            order: [['category_id', 'ASC']]
          })
        : Promise.resolve([])
    ]);

    const supportedComputersByGame = await getSupportedComputersByGame(
      this.models,
      rawGames.map((g) => Number(g.game_id))
    );

    const games = rawGames.map((g) => {
      const plain = g.toJSON ? g.toJSON() : { ...g };
      const isAssigned = assignedGameIdsForComputer
        ? assignedGameIdsForComputer.has(Number(plain.game_id))
        : true;
      return {
        ...plain,
        is_assigned_to_computer: isAssigned,
        supported_computers: supportedComputersByGame.get(Number(plain.game_id)) || []
      };
    });

    return {
      games,
      categories,
      sessionContext: {
        hasActiveSession: ctx.hasActiveSession,
        sessionMode: ctx.sessionMode,
        isRemote: ctx.isRemote,
        computerId: ctx.computer?.computer_id || null,
        computerName: ctx.computer?.computer_name || null
      }
    };
  }

  _findConnectedMachine(computer) {
    if (!computer) return null;
    const allMachines = Object.values(this.store.getAll() || {});
    const normIp = (v) => String(v || '').trim().toLowerCase().replace('::ffff:', '');
    const normMac = (v) => String(v || '').replace(/[:-]/g, '').toUpperCase();
    const targetIp = normIp(computer.ip_address);
    const targetMac = normMac(computer.mac_address);

    return allMachines.find((m) => {
      if (!m) return false;
      if (m.machineId === computer.computer_name) return true;
      if (String(m.machineId) === String(computer.computer_id)) return true;
      if (targetIp && normIp(m.localIp) === targetIp) return true;
      if (targetMac && normMac(m.macAddress) === targetMac) return true;
      return false;
    }) || null;
  }

  async launchCustomerGame(memberId, gameId) {
    const parsedMemberId = Number(memberId);
    if (!Number.isInteger(parsedMemberId) || parsedMemberId <= 0) {
      throw new UnauthorizedError('Vui lòng đăng nhập để sử dụng chức năng mở game');
    }
    const parsedGameId = this._validatePositiveInt(gameId, 'game');

    const lockKey = `${parsedMemberId}:${parsedGameId}`;
    if (this.launchingLocks.has(lockKey)) {
      throw new AppError('Yêu cầu mở game đang được xử lý, vui lòng đợi...', 429, 'LAUNCH_IN_PROGRESS');
    }

    this.launchingLocks.add(lockKey);
    try {
      const ctx = await this._resolveCustomerSessionContext(parsedMemberId);
      if (!ctx.hasActiveSession || !ctx.session) {
        throw new AppError('Bạn cần thuê máy trước khi sử dụng chức năng mở game.', 403, 'NO_ACTIVE_SESSION');
      }

      if (ctx.hasInvalidRemotePairing) {
        throw new AppError('Phiên thuê từ xa chưa được ghép nối hợp lệ hoặc đã bị hủy.', 403, 'INVALID_REMOTE_PAIRING');
      }

      const computer = ctx.computer;
      if (!computer || computer.is_deleted) {
        throw new NotFoundError('Không tìm thấy máy trạm của phiên thuê hiện tại.');
      }

      if (computer.status === ComputerStatus.OFFLINE || computer.status === ComputerStatus.MAINTENANCE) {
        throw new AppError(`Máy trạm ${computer.computer_name} hiện đang ${computer.status}, không thể mở game.`, 409, 'COMPUTER_UNAVAILABLE');
      }

      const connMachine = this._findConnectedMachine(computer);
      if (!connMachine || !connMachine.socketId || connMachine.status === ComputerStatus.OFFLINE) {
        throw new AppError(`Máy trạm ${computer.computer_name} hiện đang mất kết nối với hệ thống.`, 409, 'COMPUTER_DISCONNECTED');
      }

      const game = await this.models.Game.findOne({
        where: { game_id: parsedGameId, is_deleted: false }
      });
      if (!game) {
        throw new NotFoundError(`Không tìm thấy game với ID: ${parsedGameId}`);
      }
      if (!game.is_available) {
        throw new BusinessLogicError(`Trò chơi "${game.name}" hiện đang tạm ngưng phục vụ.`);
      }

      const link = await this.models.ComputerGame.findOne({
        where: {
          computer_id: computer.computer_id,
          game_id: game.game_id
        }
      });
      if (!link) {
        throw new AppError(`Trò chơi "${game.name}" chưa được cài đặt/liên kết trên máy ${computer.computer_name}.`, 403, 'GAME_NOT_ASSIGNED');
      }

      const executablePath = typeof game.executable_path === 'string' ? game.executable_path.trim() : '';
      if (!executablePath) {
        throw new BusinessLogicError(`Trò chơi "${game.name}" chưa được cấu hình đường dẫn thực thi (.exe).`);
      }

      const requestId = crypto.randomUUID();
      const ack = await this.socketService.launchGame(connMachine.machineId, {
        requestId,
        gameId: game.game_id,
        gameName: game.name,
        executablePath
      });

      return {
        success: true,
        requestId,
        gameId: game.game_id,
        gameName: game.name,
        computerId: computer.computer_id,
        computerName: computer.computer_name,
        message: ack?.message || `Đã khởi chạy "${game.name}" trên máy ${computer.computer_name}.`
      };
    } finally {
      this.launchingLocks.delete(lockKey);
    }
  }
}

const defaultInstance = new GameAssignmentService();
defaultInstance.GameAssignmentService = GameAssignmentService;
module.exports = defaultInstance;
