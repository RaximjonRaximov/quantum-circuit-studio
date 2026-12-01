// QUANTUM CIRCUIT STUDIO // Client-Side Simulation & Interactive Visualizer
(function() {
  'use strict';

  let qubitCount = 2;
  const STEP_COUNT = 8;
  let activeTool = 'H';
  let multiQubitPending = null; // for CNOT/CZ/SWAP { type, step, firstQubit }

  // Circuit Grid Representation: steps[stepIdx] = [ { type, target, control, ... }, ... ]
  let circuitSteps = Array.from({ length: STEP_COUNT }, () => []);

  const GATE_INFO = {
    H: {
      title: 'H (Hadamard Gate)',
      desc: 'Creates equal superposition (|0⟩ + |1⟩)/√2. Fundamental for quantum interference.',
      matrix: '[ 1/√2   1/√2 ]\n[ 1/√2  -1/√2 ]'
    },
    X: {
      title: 'X (Pauli-X / NOT Gate)',
      desc: 'Bit-flip operator. Maps |0⟩ → |1⟩ and |1⟩ → |0⟩. 180° rotation around X-axis.',
      matrix: '[ 0  1 ]\n[ 1  0 ]'
    },
    Y: {
      title: 'Y (Pauli-Y Gate)',
      desc: 'Bit and phase flip. 180° rotation around Y-axis on the Bloch sphere.',
      matrix: '[ 0  -i ]\n[ i   0 ]'
    },
    Z: {
      title: 'Z (Pauli-Z Gate)',
      desc: 'Phase flip. Leaves |0⟩ unchanged, maps |1⟩ → -|1⟩.',
      matrix: '[ 1   0 ]\n[ 0  -1 ]'
    },
    S: {
      title: 'S (Phase Gate)',
      desc: 'π/2 phase rotation around Z-axis. S = √Z.',
      matrix: '[ 1  0 ]\n[ 0  i ]'
    },
    T: {
      title: 'T Gate (π/8 Gate)',
      desc: 'π/4 phase rotation around Z-axis. T = √S. Non-Clifford quantum gate.',
      matrix: '[ 1        0       ]\n[ 0  exp(iπ/4) ]'
    },
    CNOT: {
      title: 'CNOT (Controlled-NOT)',
      desc: 'Flips target qubit if control qubit is |1⟩. Generates quantum entanglement.',
      matrix: '4x4 Unitary Permutation\n|00⟩→|00⟩, |01⟩→|01⟩\n|10⟩→|11⟩, |11⟩→|10⟩'
    },
    CZ: {
      title: 'CZ (Controlled-Z)',
      desc: 'Applies phase flip (-1) only to state |11⟩.',
      matrix: 'diag(1, 1, 1, -1)'
    },
    SWAP: {
      title: 'SWAP Gate',
      desc: 'Exchanges quantum states of two qubits. |01⟩ ↔ |10⟩.',
      matrix: '4x4 State Swap'
    },
    ERASE: {
      title: 'Eraser Tool',
      desc: 'Click on any placed gate to remove it from the circuit wire.',
      matrix: '[ Remove Slot ]'
    }
  };

  // --- INITIALIZE CIRCUIT BOARD UI ---
  const boardEl = document.getElementById('circuit-board');

  function renderCircuitBoard() {
    boardEl.innerHTML = '';

    for (let q = 0; q < qubitCount; q++) {
      const row = document.createElement('div');
      row.className = 'qubit-row';

      const label = document.createElement('div');
      label.className = 'qubit-label';
      label.innerHTML = `q[${q}] <span style="color:#64748b">|0⟩</span>`;
      row.appendChild(label);

      const track = document.createElement('div');
      track.className = 'wire-track';

      for (let s = 0; s < STEP_COUNT; s++) {
        const slot = document.createElement('div');
        slot.className = 'slot';
        slot.dataset.qubit = q;
        slot.dataset.step = s;

        // Check if gate exists at (q, s)
        const gate = findGateAt(q, s);
        if (gate) {
          const tile = document.createElement('div');
          tile.className = 'gate-tile';

          if (gate.type === 'CNOT') {
            if (gate.control === q) {
              tile.classList.add('cnot-ctrl');
            } else {
              tile.classList.add('cnot-trg');
              tile.textContent = '⊕';
            }
          } else if (gate.type === 'CZ') {
            tile.classList.add(gate.control === q ? 'cnot-ctrl' : 'cnot-trg');
            tile.textContent = gate.target === q ? 'Z' : '';
          } else if (gate.type === 'SWAP') {
            tile.textContent = '✕';
          } else {
            tile.textContent = gate.type;
          }
          slot.appendChild(tile);
        }

        slot.addEventListener('click', () => onSlotClick(q, s));
        track.appendChild(slot);
      }

      row.appendChild(track);
      boardEl.appendChild(row);
    }
  }

  function findGateAt(q, s) {
    const stepGates = circuitSteps[s] || [];
    for (const g of stepGates) {
      if (['H', 'X', 'Y', 'Z', 'S', 'T'].includes(g.type) && g.target === q) return g;
      if (['CNOT', 'CZ'].includes(g.type) && (g.control === q || g.target === q)) return g;
      if (g.type === 'SWAP' && (g.q1 === q || g.q2 === q)) return g;
    }
    return null;
  }

  function removeGateAt(q, s) {
    circuitSteps[s] = (circuitSteps[s] || []).filter(g => {
      if (['H', 'X', 'Y', 'Z', 'S', 'T'].includes(g.type) && g.target === q) return false;
      if (['CNOT', 'CZ'].includes(g.type) && (g.control === q || g.target === q)) return false;
      if (g.type === 'SWAP' && (g.q1 === q || g.q2 === q)) return false;
      return true;
    });
  }

  function onSlotClick(q, s) {
    if (activeTool === 'ERASE') {
      removeGateAt(q, s);
      multiQubitPending = null;
      renderCircuitBoard();
      simulateAndRender();
      return;
    }

    if (['H', 'X', 'Y', 'Z', 'S', 'T'].includes(activeTool)) {
      removeGateAt(q, s);
      circuitSteps[s].push({ type: activeTool, target: q });
      multiQubitPending = null;
      renderCircuitBoard();
      simulateAndRender();
    } else if (['CNOT', 'CZ', 'SWAP'].includes(activeTool)) {
      if (!multiQubitPending || multiQubitPending.step !== s) {
        // First selection (control qubit or q1)
        multiQubitPending = { type: activeTool, step: s, qubit: q };
      } else {
        // Second selection (target qubit)
        if (multiQubitPending.qubit !== q) {
          removeGateAt(multiQubitPending.qubit, s);
          removeGateAt(q, s);

          if (activeTool === 'CNOT') {
            circuitSteps[s].push({ type: 'CNOT', control: multiQubitPending.qubit, target: q });
          } else if (activeTool === 'CZ') {
            circuitSteps[s].push({ type: 'CZ', control: multiQubitPending.qubit, target: q });
          } else if (activeTool === 'SWAP') {
            circuitSteps[s].push({ type: 'SWAP', q1: multiQubitPending.qubit, q2: q });
          }

          multiQubitPending = null;
          renderCircuitBoard();
          simulateAndRender();
        } else {
          multiQubitPending = null;
        }
      }
    }
  }

  // --- FAST CLIENT-SIDE SIMULATION ---
  async function simulateAndRender() {
    const formattedSteps = circuitSteps.map((gates, idx) => ({
      step: idx,
      gates: gates.map(g => ({ ...g }))
    }));

    try {
      const res = await fetch('/api/circuits/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qubitCount, steps: formattedSteps, shots: 1024 })
      });
      const data = await res.json();
      renderStatevector(data.statevector);
      renderShotHistogram(data.measurementCounts, data.shots);
      renderBlochSphere(data.statevector);
    } catch (_) {}
  }

  function renderStatevector(statevector = []) {
    const container = document.getElementById('basis-bars');
    container.innerHTML = '';

    let nonZeroCount = 0;
    for (const item of statevector) {
      if (item.probability > 0.001) nonZeroCount++;

      const col = document.createElement('div');
      col.className = 'basis-col';

      const probText = document.createElement('span');
      probText.className = 'basis-prob';
      probText.textContent = `${(item.probability * 100).toFixed(0)}%`;

      const track = document.createElement('div');
      track.className = 'bar-track';

      const fill = document.createElement('div');
      fill.className = 'bar-fill';
      fill.style.height = `${Math.min(100, item.probability * 100)}%`;

      track.appendChild(fill);

      const label = document.createElement('span');
      label.className = 'basis-label';
      label.textContent = item.basis;

      col.appendChild(probText);
      col.appendChild(track);
      col.appendChild(label);
      container.appendChild(col);
    }

    const badge = document.getElementById('entanglement-badge');
    if (nonZeroCount > 1 && qubitCount >= 2) {
      badge.textContent = 'Superposition / Entangled';
      badge.style.borderColor = 'var(--neon-purple)';
      badge.style.color = 'var(--neon-purple)';
    } else {
      badge.textContent = 'Separable Basis State';
      badge.style.borderColor = 'var(--neon-green)';
      badge.style.color = 'var(--neon-green)';
    }
  }

  function renderShotHistogram(counts = {}, totalShots = 1024) {
    const container = document.getElementById('shot-bars');
    container.innerHTML = '';

    const sortedBases = Object.keys(counts).sort();
    for (const b of sortedBases) {
      const count = counts[b];
      const pct = (count / totalShots) * 100;

      const row = document.createElement('div');
      row.className = 'shot-row';

      const label = document.createElement('span');
      label.className = 'shot-basis';
      label.textContent = `|${b}⟩`;

      const track = document.createElement('div');
      track.className = 'shot-track';

      const fill = document.createElement('div');
      fill.className = 'shot-fill';
      fill.style.width = `${pct}%`;

      track.appendChild(fill);

      const countText = document.createElement('span');
      countText.className = 'shot-count';
      countText.textContent = count;

      row.appendChild(label);
      row.appendChild(track);
      row.appendChild(countText);
      container.appendChild(row);
    }
  }

  // --- BLOCH SPHERE 3D CANVAS VISUALIZER ---
  const blochCanvas = document.getElementById('bloch-canvas');
  const bCtx = blochCanvas.getContext('2d');
  let blochAngle = 0.5;

  function renderBlochSphere(statevector = []) {
    // Project qubit 0 state onto single qubit density vector (rx, ry, rz)
    let p0 = 0;
    let p1 = 0;
    for (const item of statevector) {
      const bit0 = item.basis[1]; // basis is '|01>'
      if (bit0 === '0') p0 += item.probability;
      else if (bit0 === '1') p1 += item.probability;
    }

    const z = p0 - p1; // rz = P(0) - P(1)
    const theta = Math.acos(Math.max(-1, Math.min(1, z)));
    const thetaDeg = (theta * 180 / Math.PI).toFixed(1);
    document.getElementById('bloch-theta').textContent = `${thetaDeg}°`;

    // Estimate x and y from first two basis states
    let x = 0;
    let y = 0;
    if (statevector.length >= 2) {
      const a0_re = statevector[0].real;
      const a0_im = statevector[0].imag;
      const a1_re = statevector[1].real;
      const a1_im = statevector[1].imag;
      x = 2 * (a0_re * a1_re + a0_im * a1_im);
      y = 2 * (a0_im * a1_re - a0_re * a1_im);
    }
    const phi = Math.atan2(y, x);
    const phiDeg = ((phi * 180 / Math.PI + 360) % 360).toFixed(1);
    document.getElementById('bloch-phi').textContent = `${phiDeg}°`;

    drawBlochSphere(x, y, z);
  }

  function drawBlochSphere(vx = 0, vy = 0, vz = 1) {
    const w = blochCanvas.width;
    const h = blochCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.4;

    bCtx.clearRect(0, 0, w, h);

    // Outer Sphere Wireframe
    bCtx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
    bCtx.lineWidth = 1.5;
    bCtx.beginPath();
    bCtx.arc(cx, cy, r, 0, Math.PI * 2);
    bCtx.stroke();

    // Equatorial Equator Ellipse
    bCtx.strokeStyle = 'rgba(181, 55, 242, 0.3)';
    bCtx.beginPath();
    bCtx.ellipse(cx, cy, r, r * 0.35, 0, 0, Math.PI * 2);
    bCtx.stroke();

    // Axes
    // Z-axis (Vertical: |0> top, |1> bottom)
    bCtx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    bCtx.beginPath();
    bCtx.moveTo(cx, cy - r - 8);
    bCtx.lineTo(cx, cy + r + 8);
    bCtx.stroke();

    bCtx.fillStyle = '#ffb700';
    bCtx.font = '10px Fira Code';
    bCtx.fillText('|0⟩', cx + 6, cy - r + 4);
    bCtx.fillText('|1⟩', cx + 6, cy + r + 8);

    // Quantum State Vector Arrow
    // 3D projection: px = cx + vx * r * cos(rot) - vy * r * sin(rot)
    // py = cy - vz * r
    const rot = 0.4;
    const projX = cx + (vx * Math.cos(rot) - vy * Math.sin(rot)) * r;
    const projY = cy - vz * r;

    // Vector line
    bCtx.strokeStyle = '#00ffaa';
    bCtx.lineWidth = 2.5;
    bCtx.beginPath();
    bCtx.moveTo(cx, cy);
    bCtx.lineTo(projX, projY);
    bCtx.stroke();

    // Vector tip dot
    bCtx.fillStyle = '#00ffaa';
    bCtx.shadowColor = '#00ffaa';
    bCtx.shadowBlur = 10;
    bCtx.beginPath();
    bCtx.arc(projX, projY, 5, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.shadowBlur = 0;
  }

  // --- PRESET LOADER ---
  async function loadPreset(presetId) {
    try {
      const res = await fetch(`/api/presets/${presetId}`);
      const data = await res.json();
      qubitCount = data.qubitCount;
      document.getElementById('select-qubits').value = qubitCount;

      circuitSteps = Array.from({ length: STEP_COUNT }, () => []);
      for (const st of data.steps) {
        if (st.step < STEP_COUNT) {
          circuitSteps[st.step] = st.gates.map(g => ({ ...g }));
        }
      }

      renderCircuitBoard();
      simulateAndRender();
    } catch (_) {}
  }

  // --- UI EVENT BINDINGS ---
  document.querySelectorAll('.gate-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.gate-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeTool = btn.dataset.gate;
      multiQubitPending = null;

      const info = GATE_INFO[activeTool];
      if (info) {
        document.getElementById('inspect-title').textContent = info.title;
        document.getElementById('inspect-desc').textContent = info.desc;
        document.getElementById('inspect-matrix').innerHTML = info.matrix.replace(/\n/g, '<br>');
      }
    });
  });

  document.getElementById('select-qubits').addEventListener('change', e => {
    qubitCount = parseInt(e.target.value, 10);
    // Remove gates on qubits out of range
    for (let s = 0; s < STEP_COUNT; s++) {
      circuitSteps[s] = circuitSteps[s].filter(g => {
        if (['H', 'X', 'Y', 'Z', 'S', 'T'].includes(g.type)) return g.target < qubitCount;
        if (['CNOT', 'CZ'].includes(g.type)) return g.control < qubitCount && g.target < qubitCount;
        if (g.type === 'SWAP') return g.q1 < qubitCount && g.q2 < qubitCount;
        return false;
      });
    }
    renderCircuitBoard();
    simulateAndRender();
  });

  document.getElementById('btn-run').addEventListener('click', simulateAndRender);

  document.getElementById('btn-clear').addEventListener('click', () => {
    circuitSteps = Array.from({ length: STEP_COUNT }, () => []);
    multiQubitPending = null;
    renderCircuitBoard();
    simulateAndRender();
  });

  // Presets Modal
  const modalPresets = document.getElementById('modal-presets');
  document.getElementById('btn-presets').addEventListener('click', () => {
    modalPresets.classList.add('active');
  });
  document.getElementById('btn-close-presets').addEventListener('click', () => {
    modalPresets.classList.remove('active');
  });
  document.querySelectorAll('.p-item').forEach(item => {
    item.addEventListener('click', () => {
      loadPreset(item.dataset.preset);
      modalPresets.classList.remove('active');
    });
  });

  // OpenQASM Modal
  const modalQasm = document.getElementById('modal-qasm');
  document.getElementById('btn-qasm').addEventListener('click', async () => {
    const formattedSteps = circuitSteps.map((gates, idx) => ({
      step: idx,
      gates: gates.map(g => ({ ...g }))
    }));

    try {
      const res = await fetch('/api/circuits/qasm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qubitCount, steps: formattedSteps })
      });
      const data = await res.json();
      document.getElementById('qasm-code').value = data.qasm;
      modalQasm.classList.add('active');
    } catch (_) {}
  });

  document.getElementById('btn-close-qasm').addEventListener('click', () => {
    modalQasm.classList.remove('active');
  });

  document.getElementById('btn-copy-qasm').addEventListener('click', () => {
    const textarea = document.getElementById('qasm-code');
    textarea.select();
    navigator.clipboard.writeText(textarea.value);
    document.getElementById('btn-copy-qasm').textContent = '✅ COPIED!';
    setTimeout(() => {
      document.getElementById('btn-copy-qasm').textContent = '📋 COPY OPENQASM CODE';
    }, 2000);
  });

  // Initialize Default Circuit (Bell State)
  loadPreset('bell_state');
})();
