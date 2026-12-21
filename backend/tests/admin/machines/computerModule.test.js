const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../../src/models');
const { ComputerService } = require('../../../src/services/computerService');
const { ComputerStatus, SessionType } = require('../../../src/constants/enums');

/**
 * ==============================================================================
 * MA TRẬN TEST CASE CHO MODULE QUẢN LÝ DANH SÁCH MÁY TRẠM (MACHINE FLEET UNIT TESTS)
 * Đạt chuẩn:
 * 1. Test Model domain logic (Computer model methods)
 * 2. Test ComputerService CRUD, auto ID/IP/MAC allocation
 * 3. Test Validation & Edge cases (IPv4, MAC, duplicate names, non-existent zones)
 * 4. Test Concurrency protection & ComputerStatusLog recording
 * ==============================================================================
 */

// ------------------------------------------------------------------------------
// 1. MODEL COMPUTER - DOMAIN METHODS & STATE TRANSITIONS
// ------------------------------------------------------------------------------
test('[Unit TC-01] [Model] Computer Model - Kiểm tra các phương thức nghiệp vụ domain & trạng thái', async () => {
  const computer = db.Computer.build({
    computer_id: 999,
    computer_name: 'PC-TEST-999',
    ip_address: '192.168.1.99',
    mac_address: 'AA:BB:CC:DD:EE:FF',
    status: ComputerStatus.OFFLINE,
    zone_id: 1,
    is_remote_enabled: false
  });

  computer.save = async function () { return this; };

  // Lock
  await computer.lock();
  assert.strictEqual(computer.status, ComputerStatus.LOCKED, 'Trạng thái phải chuyển thành LOCKED');

  // Unlock
  await computer.unlock();
  assert.strictEqual(computer.status, ComputerStatus.OFFLINE, 'Trạng thái mở khóa phải về OFFLINE');

  // Maintenance
  await computer.setMaintenance();
  assert.strictEqual(computer.status, ComputerStatus.MAINTENANCE, 'Trạng thái bảo trì phải là MAINTENANCE');

  // Remove maintenance
  await computer.removeMaintenance();
  assert.strictEqual(computer.status, ComputerStatus.OFFLINE, 'Hết bảo trì phải về OFFLINE');

  // Pause & Resume
  await computer.pause();
  assert.strictEqual(computer.status, ComputerStatus.PAUSE, 'Tạm dừng phải là PAUSE');
  await computer.resume();
  assert.strictEqual(computer.status, ComputerStatus.IN_USE, 'Tiếp tục phải là IN_USE');

  // isAvailable check
  assert.strictEqual(computer.isAvailable(), false, 'Đang IN_USE thì không khả dụng');
  computer.status = ComputerStatus.OFFLINE;
  assert.strictEqual(computer.isAvailable(), true, 'OFFLINE thì khả dụng');
});

// ------------------------------------------------------------------------------
// 2. COMPUTERSERVICE - AUTO PROVISIONING & ALLOCATION LOGIC
// ------------------------------------------------------------------------------
test('[Unit TC-02] [Service] createComputer - Tự động cấp phát Mã máy, IP mạng và MAC khi để trống', async () => {
  let createdPayload = null;
  const mockModels = {
    Computer: {
      findOne: async () => null,
      create: async (data) => {
        createdPayload = { ...data, computer_id: 42, save: async () => {} };
        return createdPayload;
      }
    },
    ComputerZone: {
      findByPk: async () => ({ zone_id: 1, zone_name: 'Zone Standard' })
    },
    sequelize: {
      transaction: async (cb) => cb({})
    }
  };

  const service = new ComputerService(mockModels);
  const result = await service.createComputer({
    zone_id: 1,
    status: ComputerStatus.OFFLINE,
    is_remote_enabled: false
  });

  assert.ok(result, 'Phải tạo thành công máy trạm');
  assert.strictEqual(result.computer_name, 'PC-042', 'Tự động cấp phát tên PC-042');
  assert.strictEqual(result.ip_address, '192.168.1.43', 'Tự động cấp phát IP 192.168.1.43');
  assert.ok(result.mac_address.startsWith('F4:D4:88:5A:'), 'Tự động sinh MAC hợp lệ');
  assert.match(result.mac_address, /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/, 'MAC tự động sinh phải đúng định dạng (12 ký tự hex)');
});

// ------------------------------------------------------------------------------
// 3. COMPUTERSERVICE - VALIDATION & ERROR HANDLING
// ------------------------------------------------------------------------------
test('[Unit TC-03] [Validation] createComputer - Kiểm tra định dạng IPv4 không hợp lệ', async () => {
  const service = new ComputerService(db);
  await assert.rejects(
    async () => {
      await service.createComputer({
        computer_name: 'PC-ERR-01',
        ip_address: '999.888.777.666',
        zone_id: 1
      });
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /IPv4/);
      return true;
    }
  );
});

test('[Unit TC-04] [Validation] createComputer - Kiểm tra định dạng MAC không hợp lệ', async () => {
  const service = new ComputerService(db);
  await assert.rejects(
    async () => {
      await service.createComputer({
        computer_name: 'PC-ERR-02',
        ip_address: '192.168.1.50',
        mac_address: 'INVALID-MAC-FORMAT',
        zone_id: 1
      });
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /MAC/);
      return true;
    }
  );
});

test('[Unit TC-05] [Validation] createComputer - Trùng tên máy trạm đã có', async () => {
  const mockModels = {
    Computer: {
      findOne: async ({ where }) => {
        if (where.computer_name === 'PC-EXISTING') {
          return { computer_id: 1, computer_name: 'PC-EXISTING' };
        }
        return null;
      }
    },
    ComputerZone: {
      findByPk: async () => ({ zone_id: 1 })
    }
  };

  const service = new ComputerService(mockModels);
  await assert.rejects(
    async () => {
      await service.createComputer({
        computer_name: 'PC-EXISTING',
        zone_id: 1
      });
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /Tên máy trạm.*đã tồn tại/);
      return true;
    }
  );
});

test('[Unit TC-06] [Validation] createComputer - Trùng địa chỉ IP đã gán cho máy khác', async () => {
  const mockModels = {
    Computer: {
      findOne: async ({ where }) => {
        if (where.ip_address === '192.168.1.100') {
          return { computer_id: 2, ip_address: '192.168.1.100' };
        }
        return null;
      }
    },
    ComputerZone: {
      findByPk: async () => ({ zone_id: 1 })
    }
  };

  const service = new ComputerService(mockModels);
  await assert.rejects(
    async () => {
      await service.createComputer({
        computer_name: 'PC-NEW-IP',
        ip_address: '192.168.1.100',
        zone_id: 1
      });
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /Địa chỉ IP.*đã được gán/);
      return true;
    }
  );
});

test('[Unit TC-07] [Validation] createComputer - Phân khu không tồn tại', async () => {
  const mockModels = {
    Computer: {
      findOne: async () => null
    },
    ComputerZone: {
      findByPk: async () => null // Không tìm thấy phân khu
    }
  };

  const service = new ComputerService(mockModels);
  await assert.rejects(
    async () => {
      await service.createComputer({
        computer_name: 'PC-BAD-ZONE',
        zone_id: 99999
      });
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /Phân khu máy trạm không tồn tại/);
      return true;
    }
  );
});

// ------------------------------------------------------------------------------
// 4. COMPUTERSERVICE - UPDATE & COMPUTER STATUS LOG RECORDING
// ------------------------------------------------------------------------------
test('[Unit TC-08] [Service] updateComputer - Cập nhật trạng thái và ghi ComputerStatusLog', async () => {
  let loggedStatus = null;
  const mockComputer = {
    computer_id: 10,
    computer_name: 'PC-010',
    status: ComputerStatus.OFFLINE,
    save: async () => {}
  };

  const mockModels = {
    Computer: {
      findByPk: async () => mockComputer,
      findOne: async () => null
    },
    ComputerZone: {
      findByPk: async () => ({ zone_id: 1 })
    },
    ComputerStatusLog: {
      create: async (data) => {
        loggedStatus = data;
        return data;
      }
    },
    sequelize: {
      transaction: async () => ({
        commit: async () => {},
        rollback: async () => {}
      })
    }
  };

  const service = new ComputerService(mockModels);
  const result = await service.updateComputer(10, { status: ComputerStatus.ONLINE });

  assert.strictEqual(result.status, ComputerStatus.ONLINE, 'Trạng thái máy phải đổi sang ONLINE');
  assert.ok(loggedStatus, 'Phải có bản ghi ComputerStatusLog được tạo');
  assert.strictEqual(loggedStatus.computer_id, 10);
  assert.strictEqual(loggedStatus.status, ComputerStatus.ONLINE);
  assert.strictEqual(loggedStatus.session_type, SessionType.SYSTEM);
});

// ------------------------------------------------------------------------------
// 5. COMPUTERSERVICE - DELETE INTEGRITY & GUARD
// ------------------------------------------------------------------------------
test('[Unit TC-09] [Service] deleteComputer - Chặn xóa máy trạm đang có phiên chơi IN_USE', async () => {
  const mockModels = {
    Computer: {
      findByPk: async () => ({
        computer_id: 5,
        status: ComputerStatus.IN_USE
      })
    }
  };

  const service = new ComputerService(mockModels);
  await assert.rejects(
    async () => {
      await service.deleteComputer(5);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /Không thể xóa máy trạm đang có phiên sử dụng/);
      return true;
    }
  );
});

test('[Unit TC-10] [Service] deleteComputer - Xóa mềm thành công máy trạm OFFLINE', async () => {
  let computerSoftDeleted = false;

  const mockModels = {
    Computer: {
      findByPk: async () => ({
        computer_id: 8,
        status: ComputerStatus.OFFLINE,
        softDelete: async () => { computerSoftDeleted = true; },
        save: async () => { computerSoftDeleted = true; }
      })
    }
  };

  const service = new ComputerService(mockModels);
  const success = await service.deleteComputer(8);

  assert.strictEqual(success, true);
  assert.strictEqual(computerSoftDeleted, true, 'Máy trạm phải được xóa mềm');
});

test('[Unit TC-11] [Capacity Guard] createComputer - Chặn tạo máy khi phân khu đạt giới hạn sức chứa', async () => {
  const mockModels = {
    ComputerZone: {
      findByPk: async () => ({
        zone_id: 2,
        zone_name: 'Zone VIP',
        max_capacity: 10
      })
    },
    Computer: {
      count: async () => 10,
      findOne: async () => null
    }
  };

  const service = new ComputerService(mockModels);
  await assert.rejects(
    async () => {
      await service.createComputer({
        computer_name: 'PC-VIP-11',
        zone_id: 2
      });
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.strictEqual(err.code, 'ZONE_CAPACITY_EXCEEDED');
      assert.match(err.message, /đã đạt giới hạn sức chứa/);
      return true;
    }
  );
});

test('[Unit TC-12] [Zone CRUD] createZone & deleteZone - Kiểm tra tính toàn vẹn và chặn xóa khi còn máy', async () => {
  let zoneSoftDeleted = false;
  const mockModels = {
    ComputerZone: {
      create: async (data) => ({
        zone_id: 10,
        ...data
      }),
      findByPk: async (id) => ({
        zone_id: id,
        zone_name: 'Zone Esports',
        is_deleted: false,
        softDelete: async () => { zoneSoftDeleted = true; },
        destroy: async () => { zoneSoftDeleted = true; }
      }),
      findOne: async () => ({
        zone_id: 10,
        zone_name: 'Zone Esports',
        is_deleted: false,
        softDelete: async () => { zoneSoftDeleted = true; },
        destroy: async () => { zoneSoftDeleted = true; }
      })
    },
    ZonePricingPlan: {
      bulkCreate: async () => true,
      destroy: async () => true
    },
    Computer: {
      count: async ({ where }) => {
        if (where && where.status === 'IN_USE') return 0;
        return where && where.zone_id === 10 ? 3 : 0;
      }
    }
  };

  const service = new ComputerService(mockModels);

  // 1. Bước 1 — Chặn xóa phân khu khi đang có 3 máy
  await assert.rejects(
    async () => {
      await service.deleteZone(10);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /Không thể xóa phân khu vì đang có 3 máy trạm/);
      return true;
    }
  );

  // 2. Bước 2 — Chặn xóa khi có máy trong khu vực đang được sử dụng (IN_USE)
  mockModels.Computer.count = async ({ where }) => {
    if (where && where.status === 'IN_USE') return 1;
    return 1;
  };
  await assert.rejects(
    async () => {
      await service.deleteZone(10);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /Không thể xóa phân khu vì đang có 1 máy trạm đang trong phiên sử dụng/);
      return true;
    }
  );

  // 3. Bước 3 — Thực thi xóa mềm thành công khi phân khu trống (0 máy)
  mockModels.Computer.count = async () => 0;
  const delSuccess = await service.deleteZone(10);
  assert.strictEqual(delSuccess, true);
  assert.strictEqual(zoneSoftDeleted, true);
});

test('[Unit TC-13] [Service] getAllMachinesOverview - Áp dụng isApplicable, fallback LOCAL cho REMOTE và giảm giá rank', async () => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const mockModels = {
    Computer: {
      findAll: async () => [
        {
          computer_id: 201,
          computer_name: 'PC-OV-1',
          ip_address: '10.0.2.1',
          mac_address: 'AA:BB:CC:DD:02:01',
          status: ComputerStatus.IN_USE,
          is_remote_enabled: true,
          ComputerZone: {
            zone_id: 3,
            zone_name: 'Cloud Zone',
            PricingPlans: [
              {
                pricing_plan_id: 1,
                priority: 10,
                price_per_hour: 1000,
                apply_date: todayStr,
                isApplicable: (type) => type === 'LOCAL'
              },
              {
                pricing_plan_id: 2,
                priority: 20,
                price_per_hour: 500,
                apply_date: '2020-01-01',
                isApplicable: () => false
              }
            ]
          },
          rentalSessions: [
            {
              rental_session_id: 1,
              started_at: new Date(),
              member_id: 5,
              remotePairings: [{ id: 1, status: 'PAIRED' }],
              member: {
                member_id: 5,
                real_balance: 900,
                bonus_balance: 0,
                MembershipRank: { discount_percent: 10 },
                userInfo: { username: 'tester' }
              },
              comboTime: null
            }
          ]
        },
        {
          computer_id: 202,
          computer_name: 'PC-OV-2',
          ip_address: '10.0.2.2',
          mac_address: 'AA:BB:CC:DD:02:02',
          status: ComputerStatus.ONLINE,
          is_remote_enabled: false,
          ComputerZone: {
            zone_id: 1,
            zone_name: 'Standard',
            PricingPlans: [
              {
                pricing_plan_id: 3,
                priority: 1,
                price_per_hour: 1000,
                isApplicable: () => false
              }
            ]
          },
          rentalSessions: []
        }
      ]
    },
    ComputerZone: {},
    PricingPlan: {},
    RentalSession: {},
    Member: {},
    User: {},
    ComboTime: {}
  };

  const service = new ComputerService(mockModels);
  const overview = await service.getComputerOverview();
  assert.strictEqual(overview.length, 2);
  assert.strictEqual(overview[0].hourlyRate, 1000);
  assert.strictEqual(overview[0].remainingMinutes, 54);
  assert.strictEqual(overview[1].hourlyRate, null);
  assert.strictEqual(overview[1].remainingMinutes, null);
});
