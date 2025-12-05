import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, Play, RotateCcw, Waves, Wifi, WifiOff } from 'lucide-react';
import io from 'socket.io-client';

const QuantumSimulator = () => {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [qubits, setQubits] = useState([
    { id: 0, state: '|0⟩', probability: [1, 0], phase: 0 },
    { id: 1, state: '|0⟩', probability: [1, 0], phase: 0 },
    { id: 2, state: '|0⟩', probability: [1, 0], phase: 0 }
  ]);
  const [circuit, setCircuit] = useState([]);
  const [measurements, setMeasurements] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState(null);

  // Connect to backend
  useEffect(() => {
    const newSocket = io('http://localhost:3001', {
      transports: ['websocket'],
      reconnection: true
    });

    newSocket.on('connect', () => {
      console.log('Connected to quantum backend');
      setConnected(true);
      setError(null);
    });

    newSocket.on('disconnect', () => {
      console.log('Disconnected from backend');
      setConnected(false);
    });

    newSocket.on('connect_error', (err) => {
      console.error('Connection error:', err);
      setConnected(false);
      setError('Cannot connect to backend. Make sure server is running on port 3001');
    });

    newSocket.on('gate_applied', (data) => {
      if (data.success) {
        console.log('Gate applied:', data);
        
        // Update qubit states with real quantum probabilities
        setQubits(prev => prev.map((q, idx) => ({
          ...q,
          probability: data.probabilities[idx],
          state: getStateLabel(data.probabilities[idx]),
          phase: Math.random() * Math.PI * 2
        })));
      }
    });

    newSocket.on('measurement_result', (data) => {
      if (data.success) {
        console.log('Measurement:', data);
        setMeasurements(data.measurements);
        
        // Collapse to measured state
        setQubits(prev => prev.map((q, i) => ({
          ...q,
          state: data.measurements[i] === 0 ? '|0⟩' : '|1⟩',
          probability: data.measurements[i] === 0 ? [1, 0] : [0, 1],
          phase: 0
        })));
        
        setIsRunning(false);
      }
    });

    newSocket.on('circuit_reset', (data) => {
      console.log('Circuit reset');
    });

    newSocket.on('error', (data) => {
      console.error('Backend error:', data.message);
      setError(data.message);
      setIsRunning(false);
    });

    setSocket(newSocket);

    return () => newSocket.close();
  }, []);

  const getStateLabel = (prob) => {
    if (prob[0] > 0.99) return '|0⟩';
    if (prob[1] > 0.99) return '|1⟩';
    if (Math.abs(prob[0] - 0.5) < 0.1) return '|+⟩';
    return '|ψ⟩';
  };

  const applyGate = (qubitIndex, gate) => {
    if (!connected) {
      setError('Not connected to backend');
      return;
    }

    setError(null);
    const newOp = { qubit: qubitIndex, gate, time: Date.now() };
    
    // Send ONLY the current circuit state (without the new gate)
    // Backend will add the new gate
    socket.emit('apply_gate', {
      qubitIndex,
      gate,
      circuitState: circuit  // Send current state, NOT including new gate
    });
    
    // Update local state AFTER sending
    setCircuit(prev => [...prev, newOp]);
  };

  const measure = () => {
    if (!connected) {
      setError('Not connected to backend');
      return;
    }

    setIsRunning(true);
    setError(null);
    
    setTimeout(() => {
      socket.emit('measure', {
        circuitState: circuit
      });
    }, 500);
  };

  const reset = () => {
    setQubits([
      { id: 0, state: '|0⟩', probability: [1, 0], phase: 0 },
      { id: 1, state: '|0⟩', probability: [1, 0], phase: 0 },
      { id: 2, state: '|0⟩', probability: [1, 0], phase: 0 }
    ]);
    setCircuit([]);
    setMeasurements(null);
    setError(null);
    
    if (socket && connected) {
      socket.emit('reset');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-purple-900 to-slate-900 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-white mb-2 flex items-center justify-center gap-3">
            <Zap className="text-yellow-400" size={36} />
            3-Bit Quantum Circuit Simulator
          </h1>
          <p className="text-purple-200">Real quantum-circuit backend with Socket.IO</p>
          
          {/* Connection Status */}
          <div className="mt-4 flex items-center justify-center gap-2">
            {connected ? (
              <>
                <Wifi className="text-green-400" size={20} />
                <span className="text-green-400 font-semibold">Connected to Backend</span>
              </>
            ) : (
              <>
                <WifiOff className="text-red-400" size={20} />
                <span className="text-red-400 font-semibold">Disconnected</span>
              </>
            )}
          </div>
        </div>

        {/* Error Display */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-red-900/50 border border-red-500 text-red-200 px-4 py-3 rounded-lg mb-6"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Qubits Display */}
        <div className="grid grid-cols-3 gap-6 mb-8">
          {qubits.map((qubit, idx) => (
            <motion.div
              key={qubit.id}
              className="bg-slate-800/50 backdrop-blur rounded-xl p-6 border border-purple-500/30"
              whileHover={{ scale: 1.02 }}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold text-white">Qubit {idx}</h3>
                <Waves className="text-cyan-400" size={20} />
              </div>

              {/* Bloch Sphere Representation */}
              <div className="relative h-40 mb-4 flex items-center justify-center">
                <motion.div
                  className="absolute w-32 h-32 rounded-full border-2 border-purple-400/30"
                  animate={{
                    boxShadow: [
                      '0 0 20px rgba(168, 85, 247, 0.4)',
                      '0 0 40px rgba(168, 85, 247, 0.6)',
                      '0 0 20px rgba(168, 85, 247, 0.4)'
                    ]
                  }}
                  transition={{ duration: 2, repeat: Infinity }}
                />
                
                <motion.div
                  className="absolute w-3 h-3 rounded-full bg-cyan-400 shadow-lg shadow-cyan-400/50"
                  animate={{
                    x: Math.cos(qubit.phase) * 50 * (qubit.probability[1]),
                    y: Math.sin(qubit.phase) * 50 * (qubit.probability[1]),
                    scale: [1, 1.3, 1]
                  }}
                  transition={{ duration: 1, repeat: Infinity }}
                />

                {/* Superposition particles */}
                {qubit.probability[0] > 0.1 && qubit.probability[1] > 0.1 && (
                  <>
                    <motion.div
                      className="absolute w-2 h-2 rounded-full bg-pink-400 opacity-70"
                      animate={{
                        x: [30, -30, 30],
                        y: [20, -20, 20],
                        scale: [0.8, 1.2, 0.8]
                      }}
                      transition={{ duration: 2, repeat: Infinity }}
                    />
                    <motion.div
                      className="absolute w-2 h-2 rounded-full bg-purple-400 opacity-70"
                      animate={{
                        x: [-30, 30, -30],
                        y: [-20, 20, -20],
                        scale: [1.2, 0.8, 1.2]
                      }}
                      transition={{ duration: 2, repeat: Infinity, delay: 0.5 }}
                    />
                  </>
                )}
              </div>

              {/* State Display */}
              <div className="text-center mb-4">
                <div className="text-3xl font-bold text-cyan-400 mb-2">
                  {qubit.state}
                </div>
                <div className="flex justify-around text-sm">
                  <div className="text-purple-300">
                    |0⟩: {(qubit.probability[0] * 100).toFixed(1)}%
                  </div>
                  <div className="text-pink-300">
                    |1⟩: {(qubit.probability[1] * 100).toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Probability Bars */}
              <div className="space-y-2 mb-4">
                <div className="bg-slate-700 rounded-full h-2 overflow-hidden">
                  <motion.div
                    className="bg-purple-500 h-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${qubit.probability[0] * 100}%` }}
                    transition={{ duration: 0.5 }}
                  />
                </div>
                <div className="bg-slate-700 rounded-full h-2 overflow-hidden">
                  <motion.div
                    className="bg-pink-500 h-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${qubit.probability[1] * 100}%` }}
                    transition={{ duration: 0.5 }}
                  />
                </div>
              </div>

              {/* Gate Buttons */}
              <div className="grid grid-cols-4 gap-2">
                {['H', 'X', 'Y', 'Z'].map(gate => (
                  <button
                    key={gate}
                    onClick={() => applyGate(idx, gate)}
                    disabled={!connected}
                    className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-bold py-2 rounded transition"
                  >
                    {gate}
                  </button>
                ))}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Circuit History */}
        <div className="bg-slate-800/50 backdrop-blur rounded-xl p-6 border border-purple-500/30 mb-8">
          <h3 className="text-xl font-bold text-white mb-4">Circuit Operations</h3>
          <div className="flex flex-wrap gap-2 min-h-[60px]">
            <AnimatePresence>
              {circuit.map((op, idx) => (
                <motion.div
                  key={idx}
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  exit={{ scale: 0, rotate: 180 }}
                  className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-mono"
                >
                  Q{op.qubit}: {op.gate}
                </motion.div>
              ))}
            </AnimatePresence>
            {circuit.length === 0 && (
              <span className="text-purple-300 italic">No operations yet - click gate buttons to start</span>
            )}
          </div>
        </div>

        {/* Measurement Result */}
        <AnimatePresence>
          {measurements && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-slate-800/50 backdrop-blur rounded-xl p-6 border border-green-500/50 mb-8"
            >
              <h3 className="text-xl font-bold text-white mb-4">Measurement Result</h3>
              <div className="flex justify-center gap-4">
                {measurements.map((bit, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: idx * 0.1 }}
                    className="bg-green-600 text-white text-3xl font-bold w-16 h-16 rounded-lg flex items-center justify-center"
                  >
                    {bit}
                  </motion.div>
                ))}
              </div>
              <div className="text-center mt-4 text-green-300 text-lg">
                Binary: {measurements.join('')} | Decimal: {parseInt(measurements.join(''), 2)}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Control Buttons */}
        <div className="flex justify-center gap-4">
          <button
            onClick={measure}
            disabled={isRunning || !connected || circuit.length === 0}
            className="bg-green-600 hover:bg-green-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold py-3 px-8 rounded-lg flex items-center gap-2 transition"
          >
            <Play size={20} />
            {isRunning ? 'Measuring...' : 'Measure'}
          </button>
          <button
            onClick={reset}
            disabled={!connected}
            className="bg-red-600 hover:bg-red-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold py-3 px-8 rounded-lg flex items-center gap-2 transition"
          >
            <RotateCcw size={20} />
            Reset
          </button>
        </div>

        {/* Instructions */}
        <div className="mt-8 bg-slate-800/30 backdrop-blur rounded-xl p-6 border border-purple-500/20">
          <h3 className="text-lg font-bold text-white mb-3">How to Use:</h3>
          <ul className="text-purple-200 space-y-2">
            <li>• <strong>H (Hadamard)</strong>: Creates superposition - qubit becomes 50% |0⟩ and 50% |1⟩</li>
            <li>• <strong>X (Pauli-X)</strong>: Flips the qubit - |0⟩ → |1⟩ and |1⟩ → |0⟩</li>
            <li>• <strong>Y (Pauli-Y)</strong>: Flips and adds phase - combination of X and Z gates</li>
            <li>• <strong>Z (Pauli-Z)</strong>: Adds phase flip - changes quantum phase</li>
            <li>• Click gates on qubits to build your circuit</li>
            <li>• Click <strong>Measure</strong> to collapse the quantum state and see the result</li>
            <li>• <strong>Real quantum calculations powered by quantum-circuit library!</strong></li>
          </ul>
        </div>

        {/* Setup Instructions */}
        {!connected && (
          <div className="mt-4 bg-yellow-900/30 border border-yellow-500/50 rounded-xl p-6">
            <h3 className="text-lg font-bold text-yellow-200 mb-3">Backend Setup Required:</h3>
            <div className="text-yellow-100 space-y-2 font-mono text-sm">
              <p>1. npm install express socket.io quantum-circuit cors</p>
              <p>2. Save the backend code as server.js</p>
              <p>3. node server.js</p>
              <p>4. Backend will run on port 3001</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default QuantumSimulator;