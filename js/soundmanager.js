// js/soundmanager.js - Audio procedural Web Audio API
class SoundManager {
  constructor() {
    this.ctx = null; this.muted = false;
    try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); } catch (_) {}
  }
  unlock() { if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {}); }
  setMuted(v) { this.muted = !!v; }
  play(name) { if (!this.muted) { this.unlock(); try { this._playSynth(name); } catch (_) {} } }

  _tone(type, f1, f2, dur, vol, delay = 0, lp = 0) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t);
    if (f2 > 0 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (lp > 0) {
      const f = c.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(lp, t); f.frequency.exponentialRampToValueAtTime(400, t + dur);
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(c.destination); o.start(t); o.stop(t + dur);
  }

  _playSynth(t) {
    if (!this.ctx) return;
    const T = (...a) => this._tone(...a);
    if (t === 'card-draw' || t === 'card-deal') T('triangle', 320, 120, 0.12, 0.25, 0, 1400);
    else if (t === 'card-discard' || t === 'card-play') T('sine', 220, 80, 0.15, 0.3);
    else if (t === 'cut' || t === 'corte') [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => T('sine', f, 0, 0.45, 0.2, i * 0.08));
    else if (t === 'conga' || t === 'win') [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => T('triangle', f, 0, 0.6, 0.3, i * 0.1));
    else if (t === 'loss' || t === 'castigo') T('sawtooth', 260, 90, 0.35, 0.2);
    else if (t === 'shuffle') for (let i = 0; i < 4; i++) T('triangle', 300 + Math.random() * 100, 0, 0.05, 0.15, i * 0.06);
    else if (t === 'chat-message') T('sine', 587.33, 880, 0.09, 0.18);
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { SoundManager };
else {
  window.SoundManager = SoundManager;
  ['pointerdown', 'touchstart', 'keydown'].forEach(ev => window.addEventListener(ev, () => window.sound?.unlock?.(), { once: true, passive: true }));
}