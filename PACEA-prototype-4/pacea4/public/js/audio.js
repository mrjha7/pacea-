// Ambient soundscapes generated with the Web Audio API (no audio files needed).
let ctx, node, gain, kind = 'off';
const buf = (c, type) => {
  const b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
  return b;
};
export function setAmbient(k, vol = 0.5) {
  stop(); kind = k; if (k === 'off') return;
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume();
  const src = ctx.createBufferSource(); src.buffer = buf(ctx, k === 'ocean' ? 'brown' : 'white'); src.loop = true;
  gain = ctx.createGain(); gain.gain.value = 0.0001; gain.gain.linearRampToValueAtTime(vol * 0.35, ctx.currentTime + 1.5);
  const nodes = [src];
  if (k === 'rain') { const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500; src.connect(hp).connect(lp).connect(gain); }
  else if (k === 'ocean') { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650; const swell = ctx.createGain(); swell.gain.value = 0.6; const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; const lg = ctx.createGain(); lg.gain.value = 0.4; lfo.connect(lg).connect(swell.gain); lfo.start(); nodes.push(lfo); src.connect(lp).connect(swell).connect(gain); }
  else { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.8; const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 220; lfo.connect(lg).connect(bp.frequency); lfo.start(); nodes.push(lfo); src.connect(bp).connect(gain); }
  gain.connect(ctx.destination); src.start(); node = nodes;
}
export function setVolume(v) { if (gain && ctx) gain.gain.linearRampToValueAtTime(v * 0.35, ctx.currentTime + 0.2); }
export function stop() { if (node) { node.forEach((n) => { try { n.stop(); } catch {} }); node = null; } if (gain) { try { gain.disconnect(); } catch {} gain = null; } }
export const current = () => kind;
