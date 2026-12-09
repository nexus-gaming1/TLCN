const { Op } = require('sequelize');
const defaultDb = require('../models');
const HardwareProfileDto = require('../dtos/hardwareProfileDto');
const defaultValidator = require('../validators/hardwareSpecValidator');
const TelemetryService = require('./telemetryService');

function createHttpError(message, statusCode = 500) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function handleServiceError(action, error) {
  if (error?.name === 'SequelizeUniqueConstraintError') {
    const conflictErr = createHttpError(
      'Mẫu cấu hình phần cứng đã tồn tại trong hệ thống',
      409
    );
    console.error(`[HardwareProfile] ${action} failed (409):`, error.message);
    throw conflictErr;
  }
  if (error?.name === 'SequelizeValidationError' || error?.name === 'SequelizeForeignKeyConstraintError') {
    const badReqErr = createHttpError(error.message || 'Dữ liệu cấu hình không hợp lệ', 400);
    console.error(`[HardwareProfile] ${action} failed (400):`, error.message);
    throw badReqErr;
  }
  if (!error.statusCode) {
    error.statusCode = 500;
  }
  console.error(`[HardwareProfile] ${action} failed (${error.statusCode}):`, error.message);
  throw error;
}

async function executeWithDeadlockRetry(fn, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const isDeadlock = err?.parent?.code === 'ER_LOCK_DEADLOCK' ||
                         err?.original?.code === 'ER_LOCK_DEADLOCK' ||
                         (err?.message && err.message.includes('Deadlock'));
      if (isDeadlock && attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
        continue;
      }
      throw err;
    }
  }
}

function createTelemetryService(models) {
  return typeof TelemetryService === 'function' ? new TelemetryService(models) : null;
}

class HardwareProfileService {
  constructor(
    models = defaultDb,
    validator = defaultValidator,
    telemetryService = createTelemetryService(models)
  ) {
    this.models = models;
    this.validator = validator;
    this.telemetryService = telemetryService;
  }

  /**
   * Fetch hardware profiles & specs directly from MySQL
   */
  async getHardwareSpecs() {
    try {
      const db = this.models;
      const profiles = db.HardwareProfile ? await db.HardwareProfile.findAll({
        where: { is_deleted: false },
        include: [
          { model: db.ComputerZone },
          { model: db.Computer, attributes: ['computer_id', 'computer_name', 'status'] }
        ],
        order: [['profile_id', 'ASC']]
      }) : [];

      const computers = await db.Computer.findAll({
        where: { is_deleted: false },
        attributes: ['computer_id', 'computer_name', 'status', 'hardware_profile_id', 'zone_id'],
        include: [
          { model: db.ComputerZone, attributes: ['zone_id', 'zone_name'] },
          ...(db.HardwareProfile ? [{ model: db.HardwareProfile, attributes: ['profile_id', 'gpu_model', 'ram_capacity', 'storage_type'] }] : [])
        ],
        order: [['computer_id', 'ASC']]
      });

      const zones = await db.ComputerZone.findAll({
        where: { is_deleted: false },
        attributes: ['zone_id', 'zone_name']
      });

      const specs = profiles.length > 0 ? profiles.map((p) => {
        return HardwareProfileDto.toDomain(p);
      }) : computers.map((comp) => {
        const zone = comp.ComputerZone || {};
        const p = comp.HardwareProfile || {};
        return {
          id: comp.computer_name,
          computer_id: comp.computer_id,
          numericId: String(comp.computer_id).padStart(2, '0'),
          status: comp.status,
          statusLabel: comp.status,
          zoneId: zone.zone_id ? String(zone.zone_id) : '',
          zoneName: zone.zone_name || 'Chưa phân khu',
          zoneColor: 'sky',
          ip_address: comp.ip_address,
          mac_address: comp.mac_address,
          is_remote_enabled: comp.is_remote_enabled,
          cpu: { model: p.cpu_model || 'Chưa thiết lập', specs: p.cpu_model ? 'Hiệu năng cao' : 'N/A' },
          ram: { capacity: p.ram_capacity || 'Chưa thiết lập', specs: p.ram_capacity ? 'Tốc độ cao' : 'N/A' },
          gpu: { model: p.gpu_model || 'Chưa thiết lập', edition: p.gpu_model ? 'Phiên bản đồ họa' : 'N/A' },
          storage: { type: p.storage_type || 'Chưa thiết lập', specs: p.storage_type ? 'Bộ nhớ lưu trữ' : 'N/A' },
          monitor: p.monitor || 'Chưa thiết lập',
          gear: p.gear || 'Chưa thiết lập',
          assignedComputers: [comp.computer_name],
          telemetry: {
            cpuTemp: 0,
            gpuTemp: 0,
            fanSpeed: '0%',
            sanPing: '0ms'
          }
        };
      });

      const metrics = this.telemetryService?.calculateFleetMetrics?.(computers, profiles, zones) || {};
      const diagnostics = this.telemetryService?.calculateDiagnostics?.(computers, zones) || {};

      let dbComponents = [];
      if (db.HardwareComponent) {
        dbComponents = await db.HardwareComponent.findAll({ where: { is_active: true } });
      }

      const hardwarePresets = this.telemetryService?.extractHardwarePresets?.(profiles, dbComponents) || {
        cpus: [],
        gpus: [],
        rams: [],
        storages: [],
        monitors: [],
        gears: []
      };

      return {
        specs,
        metrics,
        diagnostics,
        zones,
        hardwarePresets,
        computers: computers.map((c) => ({
          computer_id: c.computer_id,
          computer_name: c.computer_name,
          zone_id: c.zone_id,
          status: c.status
        }))
      };
    } catch (error) {
      handleServiceError('getHardwareSpecs', error);
    }
  }

  /**
   * Helper to find non-deleted hardware profile by Primary Key or Profile Name
   */
  async findProfileByIdOrName(specId, transaction) {
    const db = this.models;
    if (!db.HardwareProfile) return null;
    let profile = await db.HardwareProfile.findByPk(specId, { transaction });
    if (profile && profile.is_deleted) {
      profile = null;
    }
    if (!profile) {
      profile = await db.HardwareProfile.findOne({
        where: { profile_name: specId, is_deleted: false },
        transaction
      });
    }
    return profile;
  }

  /**
   * Validate specId and resolve non-deleted profile or throw 400/404
   */
  async findProfileOrFail(specId, invalidMsg, notFoundMsg, transaction) {
    if (!this.validator.isValidSpecId(specId)) {
      throw createHttpError(invalidMsg, 400);
    }
    const profile = await this.findProfileByIdOrName(specId, transaction);
    if (!profile) {
      throw createHttpError(notFoundMsg, 404);
    }
    return profile;
  }

  /**
   * Helper to synchronize assigned computers with hardware profile and optional zone
   */
  async syncAssignedComputers(assignedComputers, profileId, zoneId, transaction) {
    if (!Array.isArray(assignedComputers) || assignedComputers.length === 0) return;
    const db = this.models;
    const compUpdateFields = {};
    if (profileId) {
      compUpdateFields.hardware_profile_id = profileId;
    }
    if (zoneId !== null && zoneId !== undefined) {
      compUpdateFields.zone_id = zoneId;
    }
    await db.Computer.update(
      compUpdateFields,
      { where: { computer_name: assignedComputers }, transaction }
    );
  }

  /**
   * Create new hardware profile directly in MySQL with Transaction safety
   */
  async createHardwareSpec(specData) {
    try {
      await this.validator.validateHardwareSpecInput(specData, true, this.models);

      const persistenceData = HardwareProfileDto.toPersistence(specData);
      const nameToSave = persistenceData.profile_name || `Mẫu Cấu Hình ${Date.now()}`;
      persistenceData.profile_name = nameToSave;

      const db = this.models;
      if (db.HardwareProfile) {
        const existing = await db.HardwareProfile.findOne({
          where: { profile_name: nameToSave, is_deleted: false }
        });
        if (existing) {
          throw createHttpError(`Mẫu cấu hình với tên '${nameToSave}' đã tồn tại trong hệ thống`, 409);
        }

        if (persistenceData.zone_id) {
          const existingZoneProfile = await db.HardwareProfile.findOne({
            where: {
              zone_id: persistenceData.zone_id,
              is_active: true,
              is_deleted: false
            }
          });
          if (existingZoneProfile) {
            throw createHttpError(
              `Phân khu này đã được gán cho mẫu cấu hình '${existingZoneProfile.profile_name}' đang hoạt động. Mỗi phân khu chỉ được có 1 cấu hình chuẩn hoạt động. Vui lòng ngừng sử dụng cấu hình cũ trước khi tạo cấu hình mới.`,
              409
            );
          }
        }
      }

      return await executeWithDeadlockRetry(async () => {
        return await db.sequelize.transaction(async (t) => {
          let profile = null;
          if (db.HardwareProfile) {
            profile = await db.HardwareProfile.create(
              persistenceData,
              { transaction: t }
            );
          }

          await this.syncAssignedComputers(
            specData.assignedComputers,
            profile ? profile.profile_id : null,
            persistenceData.zone_id,
            t
          );

          console.info(`[HardwareProfile] Created profile '${nameToSave}' (ID: ${profile ? profile.profile_id : 'N/A'})`);
          return { status: 'success', message: 'Tạo mẫu cấu hình phần cứng thành công', profile };
        });
      });
    } catch (error) {
      handleServiceError('createHardwareSpec', error);
    }
  }

  /**
   * Update hardware profile directly in MySQL with Transaction safety
   */
  async updateHardwareSpec(specId, updateData) {
    try {
      if (!this.validator.isValidSpecId(specId)) {
        throw createHttpError('Mã định danh cấu hình (specId) không hợp lệ', 400);
      }

      await this.validator.validateHardwareSpecInput(updateData, false, this.models);
      const persistenceData = HardwareProfileDto.toPersistence(updateData);
      const db = this.models;

      return await executeWithDeadlockRetry(async () => {
        return await db.sequelize.transaction(async (t) => {
          const profile = await this.findProfileOrFail(
            specId,
            'Mã định danh cấu hình không hợp lệ',
            `Không tìm thấy mẫu cấu hình phần cứng với mã định danh: ${specId}`,
            t
          );

          if (persistenceData.profile_name && persistenceData.profile_name !== profile.profile_name) {
            const existing = await db.HardwareProfile.findOne({
              where: {
                profile_name: persistenceData.profile_name,
                profile_id: { [Op.ne]: profile.profile_id },
                is_deleted: false
              },
              transaction: t
            });
            if (existing) {
              throw createHttpError(`Mẫu cấu hình với tên '${persistenceData.profile_name}' đã tồn tại trong hệ thống`, 409);
            }
            profile.profile_name = persistenceData.profile_name;
          }

          if (updateData.description !== undefined) profile.description = persistenceData.description;
          const updatableFields = ['cpu_model', 'gpu_model', 'ram_capacity', 'storage_type', 'monitor', 'gear'];
          for (const field of updatableFields) {
            if (persistenceData[field] !== null) {
              profile[field] = persistenceData[field];
            }
          }
          if (persistenceData.zone_id !== null && persistenceData.zone_id !== undefined) {
            const existingZoneProfile = await db.HardwareProfile.findOne({
              where: {
                zone_id: persistenceData.zone_id,
                profile_id: { [Op.ne]: profile.profile_id },
                is_active: true,
                is_deleted: false
              },
              transaction: t
            });
            if (existingZoneProfile) {
              throw createHttpError(
                `Phân khu này đã được gán cho mẫu cấu hình '${existingZoneProfile.profile_name}' đang hoạt động. Mỗi phân khu chỉ được có 1 cấu hình chuẩn hoạt động. Vui lòng ngừng sử dụng cấu hình cũ trước khi chuyển phân khu.`,
                409
              );
            }
            profile.zone_id = persistenceData.zone_id;
          }

          await profile.save({ transaction: t });

          await this.syncAssignedComputers(
            updateData.assignedComputers,
            profile.profile_id,
            persistenceData.zone_id,
            t
          );

          console.info(`[HardwareProfile] Updated profile '${profile.profile_name}' (ID: ${profile.profile_id})`);
          return { status: 'success', message: 'Cập nhật mẫu cấu hình phần cứng thành công', profile };
        });
      });
    } catch (error) {
      handleServiceError('updateHardwareSpec', error);
    }
  }

  /**
   * Delete hardware profile directly from MySQL with Transaction safety
   * Phương án A: Chỉ cho phép xóa mềm khi 0 máy trạm liên kết. Đang có máy trạm -> Chặn xóa.
   */
  async deleteHardwareSpec(specId) {
    try {
      if (!this.validator.isValidSpecId(specId)) {
        throw createHttpError('Mã định danh cấu hình cần xóa không hợp lệ', 400);
      }

      const db = this.models;
      return await executeWithDeadlockRetry(async () => {
        return await db.sequelize.transaction(async (t) => {
          const profile = await this.findProfileOrFail(
            specId,
            'Mã định danh cấu hình cần xóa không hợp lệ',
            `Không tìm thấy mẫu cấu hình phần cứng để xóa với mã định danh: ${specId}`,
            t
          );

          // Kiểm tra xem có máy trạm nào đang sử dụng cấu hình này không
          let assignedCount = 0;
          if (db.Computer && typeof db.Computer.count === 'function') {
            assignedCount = await db.Computer.count({
              where: { hardware_profile_id: profile.profile_id, is_deleted: false },
              transaction: t
            });
          }

          if (assignedCount > 0) {
            throw createHttpError(
              `Không thể xóa mẫu cấu hình '${profile.profile_name}' vì đang có ${assignedCount} máy trạm liên kết. Vui lòng chuyển các máy sang cấu hình khác hoặc chọn Ngừng sử dụng.`,
              400
            );
          }

          // Xóa mềm cấu hình phần cứng (Soft Delete) khi 0 máy liên kết
          if (typeof profile.softDelete === 'function') {
            await profile.softDelete({ transaction: t });
          } else {
            profile.is_deleted = true;
            profile.deleted_at = new Date();
            profile.is_active = false;
            await profile.save({ transaction: t });
          }
          profile.zone_id = null; // Giải phóng liên kết phân khu
          await profile.save({ transaction: t });

          console.info(`[HardwareProfile] Soft-deleted unassigned profile '${profile.profile_name}' (ID: ${profile.profile_id})`);
          return true;
        });
      });
    } catch (error) {
      handleServiceError('deleteHardwareSpec', error);
    }
  }

  /**
   * Bật / Tắt trạng thái kích hoạt cấu hình máy (Toggle Switch)
   * Khi kích hoạt lại: Kiểm tra Zone đã có cấu hình active nào khác chưa để bảo toàn quy tắc 1 Zone = 1 Profile.
   */
  async toggleHardwareSpec(specId, isActive) {
    try {
      const db = this.models;
      const profile = await this.findProfileOrFail(
        specId,
        'Mã định danh cấu hình không hợp lệ',
        `Không tìm thấy mẫu cấu hình phần cứng: ${specId}`
      );

      const nextActive = isActive !== undefined ? Boolean(isActive) : !profile.is_active;

      // Khi kích hoạt lại (nextActive = true), kiểm tra xem Zone đã có cấu hình active nào khác chưa
      if (nextActive && profile.zone_id && db.HardwareProfile) {
        const activeZoneProfile = await db.HardwareProfile.findOne({
          where: {
            zone_id: profile.zone_id,
            profile_id: { [Op.ne]: profile.profile_id },
            is_active: true,
            is_deleted: false
          }
        });
        if (activeZoneProfile) {
          throw createHttpError(
            `Không thể kích hoạt lại vì phân khu này hiện đã có mẫu cấu hình chuẩn '${activeZoneProfile.profile_name}' đang hoạt động. Vui lòng ngừng sử dụng cấu hình đó trước.`,
            409
          );
        }
      }

      profile.is_active = nextActive;
      await profile.save();
      console.info(`[HardwareProfile] Toggled profile '${profile.profile_name}' (ID: ${profile.profile_id}) -> is_active=${profile.is_active}`);
      return profile;
    } catch (error) {
      handleServiceError('toggleHardwareSpec', error);
    }
  }
}

module.exports = HardwareProfileService;
