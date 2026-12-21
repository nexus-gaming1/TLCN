const defaultDb = require('../models');
const { formatStationDTO } = require('../utils/stationFormatter');
const { ComputerStatus } = require('../constants/enums');

const HardwareProfileService = require('./hardwareProfileService');
const TelemetryService = require('./telemetryService');
const { ComputerZoneService } = require('./computerZoneService');
const { SessionType } = require('../constants/enums');
const { Op } = require('sequelize');

const IPV4_REGEX = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
const MAC_REGEX = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;

class ComputerService {
  constructor(
    models = defaultDb,
    hardwareProfileService = new HardwareProfileService(models),
    telemetryService = typeof TelemetryService === 'function' ? new TelemetryService(models) : null,
    computerZoneService = new ComputerZoneService(models)
  ) {
    this.models = models;
    this.hardwareProfileService = hardwareProfileService;
    this.telemetryService = telemetryService;
    this.computerZoneService = computerZoneService;
  }

  /**
   * Fetch all computers with ComputerZone details & latest status logs
   * Optimized 2-query batching to eliminate Sequelize N+1 and subquery issues
   */
  async _attachLatestStatusLogs(db, computers) {
    const computerIds = computers.map((c) => c.computer_id);
    if (computerIds.length === 0 || !db.ComputerStatusLog) return;

    const recentLogs = await db.ComputerStatusLog.findAll({
      where: { computer_id: computerIds },
      order: [['recorded_at', 'DESC']],
      include: [
        {
          model: db.Member,
          include: [{ model: db.User, as: 'userInfo', attributes: ['username', 'full_name'] }]
        }
      ]
    });

    const latestLogMap = new Map();
    for (const log of recentLogs) {
      if (!latestLogMap.has(log.computer_id)) {
        latestLogMap.set(log.computer_id, log);
      }
    }

    // Attach ComputerStatusLogs directly without internal Sequelize row mutation
    for (const comp of computers) {
      const log = latestLogMap.get(comp.computer_id);
      comp.ComputerStatusLogs = log ? [log] : [];
    }
  }

  /**
   * Fetch all computers with full zone & status log associations (Admin/Staff)
   */
  async getAllComputers() {
    try {
      const db = this.models;
      const includeList = [
        {
          model: db.ComputerZone,
          include: [{ model: db.PricingPlan, required: false, attributes: ['pricing_plan_id', 'name', 'price_per_hour', 'plan_type', 'is_active'] }]
        }
      ];
      if (db.HardwareProfile) {
        includeList.push({
          model: db.HardwareProfile,
          required: false,
          attributes: ['profile_id', 'profile_name', 'cpu_model', 'gpu_model', 'ram_capacity', 'storage_type', 'monitor', 'gear', 'description']
        });
      }

      const computers = await db.Computer.findAll({
        where: { is_deleted: false },
        include: includeList,
        order: [['computer_id', 'ASC']]
      });

      // Avoid Sequelize N+1 limit subquery: Fetch latest logs in a single batch query
      await this._attachLatestStatusLogs(db, computers);

      return computers;
    } catch (error) {
      if (!error.statusCode) error.statusCode = 500;
      throw error;
    }
  }

  /**
   * Fetch the current usage information used by the control panel.
   * The active session is joined through Member.userInfo so an employee
   * who processed an order is never reported as the logged-in member.
   */
  async getComputerOverview() {
    try {
      const now = new Date();
      const db = this.models;
      const computers = await db.Computer.findAll({
        where: { is_deleted: false },
        attributes: ['computer_id', 'computer_name', 'ip_address', 'mac_address', 'status'],
        include: [
          {
            model: db.ComputerZone,
            attributes: ['zone_id', 'zone_name'],
            include: [{
              model: db.PricingPlan,
              attributes: ['pricing_plan_id', 'price_per_hour', 'priority'],
              where: { is_active: true },
              required: false,
              through: { attributes: [] }
            }]
          },
          {
            model: db.RentalSession,
            as: 'rentalSessions',
            attributes: ['rental_session_id', 'started_at', 'member_id'],
            where: { status: 'ACTIVE' },
            required: false,
            include: [
              {
                model: db.Member,
                as: 'member',
                attributes: ['member_id', 'real_balance', 'bonus_balance'],
                required: false,
                include: [{
                  model: db.User,
                  as: 'userInfo',
                  attributes: ['username'],
                  required: false
                }]
              },
              ...(db.RemotePairing ? [{
                model: db.RemotePairing,
                as: 'remotePairings',
                attributes: ['id', 'status'],
                where: {
                  status: { [Op.in]: ['PENDING', 'CONFIRMING', 'PAIRED'] }
                },
                required: false
              }] : []),
              {
                model: db.ComboTime,
                as: 'comboTime',
                attributes: ['combo_time_id', 'status', 'end_time'],
                where: {
                  status: 'ACTIVE',
                  end_time: { [Op.gt]: now }
                },
                required: false
              }
            ]
          }
        ],
        order: [['computer_id', 'ASC']],
        distinct: true
      });

      const billingService = require('./billingService');
      const time = now.toTimeString().slice(0, 8);
      const date = now.toISOString().slice(0, 10);

      return computers.map((computer) => {
        const session = computer.rentalSessions?.[0] || null;
        const zone = computer.ComputerZone;
        const pricingPlans = (zone?.PricingPlans || [])
          .slice()
          .sort((left, right) => ((right.priority || 0) - (left.priority || 0)) || ((left.pricing_plan_id || 0) - (right.pricing_plan_id || 0)));
        const isRemote = (session?.remotePairings?.length || 0) > 0 || computer.status === 'REMOTE';
        const targetType = isRemote ? 'REMOTE' : (computer.is_remote_enabled ? 'REMOTE' : 'LOCAL');
        const hasSequelizeFilter = pricingPlans.some((p) => typeof p?.isApplicable === 'function');
        const pricingPlan = hasSequelizeFilter
          ? (pricingPlans.find((plan) => {
            if (typeof plan?.isApplicable !== 'function') return true;
            if (!plan.isApplicable(targetType, time, zone?.zone_id)) {
              if (targetType === 'REMOTE' && plan.isApplicable('LOCAL', time, zone?.zone_id)) {
                return !plan.apply_date || String(plan.apply_date).slice(0, 10) === date;
              }
              return false;
            }
            return !plan.apply_date || String(plan.apply_date).slice(0, 10) === date;
          }) || null)
          : (pricingPlans[0] || null);
        const user = session?.member?.userInfo;
        const comboEndTime = session?.comboTime?.end_time
          ? new Date(session.comboTime.end_time)
          : null;
        const balance = Number(session?.member?.real_balance || 0)
          + Number(session?.member?.bonus_balance || 0);
        const hourlyRate = pricingPlan?.price_per_hour != null
          ? billingService.getEffectiveHourlyRate(pricingPlan, session?.member?.MembershipRank?.discount_percent)
          : null;
        const remainingMinutes = comboEndTime
          ? Math.max(0, Math.ceil((comboEndTime.getTime() - now.getTime()) / 60000))
          : hourlyRate && hourlyRate > 0
            ? Math.max(0, Math.floor(balance / hourlyRate * 60))
            : null;

        return {
          computerId: computer.computer_id,
          computerName: computer.computer_name,
          ipAddress: computer.ip_address,
          macAddress: computer.mac_address,
          status: computer.status,
          memberId: session?.member_id || null,
          currentUsername: user?.username || null,
          sessionStartedAt: session?.started_at || null,
          zoneName: zone?.zone_name || null,
          hourlyRate,
          remainingMinutes,
          realBalance: Number(session?.member?.real_balance || 0),
          bonusBalance: Number(session?.member?.bonus_balance || 0),
          hasActiveCombo: Boolean(session?.comboTime)
        };
      });
    } catch (error) {
      console.error('Lỗi khi lấy tổng quan máy trạm:', error);
      throw error;
    }
  }

  /**
   * Fetch computer by ID
   */
  async getComputerById(computerId) {
    try {
      return await this.models.Computer.findByPk(computerId, {
        include: [
          { model: this.models.ComputerZone },
          { model: this.models.ComputerStatusLog, required: false, limit: 1, order: [['recorded_at', 'DESC']] }
        ]
      });
    } catch (error) {
      if (!error.statusCode) error.statusCode = 500;
      throw error;
    }
  }

  _throwBadRequest(message) {
    const err = new Error(message);
    err.statusCode = 400;
    throw err;
  }

  async _ensureUniqueField(db, field, value, message) {
    const trimmed = value?.trim();
    if (!trimmed) return;
    const existing = await db.Computer.findOne({ where: { [field]: trimmed } });
    if (existing) this._throwBadRequest(message(trimmed));
  }

  async _validateCreatePayload(db, { computer_name, ip_address, mac_address, zone_id }) {
    if (ip_address && !IPV4_REGEX.test(ip_address.trim())) {
      this._throwBadRequest('Địa chỉ IP không đúng định dạng IPv4 hợp lệ');
    }
    if (mac_address && !MAC_REGEX.test(mac_address.trim())) {
      this._throwBadRequest('Địa chỉ MAC không đúng định dạng hợp lệ');
    }
    if (zone_id) {
      await this.computerZoneService.validateCapacity(Number(zone_id));
    }

    await this._ensureUniqueField(db, 'computer_name', computer_name, (v) => `Tên máy trạm '${v}' đã tồn tại trên hệ thống`);
    await this._ensureUniqueField(db, 'ip_address', ip_address, (v) => `Địa chỉ IP '${v}' đã được gán cho máy khác`);
    await this._ensureUniqueField(db, 'mac_address', mac_address, (v) => `Địa chỉ MAC '${v}' đã được gán cho máy khác`);
  }

  async _resolveHardwareProfileId(db, explicitProfileId, zoneId) {
    const resolvedId = Number(explicitProfileId) || null;
    if (resolvedId || !db.HardwareProfile) return resolvedId;

    if (zoneId) {
      const zoneProfile = await db.HardwareProfile.findOne({
        where: { zone_id: Number(zoneId), is_deleted: false }
      });
      if (zoneProfile) return zoneProfile.profile_id;
    }

    const defaultProfile = await db.HardwareProfile.findOne({ where: { is_deleted: false } });
    return defaultProfile ? defaultProfile.profile_id : 1;
  }

  _buildAutoAllocatedFields(computer, { computer_name, ip_address, mac_address }) {
    const nextId = computer.computer_id;
    let updated = false;

    if (!computer_name) {
      computer.computer_name = `PC-${String(nextId).padStart(3, '0')}`;
      updated = true;
    }
    if (!ip_address) {
      const subnet = Math.floor(nextId / 250);
      const host = (nextId % 250) + 1;
      computer.ip_address = `192.168.${1 + subnet}.${host}`;
      updated = true;
    }
    if (!mac_address) {
      const octet5 = String(Math.floor(nextId / 100) % 100).padStart(2, '0');
      const octet6 = String(nextId % 100).padStart(2, '0');
      computer.mac_address = `F4:D4:88:5A:${octet5}:${octet6}`;
      updated = true;
    }

    return updated;
  }

  async _createComputerRecord(db, computerData, resolvedHardwareProfileId) {
    const { computer_name, zone_id, status, ip_address, mac_address, is_remote_enabled } = computerData;
    const basePayload = {
      zone_id: Number(zone_id) || 1,
      hardware_profile_id: resolvedHardwareProfileId,
      status: status || ComputerStatus.OFFLINE,
      is_remote_enabled: Boolean(is_remote_enabled)
    };

    return await db.sequelize.transaction(async (t) => {
      if (computer_name && ip_address && mac_address) {
        return await db.Computer.create({
          ...basePayload,
          computer_name: computer_name.trim(),
          ip_address: ip_address.trim(),
          mac_address: mac_address.trim()
        }, { transaction: t });
      }

      const tempName = computer_name ? computer_name.trim() : `PC-PENDING-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const newComputer = await db.Computer.create({
        ...basePayload,
        computer_name: tempName,
        ip_address: ip_address ? ip_address.trim() : null,
        mac_address: mac_address ? mac_address.trim() : null
      }, { transaction: t });

      if (this._buildAutoAllocatedFields(newComputer, { computer_name, ip_address, mac_address })) {
        await newComputer.save({ transaction: t });
      }

      return newComputer;
    });
  }

  async _executeWithDeadlockRetry(fn) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await fn();
      } catch (txErr) {
        const isDeadlock = txErr?.parent?.code === 'ER_LOCK_DEADLOCK' ||
          txErr?.original?.code === 'ER_LOCK_DEADLOCK' ||
          Boolean(txErr?.message?.includes('Deadlock'));
        if (isDeadlock && attempt < 3) {
          await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
          continue;
        }
        throw txErr;
      }
    }
  }

  /**
   * Create a new computer station with concurrency protection & atomic ID allocation
   */
  async createComputer(computerData) {
    try {
      const db = this.models;
      await this._validateCreatePayload(db, computerData);
      const resolvedHardwareProfileId = await this._resolveHardwareProfileId(
        db,
        computerData.hardware_profile_id,
        computerData.zone_id
      );

      return await this._executeWithDeadlockRetry(() =>
        this._createComputerRecord(db, computerData, resolvedHardwareProfileId)
      );
    } catch (error) {
      if (!error.statusCode) error.statusCode = 500;
      throw error;
    }
  }

  /**
   * Update computer status or zone
   */
  async updateComputer(computerId, updateData) {
    try {
      const db = this.models;
      const computer = await db.Computer.findByPk(computerId);
      if (!computer) return null;

      // Validate zone and check capacity via dedicated computerZoneService if changing zone
      if (updateData.zone_id && Number(updateData.zone_id) !== computer.zone_id) {
        await this.computerZoneService.validateCapacity(Number(updateData.zone_id));
        computer.zone_id = Number(updateData.zone_id);
      }

      // Validate name uniqueness
      if (updateData.computer_name && updateData.computer_name.trim() !== computer.computer_name) {
        const existingName = await db.Computer.findOne({
          where: {
            computer_name: updateData.computer_name.trim(),
            computer_id: { [Op.ne]: computerId }
          }
        });
        if (existingName) {
          const err = new Error(`Tên máy trạm '${updateData.computer_name.trim()}' đã tồn tại`);
          err.statusCode = 400;
          throw err;
        }
        computer.computer_name = updateData.computer_name.trim();
      }

      // Validate IP format & uniqueness
      if (updateData.ip_address !== undefined && updateData.ip_address !== null) {
        const trimmedIp = String(updateData.ip_address).trim();
        if (trimmedIp && !IPV4_REGEX.test(trimmedIp)) {
          const err = new Error('Địa chỉ IP không đúng định dạng IPv4 hợp lệ');
          err.statusCode = 400;
          throw err;
        }
        if (trimmedIp && trimmedIp !== computer.ip_address) {
          const existingIp = await db.Computer.findOne({
            where: {
              ip_address: trimmedIp,
              computer_id: { [Op.ne]: computerId }
            }
          });
          if (existingIp) {
            const err = new Error(`Địa chỉ IP '${trimmedIp}' đã được gán cho máy khác`);
            err.statusCode = 400;
            throw err;
          }
        }
        computer.ip_address = trimmedIp || null;
      }

      // Validate MAC format & uniqueness
      if (updateData.mac_address !== undefined && updateData.mac_address !== null) {
        const trimmedMac = String(updateData.mac_address).trim();
        if (trimmedMac && !MAC_REGEX.test(trimmedMac)) {
          const err = new Error('Địa chỉ MAC không đúng định dạng hợp lệ');
          err.statusCode = 400;
          throw err;
        }
        if (trimmedMac && trimmedMac !== computer.mac_address) {
          const existingMac = await db.Computer.findOne({
            where: {
              mac_address: trimmedMac,
              computer_id: { [Op.ne]: computerId }
            }
          });
          if (existingMac) {
            const err = new Error(`Địa chỉ MAC '${trimmedMac}' đã được gán cho máy khác`);
            err.statusCode = 400;
            throw err;
          }
        }
        computer.mac_address = trimmedMac || null;
      }

      if (updateData.status) {
        const transaction = await db.sequelize.transaction();
        try {
          const previousStatus = computer.status;
          computer.status = updateData.status;
          await computer.save({ transaction });

          if (previousStatus !== updateData.status) {
            await db.ComputerStatusLog.create({
              computer_id: computer.computer_id,
              status: updateData.status,
              session_type: SessionType.SYSTEM
            }, { transaction });
          }

          await transaction.commit();
        } catch (error) {
          await transaction.rollback();
          throw error;
        }
      }

      if (updateData.is_remote_enabled !== undefined) {
        computer.is_remote_enabled = Boolean(updateData.is_remote_enabled);
      }

      if (updateData.zone_id !== undefined) {
        computer.zone_id = Number(updateData.zone_id);
        if (updateData.hardware_profile_id === undefined) {
          computer.hardware_profile_id = Number(updateData.zone_id);
        }
      }

      if (updateData.hardware_profile_id !== undefined) {
        computer.hardware_profile_id = Number(updateData.hardware_profile_id);
      }

      await computer.save();
      return computer;
    } catch (error) {
      if (!error.statusCode) error.statusCode = 500;
      throw error;
    }
  }

  /**
   * Delete computer station
   */
  async deleteComputer(computerId) {
    try {
      const computer = await this.models.Computer.findByPk(computerId);
      if (!computer) return false;

      if (computer.status === ComputerStatus.IN_USE || computer.status === ComputerStatus.REMOTE) {
        const error = new Error('Không thể xóa máy trạm đang có phiên sử dụng');
        error.statusCode = 400;
        throw error;
      }

      // Xóa mềm máy trạm (Soft Delete)
      if (typeof computer.softDelete === 'function') {
        await computer.softDelete();
      } else if (typeof computer.save === 'function') {
        computer.is_deleted = true;
        computer.deleted_at = new Date();
        computer.status = ComputerStatus.MAINTENANCE;
        await computer.save();
      }
      return true;
    } catch (error) {
      if (!error.statusCode) error.statusCode = 500;
      throw error;
    }
  }

  // =========================================================================
  // Delegated Computer Zone Methods (Single Responsibility Principle)
  // Maintains 100% backward compatibility for existing callers & controllers
  // =========================================================================

  async getAllZones() {
    return await this.computerZoneService.getAllZones();
  }

  async createZone(zoneData) {
    return await this.computerZoneService.createZone(zoneData);
  }

  async updateZone(zoneId, updateData) {
    return await this.computerZoneService.updateZone(zoneId, updateData);
  }

  async deleteZone(zoneId) {
    return await this.computerZoneService.deleteZone(zoneId);
  }

  async restoreZone(zoneId) {
    return await this.computerZoneService.restoreZone(zoneId);
  }

  /**
   * Fetch full Room Layout Grid grouped by Computer Zones with standardized Station DTOs
   * Open/Closed Principle (OCP): Dynamically summarizes statuses without hardcoded switch-cases.
   */
  async getRoomLayoutGrid() {
    try {
      const db = this.models;
      const [zones, computers] = await Promise.all([
        db.ComputerZone.findAll({
          where: { is_deleted: false },
          include: [{ model: db.PricingPlan, required: false, attributes: ['pricing_plan_id', 'name', 'price_per_hour', 'plan_type', 'is_active'] }],
          order: [['zone_id', 'ASC']]
        }),
        this.getAllComputers()
      ]);

      const formattedStations = computers.map((comp) => formatStationDTO(comp));

      // Open/Closed Principle (OCP): Dynamically initialize summary counters from ComputerStatus enum values
      const summary = {
        total: formattedStations.length
      };
      for (const statusVal of Object.values(ComputerStatus)) {
        summary[statusVal.toLowerCase()] = 0;
      }

      for (const s of formattedStations) {
        const rawStatus = (s.rawStatus || s.status || '').toLowerCase();
        if (summary[rawStatus] !== undefined) {
          summary[rawStatus]++;
        } else {
          summary[rawStatus] = 1;
        }
      }

      // Group stations by zone
      const zoneGrids = zones.map((zone) => {
        const zoneStations = formattedStations.filter((s) => s.zone_id === zone.zone_id);
        const pricingPlans = zone.PricingPlans || (zone.PricingPlan ? [zone.PricingPlan] : []);
        const activePlan = pricingPlans.find((p) => p.is_active) || pricingPlans[0] || {};

        return {
          zone_id: zone.zone_id,
          zone_name: zone.zone_name,
          description: zone.description || '',
          max_capacity: zone.max_capacity ?? null,
          code_prefix: zone.code_prefix || 'PC-',
          tier_level: zone.tier_level || 1,
          price_per_hour: activePlan.price_per_hour ? Number(activePlan.price_per_hour) : 0,
          total_stations: zoneStations.length,
          stations: zoneStations
        };
      });

      return {
        summary,
        zones: zoneGrids,
        all_stations: formattedStations
      };
    } catch (error) {
      if (!error.statusCode) error.statusCode = 500;
      throw error;
    }
  }

  async getRemoteComputers() {
    try {
      const db = this.models;
      const remoteComputers = await db.Computer.findAll({
        where: {
          is_remote_enabled: true
        },
        attributes: [
          'computer_id',
          'computer_name',
          'ip_address',
          'status',
          'is_remote_enabled'
        ],
        include: [
          {
            model: db.ComputerZone,
            attributes: [
              'zone_id',
              'zone_name'
            ],
            include: [
              {
                model: db.PricingPlan,
                required: false,
                attributes: [
                  'pricing_plan_id',
                  'name',
                  'price_per_hour',
                  'plan_type',
                  'priority',
                  'start_time',
                  'end_time',
                  'apply_date',
                  'is_active'
                ]
              }
            ]
          },
          {
            model: db.HardwareProfile,
            required: false,
            attributes: [
              'profile_id',
              'profile_name',
              'description',
              'cpu_model',
              'gpu_model',
              'ram_capacity',
              'storage_type',
              'monitor',
              'gear'
            ]
          }
        ],
        order: [['computer_id', 'ASC']]
      });
      const machineStore = require('../stores/machineStore');
      const allMachines = Object.values(machineStore.getAll() || {});
      return remoteComputers.map(comp => {
        const plain = comp.toJSON ? comp.toJSON() : { ...comp };
        const machine = machineStore.get(comp.computer_name) ||
          allMachines.find(m =>
            m && (m.localIp === comp.ip_address || String(m.machineId) === String(comp.computer_id))
          );
        return {
          ...plain,
          ip_address: comp.ip_address,
          localIp: machine?.localIp || comp.ip_address,
          ipv6: machine?.ipv6 || null
        };
      });
    } catch (error) {
      if (!error.statusCode) error.statusCode = 500;
      throw error;
    }
  }
  async pairRemoteComputer(computerId, pairingCode) {
    try {
      const db = this.models;
      const computer = await db.Computer.findByPk(computerId);
      if (!computer) {
        const error = new Error('Computer not found');
        error.statusCode = 404;
        throw error;
      }


    } catch (error) {
      if (!error.statusCode) error.statusCode = 500;
      throw error;
    }
  }

  // =========================================================================
  // Delegated Hardware Profile Methods (Single Responsibility Principle)
  // Maintains 100% backward compatibility for existing controllers and tests
  // =========================================================================

  async getHardwareSpecs() {
    return await this.hardwareProfileService.getHardwareSpecs();
  }

  async createHardwareSpec(specData) {
    return await this.hardwareProfileService.createHardwareSpec(specData);
  }

  async updateHardwareSpec(specId, updateData) {
    return await this.hardwareProfileService.updateHardwareSpec(specId, updateData);
  }

  async deleteHardwareSpec(specId) {
    return await this.hardwareProfileService.deleteHardwareSpec(specId);
  }

  async toggleHardwareSpec(specId, isActive) {
    return await this.hardwareProfileService.toggleHardwareSpec(specId, isActive);
  }
}

const computerServiceInstance = new ComputerService();
module.exports = computerServiceInstance;
module.exports.ComputerService = ComputerService;
