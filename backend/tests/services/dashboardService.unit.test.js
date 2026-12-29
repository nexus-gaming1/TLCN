const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../../src/models');
const dashboardService = require('../../src/services/dashboardService');
const { TransactionType, TransactionStatusEnum } = require('../../src/constants/enums');

test('[DASHBOARD-SERVICE-01] getOverviewData returns zeroed metrics and empty zones when database has no computers or zones', async (t) => {
  t.mock.method(db.ComputerZone, 'findAll', async () => []);
  t.mock.method(db.Computer, 'findAll', async () => []);
  t.mock.method(db.FinancialTransaction, 'sum', async (field, opts) => {
    assert.equal(field, 'amount');
    assert.equal(opts.where.type, TransactionType.INCOME);
    assert.equal(opts.where.status, TransactionStatusEnum.COMPLETED);
    return null;
  });

  const result = await dashboardService.getOverviewData();

  assert.deepEqual(result, {
    metrics: {
      totalStations: 0,
      occupancyRate: '0.0',
      localCount: 0,
      cloudCount: 0,
      readyCount: 0,
      maintCount: 0,
      shiftRevenue: 0
    },
    zones: []
  });
});

test('[DASHBOARD-SERVICE-02] getOverviewData classifies all computer statuses, aggregates shiftRevenue, and maps zone/station fallbacks', async (t) => {
  t.mock.method(db.ComputerZone, 'findAll', async () => [
    {
      zone_id: 1,
      zone_name: 'VIP Arena',
      description: 'Khu VIP',
      max_capacity: 15,
      code_prefix: 'VIP-',
      tier_level: 2,
      PricingPlans: [{ pricing_plan_id: 10, name: 'VIP Plan', price_per_hour: '18000' }],
      Computers: [
        {
          computer_id: 101,
          computer_name: 'VIP-01',
          status: 'IN_USE',
          is_remote_enabled: false,
          Games: [{ name: 'League of Legends' }],
          ComputerStatusLogs: [{ Member: { userInfo: { full_name: 'Nguyen Van A' } } }]
        },
        {
          computer_id: 102,
          computer_name: 'VIP-02',
          status: 'LOCKED',
          is_remote_enabled: true,
          Games: [],
          ComputerStatusLogs: []
        },
        {
          computer_id: 103,
          computer_name: 'VIP-03',
          status: 'MAINTENANCE',
          is_remote_enabled: false,
          Games: [],
          ComputerStatusLogs: []
        },
        {
          computer_id: 104,
          computer_name: 'VIP-04',
          status: 'PAUSE',
          is_remote_enabled: false,
          Games: [],
          ComputerStatusLogs: []
        },
        {
          computer_id: 105,
          computer_name: 'VIP-05',
          status: null,
          is_remote_enabled: false,
          Games: [],
          ComputerStatusLogs: []
        }
      ]
    },
    {
      zone_id: 2,
      zone_name: 'Standard',
      description: null
    }
  ]);

  t.mock.method(db.Computer, 'findAll', async () => [
    { status: 'online', is_remote_enabled: false },
    { status: 'IN_USE', is_remote_enabled: false },
    { status: 'OFFLINE', is_remote_enabled: true },
    { status: 'MAINTENANCE', is_remote_enabled: false },
    { status: 'OFFLINE', is_remote_enabled: false },
    { status: '', is_remote_enabled: false }
  ]);

  t.mock.method(db.FinancialTransaction, 'sum', async () => 350000);

  const result = await dashboardService.getOverviewData();

  assert.deepEqual(result.metrics, {
    totalStations: 6,
    occupancyRate: '50.0',
    localCount: 2,
    cloudCount: 1,
    readyCount: 1,
    maintCount: 2,
    shiftRevenue: 350000
  });

  assert.equal(result.zones.length, 2);

  const vipZone = result.zones[0];
  assert.equal(vipZone.id, 'zone-1');
  assert.equal(vipZone.name, 'VIP ARENA');
  assert.equal(vipZone.pricingPlan, 'VIP Plan');
  assert.equal(vipZone.pricePerHour, 18000);
  assert.equal(vipZone.totalCount, 5);
  assert.equal(vipZone.maxCapacity, 15);
  assert.equal(vipZone.codePrefix, 'VIP-');
  assert.equal(vipZone.tierLevel, 2);

  assert.deepEqual(vipZone.stations, [
    {
      id: 'VIP-01',
      computer_id: 101,
      user: 'Nguyen Van A',
      game: 'League of Legends',
      time: '2h 15m',
      telemetry: '42°C • 65W',
      type: 'local'
    },
    {
      id: 'VIP-02',
      computer_id: 102,
      user: 'Khách chơi',
      game: 'Valorant',
      time: '1h 30m',
      telemetry: '42°C • 65W',
      type: 'cloud'
    },
    {
      id: 'VIP-03',
      computer_id: 103,
      user: 'Khách chơi',
      game: 'Valorant',
      time: '1h 30m',
      telemetry: '42°C • 65W',
      type: 'maint'
    },
    {
      id: 'VIP-04',
      computer_id: 104,
      user: 'Sẵn sàng',
      game: 'Chờ kết nối',
      time: 'TRỐNG',
      telemetry: '42°C • 65W',
      type: 'ready'
    },
    {
      id: 'VIP-05',
      computer_id: 105,
      user: 'Sẵn sàng',
      game: 'Chờ kết nối',
      time: 'TRỐNG',
      telemetry: '42°C • 65W',
      type: 'ready'
    }
  ]);

  const stdZone = result.zones[1];
  assert.equal(stdZone.id, 'zone-2');
  assert.equal(stdZone.name, 'STANDARD');
  assert.equal(stdZone.pricingPlan, 'Tiêu chuẩn');
  assert.equal(stdZone.pricePerHour, 10000);
  assert.equal(stdZone.totalCount, 20);
  assert.equal(stdZone.maxCapacity, null);
  assert.equal(stdZone.codePrefix, 'PC-');
  assert.equal(stdZone.tierLevel, 1);
  assert.deepEqual(stdZone.stations, []);
});

test('[DASHBOARD-SERVICE-03] getOverviewData falls back to 0 shiftRevenue when FinancialTransaction model is unavailable', async (t) => {
  const originalFinancialTransaction = db.FinancialTransaction;
  db.FinancialTransaction = null;
  t.after(() => {
    db.FinancialTransaction = originalFinancialTransaction;
  });

  t.mock.method(db.ComputerZone, 'findAll', async () => []);
  t.mock.method(db.Computer, 'findAll', async () => [
    { status: 'ONLINE', is_remote_enabled: false }
  ]);

  const result = await dashboardService.getOverviewData();

  assert.equal(result.metrics.totalStations, 1);
  assert.equal(result.metrics.localCount, 1);
  assert.equal(result.metrics.occupancyRate, '100.0');
  assert.equal(result.metrics.shiftRevenue, 0);
});
