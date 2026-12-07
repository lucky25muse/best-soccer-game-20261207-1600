// Synthesised sound with the Web Audio API — no files, so nothing loads over the network.
// A short whistle at kick-off, a thud on a hard kick, a swelling cheer on a goal, a final whistle.
// The context is created on first use (a browser only allows audio after a gesture).

let ctx = null;

function ac() {
  if (ctx) return ctx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

/** Call once from a real user gesture so later sound is allowed. */
export function unlock() {
  const c = ac();
  if (c && c.state === 'suspended') c.resume();
}

function tone(freq, start, dur, type, gain, freqEnd) {
  const c = ac();
  if (!c) return;
  const osc = c.createOscillator();
  const amp = c.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, c.currentTime + start);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, c.currentTime + start + dur);
  amp.gain.setValueAtTime(0.0001, c.currentTime + start);
  amp.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  osc.connect(amp).connect(c.destination);
  osc.start(c.currentTime + start);
  osc.stop(c.currentTime + start + dur + 0.02);
}

function noise(start, dur, gain, filterFreq) {
  const c = ac();
  if (!c) return;
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = filterFreq || 900;
  bp.Q.value = 0.8;
  const amp = c.createGain();
  amp.gain.value = gain;
  src.connect(bp).connect(amp).connect(c.destination);
  src.start(c.currentTime + start);
}

export function whistle() {
  tone(1850, 0, 0.14, 'square', 0.05, 2100);
  tone(2100, 0.14, 0.1, 'square', 0.04, 1900);
}

export function kick(power) {
  noise(0, 0.06, 0.16 * Math.min(1, 0.4 + power), 520);
  tone(140, 0, 0.07, 'sine', 0.12, 90);
}

export function goalCheer() {
  noise(0, 0.9, 0.22, 700);
  noise(0.1, 0.8, 0.18, 1400);
  tone(392, 0, 0.5, 'triangle', 0.06, 523);
  tone(523, 0.12, 0.5, 'triangle', 0.05, 659);
}

export function finalWhistle() {
  tone(1900, 0, 0.22, 'square', 0.05, 2200);
  tone(1900, 0.28, 0.22, 'square', 0.05, 2200);
  tone(1900, 0.56, 0.4, 'square', 0.05, 2400);
}
