const computerService = require('../services/computerService');
const computerZoneService = require('../services/computerZoneService');
const stationControlService = require('../services/stationControlService');
const computerSocketService = require('../services/computerSocketService');
const pairingManagementService = require('../services/pairingManagementService');
const billingService = require('../services/billingService');
const machineStore = require('../stores/machineStore');
const db = require('../models');

function findMachineByAddress(ipAddress, macAddress) {
  const normalizeIp = (value) => {
    const normalized = String(value || '').trim().toLowerCase();
    return normalized.startsWith('::ffff:')
      ? normalized.slice('::ffff:'.length)
      : normalized;
  };
  const normalizeMac = (value) => String(value || '')
    .replace(/[:-]/g, '')
    .replace(/\./g, '')
    .trim()
    .toUpperCase();
  const normalizedIp = normalizeIp(ipAddress);
  const normalizedMac = normalizeMac(macAddress);

  return Object.values(machineStore.getAll()).find((machine) =>
    machine && (
      (normalizedIp && normalizeIp(machine.localIp) === normalizedIp) ||
      (normalizedMac && normalizeMac(machine.macAddress) === normalizedMac)
    )
  );
}

function machineNotFoundResponse(res, ipAddress, macAddress) {
  return res.status(404).json({
    status: 'error',
    message: `Không tìm thấy máy đang kết nối với IP '${ipAddress || '--'}' hoặc MAC '${macAddress || '--'}'.`
  });
}

/**
 * ComputerController
 * Handles HTTP requests and delegates logic to specialized Services (SRP & Clean Code)
 */
class ComputerController {
  async getRoomLayoutGrid(req, res, next) {
    try {
      const gridData = await computerService.getRoomLayoutGrid();
      return res.json({
        status: 'success',
        data: gridData,
        message: 'Lấy dữ liệu sơ đồ phòng máy thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async getZones(req, res, next) {
    try {
      const includeDeleted = req.query.include_deleted === 'true';
      const zones = await computerZoneService.getAllZones(includeDeleted);
      return res.json({
        status: 'success',
        data: zones,
        message: 'Lấy danh sách phân khu máy trạm thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async createZone(req, res, next) {
    try {
      const createdZone = await computerZoneService.createZone(req.body);
      return res.status(201).json({
        status: 'success',
        data: createdZone,
        message: 'Tạo phân khu máy trạm mới thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async updateZone(req, res, next) {
    try {
      const { id } = req.params;
      const updatedZone = await computerZoneService.updateZone(id, req.body);
      return res.json({
        status: 'success',
        data: updatedZone,
        message: 'Cập nhật phân khu máy trạm thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteZone(req, res, next) {
    try {
      const { id } = req.params;
      await computerZoneService.deleteZone(id);
      return res.json({
        status: 'success',
        message: 'Xóa mềm phân khu máy trạm thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async restoreZone(req, res, next) {
    try {
      const { id } = req.params;
      const restoredZone = await computerZoneService.restoreZone(id);
      return res.json({
        status: 'success',
        data: restoredZone,
        message: 'Khôi phục phân khu máy trạm thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async changeStatus(req, res, next) {
    try {
      const { id } = req.params;
      const { status, member_id, notes } = req.body;
      const updatedStation = await stationControlService.changeStatus(id, status, member_id, notes);
      return res.json({
        status: 'success',
        data: updatedStation,
        message: `Đổi trạng thái trạm máy thành ${status} thành công`
      });
    } catch (error) {
      next(error);
    }
  }

  async switchStation(req, res, next) {
    try {
      const { id } = req.params;
      const { target_computer_id, member_id } = req.body;
      const result = await stationControlService.switchStation(id, target_computer_id, member_id);
      return res.json({
        status: 'success',
        data: result,
        message: 'Chuyển trạm máy thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async wakeOnLan(req, res, next) {
    try {
      const { zone_id } = req.body;
      const result = await stationControlService.wakeOnLan(zone_id);
      return res.json({
        status: 'success',
        data: result,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  async getBootromLogs(req, res, next) {
    try {
      const { computer_id } = req.query;
      const logs = await stationControlService.getBootromLogs(computer_id);
      return res.json({
        status: 'success',
        data: logs,
        message: 'Lấy nhật ký kết nối Bootrom thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async getComputers(req, res, next) {
    try {
      const computers = await computerService.getAllComputers();

      return res.json({
        status: 'success',
        data: computers,
        message: 'Lấy danh sách máy trạm thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  async getComputerOverview(req, res, next) {
    try {
      const computers = await computerService.getComputerOverview();

      return res.json({
        status: 'success',
        data: computers,
        message: 'Lấy tổng quan máy trạm thành công'
      });
    } catch (error) {
      next(error);
    }
  }


  // GET /api/computers/:id
  async getComputerById(req, res, next) {
    try {
      const { id } = req.params;

      const computer = await computerService.getComputerById(id);

      if (!computer) {
        return res.status(404).json({
          status: 'error',
          message: 'Không tìm thấy máy trạm'
        });
      }

      return res.json({
        status: 'success',
        data: computer
      });
    } catch (error) {
      next(error);
    }
  }


  // POST /api/computers
  async createComputer(req, res, next) {
    try {
      const newComputer =
        await computerService.createComputer(req.body);

      return res.status(201).json({
        status: 'success',
        data: newComputer,
        message: 'Tạo máy trạm mới thành công'
      });
    } catch (error) {
      next(error);
    }
  }


  // PUT /api/computers/:id
  async updateComputer(req, res, next) {
    try {
      const { id } = req.params;

      const updated =
        await computerService.updateComputer(id, req.body);

      if (!updated) {
        return res.status(404).json({
          status: 'error',
          message: 'Không tìm thấy máy trạm để cập nhật'
        });
      }

      return res.json({
        status: 'success',
        data: updated,
        message: 'Cập nhật máy trạm thành công'
      });
    } catch (error) {
      next(error);
    }
  }


  // DELETE /api/computers/:id
  async deleteComputer(req, res, next) {
    try {
      const { id } = req.params;

      const deleted =
        await computerService.deleteComputer(id);

      if (!deleted) {
        return res.status(404).json({
          status: 'error',
          message: 'Không tìm thấy máy trạm để xóa'
        });
      }

      return res.json({
        status: 'success',
        message: 'Xóa máy trạm thành công'
      });
    } catch (error) {
      next(error);
    }
  }


  // GET /api/computers/hardware-specs
  async getHardwareSpecs(req, res, next) {
    try {
      const data =
        await computerService.getHardwareSpecs();

      return res.json({
        status: 'success',
        data,
        message: 'Lấy thông số cấu hình phần cứng thành công'
      });
    } catch (error) {
      next(error);
    }
  }


  // POST /api/computers/hardware-specs
  async createHardwareSpec(req, res, next) {
    try {
      const newSpec =
        await computerService.createHardwareSpec(req.body);

      return res.status(201).json({
        status: 'success',
        data: newSpec,
        message: 'Thêm cấu hình máy mới thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  // PUT /api/computers/specs/:id
  async updateHardwareSpec(req, res, next) {
    try {
      const { id } = req.params;
      const updated = await computerService.updateHardwareSpec(id, req.body);
      return res.json({
        status: 'success',
        data: updated,
        message: 'Cập nhật cấu hình máy thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /api/machines/:machineId/login
  async login(req, res, next) {
    try {
      const { machineId } = req.params;
      const { username } = req.body;

      if (!username) {
        return res.status(400).json({
          error: 'Username is required'
        });
      }

      const machine = machineStore.get(machineId);

      if (!machine || !machine.socketId) {
        return res.status(404).json({
          error: 'Machine is offline or not registered'
        });
      }

      console.log(
        `[REST API] Triggering session:login ` +
        `for machine ${machineId} ` +
        `with user '${username}'`
      );

      computerSocketService.login(
        machineId,
        username
      );

      return res.json({
        status: 'success',
        message: `Login request sent to ${machineId}`
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /api/machines/:machineId/logout
  async logout(req, res, next) {
    try {
      const { machineId } = req.params;

      const machine = machineStore.get(machineId);

      if (!machine || !machine.socketId) {
        return res.status(404).json({
          error: 'Machine is offline or not registered'
        });
      }

      console.log(
        `[REST API] Triggering session:logout ` +
        `for machine ${machineId}`
      );

      computerSocketService.logout(machineId);

      return res.json({
        status: 'success',
        message: `Logout request sent to ${machineId}`
      });
    } catch (error) {
      next(error);
    }
  }


  // POST /api/machines/:machineId/command
  async sendCommand(req, res, next) {
    try {
      const { machineId } = req.params;
      const { command, message } = req.body;

      if (!command) {
        return res.status(400).json({
          error: 'Command is required'
        });
      }

      console.log("MachineID " + machineId);
      const machine = machineStore.get(machineId);

      if (!machine || !machine.socketId) {
        return res.status(404).json({
          error: 'Machine is offline or not registered'
        });
      }

      console.log(
        `[REST API] Sending command '${command}' ` +
        `to machine ${machineId}`
      );

      computerSocketService.sendCommand(
        machineId,
        command,
        message
      );

      return res.json({
        status: 'success',
        message:
          `Command '${command}' sent to ${machineId}`
      });
    } catch (error) {
      next(error);
    }
  }


  async sendCommandByAddress(req, res, next) {
    try {
      const { ipAddress, macAddress, command, message } = req.body;
      const machine = findMachineByAddress(ipAddress, macAddress);

      if (!machine || !machine.socketId) {
        return machineNotFoundResponse(res, ipAddress, macAddress);
      }
      if (!command) {
        return res.status(400).json({ error: 'Command is required' });
      }

      computerSocketService.sendCommand(machine.machineId, command, message);
      return res.json({ status: 'success', message: `Command '${command}' sent` });
    } catch (error) {
      next(error);
    }
  }

  // POST /api/machines/:machineId/notification
  async sendNotification(req, res, next) {
    try {
      const { machineId } = req.params;

      const {
        title,
        message,
        durationSeconds
      } = req.body;

      if (!message) {
        return res.status(400).json({
          error: 'Message is required'
        });
      }

      const machine = machineStore.get(machineId);

      if (!machine || !machine.socketId) {
        return res.status(404).json({
          error: 'Machine is offline or not registered'
        });
      }

      computerSocketService.sendNotification(
        machineId,
        title || 'Thông báo hệ thống',
        message,
        durationSeconds || 5
      );

      return res.json({
        status: 'success',
        message:
          `Notification sent to ${machineId}`
      });
    } catch (error) {
      next(error);
    }
  }


  async logoutByAddress(req, res, next) {
    try {
      const { ipAddress, macAddress } = req.body;
      const machine = findMachineByAddress(ipAddress, macAddress);

      if (!machine || !machine.socketId) {
        return machineNotFoundResponse(res, ipAddress, macAddress);
      }

      computerSocketService.logout(machine.machineId);
      return res.json({ status: 'success', message: 'Logout request sent' });
    } catch (error) {
      next(error);
    }
  }

  // POST /api/commands/broadcast
  async broadcastCommand(req, res, next) {
    try {
      const {
        type,
        command,
        title,
        message
      } = req.body;

      // Broadcast notification
      if (type === 'notification' || message) {
        computerSocketService.broadcastNotification(
          title || 'Thông báo toàn hệ thống',
          message || '',
          5
        );

        console.log(
          '[REST API] Broadcasted notification ' +
          'to all machines'
        );

        return res.json({
          status: 'success',
          message:
            'Broadcast notification sent to all machines'
        });
      }

      // Broadcast command
      if (command) {
        computerSocketService.broadcastCommand(
          command
        );

        console.log(
          `[REST API] Broadcasted command '${command}' ` +
          `to all machines`
        );

        return res.json({
          status: 'success',
          message:
            `Broadcast command '${command}' ` +
            `sent to all machines`
        });
      }

      return res.status(400).json({
        error: 'Invalid broadcast request parameters'
      });
    } catch (error) {
      next(error);
    }
  }

      
  async toggleHardwareSpec(req, res, next) {
    try {
      const { id } = req.params;
      const { is_active } = req.body || {};
      const profile = await computerService.toggleHardwareSpec(id, is_active);
      return res.json({
        status: 'success',
        data: profile,
        message: `Đã ${profile.is_active ? 'bật' : 'tắt'} kích hoạt cấu hình máy thành công`
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteHardwareSpec(req, res, next) {
    try {
      const { id } = req.params;
      const deleted = await computerService.deleteHardwareSpec(id);
      if (!deleted) {
        return res.status(404).json({
          status: 'error',
          message: 'Không tìm thấy máy trạm để xóa cấu hình'
        });
      }
      return res.json({
        status: 'success',
        message: 'Xóa cấu hình máy thành công'
      });
    } catch (error) {
      next(error);
    }
  }
  async getMachines(req, res, next) {
    try {
      const machines = machineStore.getAll();
      return res.json({
        status: 'success',
        data: machines,
        message: 'Lấy danh sách máy trạm đang kết nối thành công'
      });
    } catch (error) {
      next(error);
    }
  }
  async getRemoteComputers(req, res, next) {
    try {
      const remoteComputers = await computerService.getRemoteComputers();
      return res.json({
        status: 'success',
        data: remoteComputers,
        message: 'Lấy danh sách máy trạm từ xa thành công'
      });
    } catch (error) {
      next(error);
    }
  }
  /**
   * Khởi tạo pairing intent cho máy trạm thuê từ xa
   */
  async startPairingIntent(req, res, next) {
    try {
      const computerId = req.body.computer_id || req.body.computerId;
      let memberId = req.user?.member_id || req.user?.user_id;

      if (!memberId) {
        return res.status(401).json({
          status: 'error',
          message: 'Không tìm thấy hồ sơ hội viên gắn với tài khoản này.'
        });
      }

      const timeoutSeconds = req.body.timeout_seconds || req.body.timeoutSeconds || 300;
      const result = await pairingManagementService.createPairingIntent({
        memberId,
        computerId,
        timeoutSeconds
      });

      return res.status(201).json({
        status: 'success',
        data: result,
        message: 'Khởi tạo yêu cầu ghép nối Sunshine thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Kiểm tra trạng thái pairing intent
   */
  async getPairingStatus(req, res, next) {
    try {
      const intentId = req.params.intentId;
      let memberId = req.user?.member_id || req.user?.user_id;

      const result = await pairingManagementService.getPairingStatus({
        intentId,
        memberId,
        role: req.user?.role
      });

      return res.json({
        status: 'success',
        data: result,
        message: 'Lấy trạng thái ghép nối thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Xác nhận mã PIN ghép nối
   */
  async confirmPairing(req, res, next) {
    try {
      const intentId = req.body.intent_id || req.body.intentId;
      const pin = req.body.pin;
      let memberId = req.user?.member_id || req.user?.user_id;

      const result = await pairingManagementService.confirmPairing({
        intentId,
        memberId,
        pin,
        role: req.user?.role
      });

      return res.json({
        status: 'success',
        data: result,
        message: result.message || 'Xác nhận ghép nối thành công'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Hủy yêu cầu ghép nối
   */
  async cancelPairing(req, res, next) {
    try {
      const intentId = req.body.intent_id || req.body.intentId;
      let memberId = req.user?.member_id || req.user?.user_id;

      const result = await pairingManagementService.cancelPairingIntent({
        intentId,
        memberId,
        role: req.user?.role
      });

      return res.json({
        status: 'success',
        data: result,
        message: result.message || 'Đã hủy yêu cầu ghép nối'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Endpoint cũ /remote/pair duy trì tính tương thích
   */
  async pairRemoteComputer(req, res, next) {
    try {
      const { computer_id, pin, intent_id } = req.body;
      let memberId = req.user?.member_id || req.user?.user_id;

      // If intent_id provided, confirm it directly
      if (intent_id) {
        const result = await pairingManagementService.confirmPairing({
          intentId: intent_id,
          memberId,
          pin,
          role: req.user?.role
        });
        return res.json({
          status: 'success',
          data: result,
          message: 'Pairing máy trạm từ xa thành công'
        });
      }

      // Otherwise, look for an active pending intent for this computer
      const pendingIntent = await db.RemotePairing.findOne({
        where: {
          computer_id,
          status: 'PENDING'
        },
        order: [['created_at', 'DESC']]
      });

      if (pendingIntent) {
        const result = await pairingManagementService.confirmPairing({
          intentId: pendingIntent.id,
          memberId,
          pin,
          role: req.user?.role
        });
        return res.json({
          status: 'success',
          data: result,
          message: 'Pairing máy trạm từ xa thành công'
        });
      }

      return res.status(400).json({
        status: 'error',
        message: 'Không tìm thấy yêu cầu pairing đang chờ. Vui lòng khởi tạo pairing intent trước.'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/computers/my-session
   * Lấy thông tin phiên thuê đang ACTIVE của chính khách hàng đăng nhập
   */
  async getMyActiveSession(req, res, next) {
    try {
      const memberId = req.user?.member_id || req.user?.user_id || req.user?.id;
      const result = await billingService.getMemberActiveSession(memberId);
      return res.json({
        status: 'success',
        data: result,
        message: result.hasActiveSession
          ? 'Lấy thông tin phiên thuê đang hoạt động thành công'
          : 'Hiện không có phiên thuê máy nào đang hoạt động'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/computers/my-session/logout
   * Khách hàng chủ động kết thúc phiên thuê đang ACTIVE của chính mình
   */
  async logoutMyActiveSession(req, res, next) {
    try {
      const memberId = req.user?.member_id || req.user?.user_id || req.user?.id;
      const rentalSessionId = req.body?.rental_session_id || req.body?.rentalSessionId || null;
      const result = await billingService.logoutMemberActiveSession(memberId, rentalSessionId);
      return res.json({
        status: 'success',
        data: result,
        message: result.message || 'Đã kết thúc phiên thuê máy thành công.'
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ComputerController();
