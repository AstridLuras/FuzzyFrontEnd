// ─────────────────────────────────────────────
//  Treningsdukke – server.js
//  Leser Arduino via USB, sender til nettleser,
//  lagrer opptak som JSON (replay) og CSV (analyse)
// ─────────────────────────────────────────────

const { SerialPort }     = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const express            = require('express');
const WebSocket          = require('ws');
const path               = require('path');
const fs                 = require('fs');

const ARDUINO_PORT = 'COM6'; // ⚠️ Bytt til din port
const BAUD_RATE    = 115200;

// ── Innspillingstilstand ──────────────────────
let isRecording  = false;
let recordBuffer = [];   // samler målinger i minnet
let startTime    = 0;
let currentMeta  = {};   // navn, faser etc.

function startRecording(meta = {}) {
  recordBuffer = [];
  startTime    = Date.now();
  currentMeta  = {
    navn:    meta.navn    || 'Økt',
    dato:    new Date().toISOString(),
    faser:   [],         // fylles ut underveis
    ...meta
  };
  isRecording = true;
  console.log(`⏺  Innspilling startet: ${currentMeta.navn}`);
}

function markFase(fase) {
  if (!isRecording) return;
  const t = Date.now() - startTime;
  currentMeta.faser.push({ fase, tid_ms: t });
  console.log(`📍 Fase markert: ${fase} @ ${t}ms`);
}

function stopRecording() {
  if (!isRecording) return null;
  isRecording = false;

  const now    = new Date();
  const stamp  = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const base   = `opptak_${stamp}`;

  // Lagre JSON (for replay)
  const jsonPath = path.join(__dirname, `${base}.json`);
  const payload  = { ...currentMeta, data: recordBuffer };
  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2));

  // Lagre CSV (for analyse/Excel)
  const csvPath = path.join(__dirname, `${base}.csv`);
  const rows    = ['tid_ms,hall,pot1,pot2',
    ...recordBuffer.map(r => `${r.t},${r.hall},${r.pot1},${r.pot2}`)
  ].join('\n');
  fs.writeFileSync(csvPath, rows);

  console.log(`⏹  Lagret: ${jsonPath}`);
  return base;
}

// ── Express ───────────────────────────────────
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// List alle JSON-opptak
app.get('/opptak', (req, res) => {
  const files = fs.readdirSync(__dirname)
    .filter(f => f.startsWith('opptak_') && f.endsWith('.json'))
    .sort().reverse()
    .map(f => {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
        return { fil: f, navn: d.navn || f, dato: d.dato, punkter: d.data?.length || 0 };
      } catch { return { fil: f, navn: f, dato: '', punkter: 0 }; }
    });
  res.json(files);
});

// Hent ett opptak som JSON
app.get('/opptak/:fil', (req, res) => {
  const p = path.join(__dirname, req.params.fil);
  if (!fs.existsSync(p)) return res.status(404).json({ feil: 'Ikke funnet' });
  res.json(JSON.parse(fs.readFileSync(p, 'utf8')));
});

// Slett et opptak
app.delete('/opptak/:fil', (req, res) => {
  const p = path.join(__dirname, req.params.fil);
  if (fs.existsSync(p)) fs.unlinkSync(p);
  const csv = p.replace('.json', '.csv');
  if (fs.existsSync(csv)) fs.unlinkSync(csv);
  res.json({ ok: true });
});

const server = app.listen(3000, () => {
  console.log('\n✅ Server kjører!');
  console.log('👉 Live:   http://localhost:3000/index.html');
  console.log('👉 Replay: http://localhost:3000/replay.html\n');
});

// ── WebSocket ─────────────────────────────────
const wss = new WebSocket.Server({ server });

function broadcast(obj) {
  const s = JSON.stringify(obj);
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(s); });
}

wss.on('connection', ws => {
  console.log('🌐 Klient koblet til');
  ws.send(JSON.stringify({ type: 'status', recording: isRecording }));

  ws.on('message', raw => {
    try {
      const cmd = JSON.parse(raw);
      if (cmd.type === 'start_recording') {
        if (!isRecording) {
          startRecording({ navn: cmd.navn || 'Økt' });
          broadcast({ type: 'status', recording: true });
        }
      } else if (cmd.type === 'mark_fase') {
        markFase(cmd.fase);
        broadcast({ type: 'fase', fase: cmd.fase, tid_ms: Date.now() - startTime });
      } else if (cmd.type === 'stop_recording') {
        const base = stopRecording();
        broadcast({ type: 'status', recording: false, fil: base ? `${base}.json` : null });
      }
    } catch (e) { console.error('WS parse-feil:', e.message); }
  });
});

// ── Arduino serial ────────────────────────────
console.log(`🔌 Kobler til Arduino på ${ARDUINO_PORT} ...`);

const port   = new SerialPort({ path: ARDUINO_PORT, baudRate: BAUD_RATE });
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

port.on('open',  () => console.log(`✅ Arduino koblet til på ${ARDUINO_PORT}`));
port.on('error', e  => console.error('❌ Arduino-feil:', e.message));

parser.on('data', line => {
  line = line.trim();
  try {
    // A0 → hall-effect sensor
    // A1 → potensometer 1
    // A2 → potensometer 2
    // Arduino sender: "hall:NNN pot1:NNN pot2:NNN"
    // Vi leser A0 som hall, A1 som pot1, A2 som pot2
    const mHall = line.match(/hall:(\d+)/);
    const mPot1 = line.match(/pot1:(\d+)/);
    const mPot2 = line.match(/pot2:(\d+)/);
    if (!mHall) return;

    // ── KANAL-MAPPING ──────────────────────────────────────────
    // Hvis Arduino-koden din har A0=hall, A1=pot1, A2=pot2:
    //   Bruk originalen nedenfor (ingen swap)
    // Hvis Arduino har A0=hall men sender det som "pot1:", bytt linjene under.
    //
    // Nåværende mapping: Arduino-label → fysisk sensor
    //   hall: → Hall-effect (A0)
    //   pot1: → Potensometer 1 (A1)
    //   pot2: → Potensometer 2 (A2)

    const rawHall = mHall[1] ? parseInt(mHall[1]) : null;
    const rawPot1 = mPot1    ? parseInt(mPot1[1]) : null;
    const rawPot2 = mPot2    ? parseInt(mPot2[1]) : null;

    const data = {
      hall: rawHall,   // A0 → Hall-effect sensor
      pot1: rawPot1,   // A1 → Potensometer 1
      pot2: rawPot2,   // A2 → Potensometer 2
    };

    // Buffer til innspilling
    if (isRecording) {
      recordBuffer.push({ t: Date.now() - startTime, ...data });
    }

    broadcast({ type: 'data', ...data });
  } catch (e) { console.error('Parse-feil:', e.message); }
});