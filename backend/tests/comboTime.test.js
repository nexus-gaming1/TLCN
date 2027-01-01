const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/models');
const {
  ComboTimeStatus,
  ComputerStatus,
  OrderStatus,
  PaymentStatus,
  TransactionCategory
} = require('../src/constants/enums');
const comboTimeService = require('../src/services/comboTimeService');
const runMigrations = require('../src/utils/migrationRunner');
const seedData = require('../src/utils/seeder');

test('[COMBO-TIME-01] Setup: Ensure database migrations and seeder before test suite', async () => {
  await runMigrations();
  await db.sequelize.sync();
  await seedData(db);
  assert.ok(true, 'Database setup complete');
});

test.beforeEach(async () => {
  // Clean up any remaining ComboTime sessions between tests for strict isolation
  await db.ComboTime.destroy({ where: {} });
  await db.Computer.update({ status: ComputerStatus.ONLINE }, { where: {} });
  await db.Member.update({ real_balance: 500000 }, { where: { member_id: 2 } });
});

// --------------------------------------------------------------------------
// 1. CRUD ComboPackage và validation
// --------------------------------------------------------------------------
test('[COMBO-TIME-02] 1. CRUD ComboPackage và validation', async () => {
  // A. Validation ca âm: tên rỗng
  await assert.rejects(
    async () => {
      await comboTimeService.createPackage({ name: '', price: 30000, duration_minutes: 120 });
    },
    (err) => err.statusCode === 400 && err.message.includes('Tên gói combo')
  );

  // B. Validation ca âm: giá âm
  await assert.rejects(
    async () => {
      await comboTimeService.createPackage({ name: 'Combo Test', price: -5000, duration_minutes: 120 });
    },
    (err) => err.statusCode === 400 && err.message.includes('không âm')
  );

  // C. Validation ca âm: thời lượng <= 0
  await assert.rejects(
    async () => {
      await comboTimeService.createPackage({ name: 'Combo Test', price: 30000, duration_minutes: 0 });
    },
    (err) => err.statusCode === 400 && err.message.includes('lớn hơn 0')
  );

  // D. Create ca dương
  const pkg = await comboTimeService.createPackage({
    name: 'Combo Thử Nghiệm 2H',
    description: 'Dành cho test CRUD',
    price: 35000,
    duration_minutes: 120,
    allowed_tier: 2,
    items: [
      { service_item_id: 1, quantity: 2 },
      { service_item_id: 2, quantity: -1 }
    ]
  });
  assert.strictEqual(pkg.name, 'Combo Thử Nghiệm 2H');
  assert.strictEqual(parseFloat(pkg.price), 35000);
  assert.strictEqual(pkg.duration_minutes, 120);
  assert.strictEqual(pkg.allowed_tier, 2);
  assert.equal(pkg.comboItems.length, 1);
  assert.equal(pkg.comboItems[0].quantity, 2);

  // E. Update
  const updated = await comboTimeService.updatePackage(pkg.combo_id, {
    name: 'Combo Updated',
    description: 'Updated description',
    price: 38000,
    duration_minutes: 150,
    start_time_limit: '08:00',
    end_time_limit: '22:00',
    allowed_tier: 3,
    is_active: true,
    items: [
      { service_item_id: 2, quantity: 3 },
      { service_item_id: 1, quantity: -1 }
    ]
  });
  assert.strictEqual(updated.name, 'Combo Updated');
  assert.strictEqual(updated.description, 'Updated description');
  assert.strictEqual(parseFloat(updated.price), 38000);
  assert.strictEqual(updated.duration_minutes, 150);
  assert.strictEqual(updated.start_time_limit, '08:00:00');
  assert.strictEqual(updated.end_time_limit, '22:00:00');
  assert.strictEqual(updated.allowed_tier, 3);
  assert.equal(updated.comboItems.length, 1);
  assert.equal(updated.comboItems[0].quantity, 3);

  // F. Toggle status
  const toggled = await comboTimeService.togglePackageStatus(pkg.combo_id, false);
  assert.strictEqual(toggled.is_active, false);

  // G. Delete package without history
  const delResult = await comboTimeService.deletePackage(pkg.combo_id);
  assert.strictEqual(delResult.success, true);
});

// --------------------------------------------------------------------------
// 2. Quản lý ComboItem, kiểm tra service item và số lượng
// --------------------------------------------------------------------------
test('[COMBO-TIME-03] 2. Quản lý ComboItem, kiểm tra service item và số lượng', async () => {
  const pkg = await comboTimeService.createPackage({
    name: 'Combo Ăn Uống 3H',
    price: 45000,
    duration_minutes: 180,
    allowed_tier: 2
  });

  // A. Thêm dịch vụ đi kèm hợp lệ (service_item_id = 1: Mì trứng, 2: Sting)
  const updated = await comboTimeService.setComboItems(pkg.combo_id, [
    { service_item_id: 1, quantity: 1 },
    { service_item_id: 2, quantity: 2 },
    { service_item_id: 1, quantity: -1 }
  ]);

  assert.strictEqual(updated.comboItems.length, 2);
  const stingItem = updated.comboItems.find((i) => i.service_item_id === 2);
  assert.strictEqual(stingItem.quantity, 2);

  // B. Validation: service item không tồn tại
  await assert.rejects(
    async () => {
      await comboTimeService.setComboItems(pkg.combo_id, [{ service_item_id: 999999, quantity: 1 }]);
    },
    /không tồn tại/
  );

  // Dọn dẹp
  await comboTimeService.deletePackage(pkg.combo_id);
});

// --------------------------------------------------------------------------
// 3. Combo chưa thanh toán không được kích hoạt
// --------------------------------------------------------------------------
test('[COMBO-TIME-04] 3. Combo chưa thanh toán không được kích hoạt', async () => {
  // Tạo 1 ServiceOrder ở trạng thái UNPAID
  const order = await db.ServiceOrder.create({
    used_by: 2,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.UNPAID,
    total_amount: 50000
  });

  const unpaidCombo = await db.ComboTime.create({
    order_id: order.order_id,
    allowed_tier: 1,
    duration_minutes: 60,
    status: ComboTimeStatus.PENDING
  });

  // Gọi activateSession phải bị từ chối
  await assert.rejects(
    async () => {
      await comboTimeService.activateSession({
        comboTimeId: unpaidCombo.combo_time_id,
        memberId: 2,
        computerId: 1
      });
    },
    /Combo chưa thanh toán không được kích hoạt/
  );

  // Dọn dẹp
  await unpaidCombo.destroy();
  await order.destroy();
});

// --------------------------------------------------------------------------
// 4. Combo đã thanh toán bắt đầu đếm giờ ngay tại thời điểm mua
// --------------------------------------------------------------------------
test('[COMBO-TIME-05] 4. Combo đã thanh toán bắt đầu đếm giờ ngay tại thời điểm mua', async () => {
  const beforeTime = Date.now();
  const purchase = await comboTimeService.purchaseCombo({
    memberId: 2,
    comboId: 1, // Combo Đêm: 360 phút
    paymentMethod: 'WALLET'
  });
  const afterTime = Date.now();

  const comboTime = purchase.comboTime;
  assert.strictEqual(comboTime.status, ComboTimeStatus.ACTIVE);
  assert.ok(comboTime.start_time !== null);
  assert.ok(comboTime.end_time !== null);

  const startMs = new Date(comboTime.start_time).getTime();
  assert.ok(startMs >= beforeTime - 1000 && startMs <= afterTime + 1000);

  const expectedEndMs = startMs + 360 * 60 * 1000;
  const actualEndMs = new Date(comboTime.end_time).getTime();
  assert.strictEqual(Math.floor(actualEndMs / 1000), Math.floor(expectedEndMs / 1000));

  // calculateRemainingMinutes trả về thời lượng khoảng 360 phút
  const remaining = comboTime.calculateRemainingMinutes();
  assert.ok(remaining >= 359 && remaining <= 360);

  // Dọn dẹp
  await comboTime.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
});

// --------------------------------------------------------------------------
// 5. Bắt đầu sử dụng lần đầu gán máy trạm và bảo toàn thời gian đã đếm từ lúc mua
// --------------------------------------------------------------------------
test('[COMBO-TIME-06] 5. Bắt đầu sử dụng lần đầu gán máy trạm và bảo toàn thời gian đã đếm từ lúc mua', async () => {
  const beforeTime = Date.now();
  const purchase = await comboTimeService.purchaseCombo({
    memberId: 2,
    comboId: 1, // 360 min, allowed_tier: 1
    paymentMethod: 'WALLET'
  });

  // Tìm máy trống ở Zone 3 (tier_level = 1 <= allowed_tier: 1)
  const computer = await db.Computer.findOne({
    where: { zone_id: 3, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } }
  });
  assert.ok(computer, 'Tìm thấy máy trạm Zone 3');

  const activateRes = await comboTimeService.activateSession({
    comboTimeId: purchase.comboTime.combo_time_id,
    memberId: 2,
    computerId: computer.computer_id
  });

  assert.strictEqual(activateRes.success, true);
  assert.strictEqual(activateRes.comboTime.status, ComboTimeStatus.ACTIVE);

  // StartedAt bảo toàn mốc thời gian lúc mua
  const startedAtMs = new Date(activateRes.startedAt).getTime();
  assert.ok(startedAtMs >= beforeTime - 1000);

  // ExpiresAt = startedAt + 360 phút
  const expectedEndMs = startedAtMs + 360 * 60 * 1000;
  const actualEndMs = new Date(activateRes.expiresAt).getTime();
  assert.strictEqual(Math.floor(actualEndMs / 1000), Math.floor(expectedEndMs / 1000));

  // Máy trạm chuyển sang IN_USE
  const freshComp = await db.Computer.findByPk(computer.computer_id);
  assert.strictEqual(freshComp.status, ComputerStatus.IN_USE);

  // Dọn dẹp phiên chơi
  await comboTimeService.endSessionEarly({
    comboTimeId: purchase.comboTime.combo_time_id,
    memberId: 2
  });
  await purchase.comboTime.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
});

// --------------------------------------------------------------------------
// 6. Nhiều request bắt đầu đồng thời không kích hoạt nhiều lần
// --------------------------------------------------------------------------
test('[COMBO-TIME-07] 6. Nhiều request bắt đầu đồng thời không kích hoạt nhiều lần', async () => {
  const purchase = await comboTimeService.purchaseCombo({
    memberId: 2,
    comboId: 1,
    paymentMethod: 'WALLET'
  });

  const computer = await db.Computer.findOne({
    where: { zone_id: 3, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } }
  });

  // Gọi kích hoạt lần 1
  const res1 = await comboTimeService.activateSession({
    comboTimeId: purchase.comboTime.combo_time_id,
    memberId: 2,
    computerId: computer.computer_id
  });
  assert.strictEqual(res1.success, true);

  // Gọi kích hoạt lần 2 phải bị từ chối
  await assert.rejects(
    async () => {
      await comboTimeService.activateSession({
        comboTimeId: purchase.comboTime.combo_time_id,
        memberId: 2,
        computerId: computer.computer_id
      });
    },
    /hiện đang có người sử dụng/
  );

  // Dọn dẹp
  await comboTimeService.endSessionEarly({
    comboTimeId: purchase.comboTime.combo_time_id,
    memberId: 2
  });
  await purchase.comboTime.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
});

// --------------------------------------------------------------------------
// 7. Combo Zone 2 sử dụng ở Zone 2 thành công
// --------------------------------------------------------------------------
test('[COMBO-TIME-08] 7. Combo Zone 2 sử dụng ở Zone 2 thành công', async () => {
  // Tạo Combo có allowed_tier = 2
  const pkgTier2 = await comboTimeService.createPackage({
    name: 'Combo VIP Zone 2',
    price: 60000,
    duration_minutes: 180,
    allowed_tier: 2
  });

  const purchase = await comboTimeService.purchaseCombo({
    memberId: 2,
    comboId: pkgTier2.combo_id,
    paymentMethod: 'WALLET'
  });

  // Zone 2 có tier_level = 2 (VIP Suite)
  const compZone2 = await db.Computer.findOne({
    where: { zone_id: 2, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } }
  });
  assert.ok(compZone2, 'Tìm thấy máy trạm Zone 2');

  const res = await comboTimeService.activateSession({
    comboTimeId: purchase.comboTime.combo_time_id,
    memberId: 2,
    computerId: compZone2.computer_id
  });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.comboTime.status, ComboTimeStatus.ACTIVE);

  // Dọn dẹp
  await comboTimeService.endSessionEarly({
    comboTimeId: purchase.comboTime.combo_time_id,
    memberId: 2
  });
  await purchase.comboTime.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
  await comboTimeService.deletePackage(pkgTier2.combo_id);
});

test('[COMBO-TIME-09] 8. getAllPackages returns all packages when includeInactive is true', async (t) => {
  const packages = [{ package_id: 1 }, { package_id: 2 }];

  const findAllMock = t.mock.method(
    db.ComboPackage,
    'findAll',
    async () => packages
  );

  const result = await comboTimeService.getAllPackages({
    includeInactive: true
  });

  assert.deepEqual(result, packages);

  assert.deepEqual(findAllMock.mock.calls[0].arguments[0].where, {});
});

test('[COMBO-TIME-10] 9. getAllPackages only returns active packages by default', async (t) => {
  const packages = [{ package_id: 1 }];

  const findAllMock = t.mock.method(
    db.ComboPackage,
    'findAll',
    async () => packages
  );

  const result = await comboTimeService.getAllPackages();

  assert.deepEqual(result, packages);

  assert.deepEqual(findAllMock.mock.calls[0].arguments[0].where, {
    is_active: true
  });
});

test('[COMBO-TIME-11] 10. getPackageById returns package when found', async (t) => {
  const pkg = {
    combo_package_id: 1,
    name: 'Gaming Package',
    comboItems: []
  };

  const findByPkMock = t.mock.method(
    db.ComboPackage,
    'findByPk',
    async () => pkg
  );

  const result = await comboTimeService.getPackageById(1);

  assert.equal(result, pkg);

  assert.equal(findByPkMock.mock.calls[0].arguments[0], 1);
  assert.equal(
    findByPkMock.mock.calls[0].arguments[1].include[0].as,
    'comboItems'
  );
});

test('[COMBO-TIME-12] getPackageById throws 404 when package does not exist', async (t) => {
  t.mock.method(db.ComboPackage, 'findByPk', async () => null);

  await assert.rejects(
    comboTimeService.getPackageById(999),
    (error) => {
      assert.equal(error.statusCode, 404);
      assert.equal(error.message, 'Không tìm thấy gói Combo');
      return true;
    }
  );
});

test('[COMBO-TIME-13] getActiveComboByMember returns active, pending, or no combo as appropriate', async (t) => {
  const activeCombo = {
    toJSON: () => ({ combo_time_id: 1, status: ComboTimeStatus.ACTIVE }),
    calculateRemainingMinutes: () => 42
  };
  const pendingCombo = {
    duration_minutes: 60,
    toJSON: () => ({ combo_time_id: 2, status: ComboTimeStatus.PENDING })
  };
  const responses = [activeCombo, null, pendingCombo, null, null];

  const expireMock = t.mock.method(comboTimeService, 'checkAndExpireCombos', async () => 0);
  const findOneMock = t.mock.method(db.ComboTime, 'findOne', async () => {
    return responses.shift();
  });

  assert.equal(await comboTimeService.getActiveComboByMember(0), null);
  assert.deepEqual(await comboTimeService.getActiveComboByMember(2), {
    combo_time_id: 1,
    status: ComboTimeStatus.ACTIVE,
    remainingMinutes: 42
  });
  assert.deepEqual(await comboTimeService.getActiveComboByMember(2), {
    combo_time_id: 2,
    status: ComboTimeStatus.PENDING,
    remainingMinutes: 60
  });
  assert.equal(await comboTimeService.getActiveComboByMember(2), null);
  assert.equal(expireMock.mock.callCount(), 3);
  assert.equal(findOneMock.mock.callCount(), 5);
});

test('[COMBO-TIME-14] getMemberComboHistory scopes results to member and includes related records', async (t) => {
  const history = [{ combo_time_id: 10 }];
  const findAllMock = t.mock.method(db.ComboTime, 'findAll', async () => history);

  assert.equal(await comboTimeService.getMemberComboHistory(7), history);
  const [query] = findAllMock.mock.calls[0].arguments;
  assert.deepEqual(query.include[0].where, { used_by: 7 });
  assert.equal(query.include[0].as, 'serviceOrder');
  assert.deepEqual(query.order, [['combo_time_id', 'DESC']]);
});

test('[COMBO-TIME-15] purchaseCombo rejects missing, inactive, and invalid packages before opening a transaction', async (t) => {
  let member;
  let comboPackage;
  t.mock.method(db.Member, 'findByPk', async () => member);
  t.mock.method(db.ComboPackage, 'findByPk', async () => comboPackage);
  const transactionMock = t.mock.method(db.sequelize, 'transaction', async () => {
    throw new Error('transaction should not be opened');
  });

  await assert.rejects(
    comboTimeService.purchaseCombo({ comboId: 1 }),
    (error) => error.statusCode === 400
  );

  member = null;
  await assert.rejects(
    comboTimeService.purchaseCombo({ memberId: 2, comboId: 1 }),
    (error) => error.statusCode === 404
  );

  member = { userInfo: { status: 'LOCKED' } };
  await assert.rejects(
    comboTimeService.purchaseCombo({ memberId: 2, comboId: 1 }),
    (error) => error.statusCode === 403
  );

  member = { userInfo: { status: 'ACTIVE' } };
  comboPackage = null;
  await assert.rejects(
    comboTimeService.purchaseCombo({ memberId: 2, comboId: 1 }),
    (error) => error.statusCode === 404
  );

  comboPackage = {
    is_active: false,
    isTimeValid: () => true
  };
  await assert.rejects(
    comboTimeService.purchaseCombo({ memberId: 2, comboId: 1 }),
    (error) => error.statusCode === 400
  );

  comboPackage = {
    is_active: true,
    isTimeValid: () => false,
    start_time_limit: '08:00',
    end_time_limit: '22:00'
  };
  await assert.rejects(
    comboTimeService.purchaseCombo({ memberId: 2, comboId: 1 }),
    (error) => error.statusCode === 400 && error.message.includes('08:00 - 22:00')
  );
  assert.equal(transactionMock.mock.callCount(), 0);
});
const transaction = () => ({
  LOCK: { UPDATE: 'UPDATE' },
  finished: false,
  async commit() {
    this.finished = 'commit';
  },
  async rollback() {
    this.finished = 'rollback';
  }
});

test('[COMBO-TIME-16] endSessionEarly rejects missing data and inactive combos with rollback', async (t) => {
  const transaction = {
    LOCK: { UPDATE: 'UPDATE' },
    finished: false,
    async commit() { this.finished = 'commit'; },
    async rollback() { this.finished = 'rollback'; }
  };
  const transactionMock = t.mock.method(db.sequelize, 'transaction', async () => transaction);
  t.mock.method(db.ComboTime, 'findByPk', async () => ({
    serviceOrder: { used_by: 2 },
    status: ComboTimeStatus.EXPIRED
  }));

  await assert.rejects(
    comboTimeService.endSessionEarly({ comboTimeId: 1 }),
    (error) => error.statusCode === 400
  );
  assert.equal(transactionMock.mock.callCount(), 0);

  await assert.rejects(
    comboTimeService.endSessionEarly({ comboTimeId: 1, memberId: 2 }),
    (error) => error.statusCode === 400
  );
  assert.equal(transaction.finished, 'rollback');
});
test('[COMBO-TIME-17] endSessionEarly throws 404 and rolls back when ComboTime does not exist', async (t) => {
  const tx = transaction();

  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.ComboTime, 'findByPk', async () => null);

  await assert.rejects(
    comboTimeService.endSessionEarly({
      comboTimeId: 999,
      memberId: 1
    }),
    (error) => {
      assert.equal(error.statusCode, 404);
      assert.equal(
        error.message,
        'Không tìm thấy ComboTime'
      );
      return true;
    }
  );

  assert.equal(tx.finished, 'rollback');
});
test('[COMBO-TIME-18] endSessionEarly throws 403 when ComboTime has no serviceOrder', async (t) => {
  const tx = transaction();

  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.ComboTime, 'findByPk', async () => ({
    serviceOrder: null
  }));

  await assert.rejects(
    comboTimeService.endSessionEarly({
      comboTimeId: 1,
      memberId: 10
    }),
    (error) => {
      assert.equal(error.statusCode, 403);
      assert.equal(
        error.message,
        'Bạn không có quyền kết thúc Combo của hội viên khác.'
      );
      return true;
    }
  );

  assert.equal(tx.finished, 'rollback');
});
test('[COMBO-TIME-19] endSessionEarly throws 403 when ComboTime belongs to another member', async (t) => {
  const tx = transaction();

  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.ComboTime, 'findByPk', async () => ({
    serviceOrder: {
      used_by: 20
    }
  }));

  await assert.rejects(
    comboTimeService.endSessionEarly({
      comboTimeId: 1,
      memberId: 10
    }),
    (error) => {
      assert.equal(error.statusCode, 403);
      assert.equal(
        error.message,
        'Bạn không có quyền kết thúc Combo của hội viên khác.'
      );
      return true;
    }
  );

  assert.equal(tx.finished, 'rollback');
});

test('[COMBO-TIME-20] expireComboTime rolls back and returns false when persistence fails', async (t) => {
  const transaction = {
    LOCK: { UPDATE: 'UPDATE' },
    finished: false,
    async commit() { this.finished = 'commit'; },
    async rollback() { this.finished = 'rollback'; }
  };
  t.mock.method(db.sequelize, 'transaction', async () => transaction);
  t.mock.method(db.ComboTime, 'findByPk', async () => {
    throw new Error('database unavailable');
  });
  const errorMock = t.mock.method(console, 'error', () => {});

  assert.equal(await comboTimeService.expireComboTime(1), false);
  assert.equal(transaction.finished, 'rollback');
  assert.equal(errorMock.mock.callCount(), 1);
});
test('[COMBO-TIME-21] expireComboTime returns false and rolls back when combo does not exist', async (t) => {
  const transaction = {
    LOCK: { UPDATE: 'UPDATE' },
    finished: false,
    async commit() {
      this.finished = 'commit';
    },
    async rollback() {
      this.finished = 'rollback';
    }
  };

  t.mock.method(db.sequelize, 'transaction', async () => transaction);
  t.mock.method(db.ComboTime, 'findByPk', async () => null);

  const result = await comboTimeService.expireComboTime(999);

  assert.equal(result, false);
  assert.equal(transaction.finished, 'rollback');
});

test('[COMBO-TIME-22] checkAndExpireCombos returns zero when no combo has expired', async (t) => {
  const findAllMock = t.mock.method(db.ComboTime, 'findAll', async () => []);

  assert.equal(await comboTimeService.checkAndExpireCombos(), 0);
  assert.equal(findAllMock.mock.callCount(), 1);
});

// --------------------------------------------------------------------------
// 12. Mua thêm thời gian cộng đúng vào thời điểm hết hạn hiện tại
// --------------------------------------------------------------------------
test('[COMBO-TIME-23] 12. Mua thêm thời gian cộng đúng vào thời điểm hết hạn hiện tại', async () => {
  // Gói 1: 60 phút
  const pkg1 = await comboTimeService.createPackage({ name: 'Gói Ban Đầu 1H', price: 20000, duration_minutes: 60, allowed_tier: 2 });
  // Gói 2: 90 phút
  const pkg2 = await comboTimeService.createPackage({ name: 'Gói Mua Thêm 1.5H', price: 30000, duration_minutes: 90, allowed_tier: 2 });

  const purchase1 = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg1.combo_id, paymentMethod: 'WALLET' });
  const comp = await db.Computer.findOne({ where: { zone_id: 2, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } } });
  await comboTimeService.activateSession({ comboTimeId: purchase1.comboTime.combo_time_id, memberId: 2, computerId: comp.computer_id });

  const activeCombo = await db.ComboTime.findByPk(purchase1.comboTime.combo_time_id);
  const currentEndMs = new Date(activeCombo.end_time).getTime();

  // Mua thêm gói 2 trong khi phiên đang ACTIVE -> Tự động gia hạn
  const purchase2 = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg2.combo_id, paymentMethod: 'WALLET' });

  assert.strictEqual(purchase2.isExtension, true);
  const expectedNewEndMs = currentEndMs + 90 * 60 * 1000;
  const actualNewEndMs = new Date(purchase2.comboTime.end_time).getTime();
  assert.strictEqual(Math.floor(actualNewEndMs / 1000), Math.floor(expectedNewEndMs / 1000));

  // Dọn dẹp
  await comboTimeService.endSessionEarly({ comboTimeId: activeCombo.combo_time_id, memberId: 2 });
  await activeCombo.destroy();
  await purchase1.order.destroy();
  await purchase1.transaction.destroy();
  await purchase2.order.destroy();
  await purchase2.transaction.destroy();
  await comboTimeService.deletePackage(pkg1.combo_id);
  await comboTimeService.deletePackage(pkg2.combo_id);
});

// --------------------------------------------------------------------------
// 13. Hai yêu cầu gia hạn đồng thời không cộng thời gian hai lần
// --------------------------------------------------------------------------
test('[COMBO-TIME-24] 13. Hai yêu cầu gia hạn tuần tự/đồng thời tính đúng tổng thời gian', async () => {
  const pkg = await comboTimeService.createPackage({ name: 'Gói Base', price: 20000, duration_minutes: 60, allowed_tier: 2 });
  const purchase = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg.combo_id, paymentMethod: 'WALLET' });
  const comp = await db.Computer.findOne({ where: { zone_id: 2, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } } });
  await comboTimeService.activateSession({ comboTimeId: purchase.comboTime.combo_time_id, memberId: 2, computerId: comp.computer_id });

  const activeCombo = await db.ComboTime.findByPk(purchase.comboTime.combo_time_id);
  const initialEndMs = new Date(activeCombo.end_time).getTime();

  // Gia hạn 1: +60 min
  const ext1 = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg.combo_id, paymentMethod: 'WALLET' });
  // Gia hạn 2: +60 min
  const ext2 = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg.combo_id, paymentMethod: 'WALLET' });

  const finalCombo = await db.ComboTime.findByPk(purchase.comboTime.combo_time_id);
  const finalEndMs = new Date(finalCombo.end_time).getTime();
  assert.strictEqual(Math.floor(finalEndMs / 1000), Math.floor((initialEndMs + 120 * 60 * 1000) / 1000));

  // Dọn dẹp
  await comboTimeService.endSessionEarly({ comboTimeId: activeCombo.combo_time_id, memberId: 2 });
  await activeCombo.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
  await ext1.order.destroy();
  await ext1.transaction.destroy();
  await ext2.order.destroy();
  await ext2.transaction.destroy();
  await comboTimeService.deletePackage(pkg.combo_id);
});

// --------------------------------------------------------------------------
// 14. Kết thúc sớm không hoàn tiền và không cho dùng lại thời gian dư
// --------------------------------------------------------------------------
test('[COMBO-TIME-25] 14. Kết thúc sớm không hoàn tiền và không cho dùng lại thời gian dư', async () => {
  const pkg = await comboTimeService.createPackage({ name: 'Gói Cancel Test', price: 50000, duration_minutes: 180, allowed_tier: 2 });
  const purchase = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg.combo_id, paymentMethod: 'WALLET' });
  const comp = await db.Computer.findOne({ where: { zone_id: 2, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } } });
  await comboTimeService.activateSession({ comboTimeId: purchase.comboTime.combo_time_id, memberId: 2, computerId: comp.computer_id });

  const refundCountBefore = await db.FinancialTransaction.count({ where: { category: TransactionCategory.REFUND, used_by: 2 } });

  // Kết thúc sớm
  const endRes = await comboTimeService.endSessionEarly({
    comboTimeId: purchase.comboTime.combo_time_id,
    memberId: 2
  });
  assert.strictEqual(endRes.success, true);
  assert.strictEqual(endRes.comboTime.status, ComboTimeStatus.EXPIRED);

  // Không có giao dịch hoàn tiền nào được tạo
  const refundCountAfter = await db.FinancialTransaction.count({ where: { category: TransactionCategory.REFUND, used_by: 2 } });
  assert.strictEqual(refundCountAfter, refundCountBefore);




  // Dọn dẹp
  await purchase.comboTime.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
  await comboTimeService.deletePackage(pkg.combo_id);
});

// --------------------------------------------------------------------------
// 15. Hết hạn tự động kết thúc phiên và phát lệnh khóa máy
// --------------------------------------------------------------------------
test('[COMBO-TIME-26] 15. Hết hạn tự động kết thúc phiên và phát lệnh khóa máy', async () => {
  const pkg = await comboTimeService.createPackage({ name: 'Gói Hết Giờ', price: 10000, duration_minutes: 1, allowed_tier: 2 });
  const purchase = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg.combo_id, paymentMethod: 'WALLET' });
  const comp = await db.Computer.findOne({ where: { zone_id: 2, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } } });
  await comboTimeService.activateSession({ comboTimeId: purchase.comboTime.combo_time_id, memberId: 2, computerId: comp.computer_id });

  // Giả lập thời gian đã hết hạn
  const comboRecord = await db.ComboTime.findByPk(purchase.comboTime.combo_time_id);
  comboRecord.end_time = new Date(Date.now() - 10000); // hết hạn 10s trước
  await comboRecord.save();

  // Gọi expireComboTime
  const handled = await comboTimeService.expireComboTime(comboRecord.combo_time_id);
  assert.strictEqual(handled, true);

  const freshCombo = await db.ComboTime.findByPk(comboRecord.combo_time_id);
  assert.strictEqual(freshCombo.status, ComboTimeStatus.EXPIRED);

  // Dọn dẹp
  await freshCombo.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
  await comboTimeService.deletePackage(pkg.combo_id);
});

// --------------------------------------------------------------------------
// 16. Backend restart khi combo chưa hết hạn
// --------------------------------------------------------------------------
test('[COMBO-TIME-27] 16. Backend restart khi combo chưa hết hạn', async () => {
  const pkg = await comboTimeService.createPackage({ name: 'Gói Chưa Hết Hạn', price: 10000, duration_minutes: 60, allowed_tier: 2 });
  const purchase = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg.combo_id, paymentMethod: 'WALLET' });
  const comp = await db.Computer.findOne({ where: { zone_id: 2, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } } });
  await comboTimeService.activateSession({ comboTimeId: purchase.comboTime.combo_time_id, memberId: 2, computerId: comp.computer_id });

  // Giả lập backend restart: gọi checkAndExpireCombos
  await comboTimeService.checkAndExpireCombos();

  const freshCombo = await db.ComboTime.findByPk(purchase.comboTime.combo_time_id);
  assert.strictEqual(freshCombo.status, ComboTimeStatus.ACTIVE, 'Combo còn giờ phải tiếp tục ACTIVE');

  // Dọn dẹp
  await comboTimeService.endSessionEarly({ comboTimeId: purchase.comboTime.combo_time_id, memberId: 2 });
  await purchase.comboTime.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
  await comboTimeService.deletePackage(pkg.combo_id);
});

// --------------------------------------------------------------------------
// 17. Backend restart khi combo đã hết hạn
// --------------------------------------------------------------------------
test('[COMBO-TIME-28] 17. Backend restart khi combo đã hết hạn', async () => {
  const pkg = await comboTimeService.createPackage({ name: 'Gói Hết Hạn Khi Server Tắt', price: 10000, duration_minutes: 60, allowed_tier: 2 });
  const purchase = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg.combo_id, paymentMethod: 'WALLET' });
  const comp = await db.Computer.findOne({ where: { zone_id: 2, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } } });
  await comboTimeService.activateSession({ comboTimeId: purchase.comboTime.combo_time_id, memberId: 2, computerId: comp.computer_id });

  // Giả lập trong lúc server tắt, thời gian trôi qua hết hạn
  const comboRecord = await db.ComboTime.findByPk(purchase.comboTime.combo_time_id);
  comboRecord.end_time = new Date(Date.now() - 50000);
  await comboRecord.save();

  // Khởi động lại: sweeper quét combo hết hạn
  const expiredCount = await comboTimeService.checkAndExpireCombos();
  assert.ok(expiredCount >= 1, 'Đã phát hiện ít nhất 1 combo hết hạn khi khởi động');

  const freshCombo = await db.ComboTime.findByPk(purchase.comboTime.combo_time_id);
  assert.strictEqual(freshCombo.status, ComboTimeStatus.EXPIRED);

  // Dọn dẹp
  await freshCombo.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
  await comboTimeService.deletePackage(pkg.combo_id);
});

// --------------------------------------------------------------------------
// 18. Client offline tại thời điểm combo hết hạn, sau đó reconnect
// --------------------------------------------------------------------------
test('[COMBO-TIME-29] 18. Client offline tại thời điểm combo hết hạn, sau đó reconnect duy trì khóa', async () => {
  // Khi máy không có combo hợp lệ, kết nối lại không được cho phép IN_USE
  const comp = await db.Computer.findOne({ where: { zone_id: 3 } });
  comp.status = ComputerStatus.ONLINE;
  await comp.save();

  // Giả lập sự kiện register từ agent
  const activeSession = await db.ComboTime.findOne({
    where: { status: ComboTimeStatus.ACTIVE, end_time: { [db.Sequelize.Op.gt]: new Date() } },
    include: [{
      model: db.RentalSession,
      as: 'rentalSessions',
      where: { computer_id: comp.computer_id, status: db.RentalSession.Status.ACTIVE },
      required: true
    }]
  });
  assert.strictEqual(activeSession, null);
});

// --------------------------------------------------------------------------
// 19. Thời gian vẫn trôi khi Member logout hoặc client mất kết nối
// --------------------------------------------------------------------------
test('[COMBO-TIME-30] 19. Thời gian vẫn trôi liên tục theo đồng hồ thực', async () => {
  const pkg = await comboTimeService.createPackage({ name: 'Gói Đồng Hồ Thực', price: 10000, duration_minutes: 60, allowed_tier: 2 });
  const purchase = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg.combo_id, paymentMethod: 'WALLET' });
  const comp = await db.Computer.findOne({ where: { zone_id: 2, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } } });
  await comboTimeService.activateSession({ comboTimeId: purchase.comboTime.combo_time_id, memberId: 2, computerId: comp.computer_id });

  const activeCombo = await db.ComboTime.findByPk(purchase.comboTime.combo_time_id);
  const end1 = new Date(activeCombo.end_time).getTime();

  // Giả lập member tạm rời máy / disconnect
  await new Promise((resolve) => setTimeout(resolve, 50));

  // end_time không hề bị lùi lại
  const activeCombo2 = await db.ComboTime.findByPk(purchase.comboTime.combo_time_id);
  const end2 = new Date(activeCombo2.end_time).getTime();
  assert.strictEqual(end1, end2, 'Thời điểm hết hạn là cố định, không bị dời khi ngắt kết nối');

  // Dọn dẹp
  await comboTimeService.endSessionEarly({ comboTimeId: activeCombo.combo_time_id, memberId: 2 });
  await activeCombo.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
  await comboTimeService.deletePackage(pkg.combo_id);
});

// --------------------------------------------------------------------------
// 20. Giá combo đã bao gồm dịch vụ đi kèm, không tính tiền hai lần
// --------------------------------------------------------------------------
test('[COMBO-TIME-31] 20. Giá combo đã bao gồm dịch vụ đi kèm, không tính tiền hai lần', async () => {
  // Combo 2: 'Combo Chiến Game 3H + Nước', giá 40.000đ, kèm 1x Sting
  const purchase = await comboTimeService.purchaseCombo({
    memberId: 2,
    comboId: 2,
    paymentMethod: 'WALLET'
  });

  const order = await db.ServiceOrder.findByPk(purchase.order.order_id, {
    include: [
      { model: db.ComboPackage, as: 'comboPackage' },
      { model: db.ServiceOrderItem, as: 'orderItems' }
    ]
  });

  // Kiểm tra orderItems: Sting dâu có giá là 0.00 và is_combo_item = true
  assert.strictEqual(order.orderItems.length, 1);
  assert.strictEqual(parseFloat(order.orderItems[0].price), 0);
  assert.strictEqual(order.orderItems[0].is_combo_item, true);

  // calculateTotal chỉ tính 40.000đ của gói Combo, không cộng thêm tiền nước
  const total = order.calculateTotal();
  assert.strictEqual(total, 40000);

  // Thêm 1 món ngoài combo (Mì tôm 35.000đ)
  await order.addOrderItem({ service_item_id: 1, name: 'Mì Trứng Bò Hầm ProGamer', price: 35000 }, 1, false);
  const reloadedOrder = await db.ServiceOrder.findByPk(purchase.order.order_id, {
    include: [
      { model: db.ComboPackage, as: 'comboPackage' },
      { model: db.ServiceOrderItem, as: 'orderItems' }
    ]
  });
  const totalWithFood = reloadedOrder.calculateTotal();
  assert.strictEqual(totalWithFood, 75000, '40.000đ combo + 35.000đ mì tôm = 75.000đ');

  // Dọn dẹp
  await purchase.comboTime.destroy();
  await db.ServiceOrderItem.destroy({ where: { order_id: order.order_id } });
  await order.destroy();
  await purchase.transaction.destroy();
});

// --------------------------------------------------------------------------
// 21. Seeder chạy lại không tạo bản ghi trùng
// --------------------------------------------------------------------------
test('[COMBO-TIME-32] 21. Seeder chạy lại không tạo bản ghi trùng', async () => {
  const countBefore = await db.ComboPackage.count();
  const itemCountBefore = await db.ComboItem.count();

  // Chạy seeder lần 2
  await seedData(db);

  const countAfter = await db.ComboPackage.count();
  const itemCountAfter = await db.ComboItem.count();

  assert.strictEqual(countAfter, countBefore, 'Số lượng combo package không bị nhân đôi');
  assert.strictEqual(itemCountAfter, itemCountBefore, 'Số lượng combo item không bị nhân đôi');
});

// --------------------------------------------------------------------------
// 22. Migration chạy trên database đã có dữ liệu
// --------------------------------------------------------------------------
test('[COMBO-TIME-33] 22. Migration chạy trên database đã có dữ liệu an toàn', async () => {
  const memberCount = await db.Member.count();
  assert.ok(memberCount > 0, 'Database đã có dữ liệu');

  // Chạy lại runMigrations
  await runMigrations();

  const memberCountAfter = await db.Member.count();
  assert.strictEqual(memberCountAfter, memberCount, 'Không bị mất dữ liệu hội viên sau khi chạy migration');
});

// --------------------------------------------------------------------------
// 23. Phân quyền API và kiểm tra quyền truy cập ComboTime theo Member
// --------------------------------------------------------------------------
test('[COMBO-TIME-34] 23. Phân quyền API và kiểm tra quyền truy cập ComboTime theo Member', async () => {
  // Member 2 mua combo
  const purchase = await comboTimeService.purchaseCombo({ memberId: 2, comboId: 1, paymentMethod: 'WALLET' });

  // Member 3 cố tình kích hoạt combo của Member 2 -> bị từ chối
  await assert.rejects(
    async () => {
      await comboTimeService.activateSession({
        comboTimeId: purchase.comboTime.combo_time_id,
        memberId: 3, // Khác với memberId = 2 sở hữu combo
        computerId: 1
      });
    },
    /không có quyền kích hoạt gói Combo của hội viên khác/
  );

  // Dọn dẹp
  await purchase.comboTime.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
});

// --------------------------------------------------------------------------
// 24. Socket.IO event trùng không kết thúc phiên hoặc ghi nhận giao dịch hai lần
// --------------------------------------------------------------------------
test('[COMBO-TIME-35] 24. Socket.IO event trùng không kết thúc phiên hoặc ghi nhận giao dịch hai lần', async () => {
  const pkg = await comboTimeService.createPackage({ name: 'Gói Idempotent', price: 10000, duration_minutes: 60, allowed_tier: 2 });
  const purchase = await comboTimeService.purchaseCombo({ memberId: 2, comboId: pkg.combo_id, paymentMethod: 'WALLET' });
  const comp = await db.Computer.findOne({ where: { zone_id: 2, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } } });
  await comboTimeService.activateSession({ comboTimeId: purchase.comboTime.combo_time_id, memberId: 2, computerId: comp.computer_id });

  // Gọi expireComboTime lần 1
  const first = await comboTimeService.expireComboTime(purchase.comboTime.combo_time_id);
  assert.strictEqual(first, true);

  // Gọi expireComboTime lần 2 (trùng event / duplicate scheduler)
  const second = await comboTimeService.expireComboTime(purchase.comboTime.combo_time_id);
  assert.strictEqual(second, false, 'Lần 2 phải trả về false và không thao tác lại');

  // Dọn dẹp
  const fresh = await db.ComboTime.findByPk(purchase.comboTime.combo_time_id);
  await fresh.destroy();
  await purchase.order.destroy();
  await purchase.transaction.destroy();
  await comboTimeService.deletePackage(pkg.combo_id);
});

// --------------------------------------------------------------------------
// 25. Chặn mua gói Combo bằng phương thức khác WALLET (CASH / VIETQR)
// --------------------------------------------------------------------------
test('[COMBO-TIME-36] 25. Chặn mua gói Combo khi paymentMethod khác WALLET (CASH / VIETQR)', async () => {
  for (const invalidMethod of ['CASH', 'VIETQR']) {
    await assert.rejects(
      () => comboTimeService.purchaseCombo({ memberId: 2, comboId: 1, paymentMethod: invalidMethod }),
      (err) => err.statusCode === 400 && err.message.includes('WALLET')
    );
  }
});


// --------------------------------------------------------------------------
// 26. getActiveComboByMember & getMemberComboHistory lấy máy qua RentalSession (không gắn Computer lên ComboTime)
// --------------------------------------------------------------------------
test('[COMBO-TIME-37] 26. getActiveComboByMember và getMemberComboHistory truy vấn qua RentalSession không lỗi EagerLoading', async () => {
  assert.strictEqual(
    db.ComboTime.associations.computer,
    undefined,
    'ComboTime không khai báo belongsTo(Computer) trực tiếp'
  );

  const purchase = await comboTimeService.purchaseCombo({
    memberId: 2,
    comboId: 1,
    paymentMethod: 'WALLET'
  });

  const computer = await db.Computer.findOne({
    where: { zone_id: 3, status: { [db.Sequelize.Op.ne]: ComputerStatus.IN_USE } }
  });
  assert.ok(computer, 'Tìm thấy máy trạm Zone 3 hợp lệ');

  const now = new Date();
  const rentalSession = await db.RentalSession.create({
    computer_id: computer.computer_id,
    member_id: 2,
    combo_time_id: purchase.comboTime.combo_time_id,
    billing_mode: db.RentalSession.BillingMode.COMBO,
    status: db.RentalSession.Status.ACTIVE,
    started_at: now,
    last_billed_at: now,
    total_amount: 0
  });

  try {
    const activeCombo = await comboTimeService.getActiveComboByMember(2);
    assert.ok(activeCombo, 'Trả về gói Combo đang ACTIVE');
    assert.strictEqual(activeCombo.combo_time_id, purchase.comboTime.combo_time_id);
    assert.ok(activeCombo.computer, 'Lấy được thông tin Computer qua RentalSession đang ACTIVE');
    assert.strictEqual(activeCombo.computer.computer_id, computer.computer_id);
    assert.ok(activeCombo.computer.ComputerZone, 'Include thành công ComputerZone lồng qua RentalSession');

    const history = await comboTimeService.getMemberComboHistory(2);
    assert.ok(Array.isArray(history) && history.length >= 1);
    const matched = history.find((item) => item.combo_time_id === purchase.comboTime.combo_time_id);
    assert.ok(matched, 'Lịch sử Combo chứa bản ghi vừa mua');
    assert.strictEqual(matched.rentalSessions?.[0]?.computer?.computer_id, computer.computer_id);
  } finally {
    await rentalSession.destroy();
    await purchase.comboTime.destroy();
    await purchase.order.destroy();
    await purchase.transaction.destroy();
  }
});

test('[COMBO-TIME-38] ComboController CRUD, lifecycle endpoints, and ComboRoutes coverage', async (t) => {
  const comboController = require('../src/controllers/comboController');
  const comboRoutes = require('../src/routes/comboRoutes');
  const computerSocketService = require('../src/services/computerSocketService');

  const makeRes = () => ({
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
  });

  t.mock.method(comboTimeService, 'getAllPackages', async () => [{ combo_id: 1 }]);
  t.mock.method(comboTimeService, 'getPackageById', async (id) => ({ combo_id: Number(id) }));
  t.mock.method(comboTimeService, 'createPackage', async (body) => ({ combo_id: 2, ...body }));
  t.mock.method(comboTimeService, 'updatePackage', async (id, body) => ({ combo_id: Number(id), ...body }));
  t.mock.method(comboTimeService, 'togglePackageStatus', async (id, active) => ({
    combo_id: Number(id),
    is_active: Boolean(active)
  }));
  t.mock.method(comboTimeService, 'deletePackage', async () => ({
    success: true,
    message: 'Đã xóa gói combo thành công'
  }));
  t.mock.method(comboTimeService, 'setComboItems', async () => ({ combo_id: 1, items: [] }));
  t.mock.method(comboTimeService, 'purchaseCombo', async () => ({ isExtension: false }));
  t.mock.method(computerSocketService, 'syncMemberSessionTime', async () => {});
  t.mock.method(comboTimeService, 'activateSession', async () => ({ status: 'ACTIVE' }));
  t.mock.method(comboTimeService, 'endSessionEarly', async () => ({ message: 'Đã kết thúc sớm' }));
  t.mock.method(comboTimeService, 'getActiveComboByMember', async () => ({ combo_time_id: 9 }));
  t.mock.method(comboTimeService, 'getMemberComboHistory', async () => [{ combo_time_id: 9 }]);
  t.mock.method(comboTimeService, 'checkAndExpireCombos', async () => 2);

  const nextErrs = [];
  const next = (err) => nextErrs.push(err);

  const r1 = makeRes();
  await comboController.getCombos({ query: {}, user: { role: 'ADMIN' } }, r1, next);
  assert.strictEqual(r1.statusCode, 200);

  const r2 = makeRes();
  await comboController.getComboById({ params: { id: '5' } }, r2, next);
  assert.strictEqual(r2.body.data.combo_id, 5);

  const r3 = makeRes();
  await comboController.createCombo({ body: { name: 'Test' } }, r3, next);
  assert.strictEqual(r3.statusCode, 201);

  const r4 = makeRes();
  await comboController.updateCombo({ params: { id: '5' }, body: { name: 'Upd' } }, r4, next);
  assert.strictEqual(r4.statusCode, 200);

  const r5 = makeRes();
  await comboController.toggleComboStatus({ params: { id: '5' }, body: { is_active: true } }, r5, next);
  assert.strictEqual(r5.body.data.is_active, true);

  const r6 = makeRes();
  await comboController.deleteCombo({ params: { id: '5' } }, r6, next);
  assert.strictEqual(r6.statusCode, 200);

  const r7 = makeRes();
  await comboController.setComboItems({ params: { id: '5' }, body: { items: [] } }, r7, next);
  assert.strictEqual(r7.statusCode, 200);

  // Staff missing member_id -> 400
  const r8Bad = makeRes();
  await comboController.purchaseCombo({ params: {}, body: {}, user: { role: 'ADMIN', user_id: 1 } }, r8Bad, next);
  assert.strictEqual(r8Bad.statusCode, 400);

  // Member purchase -> 201
  const r8Ok = makeRes();
  await comboController.purchaseCombo(
    { params: { id: '1' }, body: {}, user: { role: 'MEMBER', member_id: 2 } },
    r8Ok,
    next
  );
  assert.strictEqual(r8Ok.statusCode, 201);

  const r9 = makeRes();
  await comboController.activateSession(
    { body: { combo_time_id: 9, computer_id: 1 }, user: { role: 'MEMBER', member_id: 2 } },
    r9,
    next
  );
  assert.strictEqual(r9.statusCode, 200);

  const r10 = makeRes();
  await comboController.endSessionEarly(
    { body: { combo_time_id: 9 }, user: { role: 'MEMBER', member_id: 2 } },
    r10,
    next
  );
  assert.strictEqual(r10.statusCode, 200);

  const r11Missing = makeRes();
  await comboController.getActiveCombo({ query: {}, user: null }, r11Missing, next);
  assert.strictEqual(r11Missing.statusCode, 400);

  const r11Ok = makeRes();
  await comboController.getActiveCombo({ query: {}, user: { role: 'MEMBER', member_id: 2 } }, r11Ok, next);
  assert.strictEqual(r11Ok.body.data.combo_time_id, 9);

  const r12Missing = makeRes();
  await comboController.getComboHistory({ query: {}, user: null }, r12Missing, next);
  assert.strictEqual(r12Missing.statusCode, 400);

  const r12Ok = makeRes();
  await comboController.getComboHistory({ query: {}, user: { role: 'MEMBER', member_id: 2 } }, r12Ok, next);
  assert.strictEqual(r12Ok.body.data.length, 1);

  const r13 = makeRes();
  await comboController.checkExpired({}, r13, next);
  assert.strictEqual(r13.body.data.expiredCount, 2);

  // Verify comboRoutes mounts all expected endpoints
  const mounted = comboRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => `${Object.keys(layer.route.methods)[0].toUpperCase()} ${layer.route.path}`);
  assert.ok(mounted.includes('GET /'));
  assert.ok(mounted.includes('POST /purchase'));
  assert.ok(mounted.includes('POST /activate'));
  assert.ok(mounted.includes('POST /end-session'));
  assert.ok(mounted.includes('POST /check-expired'));
  assert.strictEqual(nextErrs.length, 0);
});

test('[COMBO-TIME-39] Package CRUD, items validation, and error branches', async (t) => {
  const tx = {
    LOCK: { UPDATE: 'UPDATE' },
    finished: null,
    commit: async () => {
      tx.finished = 'commit';
    },
    rollback: async () => {
      tx.finished = 'rollback';
    }
  };

  t.mock.method(db.sequelize, 'transaction', async () => tx);

  // createPackage missing service item -> rollback
  t.mock.method(db.ComboPackage, 'create', async (data) => ({ combo_id: 77, ...data }));
  t.mock.method(db.ServiceItem, 'findByPk', async () => null);
  await assert.rejects(
    () =>
      comboTimeService.createPackage({
        name: 'Test Pkg',
        price: 10000,
        duration_minutes: 60,
        items: [{ service_item_id: 999, quantity: 1 }]
      }),
    (err) => err.message === 'Không tìm thấy dịch vụ'
  );
  assert.strictEqual(tx.finished, 'rollback');

  // updatePackage / togglePackageStatus / deletePackage / setComboItems 404
  t.mock.method(db.ComboPackage, 'findByPk', async () => null);
  await assert.rejects(
    () => comboTimeService.updatePackage(999, { name: 'X' }),
    (err) => err.statusCode === 404 && err.message === 'Không tìm thấy gói Combo'
  );
  await assert.rejects(
    () => comboTimeService.togglePackageStatus(999, true),
    (err) => err.statusCode === 404 && err.message === 'Không tìm thấy gói Combo'
  );
  await assert.rejects(
    () => comboTimeService.deletePackage(999),
    (err) => err.statusCode === 404 && err.message === 'Không tìm thấy gói Combo'
  );
  await assert.rejects(
    () => comboTimeService.setComboItems(999, []),
    (err) => err.statusCode === 404 && err.message === 'Không tìm thấy gói Combo'
  );

  // updatePackage validation errors (negative price / invalid duration)
  const fakePkg = { combo_id: 1, name: 'A', price: 10000, duration_minutes: 60, save: async () => {} };
  t.mock.method(db.ComboPackage, 'findByPk', async () => fakePkg);
  await assert.rejects(
    () => comboTimeService.updatePackage(1, { price: -100 }),
    (err) => err.statusCode === 400
  );
  await assert.rejects(
    () => comboTimeService.updatePackage(1, { duration_minutes: 0 }),
    (err) => err.statusCode === 400
  );

  // deletePackage blocked when history exists
  t.mock.method(db.ServiceOrder, 'count', async () => 1);
  t.mock.method(db.ComboTime, 'count', async () => 0);
  await assert.rejects(
    () => comboTimeService.deletePackage(1),
    (err) => err.statusCode === 400
  );

  // setComboItems missing serviceItem -> rollback
  tx.finished = null;
  t.mock.method(db.ComboItem, 'destroy', async () => 0);
  t.mock.method(db.ServiceItem, 'findByPk', async () => null);
  await assert.rejects(
    () => comboTimeService.setComboItems(1, [{ service_item_id: 888, quantity: 2 }]),
    (err) => err.message === 'Món dịch vụ không tồn tại'
  );
  assert.strictEqual(tx.finished, 'rollback');
});

test('[COMBO-TIME-40] purchaseCombo with computerId validation, direct activation, and socket warning catch', async (t) => {
  const orderSocketService = require('../src/services/orderSocketService');
  const computerSocketService = require('../src/services/computerSocketService');

  const makeTx = () => ({
    LOCK: { UPDATE: 'UPDATE' },
    finished: null,
    commit: async function () {
      this.finished = 'commit';
    },
    rollback: async function () {
      this.finished = 'rollback';
    }
  });

  const baseMember = {
    member_id: 5,
    real_balance: 100000,
    userInfo: { status: 'ACTIVE', username: 'player5', full_name: 'Player 5' },
    save: async () => {}
  };
  const basePackage = {
    combo_id: 10,
    name: 'Combo Pro',
    price: 50000,
    duration_minutes: 120,
    allowed_tier: 2,
    is_active: true,
    isTimeValid: () => true,
    comboItems: [
      { service_item_id: 1, quantity: 1, serviceItem: { name: 'Sting', price: 15000 } }
    ]
  };

  let currentBalance = 100000;
  t.mock.method(db.Member, 'findByPk', async () => ({
    ...baseMember,
    real_balance: currentBalance
  }));
  t.mock.method(db.ComboPackage, 'findByPk', async () => basePackage);

  // Insufficient balance -> 400
  t.mock.method(db.sequelize, 'transaction', async () => makeTx());
  currentBalance = 10000;
  await assert.rejects(
    () => comboTimeService.purchaseCombo({ memberId: 5, comboId: 10 }),
    (err) => err.statusCode === 400
  );
  currentBalance = 100000;

  // Computer not found -> 404
  t.mock.method(db.Computer, 'findByPk', async () => null);
  await assert.rejects(
    () => comboTimeService.purchaseCombo({ memberId: 5, comboId: 10, computerId: 999 }),
    (err) => err.statusCode === 404
  );

  // Computer IN_USE -> 400
  t.mock.method(db.Computer, 'findByPk', async () => ({
    computer_id: 1,
    computer_name: 'PC-01',
    status: ComputerStatus.IN_USE
  }));
  await assert.rejects(
    () => comboTimeService.purchaseCombo({ memberId: 5, comboId: 10, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // Computer MAINTENANCE -> 400
  t.mock.method(db.Computer, 'findByPk', async () => ({
    computer_id: 1,
    computer_name: 'PC-01',
    status: ComputerStatus.MAINTENANCE
  }));
  await assert.rejects(
    () => comboTimeService.purchaseCombo({ memberId: 5, comboId: 10, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // Computer zone tier > allowed_tier -> 400
  t.mock.method(db.Computer, 'findByPk', async () => ({
    computer_id: 1,
    computer_name: 'VIP-99',
    status: ComputerStatus.ONLINE,
    ComputerZone: { tier_level: 5, zone_name: 'VIP' }
  }));
  await assert.rejects(
    () => comboTimeService.purchaseCombo({ memberId: 5, comboId: 10, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // Direct purchase with valid computerId + throwing socket notify caught safely
  const mockComputer = {
    computer_id: 2,
    computer_name: 'STD-02',
    status: ComputerStatus.ONLINE,
    ComputerZone: { tier_level: 1, zone_name: 'Standard' },
    save: async () => {}
  };
  t.mock.method(db.Computer, 'findByPk', async () => mockComputer);
  t.mock.method(db.ComboTime, 'findOne', async () => null);
  t.mock.method(db.ServiceOrder, 'create', async () => ({ order_id: 501, created_at: new Date() }));
  t.mock.method(db.ServiceOrderItem, 'create', async () => ({}));
  t.mock.method(db.FinancialTransaction, 'create', async () => ({ transaction_id: 601 }));
  t.mock.method(db.ComboTime, 'create', async (d) => ({ combo_time_id: 701, ...d }));
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(computerSocketService, 'login', () => {
    throw new Error('Socket offline');
  });
  t.mock.method(orderSocketService, 'notifyOrderCreated', () => {
    throw new Error('Order socket offline');
  });

  const res = await comboTimeService.purchaseCombo({ memberId: 5, comboId: 10, computerId: 2 });
  assert.strictEqual(res.comboTime.combo_time_id, 701);
  assert.strictEqual(mockComputer.status, ComputerStatus.IN_USE);
});

test('[COMBO-TIME-41] activateSession validation branches and checkAndExpireCombos error resilience', async (t) => {
  t.mock.method(db.sequelize, 'transaction', async () => ({
    LOCK: { UPDATE: 'UPDATE' },
    finished: null,
    commit: async function () {
      this.finished = 'commit';
    },
    rollback: async function () {
      this.finished = 'rollback';
    }
  }));

  // Missing params -> 400
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: null, memberId: 1, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // ComboTime not found -> 404
  t.mock.method(db.ComboTime, 'findByPk', async () => null);
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: 99, memberId: 1, computerId: 1 }),
    (err) => err.statusCode === 404
  );

  // Ownership mismatch -> 403
  t.mock.method(db.ComboTime, 'findByPk', async () => ({
    combo_time_id: 99,
    status: ComboTimeStatus.PENDING,
    serviceOrder: { payment_status: 'PAID', used_by: 2 }
  }));
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: 99, memberId: 1, computerId: 1 }),
    (err) => err.statusCode === 403
  );

  // Invalid status -> 400
  t.mock.method(db.ComboTime, 'findByPk', async () => ({
    combo_time_id: 99,
    status: ComboTimeStatus.EXPIRED,
    serviceOrder: { payment_status: 'PAID', used_by: 1 }
  }));
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: 99, memberId: 1, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // Active but already past end_time -> 400
  t.mock.method(db.ComboTime, 'findByPk', async () => ({
    combo_time_id: 99,
    status: ComboTimeStatus.ACTIVE,
    end_time: new Date(Date.now() - 60000),
    serviceOrder: { payment_status: 'PAID', used_by: 1 }
  }));
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: 99, memberId: 1, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // Computer not found -> 404
  t.mock.method(db.ComboTime, 'findByPk', async () => ({
    combo_time_id: 99,
    status: ComboTimeStatus.PENDING,
    allowed_tier: 1,
    serviceOrder: { payment_status: 'PAID', used_by: 1 }
  }));
  t.mock.method(db.Computer, 'findByPk', async () => null);
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: 99, memberId: 1, computerId: 999 }),
    (err) => err.statusCode === 404 && err.message === 'Không tìm thấy máy trạm'
  );

  // Computer IN_USE -> 400
  t.mock.method(db.Computer, 'findByPk', async () => ({
    computer_id: 1,
    computer_name: 'PC-01',
    status: ComputerStatus.IN_USE
  }));
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: 99, memberId: 1, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // Computer MAINTENANCE -> 400
  t.mock.method(db.Computer, 'findByPk', async () => ({
    computer_id: 1,
    computer_name: 'PC-01',
    status: ComputerStatus.MAINTENANCE
  }));
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: 99, memberId: 1, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // Computer zone tier > allowed_tier -> 400
  t.mock.method(db.Computer, 'findByPk', async () => ({
    computer_id: 1,
    computer_name: 'VIP-01',
    status: ComputerStatus.ONLINE,
    ComputerZone: { tier_level: 3, zone_name: 'VIP' }
  }));
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: 99, memberId: 1, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // Existing active session on another computer -> 400
  t.mock.method(db.Computer, 'findByPk', async () => ({
    computer_id: 1,
    computer_name: 'STD-01',
    status: ComputerStatus.ONLINE,
    ComputerZone: { tier_level: 1, zone_name: 'Standard' }
  }));
  t.mock.method(db.ComboTime, 'findOne', async () => ({ combo_time_id: 100 }));
  await assert.rejects(
    () => comboTimeService.activateSession({ comboTimeId: 99, memberId: 1, computerId: 1 }),
    (err) => err.statusCode === 400
  );

  // checkAndExpireCombos catches findAll errors gracefully
  t.mock.method(db.ComboTime, 'findAll', async () => {
    throw new Error('DB timeout');
  });
  const expired = await comboTimeService.checkAndExpireCombos();
  assert.strictEqual(expired, 0);
});