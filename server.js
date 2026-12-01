const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Complex Number Utilities
function complex(re = 0, im = 0) {
  return { re, im };
}
function cAdd(a, b) {
  return { re: a.re + b.re, im: a.im + b.im };
}
function cMul(a, b) {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
function cAbsSq(a) {
  return a.re * a.re + a.im * a.im;
}

const INV_SQRT2 = 1 / Math.SQRT2;

// Standard Single-Qubit 2x2 Unitary Matrices
const GATES = {
  I: [[complex(1, 0), complex(0, 0)], [complex(0, 0), complex(1, 0)]],
  H: [[complex(INV_SQRT2, 0), complex(INV_SQRT2, 0)], [complex(INV_SQRT2, 0), complex(-INV_SQRT2, 0)]],
  X: [[complex(0, 0), complex(1, 0)], [complex(1, 0), complex(0, 0)]],
  Y: [[complex(0, 0), complex(0, -1)], [complex(0, 1), complex(0, 0)]],
  Z: [[complex(1, 0), complex(0, 0)], [complex(0, 0), complex(-1, 0)]],
  S: [[complex(1, 0), complex(0, 0)], [complex(0, 0), complex(0, 1)]],
  T: [[complex(1, 0), complex(0, 0)], [complex(0, 0), complex(INV_SQRT2, INV_SQRT2)]]
};

// Quantum State Simulator Engine
function simulateCircuit(qubitCount, steps = [], shots = 1024) {
  const dim = 1 << qubitCount;
  // Initialize state |00...0>
  let state = new Array(dim).fill(null).map(() => complex(0, 0));
  state[0] = complex(1, 0);

  for (const step of steps) {
    if (!step || !Array.isArray(step.gates)) continue;

    for (const g of step.gates) {
      if (['H', 'X', 'Y', 'Z', 'S', 'T'].includes(g.type)) {
        const target = g.target;
        const gateMat = GATES[g.type];
        const nextState = new Array(dim).fill(null).map(() => complex(0, 0));

        for (let i = 0; i < dim; i++) {
          const bit = (i >> (qubitCount - 1 - target)) & 1;
          const pair = i ^ (1 << (qubitCount - 1 - target));

          if (bit === 0) {
            nextState[i] = cAdd(nextState[i], cMul(gateMat[0][0], state[i]));
            nextState[i] = cAdd(nextState[i], cMul(gateMat[0][1], state[pair]));
            nextState[pair] = cAdd(nextState[pair], cMul(gateMat[1][0], state[i]));
            nextState[pair] = cAdd(nextState[pair], cMul(gateMat[1][1], state[pair]));
          }
        }
        state = nextState;
      } else if (g.type === 'CNOT') {
        const { control, target } = g;
        const nextState = new Array(dim).fill(null).map(() => complex(0, 0));

        for (let i = 0; i < dim; i++) {
          const ctrlBit = (i >> (qubitCount - 1 - control)) & 1;
          if (ctrlBit === 1) {
            const flipped = i ^ (1 << (qubitCount - 1 - target));
            nextState[flipped] = state[i];
          } else {
            nextState[i] = state[i];
          }
        }
        state = nextState;
      } else if (g.type === 'CZ') {
        const { control, target } = g;
        for (let i = 0; i < dim; i++) {
          const ctrlBit = (i >> (qubitCount - 1 - control)) & 1;
          const trgBit = (i >> (qubitCount - 1 - target)) & 1;
          if (ctrlBit === 1 && trgBit === 1) {
            state[i] = complex(-state[i].re, -state[i].im);
          }
        }
      } else if (g.type === 'SWAP') {
        const { q1, q2 } = g;
        const nextState = new Array(dim).fill(null).map(() => complex(0, 0));
        for (let i = 0; i < dim; i++) {
          const b1 = (i >> (qubitCount - 1 - q1)) & 1;
          const b2 = (i >> (qubitCount - 1 - q2)) & 1;
          if (b1 !== b2) {
            const swapped = i ^ (1 << (qubitCount - 1 - q1)) ^ (1 << (qubitCount - 1 - q2));
            nextState[swapped] = state[i];
          } else {
            nextState[i] = state[i];
          }
        }
        state = nextState;
      }
    }
  }

  // Calculate Probabilities
  const probabilities = {};
  const statevector = [];
  const cumulative = [];
  let cum = 0;

  for (let i = 0; i < dim; i++) {
    const basis = i.toString(2).padStart(qubitCount, '0');
    const prob = cAbsSq(state[i]);
    const phaseRad = Math.atan2(state[i].im, state[i].re);
    const phaseDeg = (phaseRad * 180) / Math.PI;

    probabilities[basis] = +prob.toFixed(6);
    statevector.push({
      basis: `|${basis}⟩`,
      real: +state[i].re.toFixed(5),
      imag: +state[i].im.toFixed(5),
      probability: +prob.toFixed(5),
      phaseDeg: +phaseDeg.toFixed(2)
    });

    cum += prob;
    cumulative.push({ basis, cum });
  }

  // Monte Carlo measurement shot sampling
  const measurementCounts = {};
  for (let i = 0; i < dim; i++) {
    const basis = i.toString(2).padStart(qubitCount, '0');
    measurementCounts[basis] = 0;
  }

  for (let s = 0; s < shots; s++) {
    const r = Math.random();
    for (const item of cumulative) {
      if (r <= item.cum || item === cumulative[cumulative.length - 1]) {
        measurementCounts[item.basis]++;
        break;
      }
    }
  }

  return {
    qubitCount,
    statevector,
    probabilities,
    measurementCounts,
    shots
  };
}

// Convert Circuit to OpenQASM 2.0
function circuitToOpenQASM(qubitCount, steps = []) {
  let qasm = `OPENQASM 2.0;\ninclude "qelib1.inc";\n\nqreg q[${qubitCount}];\ncreg c[${qubitCount}];\n\n`;

  for (const step of steps) {
    if (!step || !Array.isArray(step.gates)) continue;
    for (const g of step.gates) {
      if (g.type === 'H') qasm += `h q[${g.target}];\n`;
      else if (g.type === 'X') qasm += `x q[${g.target}];\n`;
      else if (g.type === 'Y') qasm += `y q[${g.target}];\n`;
      else if (g.type === 'Z') qasm += `z q[${g.target}];\n`;
      else if (g.type === 'S') qasm += `s q[${g.target}];\n`;
      else if (g.type === 'T') qasm += `t q[${g.target}];\n`;
      else if (g.type === 'CNOT') qasm += `cx q[${g.control}],q[${g.target}];\n`;
      else if (g.type === 'CZ') qasm += `cz q[${g.control}],q[${g.target}];\n`;
      else if (g.type === 'SWAP') qasm += `swap q[${g.q1}],q[${g.q2}];\n`;
    }
  }

  qasm += `\nmeasure q -> c;\n`;
  return qasm;
}

// Presets
const PRESETS = {
  bell_state: {
    id: 'bell_state',
    title: 'Bell State (|Φ⁺⟩)',
    description: 'Maximally entangled 2-qubit state (|00⟩ + |11⟩)/√2 showing quantum non-locality.',
    qubitCount: 2,
    steps: [
      { step: 0, gates: [{ type: 'H', target: 0 }] },
      { step: 1, gates: [{ type: 'CNOT', control: 0, target: 1 }] }
    ]
  },
  ghz_state: {
    id: 'ghz_state',
    title: 'GHZ State (3-Qubit Entanglement)',
    description: 'Greenberger-Horne-Zeilinger state (|000⟩ + |111⟩)/√2 used in quantum cryptography.',
    qubitCount: 3,
    steps: [
      { step: 0, gates: [{ type: 'H', target: 0 }] },
      { step: 1, gates: [{ type: 'CNOT', control: 0, target: 1 }] },
      { step: 2, gates: [{ type: 'CNOT', control: 1, target: 2 }] }
    ]
  },
  superdense_coding: {
    id: 'superdense_coding',
    title: 'Superdense Coding',
    description: 'Transmits 2 classical bits of information using only 1 physical entangled qubit.',
    qubitCount: 2,
    steps: [
      { step: 0, gates: [{ type: 'H', target: 0 }] },
      { step: 1, gates: [{ type: 'CNOT', control: 0, target: 1 }] },
      { step: 2, gates: [{ type: 'X', target: 0 }, { type: 'Z', target: 0 }] },
      { step: 3, gates: [{ type: 'CNOT', control: 0, target: 1 }] },
      { step: 4, gates: [{ type: 'H', target: 0 }] }
    ]
  },
  quantum_teleportation: {
    id: 'quantum_teleportation',
    title: 'Quantum Teleportation Protocol',
    description: 'Transfers an arbitrary quantum state from Alice (q0) to Bob (q2) via entanglement.',
    qubitCount: 3,
    steps: [
      { step: 0, gates: [{ type: 'H', target: 0 }] }, // Prepare arbitrary state on q0
      { step: 1, gates: [{ type: 'H', target: 1 }] }, // Entangle EPR pair q1-q2
      { step: 2, gates: [{ type: 'CNOT', control: 1, target: 2 }] },
      { step: 3, gates: [{ type: 'CNOT', control: 0, target: 1 }] },
      { step: 4, gates: [{ type: 'H', target: 0 }] },
      { step: 5, gates: [{ type: 'CNOT', control: 1, target: 2 }] },
      { step: 6, gates: [{ type: 'CZ', control: 0, target: 2 }] }
    ]
  }
};

const savedCircuits = [];

// REST Endpoints
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'quantum-circuit-studio-api',
    uptime: Math.floor(process.uptime()),
    engine: 'statevector-unitary-simulator',
    maxQubits: 5,
    supportedGates: ['H', 'X', 'Y', 'Z', 'S', 'T', 'CNOT', 'CZ', 'SWAP'],
    timestamp: new Date().toISOString()
  });
});

app.get('/api/presets', (req, res) => {
  res.json({ count: Object.keys(PRESETS).length, presets: Object.values(PRESETS) });
});

app.get('/api/presets/:id', (req, res) => {
  const p = PRESETS[req.params.id];
  if (!p) return res.status(404).json({ error: 'Preset not found.' });
  res.json(p);
});

app.post('/api/circuits/simulate', (req, res) => {
  const { qubitCount = 2, steps = [], shots = 1024 } = req.body || {};
  if (qubitCount < 1 || qubitCount > 5) {
    return res.status(400).json({ error: 'qubitCount must be between 1 and 5.' });
  }

  try {
    const result = simulateCircuit(qubitCount, steps, Math.min(Math.max(shots, 100), 10000));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Simulation failed: ' + err.message });
  }
});

app.post('/api/circuits/qasm', (req, res) => {
  const { qubitCount = 2, steps = [] } = req.body || {};
  const qasm = circuitToOpenQASM(qubitCount, steps);
  res.json({ qasm, format: 'OpenQASM 2.0' });
});

app.get('/api/circuits', (req, res) => {
  res.json({ count: savedCircuits.length, circuits: savedCircuits });
});

app.post('/api/circuits', (req, res) => {
  const { name = 'Custom Circuit', qubitCount = 2, steps = [] } = req.body || {};
  const circuit = {
    id: `circ_${Date.now()}`,
    name: name.slice(0, 50),
    qubitCount,
    steps,
    createdAt: new Date().toISOString()
  };
  savedCircuits.unshift(circuit);
  res.status(201).json({ success: true, circuit });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`[Quantum Circuit Studio] Running at http://localhost:${PORT}`);
  });
}

module.exports = app;
