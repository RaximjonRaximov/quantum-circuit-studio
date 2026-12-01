const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server');

let server;
let baseUrl;

test.before(() => {
  return new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });
});

test.after(() => {
  if (server) server.close();
});

test('GET /api/health returns quantum engine telemetry and supported gates', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.status, 'ok');
  assert.equal(data.engine, 'statevector-unitary-simulator');
  assert.equal(data.maxQubits, 5);
  assert.ok(data.supportedGates.includes('H'));
  assert.ok(data.supportedGates.includes('CNOT'));
});

test('GET /api/presets returns quantum algorithms library', async () => {
  const res = await fetch(`${baseUrl}/api/presets`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.count, 4);
  const ids = data.presets.map(p => p.id);
  assert.ok(ids.includes('bell_state'));
  assert.ok(ids.includes('ghz_state'));
  assert.ok(ids.includes('superdense_coding'));
  assert.ok(ids.includes('quantum_teleportation'));
});

test('GET /api/presets/bell_state returns valid Bell circuit spec', async () => {
  const res = await fetch(`${baseUrl}/api/presets/bell_state`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.id, 'bell_state');
  assert.equal(data.qubitCount, 2);
  assert.equal(data.steps.length, 2);
});

test('POST /api/circuits/simulate computes Bell State (|00> + |11>)/sqrt(2)', async () => {
  const payload = {
    qubitCount: 2,
    steps: [
      { step: 0, gates: [{ type: 'H', target: 0 }] },
      { step: 1, gates: [{ type: 'CNOT', control: 0, target: 1 }] }
    ],
    shots: 1024
  };
  const res = await fetch(`${baseUrl}/api/circuits/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.qubitCount, 2);
  // Probabilities for |00> and |11> should each be ~0.5, while |01> and |10> should be 0
  assert.ok(Math.abs(data.probabilities['00'] - 0.5) < 0.01);
  assert.ok(Math.abs(data.probabilities['11'] - 0.5) < 0.01);
  assert.equal(data.probabilities['01'], 0);
  assert.equal(data.probabilities['10'], 0);
  assert.equal(data.shots, 1024);
  assert.ok(data.measurementCounts['00'] > 400);
  assert.ok(data.measurementCounts['11'] > 400);
});

test('POST /api/circuits/simulate validates qubitCount boundaries', async () => {
  const res = await fetch(`${baseUrl}/api/circuits/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ qubitCount: 8 })
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.ok(data.error);
});

test('POST /api/circuits/qasm generates valid OpenQASM 2.0 instructions', async () => {
  const payload = {
    qubitCount: 2,
    steps: [
      { step: 0, gates: [{ type: 'H', target: 0 }] },
      { step: 1, gates: [{ type: 'CNOT', control: 0, target: 1 }] }
    ]
  };
  const res = await fetch(`${baseUrl}/api/circuits/qasm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.format, 'OpenQASM 2.0');
  assert.ok(data.qasm.includes('OPENQASM 2.0;'));
  assert.ok(data.qasm.includes('h q[0];'));
  assert.ok(data.qasm.includes('cx q[0],q[1];'));
});

test('POST /api/circuits and GET /api/circuits stores custom circuit', async () => {
  const resPost = await fetch(`${baseUrl}/api/circuits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Entangled Quantum Key Test',
      qubitCount: 2,
      steps: [{ step: 0, gates: [{ type: 'X', target: 0 }] }]
    })
  });
  assert.equal(resPost.status, 201);
  const postData = await resPost.json();
  assert.equal(postData.success, true);
  assert.equal(postData.circuit.name, 'Entangled Quantum Key Test');

  const resGet = await fetch(`${baseUrl}/api/circuits`);
  assert.equal(resGet.status, 200);
  const getData = await resGet.json();
  assert.ok(getData.count >= 1);
});
