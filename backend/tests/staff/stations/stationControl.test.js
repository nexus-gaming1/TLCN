const test = require('node:test');
const assert = require('node:assert');
const db = require('../../../src/models');
const stationControlService = require('../../../src/services/stationControlService');
const { ComputerStatus, SessionType } = require('../../../src/constants/enums');

test('[STAFF-STATION-CONTROL-01] Station Enums Validation (Staff Station Management)', () => {
  assert.strictEqual(ComputerStatus.ONLINE, 'ONLINE');
  assert.strictEqual(ComputerStatus.IN_USE, 'IN_USE');
  assert.strictEqual(ComputerStatus.OFFLINE, 'OFFLINE');
  assert.strictEqual(ComputerStatus.LOCKED, 'LOCKED');
  assert.strictEqual(ComputerStatus.MAINTENANCE, 'MAINTENANCE');
  assert.strictEqual(ComputerStatus.REMOTE, 'REMOTE');

  assert.strictEqual(SessionType.MEMBER, 'MEMBER');
  assert.strictEqual(SessionType.GUEST, 'GUEST');
  assert.strictEqual(SessionType.SYSTEM, 'SYSTEM');
});

test('[STAFF-STATION-CONTROL-02] StationControlService changeStatus & staggered WOL dispatch', async () => {
  const origTx = db.sequelize.transaction;
  const origFindByPk = db.Computer.findByPk;
  const origLogCreate = db.ComputerStatusLog.create;
  const createdLogs = [];

  try {
    const mockTx = {
      LOCK: { UPDATE: 'UPDATE' },
      commit: async () => {},
      rollback: async () => {},
    };
    db.sequelize.transaction = async () => mockTx;
    db.Computer.findByPk = async (id, opts) => {
      if (opts?.lock) {
        return { computer_id: id, status: ComputerStatus.ONLINE, save: async () => {} };
      }
      return {
        computer_id: id,
        computer_name: 'PC-01',
        status: ComputerStatus.IN_USE,
        ComputerZone: { zone_name: 'VIP' },
        ComputerStatusLogs: [],
      };
    };
    db.ComputerStatusLog.create = async (payload) => {
      createdLogs.push(payload);
      return payload;
    };

    await stationControlService.changeStatus(1, ComputerStatus.IN_USE, 10);
    await stationControlService.changeStatus(1, ComputerStatus.IN_USE, null);
    await stationControlService.changeStatus(1, ComputerStatus.ONLINE, null);

    assert.strictEqual(createdLogs[0].session_type, SessionType.MEMBER);
    assert.strictEqual(createdLogs[1].session_type, SessionType.GUEST);
    assert.strictEqual(createdLogs[2].session_type, SessionType.SYSTEM);

    await assert.rejects(
      () => stationControlService.changeStatus(1, 'INVALID_STATUS'),
      /không hợp lệ/
    );

    const mockMachines = Array.from({ length: 6 }, (_, idx) => ({ computer_id: idx + 1 }));
    await stationControlService._dispatchStaggeredWolPackets(mockMachines);

    // _getFormattedStation & changeStatus not-found rollback
    db.Computer.findByPk = async () => null;
    await assert.rejects(() => stationControlService._getFormattedStation(999), /Không tìm thấy/);
    await assert.rejects(() => stationControlService.changeStatus(999, ComputerStatus.ONLINE), /Không tìm thấy/);
  } finally {
    db.sequelize.transaction = origTx;
    db.Computer.findByPk = origFindByPk;
    db.ComputerStatusLog.create = origLogCreate;
  }
});

test('[STAFF-STATION-CONTROL-03] StationControlService switchStation & wakeOnLan full coverage', async () => {
  const origTx = db.sequelize.transaction;
  const origFindByPk = db.Computer.findByPk;
  const origFindAll = db.Computer.findAll;
  const origUpdate = db.Computer.update;
  const origLogCreate = db.ComputerStatusLog.create;
  const origBulkCreate = db.ComputerStatusLog.bulkCreate;

  try {
    const mockTx = {
      LOCK: { UPDATE: 'UPDATE' },
      commit: async () => {},
      rollback: async () => {},
    };
    db.sequelize.transaction = async () => mockTx;
    db.ComputerStatusLog.create = async (p) => p;
    db.ComputerStatusLog.bulkCreate = async (rows) => rows;
    db.Computer.update = async () => [2];

    // 1. switchStation validation & error branches
    await assert.rejects(() => stationControlService.switchStation(1, 1), /không được trùng nhau/);

    db.Computer.findByPk = async () => null;
    await assert.rejects(() => stationControlService.switchStation(1, 2), /máy nguồn/);

    db.Computer.findByPk = async (id) => (id === 1 ? { computer_id: 1, computer_name: 'PC-01', status: ComputerStatus.IN_USE } : null);
    await assert.rejects(() => stationControlService.switchStation(1, 2), /máy đích/);

    db.Computer.findByPk = async (id) => ({
      computer_id: id,
      computer_name: `PC-0${id}`,
      status: ComputerStatus.MAINTENANCE,
    });
    await assert.rejects(() => stationControlService.switchStation(1, 2), /không ở trạng thái sẵn sàng/);

    // 2. switchStation success (member & guest)
    db.Computer.findByPk = async (id, opts) => {
      if (opts?.lock) {
        return {
          computer_id: id,
          computer_name: `PC-0${id}`,
          status: id === 1 ? ComputerStatus.IN_USE : ComputerStatus.ONLINE,
          save: async () => {},
        };
      }
      return {
        computer_id: id,
        computer_name: `PC-0${id}`,
        status: ComputerStatus.ONLINE,
        ComputerZone: { zone_name: 'VIP' },
        ComputerStatusLogs: [],
      };
    };

    const switchedMember = await stationControlService.switchStation(1, 2, 5);
    assert.ok(switchedMember.fromStation);
    assert.ok(switchedMember.toStation);

    const switchedGuest = await stationControlService.switchStation(1, 2, null);
    assert.ok(switchedGuest.toStation);

    // 3. wakeOnLan empty, success with zoneId, and error rollback
    db.Computer.findAll = async () => [];
    const wolEmpty = await stationControlService.wakeOnLan();
    assert.strictEqual(wolEmpty.count, 0);

    db.Computer.findAll = async () => [{ computer_id: 10 }, { computer_id: 11 }];
    const wolOk = await stationControlService.wakeOnLan(2);
    assert.strictEqual(wolOk.count, 2);

    db.Computer.findAll = async () => { throw new Error('DB WOL failure'); };
    await assert.rejects(() => stationControlService.wakeOnLan(2), /DB WOL failure/);
  } finally {
    db.sequelize.transaction = origTx;
    db.Computer.findByPk = origFindByPk;
    db.Computer.findAll = origFindAll;
    db.Computer.update = origUpdate;
    db.ComputerStatusLog.create = origLogCreate;
    db.ComputerStatusLog.bulkCreate = origBulkCreate;
  }
});
