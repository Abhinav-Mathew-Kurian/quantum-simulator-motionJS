// FULLY FIXED Backend - Correct qubit ordering and no double gates
// Install: npm install express socket.io quantum-circuit cors

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const QuantumCircuit = require('quantum-circuit');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'Quantum backend running!' });
});

// Helper: Convert our qubit index to library's qubit index
// quantum-circuit uses REVERSED ordering: qubit 0 is rightmost bit
function convertQubitIndex(ourIndex) {
  return 2 - ourIndex; // 0→2, 1→1, 2→0
}

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('apply_gate', (data) => {
    const { qubitIndex, gate, circuitState } = data;
    
    try {
      const circuit = new QuantumCircuit(3);
      
      console.log(`\n=== Applying ${gate} to qubit ${qubitIndex} ===`);
      
      // Build circuit from history (without the new gate)
      if (circuitState && circuitState.length > 0) {
        console.log('Restoring circuit history:');
        circuitState.forEach((op, idx) => {
          const libQubit = convertQubitIndex(op.qubit);
          console.log(`  Step ${idx}: ${op.gate} on our Q${op.qubit} (lib Q${libQubit})`);
          circuit.appendGate(op.gate.toLowerCase(), libQubit);
        });
      }
      
      // Add the new gate
      const libQubitNew = convertQubitIndex(qubitIndex);
      console.log(`Adding new: ${gate} on our Q${qubitIndex} (lib Q${libQubitNew})`);
      circuit.appendGate(gate.toLowerCase(), libQubitNew);
      
      circuit.run();
      const stateArray = circuit.stateAsArray();
      
      console.log('\nQuantum state:');
      stateArray.forEach((s) => {
        if (s.chance > 0.001) {
          console.log(`  |${s.indexBinStr}⟩: ${s.chance.toFixed(2)}%`);
        }
      });
      
      // Calculate qubit probabilities
      const probabilities = [];
      
      for (let ourQubitIdx = 0; ourQubitIdx < 3; ourQubitIdx++) {
        let prob0 = 0;
        
        // Library string format: position 0=Q2, 1=Q1, 2=Q0
        // Our order: index 0=Q0, 1=Q1, 2=Q2
        // Mapping: our Q0 → string position 0
        //         our Q1 → string position 1
        //         our Q2 → string position 2
        const stringPosition = ourQubitIdx;
        
        stateArray.forEach(state => {
          const bitValue = state.indexBinStr[stringPosition];
          
          if (bitValue === '0') {
            prob0 += state.chance / 100;
          }
        });
        
        const prob1 = 1 - prob0;
        probabilities.push([prob0, prob1]);
      }
      
      console.log('\nQubit probabilities (our ordering):');
      probabilities.forEach((prob, idx) => {
        console.log(`  Qubit ${idx}: |0⟩=${(prob[0]*100).toFixed(1)}% |1⟩=${(prob[1]*100).toFixed(1)}%`);
      });
      
      socket.emit('gate_applied', {
        success: true,
        qubitIndex,
        gate,
        probabilities
      });
      
    } catch (error) {
      console.error('ERROR:', error);
      socket.emit('error', {
        message: 'Error: ' + error.message
      });
    }
  });

  socket.on('measure', (data) => {
    const { circuitState } = data;
    
    try {
      const circuit = new QuantumCircuit(3);
      
      console.log('\n=== MEASUREMENT ===');
      
      if (circuitState && circuitState.length > 0) {
        console.log('Rebuilding circuit:');
        circuitState.forEach((op, idx) => {
          const libQubit = convertQubitIndex(op.qubit);
          console.log(`  ${idx}: ${op.gate} on our Q${op.qubit} (lib Q${libQubit})`);
          circuit.appendGate(op.gate.toLowerCase(), libQubit);
        });
      }
      
      circuit.run();
      const stateArray = circuit.stateAsArray();
      
      console.log('\nBasis states (library ordering):');
      const validStates = stateArray.filter(s => s.chance > 0.001);
      validStates.forEach(s => {
        console.log(`  |${s.indexBinStr}⟩: ${s.chance.toFixed(2)}%`);
      });
      
      // Sample from probability distribution
      const rand = Math.random() * 100;
      let cumulative = 0;
      let measuredState = '000';
      
      for (const state of validStates) {
        cumulative += state.chance;
        if (rand <= cumulative) {
          measuredState = state.indexBinStr;
          break;
        }
      }
      
      // Fallback to highest probability
      if (!validStates.some(s => s.indexBinStr === measuredState)) {
        const maxState = validStates.reduce((max, state) => 
          state.chance > max.chance ? state : max, validStates[0]
        );
        measuredState = maxState.indexBinStr;
      }
      
      // Convert from library ordering to our ordering
      // Library string: position 0=Q2, 1=Q1, 2=Q0 (e.g., "100" means Q2=1,Q1=0,Q0=0)
      // We want: our Q0, our Q1, our Q2
      // Our Q0 = Library Q2 = string position 0
      // Our Q1 = Library Q1 = string position 1  
      // Our Q2 = Library Q0 = string position 2
      
      const measurements = [
        parseInt(measuredState[0]), // Our Q0 = Library Q2 = position 0
        parseInt(measuredState[1]), // Our Q1 = Library Q1 = position 1
        parseInt(measuredState[2])  // Our Q2 = Library Q0 = position 2
      ];
      
      console.log(`\nRandom value: ${rand.toFixed(2)}%`);
      console.log(`Measured (library order): |${measuredState}⟩`);
      console.log(`Measured (our order): |${measurements.join('')}⟩`);
      console.log(`Result: ${measurements.join('')} (decimal ${parseInt(measurements.join(''), 2)})`);
      
      socket.emit('measurement_result', {
        success: true,
        measurements,
        binaryString: measurements.join(''),
        decimalValue: parseInt(measurements.join(''), 2)
      });
      
    } catch (error) {
      console.error('ERROR:', error);
      socket.emit('error', {
        message: 'Error: ' + error.message
      });
    }
  });

  socket.on('reset', () => {
    console.log('\n=== RESET ===');
    socket.emit('circuit_reset', {
      success: true,
      message: 'Circuit reset to |000⟩'
    });
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`🚀 Quantum Backend running on port ${PORT}`);
  console.log(`   WebSocket ready for connections`);
  console.log(`   Qubit ordering: Our Q0=Left, Q1=Middle, Q2=Right`);
});