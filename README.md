# QUANTUM CIRCUIT STUDIO // Interactive Quantum Computing Simulator

[![Node.js CI](https://github.com/RaximjonRaximov/quantum-circuit-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/RaximjonRaximov/quantum-circuit-studio/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An interactive, full-stack Quantum Computing Circuit Simulator, Statevector Visualizer, and OpenQASM 2.0 export suite in the browser, powered by a matrix unitary statevector engine and an Express REST API.

---

## ⚛️ Overview & Features

- **Interactive Quantum Wireboard**:
  - Drag-and-drop or click-to-place quantum gates across multi-qubit registers ($Q_0, Q_1, Q_2, Q_3$).
  - Full support for universal quantum gate sets:
    - **Single-Qubit Gates**: Hadamard ($H$), Pauli-$X$, Pauli-$Y$, Pauli-$Z$, Phase ($S$), and $T$ gate ($\pi/8$).
    - **Multi-Qubit Entangling Gates**: Controlled-NOT ($CNOT$), Controlled-$Z$ ($CZ$), and $SWAP$.
- **Real-Time Statevector & Probabilities Engine**:
  - Full complex amplitude simulation with exact probability distribution $|\psi|^2$ and phase angle $\theta$.
  - Detection and real-time badging of quantum superposition and entanglement.
- **3D Bloch Sphere Visualizer**:
  - Real-time Canvas-rendered rotating 3D Bloch sphere projecting single-qubit states $|\psi\rangle = \cos(\theta/2)|0\rangle + e^{i\phi}\sin(\theta/2)|1\rangle$.
  - Live spherical coordinates $\theta$ (polar angle) and $\phi$ (azimuthal phase).
- **Monte Carlo Shot Measurement Sampler**:
  - 1,024 simulated measurement collapse shots reflecting real quantum hardware execution.
- **OpenQASM 2.0 Exporter**:
  - Direct export to industry-standard OpenQASM 2.0 code compatible with IBM Quantum and Qiskit.
- **Quantum Algorithm Library (Presets)**:
  - **Bell State ($|\Phi^+\rangle$)**: Maximally entangled Einstein-Podolsky-Rosen pair showing quantum non-locality.
  - **GHZ State**: 3-qubit macroscopic entanglement ($(|000\rangle + |111\rangle)/\sqrt{2}$).
  - **Superdense Coding**: Protocol transmitting two classical bits using a single entangled quantum bit.
  - **Quantum Teleportation**: Full protocol transmitting an unknown quantum state using Bell entanglement and classical communication.

---

## 🚀 Quick Start (Local Setup)

### Prerequisites
- Node.js (v18 or higher recommended)
- npm

### Installation & Run

```bash
# 1. Clone repository
git clone https://github.com/RaximjonRaximov/quantum-circuit-studio.git
cd quantum-circuit-studio

# 2. Install dependencies
npm install

# 3. Run automated tests
npm test

# 4. Start local server
npm start
```

Open your browser and navigate to:
```
http://localhost:3000
```

---

## 🐳 Running with Docker

```bash
docker build -t quantum-circuit-studio .
docker run -p 3000:3000 quantum-circuit-studio
```

---

## 🧪 REST API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Quantum engine health and supported gates |
| `GET` | `/api/presets` | List predefined quantum algorithm circuits |
| `GET` | `/api/presets/:id` | Get specific preset circuit configuration |
| `POST` | `/api/circuits/simulate` | Execute circuit statevector simulation & shot sampling |
| `POST` | `/api/circuits/qasm` | Export circuit to OpenQASM 2.0 syntax |
| `GET` | `/api/circuits` | List saved quantum circuits |
| `POST` | `/api/circuits` | Store custom quantum circuit |

---

## 📜 License
MIT © [Raximjon Raximov](https://github.com/RaximjonRaximov)
