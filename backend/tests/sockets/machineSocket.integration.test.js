const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Server } = require('socket.io');
const { io: createClient } = require('socket.io-client');

const db = require('../../src/models');
const machineStore = require('../../src/stores/machineStore');
const computerSocketService = require('../../src/services/computerSocketService');
const { ComputerService } = require('../../src/services/computerService');
const registerMachineSocket = require('../../src/sockets/machineSocket');
const { ComputerStatus } = require('../../src/constants/enums');

function waitForEvent(socket, eventName, predicate = () => true, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, listener);
      reject(new Error(`Timed out waiting for ${eventName}`));
    }, timeoutMs);
    const listener = (payload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(eventName, listener);
      resolve(payload);
    };
    socket.on(eventName, listener);
  });
}

function removeMachine(machineId) {
  const machine = machineStore.machines.get(machineId);
  if (machine?.socketId) machineStore.socketMap.delete(machine.socketId);
  machineStore.machines.delete(machineId);
}

test('[MACHINE-SOCKET-INT-01] real Socket.IO clients register machines, receive updates, timeout, and disconnect', async (t) => {
  const httpServer = http.createServer();
  const io = new Server(httpServer, { transports: ['websocket'] });
  let intervalCallback;
  t.mock.method(global, 'setInterval', (callback, delay) => {
    assert.equal(delay, 5000);
    intervalCallback = callback;
    return { unref() {} };
  });

  const computer = {
    computer_id: 810,
    computer_name: 'PC-INTEGRATION',
    ip_address: '127.0.0.81',
    mac_address: 'AA:BB:CC:DD:EE:81',
    status: ComputerStatus.ONLINE,
    saves: 0,
    async save() { this.saves++; }
  };
  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => sessionUpdates.push(args));
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  registerMachineSocket(io);
  computerSocketService.init(io);

  await new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(0, '127.0.0.1', resolve);
  });
  const address = httpServer.address();
  const url = `http://127.0.0.1:${address.port}`;
  const agent = createClient(url, { transports: ['websocket'], reconnection: false });
  const observer = createClient(url, { transports: ['websocket'], reconnection: false });
  const timeoutAgent = createClient(url, { transports: ['websocket'], reconnection: false });
  const observerMachineList = waitForEvent(observer, 'machines:list');

  t.after(async () => {
    agent.close();
    observer.close();
    timeoutAgent.close();
    await new Promise((resolve) => io.close(resolve));
    computerSocketService.init(null);
    removeMachine('PC-INTEGRATION');
    removeMachine('PC-TIMEOUT');
  });

  await Promise.all([agent, observer, timeoutAgent].map((socket) =>
    new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    })
  ));
  assert.equal(typeof intervalCallback, 'function');
  await observerMachineList;

  const registrationUpdate = waitForEvent(observer, 'machine:updated', (machine) =>
    machine.machineId === 'PC-INTEGRATION');
  agent.emit('register', {
    machineId: 'PC-INTEGRATION',
    localIp: computer.ip_address,
    ipv6: '2001:db8::81',
    macAddress: computer.mac_address,
    status: ComputerStatus.ONLINE
  });
  await registrationUpdate;
  const logoutCommand = waitForEvent(agent, 'session:logout');
  computerSocketService.logout('PC-INTEGRATION');
  assert.deepEqual(await logoutCommand, { command: 'LOGOUT' });

  const service = new ComputerService({
    Computer: {
      findAll: async () => [{
        computer_id: computer.computer_id,
        computer_name: computer.computer_name,
        ip_address: computer.ip_address,
        status: computer.status,
        toJSON() {
          return {
            computer_id: this.computer_id,
            computer_name: this.computer_name,
            ip_address: this.ip_address,
            status: this.status
          };
        }
      }]
    },
    ComputerZone: {},
    PricingPlan: {},
    HardwareProfile: {}
  }, {}, {}, {});
  const remoteComputers = await service.getRemoteComputers();
  assert.equal(remoteComputers[0].localIp, computer.ip_address);
  assert.equal(remoteComputers[0].ipv6, '2001:db8::81');

  const heartbeat = waitForEvent(observer, 'machine:heartbeat', (payload) =>
    payload.machineId === 'PC-INTEGRATION');
  const heartbeatUpdate = waitForEvent(observer, 'machine:updated', (machine) =>
    machine.machineId === 'PC-INTEGRATION' && machine.status === ComputerStatus.IN_USE);
  agent.emit('heartbeat', {
    machineId: 'PC-INTEGRATION',
    status: ComputerStatus.IN_USE,
    performance: { cpu: 37 }
  });
  const [heartbeatPayload, updatedMachine] = await Promise.all([heartbeat, heartbeatUpdate]);
  assert.deepEqual(heartbeatPayload.performance, { cpu: 37 });
  assert.equal(updatedMachine.status, ComputerStatus.IN_USE);
  assert.equal(computer.status, ComputerStatus.IN_USE);
  assert.equal(computer.saves, 2);

  const offlineUpdate = waitForEvent(observer, 'machine:updated', (machine) =>
    machine.machineId === 'PC-INTEGRATION' && machine.status === ComputerStatus.OFFLINE);
  agent.emit('status:update', {
    machineId: 'PC-INTEGRATION',
    status: ComputerStatus.OFFLINE
  });
  await offlineUpdate;
  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(sessionUpdates.length, 1);

  const timeoutRegistration = waitForEvent(observer, 'machine:updated', (machine) =>
    machine.machineId === 'PC-TIMEOUT');
  timeoutAgent.emit('register', {
    machineId: 'PC-TIMEOUT',
    localIp: computer.ip_address,
    status: ComputerStatus.ONLINE
  });
  await timeoutRegistration;
  const timedOutMachine = machineStore.get('PC-TIMEOUT');
  timedOutMachine.lastHeartbeat = new Date(Date.now() - 16000).toISOString();
  computer.status = ComputerStatus.IN_USE;
  const timeoutBroadcast = waitForEvent(observer, 'machine:updated', (machine) =>
    machine.machineId === 'PC-TIMEOUT' && machine.status === ComputerStatus.OFFLINE);
  await intervalCallback();
  await timeoutBroadcast;
  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(sessionUpdates.length, 2);

  const disconnectUpdate = waitForEvent(observer, 'machine:updated', (machine) =>
    machine.machineId === 'PC-INTEGRATION' && machine.status === ComputerStatus.OFFLINE);
  agent.disconnect();
  await disconnectUpdate;
  assert.equal(machineStore.get('PC-INTEGRATION').socketId, null);
});
