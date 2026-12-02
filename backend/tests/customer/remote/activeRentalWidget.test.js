const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../../src/models');
const billingService = require('../../../src/services/billingService');
const computerSocketService = require('../../../src/services/computerSocketService');
const machineStore = require('../../../src/stores/machineStore');
const { ComputerStatus, RemotePairingStatus } = require('../../../src/constants/enums');

function createMockTransaction() {
  return {
    LOCK: { UPDATE: 'UPDATE' },
    committed: false,
    rolledBack: false,
    async commit() { this.committed = true; },
    async rollback() { this.rolledBack = true; }
  };
}

test('[RENTAL-WIDGET-01] [Active Session] getMemberActiveSession returns hasActiveSession=false when no active session exists', async (t) => {
  t.mock.method(db.RentalSession, 'findOne', async () => null);

  const res = await billingService.getMemberActiveSession(10);
  assert.equal(res.hasActiveSession, false);
  assert.equal(res.session, null);
});

test('[RENTAL-WIDGET-02] [Active Session] getMemberActiveSession returns LOCAL session details and computed remainingMinutes', async (t) => {
  const mockSession = {
    rental_session_id: 55,
    computer_id: 2,
    member_id: 10,
    status: 'ACTIVE',
    billing_mode: 'PAY_AS_YOU_GO',
    started_at: new Date('2026-12-01T10:00:00Z'),
    computer: {
      computer_id: 2,
      computer_name: 'PC-02',
      status: ComputerStatus.IN_USE,
      is_remote_enabled: false,
      zone_id: 1,
      ComputerZone: { zone_id: 1, zone_name: 'Standard Zone' }
    },
    comboTime: null,
    member: {
      member_id: 10,
      real_balance: 20000,
      bonus_balance: 10000
    },
    remotePairings: []
  };

  t.mock.method(db.RentalSession, 'findOne', async () => mockSession);
  t.mock.method(billingService, 'findPricingPlan', async () => ({ price_per_hour: 15000 }));

  const res = await billingService.getMemberActiveSession(10);
  assert.equal(res.hasActiveSession, true);
  assert.equal(res.session.computer_name, 'PC-02');
  assert.equal(res.session.rental_type, 'LOCAL');
  assert.equal(res.session.total_balance, 30000);
  assert.equal(res.session.remaining_minutes, 120);
  assert.equal(res.session.zone_name, 'Standard Zone');
});

test('[RENTAL-WIDGET-03] [Active Session] getMemberActiveSession detects REMOTE rental when active RemotePairing exists', async (t) => {
  const mockSession = {
    rental_session_id: 77,
    computer_id: 5,
    member_id: 12,
    status: 'ACTIVE',
    billing_mode: 'PAY_AS_YOU_GO',
    started_at: new Date('2026-12-01T11:00:00Z'),
    computer: {
      computer_id: 5,
      computer_name: 'VIP-CLOUD-05',
      status: ComputerStatus.IN_USE,
      is_remote_enabled: true,
      zone_id: 5,
      ComputerZone: { zone_id: 5, zone_name: 'Cloud Zone' }
    },
    comboTime: null,
    member: {
      member_id: 12,
      real_balance: 50000,
      bonus_balance: 0
    },
    remotePairings: [{ id: 'intent-1', status: RemotePairingStatus.PAIRED }]
  };

  t.mock.method(db.RentalSession, 'findOne', async () => mockSession);
  t.mock.method(billingService, 'findPricingPlan', async () => ({ price_per_hour: 25000 }));

  const res = await billingService.getMemberActiveSession(12);
  assert.equal(res.hasActiveSession, true);
  assert.equal(res.session.rental_type, 'REMOTE');
  assert.equal(res.session.remaining_minutes, 120);
});

test('[RENTAL-WIDGET-04] [Security] logoutMemberActiveSession rejects cross-tenant logout with 403', async (t) => {
  const tx = createMockTransaction();
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RentalSession, 'findOne', async () => ({
    rental_session_id: 88,
    member_id: 999,
    status: 'ACTIVE'
  }));

  await assert.rejects(
    () => billingService.logoutMemberActiveSession(10, 88),
    (err) => err.statusCode === 403
  );
  assert.equal(tx.rolledBack, true);
});

test('[RENTAL-WIDGET-05] [Logout] logoutMemberActiveSession ends session, cancels pairings, updates computer & emits socket events', async (t) => {
  const tx = createMockTransaction();
  t.mock.method(db.sequelize, 'transaction', async () => tx);

  const mockComputer = {
    computer_id: 5,
    computer_name: 'VIP-CLOUD-05',
    ip_address: '10.0.0.5',
    mac_address: 'AA:BB:CC:DD:EE:05',
    status: ComputerStatus.IN_USE,
    async save() { return this; }
  };

  const mockSession = {
    rental_session_id: 88,
    computer_id: 5,
    member_id: 10,
    status: 'ACTIVE',
    computer: mockComputer,
    async save() { return this; }
  };

  t.mock.method(db.RentalSession, 'findOne', async () => mockSession);
  t.mock.method(db.RemotePairing, 'findAll', async () => [
    { id: 'pair-uuid-1', status: RemotePairingStatus.PAIRED }
  ]);
  const pairingUpdateMock = t.mock.method(db.RemotePairing, 'update', async () => [1]);
  const statusLogMock = t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));

  t.mock.method(machineStore, 'getAll', () => ({
    'VIP-CLOUD-05': {
      machineId: 'VIP-CLOUD-05',
      localIp: '10.0.0.5',
      macAddress: 'AA:BB:CC:DD:EE:05',
      status: ComputerStatus.IN_USE,
      currentUser: 'user10',
      memberId: 10
    }
  }));

  const logoutMock = t.mock.method(computerSocketService, 'logout', () => {});
  const broadcastPairingMock = t.mock.method(computerSocketService, 'broadcastPairingEvent', () => {});
  const broadcastStatusMock = t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  const broadcastUpdateMock = t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  const emitEndedMock = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});

  const result = await billingService.logoutMemberActiveSession(10, 88);

  assert.equal(tx.committed, true);
  assert.equal(result.success, true);
  assert.equal(result.status, 'LOGGED_OUT');
  assert.equal(mockComputer.status, ComputerStatus.ONLINE);
  assert.equal(pairingUpdateMock.mock.callCount(), 1);
  assert.equal(statusLogMock.mock.callCount(), 1);
  assert.equal(logoutMock.mock.callCount(), 1);
  assert.equal(broadcastPairingMock.mock.callCount(), 1);
  assert.equal(broadcastStatusMock.mock.callCount(), 1);
  assert.equal(broadcastUpdateMock.mock.callCount(), 1);
  assert.equal(emitEndedMock.mock.callCount(), 1);
});
